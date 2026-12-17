import { randomBytes, createHash } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

const schema = 2
const appId = 1129137986
const sha = text => createHash('sha256').update(text).digest('hex')
const encode = value => JSON.stringify(value, (_, x) =>
  x && typeof x === 'object' && !Array.isArray(x)
    ? Object.fromEntries(Object.keys(x).sort().map(k => [k, x[k]]))
    : x)

export class Rejection extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

function transaction(db, run) {
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = run()
    db.exec('COMMIT')
    return result
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
}

function revision(db) {
  const { user_version } = db.prepare('PRAGMA user_version').get()
  const { application_id } = db.prepare('PRAGMA application_id').get()
  if (user_version === 0 && !application_id && !db.prepare('SELECT name FROM sqlite_master').get()) return 0
  if (application_id !== appId || user_version < 1 || user_version > schema) throw Error('不支持的数据库格式')
  return user_version
}

function load(db) {
  const row = db.prepare('SELECT * FROM world WHERE id=1').get()
  if (!row || sha(row.snapshot) !== row.digest) throw Error('世界快照缺失或校验和不符')
  return { game: JSON.parse(row.snapshot), version: row.version, nonce: row.nonce }
}

function inventory(db, version, before, stores) {
  const add = db.prepare('INSERT INTO inventory VALUES(?, ?, ?, ?)')
  for (const { id, stock } of stores) {
    for (const [name, count] of Object.entries(stock)) {
      const delta = count - (before[id]?.[name] ?? 0)
      if (delta) add.run(version, id, name, delta)
    }
  }
}

// 用于启动、备份、恢复，拒绝在残缺存档上继续推进。
export function verify(db, rules) {
  if (revision(db) !== schema || db.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok' ||
      db.prepare('PRAGMA foreign_key_check').get()) throw Error('数据库结构异常')
  const { game, version } = load(db)
  rules.validate(game)
  const audit = db.prepare('SELECT count(*) n, coalesce(max(version),0) v FROM receipts').get()
  if (audit.n !== version || audit.v !== version) throw Error('操作流水断档')
  for (const { store } of db.prepare('SELECT store FROM players').iterate()) {
    if (!game.stores[store] || !db.prepare("SELECT 1 FROM receipts WHERE store=? AND kind='join'").get(store)) {
      throw Error('店主身份异常')
    }
  }
  const balances = game.stores.map(s => ({ ...s.stock }))
  const totals = db.prepare('SELECT store,resource,sum(delta) n,max(version) v FROM inventory GROUP BY store,resource')
  for (const { store, resource, n, v } of totals.iterate()) {
    if (balances[store]?.[resource] !== n || v > version) throw Error('库存流水与快照不符')
    balances[store][resource] = 0
  }
  if (balances.some(b => Object.values(b).some(Boolean))) throw Error('库存流水缺失')
  return version
}

function applyRules(run) {
  try { return run() } catch (err) {
    if (err.constructor !== Error) throw err
    throw new Rejection(400, err.message)
  }
}

// 仅允许短批次、不同发起人的同一种无耗时交换。仍在持锁事务内执行完整规则。
// 换单须匹配原单号，库存和限额按最新状态检查，任何其他写入都会关闭批次。
function parallelBatch(db, id, input, head) {
  const op = input.action.type
  if (!['trade', 'gift', 'offer'].includes(op) || input.version >= head ||
      head - input.version > 9 || input.version < 1) return false
  const rows = db.prepare('SELECT store,operation FROM receipts WHERE version > ?').all(input.version)
  return rows.length === head - input.version &&
    rows.every(r => r.store !== id && r.operation === op) &&
    new Set(rows.map(r => r.store)).size === rows.length
}

export function openGame(rules, { file = 'var/game.sqlite', seed = 20301201 } = {}) {
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
  const db = new DatabaseSync(file)
  try {
    db.exec('PRAGMA busy_timeout=3000; PRAGMA foreign_keys=ON')
    transaction(db, () => {
      const current = revision(db)
      for (let v = current + 1; v <= schema; ++v) {
        db.exec(readFileSync(new URL('./migrations/' + String(v).padStart(3, '0') + '.sql', import.meta.url), 'utf8'))
      }
      if (!current) {
        const game = rules.newGame(seed)
        const snapshot = JSON.stringify(game)
        db.prepare('INSERT INTO world VALUES(1,0,?,?,?)').run(randomBytes(32).toString('hex'), snapshot, sha(snapshot))
        inventory(db, 0, [], game.stores)
      }
      verify(db, rules)
    })
    db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL')
  } catch (e) {
    db.close()
    throw e
  }

  function player(token) {
    const record = db.prepare('SELECT store FROM players WHERE token_hash=?').get(sha(token))
    if (!record) throw new Rejection(401, '身份凭证无效')
    return record.store
  }

  function state(token) {
    const id = player(token)
    const { game, version } = load(db)
    return { state: rules.view(game, id), version }
  }

  function mutate(kind, input, token) {
    return transaction(db, () => {
      const enrolling = kind === 'join'
      let id = enrolling ? undefined : player(token)
      const { game, version, nonce } = load(db)
      if (enrolling) {
        // 客户端随机首登键与世界盐派生专属凭证，首包丢失可重取，库中不存明文。
        token = sha('join/' + nonce + '/' + input.key)
        id = db.prepare('SELECT store FROM players WHERE token_hash=?').get(sha(token))?.store
      }
      const keyHash = sha(nonce + '/' + input.key)
      const requestHash = sha(encode(enrolling ? input.profile : input.action))
      const prior = id !== undefined && db.prepare(
        'SELECT request_hash FROM receipts WHERE store=? AND kind=? AND key_hash=?'
      ).get(id, kind, keyHash)
      const response = version => ({
        ...(enrolling ? { token } : {}),
        state: rules.view(game, id), version
      })
      // 先认回执，再验版本。提交成功、应答丢失的旧请求不应被当作新操作。
      if (prior) {
        if (prior.request_hash !== requestHash) throw new Rejection(409, '同一请求编号不能更改内容')
        return response(version)
      }
      const before = game.stores.map(s => ({ ...s.stock }))
      if (enrolling) {
        id = applyRules(() => rules.join(game, input.profile))
        db.prepare('INSERT INTO players VALUES(?,?)').run(id, sha(token))
      } else {
        if (input.version !== version && !parallelBatch(db, id, input, version)) throw new Rejection(409, '街区已发生变化，请刷新后再操作')
        applyRules(() => rules.act(game, id, input.action))
      }
      rules.validate(game)
      const snapshot = JSON.stringify(game)
      db.prepare('UPDATE world SET version=?, snapshot=?, digest=? WHERE id=1')
        .run(version + 1, snapshot, sha(snapshot))
      db.prepare('INSERT INTO receipts(version,store,kind,operation,key_hash,request_hash) VALUES(?,?,?,?,?,?)')
        .run(version + 1, id, kind, enrolling ? 'join' : input.action.type, keyHash, requestHash)
      inventory(db, version + 1, before, game.stores)
      return response(version + 1)
    })
  }

  return { state, mutate, close: () => db.close(), health: () => db.prepare('SELECT version FROM world').get() }
}
