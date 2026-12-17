import test from 'node:test'
import assert from 'node:assert/strict'
import { chapters, byKey } from '../core/chapters.js'
import { newGame, act, join, validate, view } from '../core/game.js'
import { advance } from '../core/world.js'
import { capacity } from '../core/rules.js'

function setup(seed=1) {
  const g=newGame(seed)
  join(g)
  act(g,0,{type:'admit'})
  act(g,0,{type:'task',task:'休息',person:'p0'})
  return g
}
const early=['letter','radio','school','garden','supplies']

test('章节数据 • 双分支逐项结算，未选效果无副作用，满仓不溢出',()=>{
  assert.equal(chapters.length, byKey.size)
  assert.equal(chapters.length, new Set(chapters.map(c=>c.title)).size)
  for(const c of chapters)for(const [index,o] of c.options.entries()){
    const g=setup(), s=g.stores[0], p=g.people[0]
    // 此例专测效果，直接构造已触发剧情。自然触发由下方用例覆盖。
    s.story={person:p.id,key:c.key,options:c.options.map(o=>o.label)}
    const before={...s.stock}
    if(o.item){
      const v=s.stock[o.item]
      s.stock[o.item]=0
      const snapshot=structuredClone(g)
      assert.throws(()=>act(g,0,{type:'choose',index}),/不足/)
      assert.deepEqual(g,snapshot)
      s.stock[o.item]=v
      before[o.item]-=o.amount
    }
    act(g,0,{type:'choose',index})
    assert.deepEqual(s.stock,before)
    assert.equal(p.plans[0].due,o.delay??1)
    for(let i=0;p.plans.length&&i<5;i++){
      if(o.gain)s.stock[o.gain[0]]=capacity(s)
      act(g,0,{type:'rest'})
    }
    assert.equal(p.plans.length,0)
    validate(g)
    const m=p.memories.filter(m=>m.type==='result-'+c.key)
    assert.equal(m.length,1)
    assert.equal(m[0].index,index)
    assert.ok(m[0].text.includes(o.result))
    if(o.gain)assert.match(m[0].text,/×0/)
    assert.equal(!!s.waterSchedule,!!o.schedule)
    if(c.key==='garden'&&index===1)assert.equal(s.stock.seed,before.seed)
  }
})

test('探索归来后才解锁亲历拾遗，同店其他人无法代入',()=>{
  const g=setup(),s=g.stores[0],p=g.people[0]
  s.heard=early.slice()
  act(g,0,{type:'explore',place:'market',person:'p0'})
  assert.equal(s.album[0].place,'market')
  assert.ok(!byKey.get('seasoning').when(g,s,p))
  act(g,0,{type:'return'})
  assert.ok(byKey.get('seasoning').when(g,s,p))
  assert.ok(!byKey.get('seasoning').when(g,s,g.people[10]))
  act(g,0,{type:'talk',person:p.id})
  assert.equal(s.story.key,'seasoning')
})

test('报平安的不同选择决定第四天后的追问，读档和次日重复操作不重付',()=>{
  for(const index of [0,1]){
    let g=setup()
    act(g,0,{type:'talk',person:'p0'})
    act(g,0,{type:'choose',index})
    act(g,0,{type:'rest'})
    g=JSON.parse(JSON.stringify(g))
    act(g,0,{type:'rest'})
    const s=g.stores[0],p=g.people[0]
    s.heard=early.slice()
    const key=index===0?'signal':'voiceNote'
    assert.ok(!byKey.get(key).when(g,s,p))
    while(g.day<5)act(g,0,{type:'rest'})
    act(g,0,{type:'talk',person:p.id})
    assert.equal(s.story.key,key)
    assert.equal(p.memories.filter(m=>m.type==='result-letter').length,1)
    validate(g)
  }
})

test('团聚迁居后不重播旧店选择，保留本人的心事并开放团圆饭',()=>{
  const g=setup(), s=g.stores[0]
  join(g)
  act(g,1,{type:'admit'})
  act(g,1,{type:'task',person:'p1',task:'休息'})
  act(g,1,{type:'talk',person:'p1'})
  act(g,1,{type:'choose',index:1})
  act(g,1,{type:'rest'})
  act(g,1,{type:'rest'})
  act(g,0,{type:'kin',to:1})
  act(g,1,{type:'kin',to:0,accept:view(g,1).social.neighbors[0].request})
  act(g,0,{type:'talk',person:'p1'})
  assert.equal(s.story.key,'radio')
  act(g,0,{type:'choose',index:1})
  act(g,0,{type:'talk',person:'p1'})
  assert.equal(s.story.key,'reunionTable')
  assert.equal(g.people[1].memories.find(m=>m.type==='result-letter').store,1)
  validate(g)
})

test('中后期手记需要实际居住时长与信任，装订后才可交接',()=>{
  const g=setup(),s=g.stores[0],p=g.people[0]
  p.trust=4
  s.heard=chapters.filter(c=>!['archive','almanac'].includes(c.key)).map(c=>c.key)
  for(let i=0;i<29;i++)advance(g)
  assert.ok(!byKey.get('archive').when(g,s,p))
  advance(g)
  act(g,0,{type:'talk',person:p.id})
  assert.equal(s.story.key,'archive')
  act(g,0,{type:'choose',index:0})
  for(let i=0;i<4;i++)act(g,0,{type:'rest'})
  assert.ok(!byKey.get('almanac').when(g,s,p))
  for(let i=0;i<19;i++)advance(g)
  act(g,0,{type:'talk',person:p.id})
  assert.equal(s.story.key,'almanac')
  validate(g)
})
