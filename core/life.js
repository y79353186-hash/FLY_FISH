import {rand,date} from './world.js'
import {capacity,labels} from './rules.js'
import {events,canClaim,read,readable,notices,rememberStory} from './board.js'
import {streetLit} from './social.js'

const residents=(g,s)=>s.residents.map(id=>g.people.find(p=>p.id===id)).filter(p=>p.id!==s.trip?.person)
const clamp=n=>Math.max(0,Math.min(n,100))
export function remember(g,p,type,text,other){
  p.memories.push({day:g.day,type,text,actors:other?[p.id,other.id]:[p.id]})
}
function add(s,k,n){
  const gain=Math.min(n,capacity(s)-s.stock[k])
  s.stock[k]+=gain
  return gain
}
function ready(p){return p.alive && p.fatigue<4 && !p.sick && p.mood>=18}
function watch(p){return p.task==='值守' && ready(p)}
export function guard(g,s){
  return s.buildings.gate*2 + s.brace + residents(g,s).filter(watch).length*2 + Number(streetLit(g))
}
const arcs=[
  ['letter','捎一封平安信','“我在{home}长大，明天有车往那边走。我想给老街坊捎封信，车队还缺点水。”','分两份水给车队','留水，抄下车队的班次','water',2],
  ['radio','杂音里的报时','“短波里像是有人在报供水时间。再听一晚，还是明早自己去问？”','留一格电复听','天亮后去水站核实','power',1],
  ['school','灯下的小黑板','“我以前在{home}也上过夜校。能把闲着的板子钉成黑板吗？我想教大家一点{skill}。”','拿出两份建材','先在包装纸背面试讲','wood',2],
  ['garden','窗台边的芽','“这些日子我常去看菜苗。要不要留点种子，和街坊换些新菜种？”','留种和街坊交换','专心照看现在的菜苗','seed',1],
  ['supplies','被雨打湿的纸箱','“上次出门回来，我发现箱底有点软。下回咱们怎么装东西？”','拿日用品做防雨套','改成分批背回来','goods',1]
]
export function talk(g,s,p,log){
  if(s.story)throw Error('先处理眼前的心事')
  const arc=arcs.find(([key])=>!s.heard?.includes(key) &&
    (key!=='garden'||s.crop) && (key!=='supplies'||p.memories.some(m=>m.type==='return')) &&
    (key!=='school'||p.trust>=3))
  if(!arc){
    const text=[...p.history,'我小时候住在'+p.home+'的'+p.childhood,'我闲下来喜欢'+p.interest,'我的心愿是'+p.wish]
      .find(x=>!p.memories.some(m=>m.text===x))
    if(!text)throw Error('聊了很多，给彼此一点时间吧')
    remember(g,p,'chat',text)
    log(g,s,p.name+'：“'+text+'。”')
    return
  }
  const [key,title,line,yes,no]=arc
  s.story={person:p.id,key,title,text:p.name+'：'+line.replace('{home}',p.home).replace('{skill}',p.skill),options:[yes,no]}
  log(g,s,s.story.text)
}
export function choose(g,s,index,log){
  if(!s.story || ![0,1].includes(index))throw Error('此选择已失效')
  const p=residents(g,s).find(p=>p.id===s.story.person)
  const {key,options}=s.story
  const [,,,,,k,n]=arcs.find(a=>a[0]===key)
  if(!index){
    if(s.stock[k]<n)throw Error(labels[k]+'不足')
    s.stock[k]-=n
    p.trust++
  }
  ;(s.heard??=[]).push(key)
  const text=p.name+'和店主决定：'+options[index]+'。'
  remember(g,p,'choice-'+key,text)
  log(g,s,text)
  ;(p.plans??=[]).push({key,index,due:g.day+1})
  s.story=null
}
function follow(g,s,p,log){
  for(const plan of p.plans||[]){
    if(plan.due>g.day)continue
    const {key,index}=plan
    const text={
      letter:['车队捎走了那封平安信。回信还得等，司机留下了下次见面的暗号。','照着班次表等到了车队，托司机口头报了平安。'],
      radio:['听清了报时，核对过水站的公告，记下开放时间。','在水站排了队，核实过开放时间，带回饮水×'+(key==='radio'&&index?add(s,'water',3):0)+'。'],
      school:['把第一堂课的笔记留在黑板上，居民们约好轮流讲课。','把试讲的那张纸贴在柜台，背面还看得见旧条码。'],
      garden:['和街坊换回了菜种×'+(key==='garden'&&!index?add(s,'seed',2):0)+'。','把浇水的方法写在值班簿上。'],
      supplies:['缝好了防雨套，背包里多了一个干燥的口袋。','试走了一条短路，画好分批运货的路线。']
    }[key][index]
    if(key==='school'&&!index)for(const other of residents(g,s))other.experience++
    if(key==='supplies')p.experience+=index?1:3
    if(key==='radio'&&!index)s.waterSchedule=true
    p.mood=clamp(p.mood+5)
    remember(g,p,'result-'+key,text)
    log(g,s,p.name+text)
  }
  p.plans=p.plans?.filter(plan=>plan.due>g.day)??[]
}

// 与批量模拟共享事件前置和实际效果，结算采用游戏内疲劳尺度（4 点需休息）。
function autonomous(g,s,p,group,log){
  const candidates=[]
  const board=notices(g)
  const recent=p.memories.slice(-4)
  let total=0
  for(const e of events){
    if(e.story && (s.played?.includes(e.id)||g.day-(s.lastStory??-2)<2))continue
    if(!canClaim(e,board,g.day))continue
    const ref=read(e,board,s.id,g.day,g.stores.length,g.street?.blocks)
    if(e.from&&!ref)continue
    const cause=e.after&&p.memories.find(m=>m.type===e.after && m.actors[0]===p.id &&
      m.day<g.day && m.day>=g.day-12 && board.history[m.notice]?.store===s.id)
    if(e.after&&(!cause||p.resolved?.includes(e.after)))continue
    if(e.id==='solar'&&!s.buildings.solar || e.id==='purify'&&!s.buildings.filter)continue
    const q=e.pair?group.find(q=>q!==p&&ready(q)&&q.task==='自主'):null
    if(e.pair&&!q || !e.when(s,{...p,fatigue:p.fatigue*20},g,q))continue
    if(!Object.entries(e.delta).every(([k,d])=>s.stock[k]+d>=0&&s.stock[k]+d<=capacity(s)))continue
    let weight=e.weight??1
    if(recent.some(m=>m.type===e.id))weight*=.12
    if(e.pair)weight*=Math.max(.2,1+(p.relations[q.id]||0)/10)
    if(e.after)weight*=5
    if(e.story)weight*=ref?6:3
    if(e.delta.water>0 && s.stock.water<6 || e.delta.food>0 && s.stock.food<6)weight*=6
    total+=weight
    candidates.push({e,q,total,ref,cause})
  }
  const r=rand(g)*total
  const {e,q,ref,cause}=candidates.find(c=>c.total>r)
  if(e.story){
    ;(s.played??=[]).push(e.id)
    s.lastStory=g.day
  }
  if(e.after)(p.resolved??=[]).push(e.after)
  for(const [k,d] of Object.entries(e.delta))s.stock[k]+=d
  const text=readable(e,p,q,ref)
  if(q){
    p.relations[q.id]=(p.relations[q.id]||0)+(e.trust||0)
    q.relations[p.id]=(q.relations[p.id]||0)+Math.sign(e.trust||0)
    q.memories.push({day:g.day,type:e.id,text,actors:[p.id,q.id]})
  }
  remember(g,p,e.id,text,q)
  if(e.story)rememberStory(g,s,e,p.memories[p.memories.length-1],cause,ref)
  p.mood=clamp(p.mood+(e.mood||0))
  p.fatigue=Math.max(0,p.fatigue+((e.tired??1)<0?-1:1))
  log(g,s,text)
}
function work(g,s,p,group,log){
  follow(g,s,p,log)
  if(!ready(p)||p.task==='休息'){
    p.fatigue=Math.max(0,p.fatigue-3)
    p.mood=clamp(p.mood+6)
    if(p.sick && (s.buildings.clinic||rand(g)<.45))p.sick=false
    log(g,s,p.name+(p.task==='休息'?'按约休息。':'婉拒了工作，留在床铺上休息。'))
    return
  }
  if(p.task==='自主')return autonomous(g,s,p,group,log)
  if(p.task==='搜集'){
    if(g.weather==='大风'&&p.risk<.5&&p.trust<4){
      log(g,s,p.name+'担心风太大，决定留守。')
      return
    }
    const k=s.stock.water<5?'water':s.stock.food<5?'food':rand(g)<.6?'wood':'goods'
    const n=add(s,k,3+(p.experience>=3?1:0)+(k==='wood'&&p.skill==='木作'?1:0))
    log(g,s,p.name+'帮街坊整理仓库，领到'+labels[k]+'×'+n+'。')
  }else if(p.task==='种植'){
    if(!s.crop){log(g,s,p.name+'在等菜园播种。');return}
    s.crop+=p.skill==='种植'?2:1
    log(g,s,p.name+'照看了菜苗。')
  }else log(g,s,p.name+'在门口值守。')
  p.fatigue++
  p.experience++
}
export function settle(g,s,log){
  const group=residents(g,s)
  const b=s.buildings,x=s.stock
  const defense=guard(g,s)
  if(b.solar)add(s,'power',b.solar*(g.weather==='晴'?4:1))
  if(b.filter&&x.power&&x.water<capacity(s)){
    x.power--
    add(s,'water',4*b.filter)
  }
  for(const p of group)work(g,s,p,group,log)
  if(s.crop && ++s.crop>=4){
    const n=add(s,'food',5+3*b.garden)
    s.crop=0
    log(g,s,'菜园收获，食物入库×'+n+'。')
  }
  // 断供时店主可用劳务换基本配给，不依赖联网邻居或充值。
  if(x.water<2||x.food<2){
    const n=s.waterSchedule?4:3
    add(s,'water',n);add(s,'food',3)
    log(g,s,'店主去供水点帮工，换来饮水和口粮。')
  }
  const count=s.residents.length+1
  const hungry=x.food<count||x.water<count
  const food=Math.min(x.food,count),water=Math.min(x.water,count)
  x.food-=food;x.water-=water
  if(x.power)x.power--
  if(x.food>15 && g.day%3===2){x.food--;log(g,s,'检查库存，清理变质食物一份。')}
  for(const p of group){
    p.mood=clamp(p.mood+(hungry?-15:1))
    if(hungry||g.weather==='小雪'&&rand(g)<.08)p.sick=true
    if(p.mood<=5 && s.story?.person!==p.id && !p.plans?.length){
      s.residents=s.residents.filter(id=>id!==p.id)
      p.task='自主'
      remember(g,p,'leave','连续缺粮后，我决定搬离，回到附近街巷。')
      log(g,s,p.name+'因物资紧缺决定搬离。')
    }
  }
  s.brace=0
  let outcome='巡夜平安'
  if(defense<s.danger){
    const k=['goods','wood','food'].find(k=>x[k]>1)
    if(k){x[k]--;outcome='门口货箱倾倒，损失'+labels[k]+'×1'}
    else outcome='及时搬走零散物资，没有损失'
  }
  if(b.gate && ++s.wear>=8){
    s.wear=0;b.gate--;log(g,s,'卷闸门滑轨磨损，防护降低一级。')
  }
  const festival={'2031-01-23':'春节，街坊来贴春联，红纸映亮了玻璃门。','2031-06-24':'端午，街口飘来粽叶的清香。','2031-10-01':'中秋，大家一起在屋顶看月亮。'}[date(g.day)]
  if(festival)log(g,s,festival)
  log(g,s,'夜间结算 · 食物 −'+food+'，饮水 −'+water+'。'+(hungry?'配给不足。':'')+outcome+'。')
}
