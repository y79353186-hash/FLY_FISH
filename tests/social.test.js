import test from 'node:test'
import assert from 'node:assert/strict'
import { createWorld, advance, check } from '../core/world.js'
import { capacity } from '../core/rules.js'
import { social, neighborhood, checkSocial, streetLit, socialRules } from '../core/social.js'

function setup() {
  const g = createWorld(77, 4, 16)
  const [a, b, c] = g.stores
  for (const s of [a, b, c]) {
    s.buildings = { bed: 0, warehouse: 0, shelf: 1 }
    s.residents = ['p' + s.id]
    s.profile = {nickname: '私人昵称' + s.id}
    s.stock.food = s.stock.water = 10
    s.log = []
  }
  const act = (s, type, extras = {}) => {
    social(g, s, { type, ...extras }, (g, t, text) => t.log.push({ day: g.day, text }))
    check(g)
    checkSocial(g)
  }
  const reject = (s, type, extras, message) => {
    const before = structuredClone(g)
    assert.throws(() => act(s, type, extras), message)
    assert.deepEqual(g, before)
  }
  const view = s => neighborhood(g, s)
  return { g, a, b, c, act, reject, view }
}

test('赠送仅限真实邻店，限制频次、物品、容量与发送方库存', () => {
  const { g, a, b, act, reject, view } = setup()
  const gift = { to: b.id, item: 'water' }
  for (const to of [a.id, '1', -1, 3, null, {}, '__proto__']) reject(a, 'gift', { ...gift, to }, /店号/)
  for (const item of ['__proto__', ['wood'], 'constructor', '']) reject(a, 'gift', { ...gift, item }, /物资/)
  a.stock.water = 0
  reject(a, 'gift', gift, /缺少/)
  a.stock.water = 10
  b.stock.water = capacity(b)
  reject(a, 'gift', gift, /放不下/)
  b.stock.water = 0
  for (let i = 0; i < socialRules.dailyGifts; i++) act(a, 'gift', gift)
  assert.equal(view(a).giftsLeft, 0)
  reject(a, 'gift', gift, /次数/)
  advance(g)
  act(a, 'gift', gift)
  assert.equal(a.stock.water + b.stock.water, 10)
  assert.equal(b.stock.water, socialRules.dailyGifts + 1)
})

test('挂单覆盖后旧编号无效，失败时不扣任一方，单次成交全街区守恒', () => {
  const { a, b, c, act, reject, view } = setup()
  const goods = { give: 'food', want: 'water' }
  reject(a, 'offer', { ...goods, want: 'food' }, /不同/)
  act(a, 'offer', goods)
  const old = view(a).offer.id
  act(a, 'offer', goods)
  const trade = { to: a.id, id: view(a).offer.id }
  reject(b, 'trade', { to: a.id, id: old }, /变更/)
  a.stock.food = 0
  assert.equal(view(b).neighbors[0].offer, null)
  reject(b, 'trade', trade, /缺少/)
  a.stock.food = 10
  b.stock.food = capacity(b)
  reject(b, 'trade', trade, /放不下/)
  b.stock.food = 10
  act(b, 'trade', trade)
  assert.deepEqual([a.stock.food, b.stock.food, a.stock.water, b.stock.water], [9, 11, 11, 9])
  assert.equal(view(a).offer, null)
  reject(c, 'trade', trade, /变更/)
  act(a, 'offer', goods)
  act(a, 'cancel')
  assert.equal(view(a).offer, null)
})

test('寻亲双方明确确认，保留原身份与记忆，无重复人物、转移或追认亲属', () => {
  const { g, a, b, c, act, reject, view } = setup()
  assert.equal(view(a).neighbors[0].kin, 'clue')
  reject(a, 'kin', { to: c.id }, /线索/)
  const before = structuredClone(g.people[1].family)
  g.people[1].task = '值守'
  g.people[1].memories.push({type: 'admit', text: '被收留', day: 0, actors: ['p1']})
  act(a, 'kin', { to: b.id })
  assert.equal(view(a).neighbors[0].kin, 'sent')
  assert.equal(view(b).neighbors[0].kin, 'received')
  reject(b, 'kin', { to: a.id }, /已有/)
  const confirm = { to: a.id, accept: view(b).neighbors[0].request }
  reject(c, 'kin', confirm, /变更/)
  act(b, 'decline', { to: a.id })
  act(a, 'kin', { to: b.id })
  reject(b, 'kin', confirm, /变更/)
  confirm.accept = view(b).neighbors[0].request
  a.trip = {person: 'p0'}
  reject(b, 'kin', confirm, /未完成/)
  a.trip = null
  b.story = {person: 'p1'}
  reject(b, 'kin', confirm, /未完成/)
  b.story = null
  g.people[1].plans = [{key:'letter', due:g.day+1}]
  reject(b, 'kin', confirm, /承诺/)
  g.people[1].plans = []
  g.people[1].sick = true
  reject(b, 'kin', confirm, /休息/)
  g.people[1].sick = false
  a.residents.push('p4')
  reject(b, 'kin', confirm, /住满/)
  a.residents.pop()
  g.people[0].alive = false
  reject(b, 'kin', confirm, /核实/)
  g.people[0].alive = true
  act(b, 'kin', confirm)
  assert.equal(view(a).neighbors[0].kin, 'reunited')
  assert.deepEqual(a.residents, ['p0', 'p1'])
  assert.deepEqual(b.residents, [])
  assert.equal(g.people[1].store, a.id)
  assert.deepEqual(g.people[1].family, before)
  assert.equal(g.people[1].task, '自主')
  assert.deepEqual(g.people[1].memories.map(m => m.type), ['admit', 'reunion'])
  assert.equal(g.people[0].memories.at(-1).type, 'reunion')
  assert.equal(g.street.reunions[0].id, confirm.accept)
  reject(b, 'kin', confirm, /变更/)
})

test('匿名视图、举报去重、屏蔽双向生效并撤销寻亲邀请', () => {
  const { g, a, b, c, act, reject, view } = setup()
  act(a, 'kin', {to: b.id})
  act(b, 'report', {to: a.id, text: '私密内容'})
  reject(b, 'report', {to: a.id}, /待处理/)
  assert.equal(JSON.stringify(g.street).includes('私密内容'), false)
  assert.deepEqual(Object.keys(view(c).neighbors[0]).sort(), ['buildings', 'coop', 'id', 'kin', 'layout', 'level', 'offer', 'request', 'residents'])
  view(c).neighbors[0].buildings.shelf = 100
  assert.equal(a.buildings.shelf, 1)
  assert.equal(view(c).neighbors[0].kin, null)
  assert.equal(view(c).neighbors[0].request, null)
  act(b, 'block', {to: a.id})
  assert.deepEqual(view(b).blocked, [a.id])
  assert.deepEqual(view(a).neighbors.map(n => n.id), [c.id])
  reject(a, 'gift', {to: b.id, item: 'food'}, /无法/)
  reject(b, 'kin', {to: a.id}, /无法/)
  act(b, 'unblock', {to: a.id})
  assert.equal(view(b).neighbors[0].kin, 'clue')
})

test('多店接力共建仅结算一次，存档往返后能检测投入与流水号篡改', () => {
  const { g, a, b, c, act, reject, view } = setup()
  const wood = a.stock.wood + b.stock.wood
  const goal = socialRules.lampCost
  for (let i = 0; i < goal; i++) act(i % 2 ? a : b, 'donate')
  assert.equal(streetLit(g), true)
  assert.equal(a.stock.wood + b.stock.wood, wood - goal)
  assert.equal(c.log.length, 1)
  assert.equal(view(a).project.mine + view(b).project.mine, goal)
  reject(c, 'donate', {}, /修好/)
  act(a, 'offer', {give: 'wood', want: 'seed'})
  act(b, 'offer', {give: 'seed', want: 'wood'})
  const saved = JSON.parse(JSON.stringify(g))
  assert.ok(checkSocial(saved))
  saved.street.progress++
  assert.throws(() => checkSocial(saved), /不符/)
  saved.street.progress--
  saved.street.offers[0].id = saved.street.offers[1].id
  assert.throws(() => checkSocial(saved), /单号/)
})

test('共用游戏规则 • 十个种子双店团聚，存取后共建增加防护，继续运行一百日', async () => {
  const game = await import('../core/game.js')
  for (let seed = 1; seed <= 10; seed++) {
    let g = game.newGame(seed)
    for (let i = 0; i < 2; i++) {
      assert.equal(game.join(g), i)
      game.act(g, i, {type: 'admit'})
      game.validate(g)
    }
    game.act(g, 0, {type: 'kin', to: 1})
    const invite = game.view(g, 1).social.neighbors[0]
    g = JSON.parse(JSON.stringify(g))
    game.act(g, 1, {type: 'kin', to: 0, accept: invite.request})
    assert.deepEqual(game.view(g, 0).residents.map(p => p.id), ['p0', 'p1'])
    const defense = game.view(g, 0).guard
    for (let i = 0; i < socialRules.lampCost; i++) game.act(g, i % 2, {type: 'donate'})
    assert.equal(game.view(g, 0).guard, defense + 1)
    for (let i = 0; i < 100; i++) {
      game.act(g, 0, {type: 'rest'})
      game.validate(g)
    }
    assert.equal(g.street.reunions.length, 1)
    assert.equal(g.people[1].memories.filter(m => m.type === 'reunion').length, 1)
  }
})

test('街区接力 • 旧存档无损读取，三店异步探索救援，旧操作及错误路线不扣账', () => {
  const {g,a,b,c,act,reject,view} = setup()
  act(c, 'donate')
  const old = structuredClone(g)
  assert.equal(view(a).mission.step, 0)
  assert.deepEqual(g, old)
  reject(a, 'mission', {step:0,choice:'constructor'}, /没有/)
  act(a, 'mission', {step:0,choice:'alley'})
  assert.equal(a.stock.water, 9)
  assert.deepEqual(view(b).mission.options.map(o => o.id), ['carry','clear'])
  reject(b, 'mission', {step:0,choice:'radio'}, /进度/)
  reject(b, 'mission', {step:1,choice:'aid'}, /路线/)
  advance(g)
  b.stock.water = 0
  reject(b, 'mission', {step:1,choice:'clear'}, /不足/)
  b.stock.water = 1
  const wood = b.stock.wood
  act(b, 'mission', {step:1,choice:'clear'})
  assert.equal(b.stock.wood, wood - 1)
  assert.equal(b.stock.water, 0)
  const {food,goods} = c.stock
  act(c, 'mission', {step:2,choice:'depot'})
  assert.equal(c.stock.food, food - 2)
  assert.equal(c.stock.goods, goods - 1)
  assert.deepEqual([a,b,c].map(t => view(t).mission.mine), [1,1,1])
  assert.ok(view(b).mission.done)
  assert.deepEqual(view(c).mission.options, [])
  reject(c, 'mission', {step:2,choice:'watch'}, /进度/)
  for (let i=0; i<socialRules.dailyGifts+2; i++) act(a,'gift',{to:c.id,item:'water'})
  reject(a,'gift',{to:c.id,item:'water'}, /次数/)
  advance(g)
  assert.equal(view(a).giftsLeft, socialRules.dailyGifts + 2)
  for (const corrupt of [
    rows => { rows[0].choice = 'radio'; rows[0].cost = {power:1} },
    rows => { rows[1].cost.wood = 0 },
    rows => { rows[1].store = 3 },
    rows => { rows[2].day = 0 }
  ]) {
    const bad = structuredClone(g)
    corrupt(bad.street.mission)
    assert.throws(() => checkSocial(bad), /接力/)
  }
})

test('街区接力 • 一店可独立完成全部八种路线，恢复后值守岗或补给站持续生效', async () => {
  const game = await import('../core/game.js')
  for (const first of ['radio','alley']) {
    for (const rescue of first === 'radio' ? ['aid','cloth'] : ['carry','clear']) {
      for (const build of ['watch','depot']) {
        let g = game.newGame(18)
        game.join(g)
        for (const choice of [first,rescue,build]) {
          const m = game.view(g,0).social.mission
          assert.ok(m.options.some(o => o.id === choice))
          game.act(g,0,{type:'mission',step:m.step,choice})
          g = JSON.parse(JSON.stringify(g))
          game.validate(g)
        }
        game.act(g,0,{type:'rest'})
        const now = game.view(g,0)
        assert.equal(now.social.mission.mine, 3)
        assert.equal(now.guard, build === 'watch' ? 1 : 0)
        assert.equal(now.social.giftsLeft, socialRules.dailyGifts + (build === 'depot' ? 2 : 0))
        assert.deepEqual(game.view(g,game.join(g)).social.mission, {...now.social.mission,mine:0})
      }
    }
  }
})
