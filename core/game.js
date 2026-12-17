import {tuning} from './config.js'
import {milestones,progress} from './progress.js'
import {neighborsDay,bond} from './community.js'
import {checkBoard} from './board.js'
import {createWorld,advance,rand,date,check} from './world.js'
import {defaultLayout,layoutOf,choices,labels,tasks,buildings,places,destinations,outposts,capacity,recipes,brief} from './rules.js'
import {neighborhood,social,checkSocial,streetLit} from './social.js'
import {settle,guard,talk,choose,remember} from './life.js'

const keys=Object.keys
const resources=keys(labels)
const pick=(g,list)=>list[Math.floor(rand(g)*list.length)]
const ensure=(ok,msg)=>{if(!ok) throw Error(msg)}
const known=(table,k)=>typeof k==='string' && Object.prototype.hasOwnProperty.call(table,k)
const who=(g,id)=>g.people.find(p=>p.id===id)
export function log(g,s,text){
  s.log.push({day:g.day,hour:g.hour,text})
}

function identity(input,base={}){
  ensure(input && typeof input==='object' && !Array.isArray(input),'无法识别角色资料')
  const nickname=input.nickname??base.nickname??'小满'
  ensure(typeof nickname==='string' && /^[一-龥a-zA-Z0-9]{1,10}$/.test(nickname),'昵称限 1 到 10 个汉字、字母或数字')
  const result={nickname}
  for(const [field,options] of Object.entries(choices)){
    const value=input[field]??base[field]??options[0]
    ensure(options.includes(value),'请选择已有角色选项')
    result[field]=value
  }
  return result
}

export function newGame(seed=20301201){
  const g=createWorld(seed)
  g.schema=1
  g.hour=tuning.dayStart
  for(const s of g.stores){
    Object.assign(s,{profile:null,buildings:Object.fromEntries(keys(buildings).map(k=>[k,0])),
      stock:{...tuning.startStock},
      residents:[],visitor:null,trip:null,story:null,log:[],crop:0,danger:2,brace:0,
      places:Object.fromEntries(keys(places).map(k=>[k,tuning.searchAreas])),
      goals:{admit:false,explore:false,exchange:false,build:false},album:[],active:false,
      layout:[...defaultLayout],wear:0,coop:false,fed:false})
  }
  for(const p of g.people){
    p.task='自主'
    p.trust=0
    p.wallet={wood:3,goods:3,med:2,seed:2,fuel:2,power:2}
    p.need=pick(g,['food','water','goods'])
    p.visited=-1
    p.experience=0
  }
  return g
}
function nextVisitor(g,s){
  const pool=g.people.filter(p=>p.store===s.id && p.alive && !s.residents.includes(p.id))
  const p=pool.sort((a,b)=>a.visited-b.visited)[0]
  s.visitor=p?.id??null
  if(!p)return
  p.visited=++s.visits
  if(p.visited>10)p.need=pick(g,['food','water','goods'])
  const amount=1+s.buildings.shelf
  const items=keys(p.wallet).filter(k=>k!==p.need && p.wallet[k]>=amount)
  p.pay=items.length?pick(g,items):null
}
export function join(g,profile={}){
  const s=g.stores.find(s=>!s.profile)
  ensure(s,'本街区的十家店都已有人经营')
  s.profile=identity(profile)
  s.visits=0
  nextVisitor(g,s)
  log(g,s,'断供后的第 '+(91+g.day)+' 天。捡起柜台下的钥匙，长明便利店重新开门。')
  return s.id
}

function change(s,cost,reward={}){
  for(const [k,n] of Object.entries(cost)) ensure(s.stock[k]>=n,labels[k]+'不足')
  for(const [k,n] of Object.entries(reward)) ensure(s.stock[k]-(cost[k]||0)+n<=capacity(s),labels[k]+'已满，先腾出仓位')
  for(const [k,n] of Object.entries(cost))s.stock[k]-=n
  for(const [k,n] of Object.entries(reward))s.stock[k]+=n
}
function receive(g,s,type){
  const p=who(g,s.visitor)
  ensure(p?.alive && p.store===s.id,'门前暂时无人')
  if(type==='admit'){
    ensure(s.residents.length<2+s.buildings.bed*2,'床位已满，先扩建床铺')
    change(s,{food:1})
    s.residents.push(p.id)
    p.fatigue=0
    p.trust+=2
    remember(g,p,'admit','初到店里，店主让出一个床位，分给我一份口粮。')
    log(g,s,'收留了'+p.name+'。'+p.history[0]+'。')
    s.goals.admit=true
  }else if(type==='exchange'){
    const amount=1+s.buildings.shelf
    ensure(p.pay && p.wallet[p.pay]>=amount,'对方拿不出足够的物资')
    change(s,{[p.need]:1},{[p.pay]:amount})
    p.wallet[p.pay]-=amount
    p.wallet[p.need]=(p.wallet[p.need]||0)+1
    p.trust++
    const text='用一份'+labels[p.need]+'换到'+p.name+'的'+labels[p.pay]+'×'+amount+'。'
    remember(g,p,'exchange',text)
    log(g,s,text)
    s.goals.exchange=true
  }else log(g,s,'向'+p.name+'道别，对方继续赶路。')
  nextVisitor(g,s)
}
const finds={
  garage:['司机交接簿','停车棚里的交接记录停在九月第一天，最后一行写着“转送行动不便的乘客”。'],
  depot:['社区印章','物资站保管的印章上还刻着街道旧名。'],
  library:['街巷照片','一张旧城改造时归档的照片，街边便利店的招牌刚装好。'],
  greenhouse:['春播手册','菜农送来一本旧农技手册，记着不同月份的育苗时间。'],
  market:['摊贩留下的菜谱','摊位底下有本油渍斑斑的菜谱，夹着一张早市合影。'],
  school:['借阅卡','图书室有一摞没盖归还章的借阅卡。'],
  clinic:['手写值班表','走廊尽头的值班表上，最后一班停在九月一日。'],
  mall:['影院票根','售票窗的缝隙里夹着一张八月底的电影票。'],
  metro:['线路草图','值班室的墙上贴着一幅手绘疏散线路图。'],
  home:['旧家书','居民楼信报箱下散落着一封寄给整栋楼的感谢信。']
}
function search(g,s){
  const t=s.trip
  const [name,a,b]=destinations[t.place]
  ensure(s.places[t.place]>0 && t.depth<tuning.depth,'这一带已搜遍，请撤回')
  const p=who(g,t.person)
  if(p && t.depth>0)ensure(p.risk+.07*p.trust>=.32 && p.fatigue<4,'同行者想先回店休整')
  s.places[t.place]--
  t.depth++
  const found=pick(g,[a,a,b])
  const count=1+Math.floor(3*rand(g))+(p && p.experience>=3?1:0)
  t.loot[found]=(t.loot[found]||0)+count
  t.text=name+' · '+(s.id+1)+' 区 · 找到'+labels[found]+'×'+count+'。'
  if(t.depth>1 && rand(g)<(g.weather==='大风'?.52:.26)){
    t.text+='楼道有松动的碎砖，绕路时散落了一份物资。'
    t.loot[found]--
    if(p)p.fatigue+=1
  }else if((t.depth===tuning.depth || rand(g)<.28) && !s.album.some(e=>e.place===t.place)){
    const [title,text]=finds[t.place]
    s.album.push({title,text,place:t.place,day:g.day,source:t.place+'-'+s.id,foundBy:p?.id??'owner-'+s.id})
    t.text+=text
    if(p){
      remember(g,p,'find',text)
      Object.assign(p.memories[p.memories.length-1],{place:t.place,source:t.place+'-'+s.id})
      p.trust++
    }
  }
  log(g,s,t.text)
}
function returnHome(g,s){
  const t=s.trip
  const p=who(g,t.person)
  let excess=0
  for(const [k,n] of Object.entries(t.loot)){
    const fit=Math.min(n,capacity(s)-s.stock[k])
    excess+=n-fit
    s.stock[k]+=fit
    t.loot[k]=fit
  }
  const text='从'+destinations[t.place][0]+'带回 '+brief(t.loot)+(excess?'，仓库装不下的 '+excess+' 份留在原地。':'。')
  log(g,s,text)
  if(p){
    p.experience++
    p.fatigue+=1
    remember(g,p,'return',text)
    p.memories[p.memories.length-1].place=t.place
  }
  s.goals.explore=true
  progress(g,s,log)
  s.trip=null
}
function craft(g,s,key){
  ensure(known(recipes,key),'没有这种配方')
  const [title,cost,facility]=recipes[key]
  ensure(!facility||s.buildings[facility],'需要先修建设施')
  const reward={cook:{food:4+s.buildings.kitchen},charge:{power:4},recycle:{wood:1+s.buildings.bench}}[key]||{}
  if(key==='coop')ensure(!s.coop,'已经有鸡舍了')
  if(key==='feed')ensure(s.coop&&!s.fed,s.coop?'今天已喂过':'请先修建鸡舍')
  if(key==='sow')ensure(!s.crop,'菜苗正在生长')
  if(key==='brace')ensure(!s.brace,'沙袋已备好')
  if(key==='aid')ensure(s.residents.length,'店里还没有居民')
  change(s,cost,reward)
  if(key==='coop')s.coop=true
  if(key==='feed')s.fed=true
  if(key==='sow')s.crop=1
  if(key==='brace')s.brace=3
  if(key==='aid')for(const id of s.residents){
    const p=who(g,id)
    p.fatigue=Math.max(0,p.fatigue-3)
    p.mood=Math.min(100,p.mood+10)
    if(p.sick){p.sick=false;remember(g,p,'heal','生病时，大家把药留给了我。');p.trust++}
  }
  log(g,s,title+'，消耗'+brief(cost)+(keys(reward).length?'，获得'+brief(reward):'')+'。')
}

function night(g){
  g.hour=tuning.dayEnd
  for(const store of g.stores)if(store.active){
    if(store.fed){
      const eggs=Math.min(tuning.eggYield,capacity(store)-store.stock.food)
      store.stock.food+=eggs
      store.fed=false
      log(g,store,'捡回鸡蛋，入库食物×'+eggs+'。')
    }
    settle(g,store,log)
    progress(g,store,log)
    store.active=false
  }
  neighborsDay(g)
  advance(g)
  g.hour=tuning.dayStart
  for(const store of g.stores)store.danger=(g.weather==='大风'?4:1)+Math.floor(rand(g)*3)
}
export function act(g,id,a){
  const s=g.stores[id]
  ensure(s?.profile && a && typeof a.type==='string','无效操作')
  if(s.trip)ensure(['deeper','return'].includes(a.type),'请先完成探索')
  const p=who(g,a.person)
  let hours=tuning.hoursPerAction
  switch(a.type){
    case 'profile':{
      const {nickname,hair,skin,outfit}=identity({...s.profile,...a.profile})
      Object.assign(s.profile,{nickname,hair,skin,outfit})
      return
    }
    case 'admit':case 'exchange':case 'pass':receive(g,s,a.type);break
    case 'explore':
      ensure(known(destinations,a.place)&&s.places[a.place]>0,'该区域没有可搜集物资')
      if(a.person!=null)ensure(p && s.residents.includes(p.id) && !p.sick && p.fatigue<4,'这位居民暂时无法出发')
      change(s,{water:1})
      s.trip={place:a.place,person:p?.id??null,depth:0,loot:{}}
      search(g,s)
      break
    case 'deeper':ensure(s.trip,'尚未出发');search(g,s);break
    case 'return':ensure(s.trip,'尚未出发');returnHome(g,s);break
    case 'layout':{
      const {i,j}=a
      ensure([0,1,2].includes(i)&&[0,1,2].includes(j)&&i!==j,'请选择两个不同的位置')
      const layout=[...layoutOf(s)]
      ;[layout[i],layout[j]]=[layout[j],layout[i]]
      s.layout=layout
      log(g,s,'调整了'+buildings[layout[i]][0]+'和'+buildings[layout[j]][0]+'的位置。')
      break
    }
    case 'build':{
      const k=a.building
      ensure(known(buildings,k) && s.buildings[k]<2,'不可再升级')
      const [label,cost]=buildings[k],n=cost*(s.buildings[k]+1)
      change(s,{wood:n})
      s.buildings[k]++
      s.goals.build=true
      log(g,s,'用'+n+'份建材'+(s.buildings[k]===1?'修好':'升级了')+label+'。')
      break
    }
    case 'craft':craft(g,s,a.recipe);break
    case 'talk':case 'task':
      ensure(p && s.residents.includes(p.id),'未找到该居民')
      if(a.type==='talk')talk(g,s,p,log)
      else{
        ensure(tasks.includes(a.task),'没有这项工作')
        p.task=a.task
        log(g,s,p.name+'收到安排：'+p.task+'。')
        hours=0
      }
      break
    case 'choose':choose(g,s,a.index,log);break
    case 'rest':s.active=true;night(g);return
    default:
      social(g,s,a,log)
      if(a.type==='mission'||a.type==='donate'){
        for(const store of g.stores)if(store.profile)progress(g,store,log)
      }
      return
  }
  if(!s.trip)progress(g,s,log)
  s.active=true
  g.hour+=hours
  if(g.hour>=tuning.dayEnd)night(g)
}
export function view(g,id){
  const s=g.stores[id]
  ensure(s?.profile,'找不到这家店')
  const v=who(g,s.visitor)
  const residents=s.residents.map(pid=>{
    const p=who(g,pid)
    const {id,name,job,trait,task,mood,fatigue,trust,skill,wish,sick,experience,age}=p
    return {id,name,job,look:p.look,trait,task,mood,fatigue,trust,skill,wish,sick:!!sick,experience,age,
      bio:[p.look,p.history[0],...(trust>=3?[p.history[1],'家乡 · '+p.home+' / '+p.childhood,'爱好 · '+p.interest]:[]),
        ...(trust>=4?['教育 · '+p.education,'看重 · '+p.value]:[]),
        ...s.residents.filter(other=>p.relations[other]!=null).map(other=>bond(p,who(g,other))+' · 对'+who(g,other).name+'的信任 '+p.relations[other])],
      away:s.trip?.person===id,memories:p.memories.slice(-12).map(m=>m.text)}
  })
  return JSON.parse(JSON.stringify({
    id,day:g.day,date:date(g.day),hour:g.hour,weather:g.weather,stock:s.stock,profile:s.profile,
    buildings:s.buildings,residents,crop:s.crop,trip:s.trip,story:s.story,places:s.places,goals:s.goals,
    visitor:v && {id:v.id,age:v.age,name:v.name,job:v.job,trait:v.trait,look:v.look,need:v.need,
      pay:v.pay && v.wallet[v.pay]>=1+s.buildings.shelf?v.pay:null,amount:1+s.buildings.shelf},
    log:s.log.slice(-100),album:s.album,social:neighborhood(g,s),guard:guard(g,s),danger:s.danger,
    milestones:milestones(g,s),lit:streetLit(g),brace:s.brace,layout:layoutOf(s),coop:!!s.coop,fed:!!s.fed
  }))
}
export function validate(g){
  check(g)
  ensure(g.schema===1 && g.stores.length===10 && g.people.length===100 && Number.isInteger(g.hour)&&g.hour>=tuning.dayStart&&g.hour<tuning.dayEnd,'世界版本或时钟错误')
  const located=new Set()
  for(const s of g.stores){
    if(s.profile)identity(s.profile)
    ensure(keys(s.stock).length===resources.length,'未知库存')
    ensure(Number.isInteger(s.wear)&&s.wear>=0,'磨损记录异常')
    ensure(s.log.every(e=>Number.isInteger(e.day)&&e.day>=0&&e.day<=g.day&&Number.isInteger(e.hour)&&e.hour>=tuning.dayStart&&e.hour<=tuning.dayEnd&&typeof e.text==='string'),'店志时间错误')
    ensure(Array.isArray(s.layout)&&[3,10].includes(s.layout.length)&&defaultLayout.every(k=>s.layout.includes(k)),'设施布局非法')
    ensure([s.coop,s.fed].every(v=>v===undefined||typeof v==='boolean') && (!s.fed||s.coop),'养殖状态异常')
    for(const k of keys(buildings))ensure([0,1,2].includes(s.buildings[k]),'设施等级错误')
    for(const k of resources)ensure(s.stock[k]>=0&&s.stock[k]<=capacity(s),'库存越界')
    for(const k of keys(places))ensure(Number.isInteger(s.places[k])&&s.places[k]>=0&&s.places[k]<=tuning.searchAreas,'探索余量错误')
    for(const [k,n] of Object.entries(s.places))ensure(known(destinations,k)&&Number.isSafeInteger(n)&&n>=0&&n<=(known(outposts,k)?tuning.extraAreas:tuning.searchAreas),'区域记录异常')
    ensure(new Set(s.album.map(item=>item.place)).size===s.album.length,'重复拾遗')
    for(const item of s.album){
      ensure(known(destinations,item.place)&&s.places[item.place]!==undefined&&item.day>=0&&item.day<=g.day,'拾遗时序或地点异常')
      if(item.source)ensure(item.source===item.place+'-'+s.id && (item.foundBy==='owner-'+s.id || who(g,item.foundBy)),'拾遗来源异常')
    }
    ensure(s.residents.length<=2+2*s.buildings.bed,'床位不足')
    for(const pid of [...s.residents,...(s.visitor===null?[]:[s.visitor])]){
      const p=who(g,pid)
      ensure(p?.alive && p.store===s.id && !located.has(pid),'人物位置或存活状态冲突')
      located.add(pid)
    }
    for(const plan of [s.trip,s.story])if(plan?.person)ensure(s.residents.includes(plan.person),'参与者已离开')
    if(s.trip){
      ensure(known(destinations,s.trip.place)&&Number.isInteger(s.trip.depth)&&s.trip.depth>=1&&s.trip.depth<=tuning.depth,'探索位置错误')
      for(const [k,n] of Object.entries(s.trip.loot))ensure(known(labels,k)&&Number.isSafeInteger(n)&&n>=0,'携带物资异常')
    }
  }
  for(const p of g.people){
    ensure(tasks.includes(p.task)&&Number.isFinite(p.risk)&&Number.isSafeInteger(p.fatigue)&&p.fatigue>=0&&p.mood>=0&&p.mood<=100,'人物状态异常')
    for(const n of Object.values(p.wallet))ensure(Number.isSafeInteger(n)&&n>=0,'访客物资错误')
    if(p.partner)ensure(p.partner!==p.id && who(g,p.partner)?.partner===p.id && !p.family.includes(p.partner) && p.age>=18,'伴侣关系错误')
  }
  checkSocial(g)
  checkBoard(g)
  return true
}
