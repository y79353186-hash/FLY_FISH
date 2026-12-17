// 只使用玩家可见状态做决策，规则的条件与随机源保持原样。
import {newGame,join,act,validate,view} from '../core/game.js'
import {buildings} from '../core/rules.js'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'

export function playSolo(seed){
  let g=newGame(seed)
  const id=join(g,{})
  const route=[],marks=[]
  let s=view(g,id)
  function go(type,params={}){
    const action={type,...params}
    act(g,id,action)
    validate(g)
    route.push(action)
    if(route.length%10===0)g=JSON.parse(JSON.stringify(g))
    s=view(g,id)
    for(const m of s.milestones)if(m.done&&!marks.some(t=>t.title===m.title)){
      marks.push({title:m.title,day:s.day,move:route.length})
    }
  }
  function trip(place){
    go('explore',{place})
    while(s.trip.depth<3 && s.places[place]>0)go('deeper')
    go('return')
  }
  go('admit')
  go('exchange')
  trip('home')
  go('build',{building:'bench'})
  go('talk',{person:s.residents[0].id})
  go('choose',{index:1})
  go('talk',{person:s.residents[0].id})
  go('choose',{index:1})
  for(const [step,choice] of ['radio','aid','watch'].entries())go('mission',{step,choice})
  const goalOrder=['bed','garden','solar','filter','kitchen','warehouse','shelf','clinic']
  for(let i=0;i<300&&marks.length<5;i++){
    const x=s.stock,b=s.buildings
    const missing=goalOrder.find(k=>!b[k])||(!b.gate?'gate':null)
    const free=2+b.bed*2>s.residents.length
    if(s.residents.length<2&&free&&x.food>=3)go('admit')
    else if(x.water>=2 && s.places.metro===12)trip('metro')
    else if(!b.gate&&x.wood>=3&&b.bed)go('build',{building:'gate'})
    else if(b.garden&&!s.crop&&x.seed&&x.water>=2)go('craft',{recipe:'sow'})
    else if(missing && x.wood>=buildings[missing][1])go('build',{building:missing})
    else if(x.goods>0&&x.wood<8)go('craft',{recipe:'recycle'})
    else if(x.wood>0&&!s.social.project.done)go('donate')
    else if(x.water>=2 && (s.album.length<3||missing||!s.social.project.done) &&
        ['home','mall','school','library','depot','market','clinic','metro'].some(k=>s.places[k]>0)){
      const place=['home','mall','school','library','depot','market','clinic','metro'].find(k=>s.places[k]>0)
      trip(place)
    }else if(free&&s.residents.length<4&&x.food>=3&&s.social.project.done)go('admit')
    else if(s.residents.length===1 && s.residents[0].task!=='搜集')go('task',{person:s.residents[0].id,task:'搜集'})
    else go('rest')
  }
  return {seed,marks,day:s.day,moves:route.length,places:Object.keys(s.places),stock:s.stock,route}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const report=[91,2030,20261217,8723,987654321].map(playSolo)
  for(const {seed,marks,day,moves,places} of report)console.log({seed,marks:marks.length,day,moves,places:places.length})
  writeFileSync('evidence/solo-runs.json',JSON.stringify(report,null,1)+'\n')
  assert.ok(report.every(r=>r.marks.length===5))
}
