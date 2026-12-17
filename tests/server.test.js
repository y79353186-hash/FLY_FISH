import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes, createHash } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'
import { openGame } from '../server/storage.js'
import { createApp } from '../server/http.js'
import { copyVerified } from '../server/backup.js'

const key = () => randomBytes(16).toString('hex')
const sha = s => createHash('sha256').update(s).digest('hex')

// 用极小规则集隔离存储层，故意在扣减后抛错及制造硬约束冲突。
const rules = {
  newGame: () => ({ stores: [0, 1].map(id => ({ id, stock: { food: 3 } })), count: 0 }),
  join: g => g.count++,
  view: (g, id) => g.stores[id],
  act(g, id, action) {
    g.stores[id].stock.food--
    if (action.type === 'reject') throw Error('拒绝结算')
    if (action.type === 'invalid') g.stores[id].stock.food = -1
    g.stores[1 - id].stock.food++
  },
  validate(g) {
    if (g.stores.some(s => s.stock.food < 0)) throw Error('库存异常')
  }
}

function temp(t) {
  const dir = mkdtempSync(join(tmpdir(), 'changming-http-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return name => join(dir, name + '.sqlite')
}

async function listen(t, game, opts) {
  const logs = []
  const server = createApp(game, { log: line => logs.push(line), ...opts })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(async () => {
    server.close()
    await once(server, 'close')
    game.close()
  })
  const url = 'http://127.0.0.1:' + server.address().port
  async function send(path, data, token, headers = {}) {
    const res = await fetch(url + path, {
      method: data === undefined ? 'GET' : 'POST',
      headers: {
        'Content-Type': 'application/json', ...headers,
        ...(token ? { Authorization: 'Bearer ' + token } : {})
      },
      body: typeof data === 'string' ? data : JSON.stringify(data)
    })
    const body = res.headers.get('content-type').includes('application/json') ? await res.json() : await res.text()
    return { status: res.status, body, headers: res.headers }
  }
  return { send, logs, server }
}

test('HTTP • 建档与跨店扣发均幂等，旧请求重放只读最新版，冲突动作回滚', async t => {
  const file = temp(t)('game')
  const { send, logs } = await listen(t, openGame(rules, { file }))
  const first = { key: key(), profile: { nick: '天蓝', hair: '短发' } }
  const players = await Promise.all(Array.from({ length: 8 }, () => send('/api/join', first)))
  const a = players[0].body
  assert.equal(a.version, 1)
  assert.ok(players.every(p => p.status === 200 && p.body.token === a.token))
  const reorder = await send('/api/join', { ...first, profile: { hair: '短发', nick: '天蓝' } })
  assert.deepEqual(reorder.body, a)
  assert.equal((await send('/api/join', { ...first, profile: {} })).status, 409)
  const b = (await send('/api/join', { key: key(), profile: {} })).body
  assert.notEqual(a.token, b.token)
  const transfer = { version: 2, key: key(), action: { type: 'send' } }
  const requests = await Promise.all(Array.from({ length: 16 }, () => send('/api/act', transfer, a.token)))
  assert.ok(requests.every(r => r.status === 200 && r.body.version === 3 && r.body.state.stock.food === 2))
  assert.equal((await send('/api/state', undefined, b.token)).body.state.stock.food, 4)
  const conflict = await send('/api/act', { ...transfer, key: key() }, a.token)
  assert.equal(conflict.status, 409)
  const misuse = await send('/api/act', { ...transfer, action: { type: 'changed' } }, a.token)
  assert.equal(misuse.status, 409)
  const race = await Promise.all([a, b].map(p =>
    send('/api/act', { ...transfer, key: key(), version: 3 }, p.token)))
  assert.deepEqual(race.map(r => r.status).sort(), [200, 409])
  const latest = (await send('/api/state', undefined, a.token)).body
  assert.equal(latest.version, 4)
  assert.deepEqual((await send('/api/act', transfer, a.token)).body, latest)
  for (const [type, status] of [['reject', 400], ['invalid', 500]]) {
    const failure = await send('/api/act', { key: key(), version: 4, action: { type } }, a.token)
    assert.equal(failure.status, status)
    assert.doesNotMatch(failure.body.error, /库存异常/)
    assert.deepEqual((await send('/api/state', undefined, a.token)).body, latest)
  }
  const reader = new DatabaseSync(file, { readOnly: true })
  assert.equal(reader.prepare('SELECT count(*) n FROM receipts').get().n, 4)
  assert.equal(reader.prepare('SELECT count(*) n FROM inventory WHERE version=3').get().n, 2)
  assert.equal(reader.prepare('SELECT sum(delta) n FROM inventory WHERE version=3').get().n, 0)
  reader.close()
  for (const secret of [first.key, '天蓝', a.token, b.token, transfer.key]) {
    assert.ok(!logs.join('').includes(secret))
  }
})

test('HTTP • 拒绝无效凭证、超大输入、越权写入与私有文件，随机键不可缓存', async t => {
  const { send } = await listen(t, openGame(rules, { file: ':memory:' }))
  assert.equal((await send('/api/health')).body.ok, true)
  const a = await send('/api/nonce')
  assert.equal(a.headers.get('cache-control'), 'no-store')
  assert.match(a.body.key, /^[a-f0-9]{32}$/)
  assert.match(a.headers.get('x-request-id'), /^[a-f0-9]{16}$/)
  assert.notEqual(a.body.key, (await send('/api/nonce')).body.key)
  assert.equal((await send('/api/state')).status, 401)
  assert.equal((await send('/api/act', { key: key(), version: 0, action: { type: 'send' } }, key() + key())).status, 401)
  assert.equal((await send('/api/join')).status, 405)
  assert.equal((await send('/api/join', '{')).status, 400)
  assert.equal((await send('/api/join', '{', null, { 'Content-Type': 'text/plain' })).status, 415)
  assert.equal((await send('/api/join', 'x'.repeat(9000))).status, 413)
  assert.equal((await send('/api/join', { key: key(), profile: {}, store: 2 })).status, 400)
  assert.equal((await send('/api/join', '{"key":"' + key() + '","profile":{"__proto__":{}}}')).status, 400)
  const user = (await send('/api/join', { key: key(), profile: {} })).body
  const act = { action: { type: 'send' }, key: key(), version: 1 }
  assert.equal((await send('/api/act', { ...act, store: 1 }, user.token)).status, 400)
  assert.equal((await send('/api/act', { ...act, version: 1.2 }, user.token)).status, 400)
  assert.equal((await send('/rules.js')).status, 200)
  for (const p of ['/api/nope', '/.git/config', '/server/index.js', '/var/game.sqlite', '/%2f..%2fcore%2fgame.js']) {
    assert.equal((await send(p)).status, 404)
  }
})

test('HTTP • 拒绝用代理头绕过限流', async t => {
  const { send } = await listen(t, openGame(rules, { file: ':memory:' }), { perMinute: 1 })
  assert.equal((await send('/api/nonce')).status, 200)
  const blocked = await send('/api/nonce', undefined, undefined, { 'X-Forwarded-For': '192.0.2.30' })
  assert.equal(blocked.status, 429)
  assert.equal(blocked.headers.get('retry-after'), '60')
})

test('SQLite • v1 迁移、运行中备份、异址恢复、回执复用、破损拒载', async t => {
  const path = temp(t)
  const file = path('live')
  const db = new DatabaseSync(file)
  db.exec(readFileSync(new URL('../server/migrations/001.sql', import.meta.url), 'utf8'))
  const snapshot = JSON.stringify(rules.newGame())
  db.prepare('INSERT INTO world VALUES(1,0,?,?,?)').run(key() + key(), snapshot, sha(snapshot))
  db.close()
  const game = openGame(rules, { file })
  const join = { profile: {}, key: key() }
  const { token } = game.mutate('join', join)
  const act = { key: key(), version: 1, action: { type: 'send' } }
  const committed = game.mutate('act', act, token)
  assert.equal(await copyVerified(rules, file, path('backup')), 2)
  await assert.rejects(copyVerified(rules, file, path('backup')), /EEXIST/)
  game.mutate('act', { ...act, key: key(), version: 2 }, token)
  game.close()
  const restarted = openGame(rules, { file })
  assert.equal(restarted.state(token).version, 3)
  restarted.close()
  assert.equal(await copyVerified(rules, path('backup'), path('restore')), 2)
  const recovered = openGame(rules, { file: path('restore') })
  assert.deepEqual(recovered.state(token), committed)
  assert.equal(recovered.mutate('join', join).token, token)
  assert.deepEqual(recovered.mutate('act', act, token), committed)
  recovered.close()
  const broken = new DatabaseSync(file)
  broken.exec('DELETE FROM inventory WHERE version = 3')
  broken.close()
  assert.throws(() => openGame(rules, { file }), /库存流水/)
  const corrupt = new DatabaseSync(path('restore'))
  corrupt.exec("UPDATE world SET snapshot='{}'")
  corrupt.close()
  assert.throws(() => openGame(rules, { file: path('restore') }), /校验和/)
})

test('真实规则 • 两个会话跨店交易，重新开库后离线重试仍仅成交一次，禁止冒领', async t => {
  const real = await import('../core/game.js')
  const file = temp(t)('real')
  const { send } = await listen(t, openGame(real, { file }))
  const first = (await send('/api/join', { key: key(), profile: { nickname: '自留地' } })).body
  const second = (await send('/api/join', { key: key(), profile: {} })).body
  assert.doesNotMatch(JSON.stringify(second.state), /自留地/)
  const offered = await send('/api/act', {
    version: second.version, key: key(), action: { type: 'offer', give: 'food', want: 'water' }
  }, first.token)
  assert.equal(offered.status, 200)
  const offer = offered.body.state.social.offer
  const purchase = {
    version: offered.body.version, key: key(), action: { type: 'trade', to: first.state.id, id: offer.id }
  }
  const concurrent = await Promise.all(Array.from({ length: 6 }, () => send('/api/act', purchase, second.token)))
  const committed = concurrent[0].body
  assert.ok(concurrent.every(r => r.status === 200 && r.body.version === offered.body.version + 1))
  assert.equal(committed.state.stock.food, second.state.stock.food + 1)
  assert.equal(committed.state.stock.water, second.state.stock.water - 1)
  const owner = (await send('/api/state', undefined, first.token)).body
  assert.equal(owner.state.stock.food, first.state.stock.food - 1)
  assert.equal(owner.state.stock.water, first.state.stock.water + 1)
  assert.equal(owner.state.social.offer, null)
  const again = await send('/api/act', { ...purchase, version: owner.version, key: key() }, second.token)
  assert.equal(again.status, 400)
  const head = await send('/api/act', {
    version: owner.version, key: key(), action: { type: 'rest' }
  }, first.token)
  assert.equal(head.status, 200)
  assert.equal(head.body.state.day, 1)
  const reconnected = openGame(real, { file })
  try {
    const result = reconnected.mutate('act', purchase, second.token)
    assert.equal(result.version, head.body.version)
    assert.deepEqual(result.state.stock, committed.state.stock)
    assert.deepEqual(reconnected.state(first.token), head.body)
  } finally { reconnected.close() }
})

test('HTTP • 提交后响应发送前断线，重试不重复建档或扣发', async t => {
  const game = openGame(rules, { file: ':memory:' })
  const { send, server } = await listen(t, game)
  function dropAfterCommit() {
    server.prependOnceListener('request', req => {
      const mutate = game.mutate
      game.mutate = (...args) => {
        game.mutate = mutate
        const result = mutate(...args)
        req.socket.destroy()
        return result
      }
    })
  }
  const profile = { key: key(), profile: {} }
  dropAfterCommit()
  await assert.rejects(send('/api/join', profile), /fetch failed/)
  assert.equal(game.health().version, 1)
  const { body: owner } = await send('/api/join', profile)
  assert.equal(owner.version, 1)
  const transfer = { key: key(), action: { type: 'send' }, version: 1 }
  dropAfterCommit()
  await assert.rejects(send('/api/act', transfer, owner.token), /fetch failed/)
  assert.equal(game.health().version, 2)
  const { body: retried } = await send('/api/act', transfer, owner.token)
  assert.equal(retried.version, 2)
  assert.equal(retried.state.stock.food, owner.state.stock.food - 1)
})

test('同批异店交易 • 只合并不同发起店的同种即时操作，不重复成交，不跨越时钟', async t=>{
  const real=await import('../core/game.js')
  const { send }=await listen(t,openGame(real,{file:':memory:'}))
  const users=[]
  for(let i=0;i<4;i++)users.push((await send('/api/join',{key:key(),profile:{}})).body)
  const post=(i,version,action,nonce=key())=>send('/api/act',{key:nonce,action,version},users[i].token)
  const gift={type:'gift',to:3,item:'wood'}
  const results=await Promise.all([0,1,2].map(i=>post(i,4,gift)))
  assert.deepEqual(results.map(r=>r.status),[200,200,200])
  assert.equal((await post(0,4,gift)).status,409)
  const balance=(await send('/api/state',undefined,users[3].token)).body
  assert.equal(balance.state.stock.wood,8)
  const offer={type:'offer',give:'water',want:'food'}
  assert.equal((await post(3,4,offer)).status,409)
  const order=await post(3,7,offer)
  const trade={type:'trade',id:order.body.state.social.offer.id,to:3}
  const bought=await Promise.all([0,1,2].map(i=>post(i,8,trade)))
  assert.deepEqual(bought.map(r=>r.status).sort(),[200,400,400])
  assert.equal((await post(0,9,{type:'rest'})).status,200)
  assert.equal((await post(1,9,gift)).status,409)
  assert.equal((await post(1,11,gift)).status,409)
})
