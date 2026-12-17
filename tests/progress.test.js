import test from 'node:test'
import assert from 'node:assert/strict'
import {newGame,act,join,validate,view} from '../core/game.js'
import {playSolo} from '../scripts/solo-run.js'

test('单人新档只发玩法指令，经十处区域与五个成长里程碑，复演进度和库存完全一致',()=>{
  for(const seed of [91,2030,20261217,8723,987654321]){
    const summary=playSolo(seed)
    assert.equal(summary.marks.length,5)
    assert.equal(summary.places.length,10)
    const g=newGame(seed),id=join(g)
    for(const action of summary.route)act(g,id,action)
    validate(g)
    assert.ok(view(g,id).milestones.every(item=>item.done))
    assert.equal(g.day,summary.day)
    assert.deepEqual(view(g,id).stock,summary.stock)
    assert.equal(g.stores.filter(s=>s.profile).length,1)
  }
})

test('探索附加区域须先取得线索，未返回前不开放，重复拾遗或非法来源被拒绝',()=>{
  const g=newGame(91),id=join(g)
  const go=a=>act(g,id,a)
  assert.throws(()=>go({type:'explore',place:'garage'}))
  go({type:'explore',place:'metro'})
  assert.ok(!('garage' in view(g,id).places))
  go({type:'return'})
  assert.equal(view(g,id).places.garage,6)
  go({type:'explore',place:'garage'})
  go({type:'deeper'})
  go({type:'deeper'})
  go({type:'return'})
  validate(g)
  const s=g.stores[id]
  assert.ok(s.album.length)
  s.album.push(s.album[0])
  assert.throws(()=>validate(g),/重复拾遗/)
  s.album.pop()
  s.album[0].source='clinic-9'
  assert.throws(()=>validate(g),/来源/)
})
