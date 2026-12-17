import test from 'node:test'
import assert from 'node:assert/strict'
import { createWorld, age, advance, check, date, disaster } from '../core/world.js'
import { simulate, audit, catalogue } from '../core/sim.js'

test('日期锚点、日历跨年、闰年及生日', () => {
  assert.equal(disaster, date(-91))
  assert.equal(date(0), '2030-12-01')
  assert.equal(date(31), '2031-01-01')
  assert.equal(date(455), '2032-02-29')
  const p = { birth: '2000-12-02' }
  assert.equal(age(p, 0), 29)
  assert.equal(age(p, 1), 30)
  const w = createWorld()
  const b = w.people[0].age
  for (let i = 0; i < 365; i++) advance(w)
  check(w)
  assert.equal(w.people[0].age, b + 1)
})

test('错误身份、日期、位置、亲缘、库存与记忆均拒绝', () => {
  for (const corrupt of [
    w => { w.people[1].id = w.people[0].id },
    w => { w.people[0].birth = '2029-02-29' },
    w => { w.people[0].birth = '2040-01-01' },
    w => { w.people[0].age++ },
    w => { w.people[0].store = w.stores.length },
    w => { w.people[0].family = [] },
    w => { w.stores[0].stock.food = -1 },
    w => { w.stores[0].stock.food = .25 },
    w => { w.people[0].memories.push({ day: 1, actors: ['p0'] }) },
    w => { w.people[0].memories.push({ day: 0, actors: ['ghost'] }) },
    w => { w.people[0].deathDay = 0 },
    w => { w.people[0].relations.ghost = 7 },
    w => { w.people[0].memories.push({day: 0, actors: ['p3']}) },
    w => { w.people[0].alive = false }
  ]) {
    const w = createWorld()
    corrupt(w)
    assert.throws(() => check(w))
  }
})

test('完整复演，原档不变，决策及种子改变轨迹，合法因果能触发', () => {
  assert.ok(catalogue.size >= 50)
  const w = createWorld(91)
  const before = structuredClone(w)
  const { world, log } = simulate(w, 20)
  assert.deepEqual(w, before)
  assert.deepEqual(simulate(w, 20), { world, log })
  const trajectory = log => log.filter(r => r.actors[0] === 'p0').map(r => r.type)
  assert.notDeepEqual(trajectory(log), trajectory(simulate(w, 20, 'mutual').log))
  assert.notDeepEqual(trajectory(log), trajectory(simulate(createWorld(92), 20).log))
  assert.ok(log.some(r => r.cause !== null && r.type !== 'meal' && log[r.cause].day < r.day))
  assert.ok(world.people.some(p => p.used.length))
  assert.ok(world.people.some(p => Object.keys(p.relations).length > 1))
})

test('死亡记录冻结、禁用其行动、库存和前因账本防篡改', () => {
  const w = createWorld(2030)
  Object.assign(w.people[0], { alive: false, deathDay: 0 })
  const { world, log } = simulate(w, 25)
  assert.equal(world.people[0].age, w.people[0].age)
  assert.ok(!log.some(r => r.actors.includes('p0')))
  const deadActor = structuredClone(log)
  deadActor[0].actors[0] = 'p0'
  assert.throws(() => audit(w, world, deadActor), /行动冲突/)
  const forged = structuredClone(log)
  forged.find(r => r.cause != null).cause = 999999
  assert.throws(() => audit(w, world, forged), /因果错误/)
  world.stores[0].stock.med++
  assert.throws(() => audit(w, world, log), /库存不平/)
})

test('全空与满仓都能完成日结，缺少搭档时不会捏造协作', () => {
  for (const amount of [0, 100]) {
    const w = createWorld(7, 1, 1)
    for (const k in w.stores[0].stock) w.stores[0].stock[k] = amount
    const { world, log } = simulate(w, 20)
    assert.ok(log.every(r => r.actors.length <= 1))
    assert.ok(check(world))
  }
})

test('街区唯一来源、公开范围、递送时差、跨店分支和传闻边界', () => {
  const w = createWorld(91)
  const { world, log } = simulate(w)
  const { claims, board } = world.street
  assert.equal(new Set(claims).size, claims.length)
  for (const source of ['voices', 'atlas', 'ledger', 'matinee', 'eaves', 'spool']) {
    assert.ok(log.filter(r => r.type === source).length <= 1)
  }
  for (const b of board) {
    assert.ok(!('actors' in b || 'text' in b))
    assert.ok(!world.people.some(p => b.note.includes(p.name)))
  }
  const responses = log.filter(r => r.ref != null)
  assert.ok(responses.length > 0)
  assert.ok(responses.some(r => log[r.ref].ref != null))
  for (const r of responses) {
    const source = board.find(note => note.seq === r.ref)
    const distance = Math.abs(source.store - r.store)
    assert.ok(distance > 0)
    assert.ok(r.day - source.day >= Math.min(distance, 10 - distance))
    assert.ok(r.day - source.day <= 16)
    assert.equal(catalogue.get(r.type).reads, source.kind)
    if (source.kind === 'rumor') {
      assert.match(r.text, /未核消息/)
      assert.notEqual(board.find(note => note.seq === r.seq)?.kind, 'fact')
    }
  }
  const first = responses[0]
  const wrong = structuredClone(log)
  wrong[first.seq].ref = first.seq
  assert.throws(() => audit(w, world, wrong), /来源未公开/)
  wrong[first.seq].ref = first.ref
  wrong[first.seq].text += '听说这一定是真的。'
  assert.throws(() => audit(w, world, wrong), /叙述与来源不符/)
  board.find(b => b.kind === 'rumor').kind = 'fact'
  assert.throws(() => audit(w, world, log), /留言板不一致/)
})
