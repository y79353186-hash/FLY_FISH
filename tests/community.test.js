import test from 'node:test'
import assert from 'node:assert/strict'
import {connections,bond} from '../core/community.js'
import {newGame,join,act,validate,view} from '../core/game.js'
import {byKey} from '../core/chapters.js'

test('未入住居民按健康、天气与家庭自行活动，工钱入个人钱包，不动未开业店铺',()=>{
  const g=newGame(42)
  join(g)
  const old=structuredClone(g.stores[1].stock)
  for(let i=0;i<30;i++)act(g,0,{type:'rest'})
  assert.deepEqual(g.stores[1].stock,old)
  assert.ok(g.people.slice(1).every(p=>p.routine))
  assert.ok(g.people.some(p=>p.memories.some(m=>m.type==='register')))
  const paid=g.people.filter(p=>p.earned)
  assert.ok(paid.length>50)
  for(const p of paid)assert.equal(Object.values(p.wallet).reduce((a,b)=>a+b),14+p.earned)
  assert.ok(!JSON.stringify(view(g,0)).includes('wallet'))
  validate(g)
})

test('关系变化需双方互动，单向、亲属和未成年不参与伴侣判定',()=>{
  const g=newGame(42)
  join(g)
  act(g,0,{type:'admit'});act(g,0,{type:'admit'})
  const s=g.stores[0],p=g.people[0],q=g.people[10]
  g.day=35
  const logs=[]
  const step=()=>connections(g,[p,q],(_,__,text)=>logs.push(text),s)
  p.interest=q.interest
  p.mood=q.mood=80
  p.relations[q.id]=9
  for(const a of [p,q])for(let i=0;i<8;i++)a.memories.push({type:'reading',day:i,actors:[p.id,q.id]})
  step()
  q.relations[p.id]=9
  p.family.push(q.id);q.family.push(p.id)
  step()
  p.family.pop();q.family.pop()
  const age=p.age
  p.age=17
  step()
  assert.equal(logs.length,0)
  p.age=age
  assert.equal(bond(p,q),'好友')
  step();step()
  assert.equal(logs.length,1)
  assert.equal(bond(p,q),'伴侣')
  assert.equal(bond(q,p),'伴侣')
})

test('章节依赖稳定地点编号和相同地点返程记录，变更文案不改变事实',()=>{
  const p={memories:[{type:'find',day:1,text:'另一种表述',place:'market'},{type:'return',day:2,place:'mall'}]}
  const check=()=>byKey.get('seasoning').when(null,null,p)
  assert.equal(check(),false)
  p.memories.push({type:'return',day:2,place:'market'})
  assert.equal(check(),true)
})
