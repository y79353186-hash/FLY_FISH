import test from 'node:test'
import assert from 'node:assert/strict'
import { newGame, join, act, view, validate } from '../core/game.js'
import { capacity, choices, labels, places } from '../core/rules.js'

const save = g => JSON.parse(JSON.stringify(g))
function setup(seed = 42, profile = {}) {
  const g = newGame(seed)
  assert.equal(join(g, profile), 0)
  return g
}
function play(g, type, params = {}) {
  act(g, 0, {type, ...params})
  validate(g)
}
function reject(g, a, reason) {
  const before = structuredClone(g)
  assert.throws(() => act(g, 0, a), reason)
  assert.deepEqual(g, before)
}

test('同种子完成四项新手目标，405 种性别、年龄、外观组合及所有背景兴趣均不改变能力和结算', () => {
  function run(profile) {
    const g = setup(117, profile)
    for (const action of [
      {type: 'admit'}, {type: 'exchange'}, {type: 'explore', place: 'home'},
      {type: 'return'}, {type: 'build', building: 'gate'},
      {type: 'task', person: 'p0', task: '值守'}, {type: 'rest'}
    ]) act(g, 0, action)
    validate(g)
    const s = view(g, 0)
    assert.deepEqual(s.goals, {admit: true, explore: true, exchange: true, build: true})
    return {
      day: g.day, hour: g.hour, weather: g.weather, cursor: g.cursor,
      stock: s.stock, places: s.places, danger: s.danger, guard: s.guard, buildings: s.buildings,
      people: g.people.map(({id, store, alive, mood, fatigue, trust, experience, wallet}) =>
        ({id, store, alive, mood, fatigue, trust, experience, wallet}))
    }
  }
  const expected = run({})
  let index = 0
  for (const gender of choices.gender) for (const age of choices.age) {
    for (const hair of choices.hair) for (const skin of choices.skin) for (const outfit of choices.outfit) {
      const background = choices.background[index % choices.background.length]
      const interest = choices.interest[index % choices.interest.length]
      assert.deepEqual(run({nickname:'店主' + index++, gender, age, hair, skin, outfit, background, interest}), expected)
    }
  }
})

test('角色资料可修改昵称与外观，已选身份背景保持不变，客户端修改视图不改变世界', () => {
  const g = setup(4, {gender:'女', age:'中年', background:'旅人'})
  play(g, 'admit')
  const before = view(g, 0)
  play(g, 'profile', {profile: {nickname:'桂花', hair:'卷发', skin:'暖棕', outfit:'草绿', age:'青年', background:'店员'}})
  const v = view(g, 0)
  assert.deepEqual(v.profile, {...before.profile, nickname:'桂花', hair:'卷发', skin:'暖棕', outfit:'草绿'})
  assert.deepEqual(v.log, before.log)
  v.stock.food = 100
  v.residents[0].memories.splice(0)
  assert.deepEqual(view(g, 0).stock, before.stock)
  assert.deepEqual(view(g, 0).residents, before.residents)
})

test('访客交换遵守个人钱包、双方余量与仓位，失败不推进时间或重抽访客', () => {
  const g = setup()
  const s = g.stores[0], p = g.people[0]
  const {need, pay, amount} = view(g, 0).visitor
  const total = () => Object.keys(labels).map(k => s.stock[k] + (p.wallet[k] || 0))
  const stock = {...s.stock}, wallet = {...p.wallet}
  s.stock[pay] = capacity(s)
  reject(g, {type:'exchange'}, /已满/)
  s.stock[pay] = stock[pay]
  p.wallet[pay] = 0
  reject(g, {type:'exchange'}, /拿不出/)
  p.wallet[pay] = wallet[pay]
  const before = total()
  play(g, 'exchange')
  assert.deepEqual(total(), before)
  assert.equal(s.stock[need], stock[need] - 1)
  assert.equal(s.stock[pay], stock[pay] + amount)
  assert.equal(p.memories.at(-1).type, 'exchange')
  assert.notEqual(s.visitor, p.id)
})

test('六处探索存读档后仍得相同结果，拒绝越界深入与重复领取，容量不足仅带回能装下的部分', () => {
  for (const place of Object.keys(places)) {
    const g = setup(87), s = g.stores[0]
    const water = s.stock.water, left = s.places[place]
    play(g, 'explore', {place})
    assert.equal(s.stock.water, water - 1)
    reject(g, {type:'rest'}, /探索/)
    const restored = save(g)
    for (const w of [g, restored]) {
      play(w, 'deeper')
      play(w, 'deeper')
      reject(w, {type:'deeper'}, /搜遍/)
      const site = w.stores[0]
      assert.equal(site.places[place], left - 3)
      for (const k of Object.keys(site.trip.loot)) site.stock[k] = capacity(site)
      const before = {...site.stock}
      play(w, 'return')
      assert.deepEqual(site.stock, before)
      assert.equal(site.trip, null)
      reject(w, {type:'return'}, /出发/)
    }
    assert.deepEqual(g, restored)
  }
})

test('厨房、工作台、应急供电、照护按配方扣料且满仓不扣，床位和仓库可扩容', () => {
  const g = setup(), s = g.stores[0]
  reject(g, {type:'craft', recipe:'cook'}, /设施/)
  s.stock.wood = 25
  play(g, 'build', {building:'kitchen'})
  play(g, 'build', {building:'bench'})
  play(g, 'craft', {recipe:'cook'})
  play(g, 'craft', {recipe:'recycle'})
  play(g, 'craft', {recipe:'charge'})
  assert.deepEqual(s.stock, {food:14,water:11,power:8,med:2,fuel:1,goods:3,wood:19,seed:2})
  s.stock.power = capacity(s) - 1
  reject(g, {type:'craft', recipe:'charge'}, /已满/)
  play(g, 'build', {building:'warehouse'})
  assert.equal(capacity(s), 50)
  play(g, 'admit')
  play(g, 'admit')
  reject(g, {type:'admit'}, /床位/)
  play(g, 'build', {building:'bed'})
  play(g, 'admit')
  assert.equal(s.residents.length, 3)
  Object.assign(g.people[0], {sick:true, fatigue:4})
  play(g, 'craft', {recipe:'aid'})
  assert.equal(g.people[0].sick, false)
  assert.equal(g.people[0].fatigue, 1)
  assert.equal(g.people[0].memories.at(-1).type, 'heal')
  assert.equal(s.stock.med, 1)
})

test('菜园按夜生长、成熟收获，光伏净水消耗有来源', () => {
  const g = setup(), s = g.stores[0]
  play(g, 'build', {building:'garden'})
  play(g, 'craft', {recipe:'sow'})
  reject(g, {type:'craft', recipe:'sow'}, /生长/)
  assert.equal(s.stock.seed, 1)
  for (const stage of [2,3,0]) {
    play(g, 'rest')
    assert.equal(s.crop, stage)
  }
  assert.equal(s.stock.food, 10 + 8 - 3)
  assert.equal(s.stock.water, 12 - 1 - 3)
  const sunlight = setup(), t = sunlight.stores[0]
  t.stock.wood = 9
  play(sunlight, 'build', {building:'solar'})
  play(sunlight, 'build', {building:'filter'})
  play(sunlight, 'rest')
  assert.equal(t.stock.power, 4 + 4 - 1 - 1)
  assert.equal(t.stock.water, 12 + 4 - 1)
})

test('巡夜防守、沙袋单夜有效，短时离线不触发第二天的连带扣减', () => {
  const g = setup(), h = save(g)
  play(g, 'rest')
  assert.equal(g.stores[0].stock.goods, 3)
  assert.match(g.stores[0].log.at(-1).text, /损失/)
  play(h, 'craft', {recipe:'brace'})
  reject(h, {type:'craft', recipe:'brace'}, /已备好/)
  assert.equal(view(h, 0).guard, 3)
  play(h, 'rest')
  assert.equal(view(h, 0).guard, 0)
  assert.match(h.stores[0].log.at(-1).text, /平安/)
  const before = save(h.stores[0].stock)
  const other = join(h)
  for (let i = 0; i < 5; i++) act(h, other, {type:'rest'})
  assert.deepEqual(h.stores[0].stock, before)
  assert.equal(h.day, 6)
  validate(h)
})

test('回归 • 开店八日后再建第一扇卷闸门，磨损只计算修好后的守夜', () => {
  const g = setup(), s = g.stores[0]
  s.stock.wood = capacity(s)
  for (let i = 0; i < 8; i++) play(g, 'rest')
  play(g, 'build', {building:'gate'})
  play(g, 'rest')
  assert.equal(s.buildings.gate, 1)
  for (let i = 0; i < 7; i++) play(g, 'rest')
  assert.equal(s.buildings.gate, 0)
})

test('居民可拒绝冒险，信任、疲劳、健康影响工作、探索和防守', () => {
  const g = setup(), p = g.people[0], s = g.stores[0]
  play(g, 'admit')
  g.weather = '大风'
  p.risk = 0.09
  play(g, 'task', {person:p.id, task:'搜集'})
  const h = save(g)
  h.people[0].trust = 4
  play(g, 'rest')
  play(h, 'rest')
  assert.equal(p.experience, 0)
  assert.equal(h.people[0].experience, 1)
  assert.ok(s.log.some(e => e.text.includes('留守')))
  play(g, 'task', {person:p.id, task:'值守'})
  assert.equal(view(g, 0).guard, 2)
  play(g, 'explore', {place:'school', person:p.id})
  assert.equal(view(g, 0).guard, 0)
  reject(g, {type:'deeper'}, /休整/)
  play(g, 'return')
  assert.equal(view(g, 0).guard, 2)
  p.fatigue = 4
  assert.equal(view(g, 0).guard, 0)
  reject(g, {type:'explore', place:'school', person:p.id}, /出发/)
  play(g, 'rest')
  assert.ok(s.log.some(e => e.text.includes('婉拒')))
  assert.equal(p.fatigue, 1)
  p.sick = true
  assert.equal(view(g, 0).guard, 0)
})

test('人物的返程记忆解锁后续心事，决策改变承诺、信任和后果，存取不重复兑现', () => {
  const g = setup(), p = g.people[0], s = g.stores[0]
  play(g, 'admit')
  play(g, 'explore', {place:'market', person:p.id})
  play(g, 'return')
  assert.ok(p.memories.some(m => m.type === 'return'))
  s.heard = ['letter','radio','school']
  const noTripMemory = save(g)
  noTripMemory.people[0].memories = noTripMemory.people[0].memories.filter(m => m.type !== 'return')
  play(noTripMemory, 'talk', {person:p.id})
  assert.equal(noTripMemory.stores[0].story, null)
  play(g, 'talk', {person:p.id})
  assert.equal(s.story.key, 'supplies')
  reject(g, {type:'choose', index:-1}, /失效/)
  const h = save(g)
  play(g, 'choose', {index:0})
  play(h, 'choose', {index:1})
  assert.equal(p.trust, h.people[0].trust + 1)
  assert.equal(s.stock.goods, h.stores[0].stock.goods - 1)
  reject(g, {type:'choose', index:1}, /失效/)
  for (const world of [g,h]) {
    play(world, 'task', {person:p.id, task:'休息'})
    play(world, 'rest')
    assert.equal(world.people[0].plans.length, 1)
    play(world, 'rest')
    assert.equal(world.people[0].plans.length, 0)
    const reloaded = save(world)
    play(reloaded, 'rest')
    const results = reloaded.people[0].memories.filter(m => m.type === 'result-supplies')
    assert.equal(results.length, 1)
    assert.ok(results[0].day > reloaded.people[0].memories.find(m => m.type === 'choice-supplies').day)
  }
  assert.equal(p.experience, h.people[0].experience + 2)
  assert.notEqual(p.memories.at(-1).text, h.people[0].memories.at(-1).text)
})

test('365 日持续施加零库存及满仓边界，居民和物资保持合法，解除压力后可恢复', () => {
  for (const seed of [42, 20301201]) for (const full of [false, true]) {
    const g = setup(seed), s = g.stores[0]
    play(g, 'admit')
    play(g, 'admit')
    for (let day = 0; day < 365; day++) {
      for (const k in s.stock) s.stock[k] = full ? capacity(s) : 0
      play(g, 'rest')
      assert.equal(g.day, day + 1)
      assert.ok(g.people.every(p => p.mood >= 0 && p.mood <= 100 && p.fatigue >= 0))
    }
    const recovered = save(g)
    play(recovered, 'rest')
    assert.equal(recovered.day, 366)
    assert.equal(view(recovered, 0).date, '2031-12-02')
    assert.ok(view(recovered, 0).log.length <= 100)
  }
})

test('非法资料、越权人物、伪造资源和无效指令均被拒绝，十店已满不接收新角色', () => {
  const g = newGame(5)
  for (const bad of [[], 'X', {nickname:''}, {nickname:'姓名外加十一字长长长长长'}, {nickname:'<script>'}, {age:8}, {gender:['女']}, {outfit:'unknown'}]) {
    assert.throws(() => join(g, bad))
    assert.equal(g.stores[0].profile, null)
  }
  join(g)
  for (const a of [
    null, {}, {type: false}, {type:'unknown'}, {type:'build',building:'__proto__'},
    {type:'craft',recipe:'constructor'}, {type:'explore',place:'toString'},
    {type:'explore',place:'metro',person:'p1'}, {type:'talk',person:'p0'},
    {type:'task',person:'p1',task:'休息'}, {type:'profile',profile:{skin:'unknown'}},
    {type:'grant',stock:{wood:99999}}, {type:'choose',index:0}
  ]) reject(g, a, Error)
  play(g, 'admit')
  reject(g, {type:'task',person:'p0',task:'瞬移'}, /工作/)
  for (let i=1; i<g.stores.length; i++) assert.equal(join(g), i)
  assert.throws(() => join(g), /都已有人/)
  validate(g)
})

test('存档拒绝角色重叠、死亡后在场、失联参与者、负债、超仓与探索物资篡改', () => {
  const g = setup()
  play(g, 'admit')
  play(g, 'explore', {place:'home', person:'p0'})
  for (const corrupt of [
    (w,s,p) => {s.visitor = p.id},
    (w,s,p) => {p.alive = false; p.deathDay = w.day},
    (w,s,p) => {p.store = 1},
    (w,s,p) => {p.wallet.goods = -1},
    (w,s) => {s.stock.water = capacity(s)+1},
    (w,s) => {s.trip.person = 'p1'},
    (w,s) => {s.trip.loot.wood = -1},
    (w,s) => {s.trip.loot.unlisted = 1},
    (w,s) => {s.trip.depth = 4},
    (w,s) => {s.places.home = -1},
    w => {w.hour = 24}
  ]) {
    const candidate = save(g)
    corrupt(candidate, candidate.stores[0], candidate.people[0])
    assert.throws(() => validate(candidate))
  }
})

test('回归 • 两人共同辨认旧地图，同一条线索只结算一个后续分支', () => {
  let seen = 0
  for (let seed = 1; seed <= 12; seed++) {
    const g = setup(seed)
    play(g, 'admit')
    play(g, 'admit')
    for (let day = 0; day < 35; day++) play(g, 'rest')
    const stories = g.stores[0].played ?? []
    const outcomes = stories.filter(k => k === 'signpost' || k === 'footnote')
    if (outcomes.length) {
      seen++
      assert.ok(stories.includes('atlas'))
      assert.equal(outcomes.length, 1, '种子 ' + seed + ' 的旧地图出现了互斥分支 ' + outcomes.join('、'))
    }
  }
  assert.ok(seen > 0, '样本须实际覆盖旧地图的后续故事')
})

test('回归 • 四点疲劳尺度下自主居民仍能触发午休、润喉与拒绝搬运', () => {
  const tired = new Set(['nap','lozenge','decline'])
  for (let seed = 1; seed <= 12 && tired.size; seed++) {
    const g = setup(seed)
    play(g, 'admit')
    play(g, 'admit')
    for (let day = 0; day < 35; day++) play(g, 'rest')
    for (const p of g.people) for (const memory of p.memories) tired.delete(memory.type)
  }
  assert.deepEqual([...tired], [])
})

test('养殖和布局 • 验证喂养成本、隔夜取蛋、改建顺序和对外参观字段',()=>{
  const g=setup(2030),s=g.stores[0]
  join(g,{nickname:'邻里'})
  reject(g,{type:'craft',recipe:'feed'},/鸡舍/)
  play(g,'craft',{recipe:'coop'})
  assert.equal(s.stock.wood,2)
  assert.equal(s.stock.goods,2)
  reject(g,{type:'craft',recipe:'coop'},/鸡舍/)
  play(g,'craft',{recipe:'feed'})
  reject(g,{type:'craft',recipe:'feed'},/已喂/)
  assert.equal(s.stock.seed,1)
  play(g,'rest')
  assert.equal(s.stock.food,12)
  assert.equal(s.fed,false)
  reject(g,{type:'layout',i:0,j:3},/位置/)
  play(g,'layout',{i:0,j:2})
  const publicInfo=view(g,1).social.neighbors[0]
  assert.deepEqual(publicInfo.layout,['garden','bench','shelf'])
  assert.equal(publicInfo.coop,true)
  assert.equal(publicInfo.stock,undefined)
  publicInfo.layout[0]='private'
  assert.equal(s.layout[0],'garden')
  s.layout[0]='secret'
  assert.equal(JSON.stringify(view(g,1)).includes('secret'),false)
  assert.throws(()=>validate(g),/布局/)
})
