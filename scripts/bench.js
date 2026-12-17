// 只测本次创建的本机服务。子进程发 HTTP 请求，服务端 CPU 和内存排除压测客户端。
import assert from 'node:assert/strict'
import { fork } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { mkdirSync, mkdtempSync, rmSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { setTimeout as delay } from 'node:timers/promises'
import * as rules from '../core/game.js'
import { createApp } from '../server/http.js'
import { openGame, verify } from '../server/storage.js'

const seed = 20301201
const clients = 10
const perMinute = 10000
const rounds = ['gift', 'offer', 'trade', 'admit', 'build', 'exchange',
  'market', 'return', 'charge', 'home', 'return', 'rest']
const round = x => Math.round(x * 100) / 100

function stats(values) {
  const sorted = [...values].sort((a, b) => a - b)
  const at = p => round(sorted[Math.ceil(p * sorted.length) - 1])
  return { count: sorted.length, p50: at(.5), p95: at(.95), p99: at(.99), max: at(1) }
}

function decide(phase, state) {
  const to = (state.id + 1) % clients
  const { stock, visitor } = state
  switch (phase) {
    case 'gift': return { type: 'gift', item: 'fuel', to }
    case 'offer': return { type: 'offer', give: 'food', want: 'water' }
    case 'trade': return { type: 'trade', to, id: state.social.neighbors.find(x => x.id === to).offer.id }
    case 'build': if (stock.wood >= 3) return { type: 'build', building: 'gate' }; break
    case 'exchange': if (visitor.pay && stock[visitor.need]) return { type: 'exchange' }; break
    case 'market': case 'home': if (stock.water) return { type: 'explore', place: phase }; break
    case 'return': if (state.trip) return { type: 'return' }; break
    case 'charge': if (stock.fuel) return { type: 'craft', recipe: 'charge' }; break
    default: return { type: phase }
  }
  return { type: 'rest' }
}

async function drive(port) {
  const key = () => randomBytes(16).toString('hex')
  const samples = {}
  const latencies = []
  const attempts = []
  const send = async (path, token, data) => {
    const start = performance.now()
    const res = await fetch('http://127.0.0.1:' + port + '/api/' + path, {
      signal: AbortSignal.timeout(10000),
      method: data ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: data && JSON.stringify(data)
    })
    const result = await res.json()
    const bucket = path + '_' + res.status
    ;(samples[bucket] ??= []).push(performance.now() - start)
    if (res.status === 409 && path === 'act') return null
    assert.equal(res.status, 200, result.error)
    return result
  }
  const users = await Promise.all(Array.from({ length: clients }, () => send('join', null, { key: key(), profile: {} })))
  assert.equal(new Set(users.map(x => x.state.id)).size, clients)
  const start = performance.now()
  for (const phase of rounds) {
    // 第一轮让十个玩家看到相同版本，再一齐提交。后续冲突拉取新视图，按当前条件重新决策。
    const began = performance.now()
    const views = await Promise.all(users.map(x => send('state', x.token)))
    assert.equal(new Set(views.map(x => x.version)).size, 1)
    await Promise.all(users.map(async ({ token }, i) => {
      let view = views[i]
      for (let attempt = 1; attempt <= clients; ++attempt) {
        const action = decide(phase, view.state)
        if (await send('act', token, { action, key: key(), version: view.version })) {
          latencies.push(performance.now() - began)
          attempts.push(attempt)
          return
        }
        await delay(Math.min(64, 2 ** attempt) + ((view.state.id * 11 + attempt * 7) % 23))
        view = await send('state', token)
      }
      throw Error('重试预算耗尽')
    }))
  }
  const elapsed = performance.now() - start
  const conflicts = samples.act_409.length
  const commits = samples.act_200.length
  assert.equal(commits, clients * rounds.length)
  assert.equal(samples.state_200.length, commits + conflicts)
  return {
    playMs: round(elapsed), commitsPerSecond: round(commits * 1000 / elapsed),
    conflicts, conflictPercent: round(100 * conflicts / (commits + conflicts)),
    attempts: stats(attempts), intentMs: stats(latencies),
    requestMs: Object.fromEntries(Object.entries(samples).map(([k, times]) => [k, stats(times)]))
  }
}

function audit(file) {
  const db = new DatabaseSync(file, { readOnly: true })
  try {
    const version = verify(db, rules)
    assert.equal(version, clients * (1 + rounds.length))
    const snapshot = db.prepare('SELECT snapshot FROM world').get().snapshot
    const g = JSON.parse(snapshot)
    const counts = db.prepare('SELECT operation,count(*) n FROM receipts GROUP BY operation').all()
    const operations = Object.fromEntries(counts.map(x => [x.operation, x.n]))
    assert.equal(operations.trade, clients)
    assert.equal(operations.gift, clients)
    const transfers = db.prepare(`SELECT version,resource,sum(delta) net,count(*) entries,sum(abs(delta)) units
      FROM inventory JOIN receipts USING(version) WHERE operation IN ('gift','trade')
      GROUP BY version,resource`).all()
    assert.equal(transfers.length, clients * 3)
    assert.ok(transfers.every(t => t.net === 0 && t.entries === 2 && t.units === 2))
    const opening = db.prepare('SELECT resource,sum(delta) n FROM inventory WHERE version=0 GROUP BY resource').all()
    const stocks = {}
    for (const { resource, n } of opening) {
      const values = g.stores.map(s => s.stock[resource])
      stocks[resource] = {
        start: n, end: values.reduce((a, b) => a + b), min: Math.min(...values), max: Math.max(...values)
      }
    }
    return {
      version, day: g.day, operations, stocks, balancedTransferItems: transfers.length,
      residents: g.stores.reduce((n, s) => n + s.residents.length, 0),
      snapshotBytes: Buffer.byteLength(snapshot), databaseBytesAfterClose: statSync(file).size
    }
  } finally { db.close() }
}

async function measure(file) {
  const game = openGame(rules, { seed, file })
  const app = createApp(game, { perMinute, log: () => {} })
  try {
    app.listen(0, '127.0.0.1')
    await once(app, 'listening')
    const client = fork(fileURLToPath(import.meta.url), ['--client'])
    let load
    client.once('message', result => { load = result })
    const rssStart = process.memoryUsage.rss()
    const before = process.cpuUsage()
    const start = performance.now()
    client.send(app.address().port)
    const [code] = await once(client, 'exit')
    assert.equal(code, 0)
    assert.ok(load)
    const wall = performance.now() - start
    const cpu = process.cpuUsage(before)
    const liveBytes = suffix => statSync(file + suffix, { throwIfNoEntry: false })?.size ?? 0
    return {
      load,
      server: {
        wallMs: round(wall), userMs: round(cpu.user / 1000), systemMs: round(cpu.system / 1000),
        cpuOneCorePercent: round((cpu.user + cpu.system) / (10 * wall)),
        rssBytesStart: rssStart, rssBytesEnd: process.memoryUsage.rss(),
        lifetimePeakRssBytes: process.resourceUsage().maxRSS * 1024,
        databaseBytes: liveBytes(''), walBytes: liveBytes('-wal'), shmBytes: liveBytes('-shm')
      }
    }
  } finally {
    if (app.listening) {
      app.close()
      await once(app, 'close')
    }
    game.close()
  }
}

if (process.send && process.argv[2] === '--client') {
  const [port] = await once(process, 'message')
  process.send(await drive(port))
  process.disconnect()
} else {
  const root = fileURLToPath(new URL('../var/', import.meta.url))
  mkdirSync(root, { recursive: true, mode: 0o700 })
  const dir = mkdtempSync(root + 'bench-')
  try {
    const file = dir + '/isolated.sqlite'
    const run = await measure(file)
    console.log(JSON.stringify({
      environment: { node: process.version, sqlite: process.versions.sqlite, os: process.platform, arch: process.arch },
      seed, clients, perMinute, rounds, ...run, audit: audit(file)
    }, null, 2))
  } finally { rmSync(dir, { recursive: true, force: true }) }
}
