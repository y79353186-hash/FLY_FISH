import {drawScene} from './scene.js'
import {avatar} from './avatar.js'
import {icon} from './icons.js'
import {session} from './session.js'
import {labels,choices,buildings,tasks,destinations as places,recipes,brief,capacity,recipeResult} from './rules.js'

const $=q=>document.querySelector(q)
const entries=Object.entries
const dialog=$('dialog'),toast=$('#toast'),canvas=$('canvas')
let api
try{
  api=session()
  // 先确认本机能持久化，再允许创建匿名存档。
  localStorage.setItem('changming-probe','1')
  localStorage.removeItem('changming-probe')
}catch{
  $('#desk').textContent='本机存储不可用或凭证损坏。请保留原有数据，使用允许站点存储的浏览器重试。'
  throw Error('无法访问角色存档')
}
const initial=()=>({nickname:'小满',...Object.fromEntries(entries(choices).map(([k,v])=>[k,v[0]]))})
let draft=initial(),state,screen='',busy=false,error=false,timer
let reduced=localStorage.motion==='off'||matchMedia('(prefers-reduced-motion:reduce)').matches
let sound=localStorage.sound!=='off',audio
const fields={gender:'角色性别',age:'角色年龄段',hair:'发型',skin:'肤色',outfit:'外套',background:'背景',interest:'特点'}
const random=xs=>xs[Math.floor(Math.random()*xs.length)]
const pad=n=>String(n).padStart(2,'0')
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
function chime(){
  if(!sound||!window.AudioContext)return
  audio??=new AudioContext()
  for(const [delay,hz] of [[0,740],[.09,554]]){
    const wave=audio.createOscillator(),gain=audio.createGain(),at=audio.currentTime+delay
    wave.frequency.value=hz
    gain.gain.setValueAtTime(.035,at)
    gain.gain.exponentialRampToValueAtTime(.0001,at+.33)
    wave.connect(gain).connect(audio.destination)
    wave.start(at);wave.stop(at+.35)
  }
}
function say(text){
  clearTimeout(timer)
  ;(dialog.open?dialog:document.body).append(toast)
  toast.textContent=text
  timer=setTimeout(()=>toast.textContent='',2900)
}
function paint(time=0){
  const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(devicePixelRatio,2)
  if(!w||!h)return
  if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
    canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)
  }
  const c=canvas.getContext('2d')
  c.setTransform(dpr,0,0,dpr,0,0)
  drawScene(c,w,h,state||{profile:draft,hour:17,weather:'晴',stock:{power:1}},reduced?0:time)
}
new ResizeObserver(()=>paint()).observe(canvas)
let last=0
function frame(time){
  if(time-last>65&&!reduced&&!document.hidden&&!dialog.open){paint(time);last=time}
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
const btn=(action,label,cls='',disabled=false)=>'<button data-do="'+action+'" class="'+cls+'" '+(disabled?'disabled':'')+'>'+label+'</button>'
const closeButton='<button class="plain icon" data-do="close" aria-label="关闭">'+icon('close')+'</button>'
const sel=(id,opts,current)=>'<select id="'+id+'">'+entries(opts).map(([key,label])=>'<option value="'+key+'" '+(key===current?'selected':'')+'>'+label+'</option>').join('')+'</select>'
const select=(id,list,current)=>sel(id,Object.fromEntries(list.map(k=>[k,k])),current)
const tag=t=>'<span class="role">'+t+'</span>'
const tip=t=>'<p class="hint">'+t+'</p>'
function draw(){
  $('#phone').classList.toggle('start',!state)
  if(!state){
    $('header').innerHTML='<div class="brand"><span class="mark">'+icon('shop')+'</span><div><h1 class="title">末日不打烊</h1><small>从生存，到生活，再到文明</small></div></div>'
    $('#overlay').innerHTML='<div class="intro"><b>2030.12.01　·　长明街</b>断供后的第 91 天，街角的便利店亮起了灯。</div>'
    $('#desk').innerHTML='<div class="col"><div class="spread"><div class="row">'+avatar(draft)+'<div><span class="eyebrow">便利店主</span><h2>'+esc(draft.nickname)+'</h2></div></div>'+btn('random',icon('random')+'随机','plain')+'</div>'+
      '<div class="spread"><div class="row">'+tag(draft.background)+tag(draft.interest)+'</div>'+btn('edit','设定角色 '+icon('arrow'),'plain')+'</div>'+
      '<div class="buttons">'+btn('skip','跳过设定')+btn('join','开门营业 '+icon('arrow'),'amber')+'</div></div>'
    $('nav').innerHTML=''
  }else{
    const s=state,v=s.visitor
    $('header').innerHTML='<div class="spread"><div><div class="date">'+s.date.replaceAll('-','.')+'</div><small>长明街 · 第 '+(s.id+1)+' 店</small></div>'+
      '<div class="row"><div class="clock">'+icon(s.hour>=18?'moon':'sun')+s.weather+'　'+pad(s.hour)+':00</div><button aria-label="设置" data-do="settings" class="plain icon">'+icon('gear')+'</button></div></div>'+
      '<div class="row stats">'+['food','water','wood','power'].map(k=>btn('stock',icon(k)+'<small>'+labels[k]+'</small>'+s.stock[k])).join('')+'</div>'
    const progress=Object.values(s.goals).filter(Boolean).length
    $('#overlay').innerHTML=btn('log',icon('journal')+(progress===4?'店铺手记':'开店 '+progress+'/4'),'pin')+
      btn('night',icon('shield')+'防护 '+s.guard+'/'+s.danger,'pin right')
    let card
    if(s.trip)card=trip()
    else if(s.story)card=story()
    else if(v)card='<div class="spread"><div class="row">'+avatar(v)+'<div><span class="eyebrow">门前来客 · '+v.trait+'</span><h2>'+v.name+' '+tag(v.job)+'</h2></div></div>'+btn('pass','道别','plain')+'</div>'+
      '<p>'+(v.pay?'“能用 '+v.amount+' 份'+labels[v.pay]+'，换你 1 份'+labels[v.need]+'吗？”':'“今天没带够物资，能在店里歇脚吗？”')+'</p>'+
      '<div class="buttons">'+btn('admit','收留 · 食物 −1',s.goals.admit?'':'primary',s.residents.length>=2+s.buildings.bed*2)+btn('exchange','交换物资',s.goals.admit?'primary':'',!v.pay)+'</div>'
    else card='<h2>门外暂时安静</h2>'
    $('#desk').innerHTML='<div class="col">'+card+btn('log',icon('journal')+esc(s.log.at(-1).text),'note')+'</div>'
    $('nav').innerHTML=[['people','people','居民'],['map','map','探索'],['build','build','建设'],['stock','goods','仓储'],['social','social','街区'],['night','moon','过夜']].map(([id,i,n])=>btn(id,icon(i)+n)).join('')
  }
  paint()
}
function trip(){
  const t=state.trip
  return '<h2>'+places[t.place][0]+' · 第 '+t.depth+' 处</h2><p>'+t.text+'</p>'+tip('携带　'+brief(t.loot))+
    '<div class="buttons">'+btn('deeper','继续深入','',t.depth===3||!state.places[t.place])+btn('return','带回店里','primary')+'</div>'
}
function story(){
  const t=state.story
  return '<h2>'+t.title+'</h2><p>'+t.text+'</p><div class="buttons">'+t.options.map((o,i)=>btn('choose:'+i,o,i?'':'primary')).join('')+'</div>'
}
function sheet(title,body){
  const previous=screen
  screen=title
  $('#sheet').innerHTML='<div class="spread sheetHead"><h2 id="sheetTitle">'+title+'</h2>'+closeButton+'</div><div class="col">'+body+'</div>'
  if(!dialog.open)dialog.showModal()
  if(previous!==title)dialog.scrollTop=0
}
function close(){
  screen=''
  dialog.close()
  toast.textContent=''
  paint()
}
dialog.addEventListener('cancel',e=>{e.preventDefault();if(!error||state)close()})
dialog.addEventListener('click',e=>{if((!error||state)&&e.target===dialog && e.clientY<dialog.getBoundingClientRect().top)close()})
function edit(){
  const list=state?['hair','skin','outfit']:Object.keys(fields)
  sheet('角色设定','<div class="row"><div id="preview">'+avatar(draft)+'</div><label class="field">昵称<input id="nickname" maxlength="10" value="'+esc(draft.nickname)+'" autocomplete="off"></label>'+
    btn('random',icon('random')+'随机','plain')+'</div>'+tip('仅作角色设定，无需真实资料。所有选择均可体验完整玩法。')+
    '<div class="grid">'+list.map(k=>'<label class="field">'+fields[k]+select(k,choices[k],draft[k])+'</label>').join('')+'</div>'+
    btn('save',state?'保存资料':'确定角色','primary wide'))
}
function journal(){
  const names={admit:'收留',exchange:'交换',explore:'探索',build:'修建'}
  sheet('店铺手记', '<div class="spread">'+entries(state.goals).map(([k,v])=>tag((v?'✓ ':'○ ')+names[k])).join('')+'</div>'+
    '<details><summary>成长足迹 · '+state.milestones.filter(m=>m.done).length+'/5</summary>'+state.milestones.map(m=>'<b>'+(m.done?'✓ ':'○ ')+m.title+'</b>'+tip(m.goal)).join('')+'</details>'+
    tip('每次行动推进约两小时。22 点自动过夜。退出后可从上次行动继续。')+
    state.album.map(e=>'<div class="box"><b>'+e.title+' · '+places[e.place][0]+'</b>'+e.text+'</div>').join('')+
    '<div class="entries">'+[...state.log].reverse().map(e=>'<p><small>第 '+(e.day+1)+' 天　'+pad(e.hour)+':00</small><br>'+esc(e.text)+'</p>').join('')+'</div>')
}
function people(){
  const s=state
  sheet('居民 · '+s.residents.length+' / '+(2+s.buildings.bed*2)+' 床位',s.residents.map(p=>'<div class="box"><div class="row">'+avatar(p)+'<div><b>'+p.name+' · '+p.job+'</b>'+tip(p.trait+' / '+p.age+' 岁 / '+p.skill+' / '+(p.sick?'生病':'健康'))+'</div></div>'+
    tip('信任 '+p.trust+'　心情 '+p.mood+'　疲劳 '+p.fatigue+'　经验 '+p.experience)+
    '<p>心愿 · '+p.wish+'</p><div class="buttons">'+select('task'+p.id,tasks,p.task)+btn('task:'+p.id,'安排')+btn('talk:'+p.id,'谈心','primary')+'</div>'+
    '<details><summary>个人档案与记忆</summary>'+p.bio.map(t=>tip(esc(t))).join('')+'<hr>'+[...p.memories].reverse().map(t=>tip(esc(t))).join('')+'</details></div>').join('')+
    tip('居民会根据经历和身体情况自主决定是否工作。门前收留来客后，可以在这里分工和谈心。'))
}
function explore(){
  sheet('附近街巷','<label class="field">出发人员'+sel('scout',{'':'自己去',...Object.fromEntries(state.residents.map(p=>[p.id,p.name+' · 疲劳 '+p.fatigue]))})+'</label>'+
    tip('出发消耗 1 份饮水。每次最多搜查三处。新区域可通过地铁、拾遗、收获和街区救援发现。')+
    '<div class="grid">'+entries(places).filter(([k])=>k in state.places).map(([k,[name,a,b]])=>btn('explore:'+k,icon(a)+name+'<small>'+labels[a]+'、'+labels[b]+' · 余 '+state.places[k]+'</small>','map',!state.places[k])).join('')+'</div>')
}
function build(){
  sheet('修建与升级',btn('layout','调整设施位置','wide')+tip('现有建材 '+state.stock.wood+'　·　每次施工耗时两小时')+entries(buildings).map(([k,[name,cost,effect]])=>{
    const n=state.buildings[k],wood=(n+1)*cost
    return '<div class="box spread"><div><b>'+name+' · '+n+' 级</b>'+tip(effect)+'</div>'+btn('build:'+k,n===2?'已满级':(n?'升级':'修建')+' · '+wood+' 建材',n===2?'':'primary',n===2||state.stock.wood<wood)+'</div>'
  }).join(''))
}
function layout(){
  const names=['店内中央','后墙','门外右侧']
  sheet('调整设施位置',state.layout.map((k,i)=>'<div class="box"><h3>'+names[i]+' · '+buildings[k][0]+'</h3><div class="buttons">'+names.map((n,j)=>i===j?'':btn('move:'+i+':'+j,'与'+n+'对调')).join('')+'</div></div>').join('')+tip('调整预留位置也耗时两小时。未修设施会在修好后出现。'))
}
function stock(){
  const s=state
  sheet('仓储与生产',tip('每类上限 '+capacity(s)+'　·　'+(s.crop?'菜苗生长中 '+s.crop+'/4':'菜园未播种'))+
    '<div class="grid">'+entries(labels).map(([k,n])=>'<div class="row">'+icon(k)+n+' <b>'+s.stock[k]+'</b></div>').join('')+'</div>'+
    entries(recipes).map(([k,[n,cost,f]])=>'<div class="box spread"><div><b>'+n+'</b>'+tip(brief(cost))+tip(recipeResult(s,k))+'</div>'+
      btn('craft:'+k,f&&!s.buildings[f]?'需要'+buildings[f][0]:'开始','primary',!!f&&!s.buildings[f])+'</div>').join(''))
}
function night(){
  sheet('今晚的值守','<div class="box"><h3>'+icon('shield')+'　防护 '+state.guard+' / 风险 '+state.danger+'</h3>'+
    (state.guard>=state.danger?'现有防护足够应对今晚。':'防护不足，货物可能受损。可安排居民值守或修建卷闸门。')+'</div>'+
    btn('craft:brace',state.brace?'已布置沙袋':'布置沙袋 · 日用品 −1，防护 +3','',!!state.brace)+
    tip('每位居民和店主各消耗一份食物与饮水。夜间自动结算生产、防守与居民行动。')+
    btn('rest',icon('moon')+'结束今天','primary'))
}
function social(){
  const s=state.social,p=s.project,o=s.offer,m=s.mission
  const kin={clue:'有寻亲线索',received:'邻店邀请亲人搬去团聚',sent:'已发出邀请',reunited:'已团聚'}
  sheet('长明街 · 邻里',
    '<div class="box"><div class="spread"><h3>'+m.title+'</h3>'+tag('接力 '+m.step+'/3')+'</div>'+tip(m.text)+
    m.options.map(o=>btn('mission:'+o.id,o.label+' · '+o.cost,'primary')).join('')+'</div>'+
    '<div class="box spread"><div><b>街角路灯 '+p.progress+'/'+p.goal+'</b>'+tip('修好后全街防护 +1')+'</div>'+btn('donate',p.done?'已点亮':'捐 1 建材','amber',p.done)+'</div>'+
    (api.standalone?tip('单机存档可独立完成接力和街灯。联机版支持互访、寻亲与交易。'):
    '<div class="box"><h3>我的交换单</h3>'+(o?'<p>出 '+labels[o.give]+'，换 '+labels[o.want]+'</p>'+btn('cancel','撤单'):
      '<div class="row">出'+sel('give',labels,'goods')+'换'+sel('want',labels,'wood')+'</div>'+btn('offer','挂单 · 一换一','primary'))+'</div>'+
    '<div class="spread"><h3>邻店 · '+s.neighbors.length+'</h3>'+btn('refresh','刷新街区','plain')+'</div>'+
    (s.neighbors.length?'<div class="row">赠送'+sel('gift',labels,'water')+tip('今日还可送 '+s.giftsLeft+' 份')+'</div>':tip('还没有邻店开门。你可以独自修好街灯，也可以等街坊加入。'))+
    s.neighbors.map(n=>'<div class="box"><div class="spread"><h3>第 '+(n.id+1)+' 店 · '+n.residents+' 位居民</h3>'+btn('visit:'+n.id,'参观','plain')+'</div>'+
      (n.offer?btn('trade:'+n.id+':'+n.offer.id,'用 '+labels[n.offer.want]+' 换 '+labels[n.offer.give],'primary'):'')+
      (n.kin?'<b>'+kin[n.kin]+'</b>':'')+
      (n.kin==='clue'?btn('kin:'+n.id,'邀请亲人迁入本店','primary'):'')+
      (n.kin==='received'?btn('kin:'+n.id+':'+n.request,'同意迁出，送居民去团聚','primary'):'')+
      (['received','sent'].includes(n.kin)?btn('decline:'+n.id,'取消邀请'):'')+
      '<div class="buttons">'+btn('gift:'+n.id,'赠送')+btn('block:'+n.id,'屏蔽','plain')+btn('report:'+n.id,'举报','plain')+'</div></div>').join('')+
    s.blocked.map(id=>btn('unblock:'+id,'取消屏蔽第 '+(id+1)+' 店')).join('')))
}
function visit(id){
  const n=state.social.neighbors.find(t=>t.id===id)
  sheet('第 '+(id+1)+' 店 · 参观','<canvas id="visit" width="702" height="666" style="position:static;height:auto;border-radius:12px"></canvas>'+
    tip('按公开设施绘制，人物与存量未公开。')+btn('social','返回街区'))
  const ctx=$('#visit').getContext('2d')
  ctx.scale(1.8,1.8)
  drawScene(ctx,390,370,{buildings:n.buildings,layout:n.layout,coop:n.coop,weather:state.weather,hour:state.hour},0)
}
function settings(){
  sheet('设置与存档','<div class="row">'+avatar(state.profile)+'<b>'+esc(state.profile.nickname)+'</b>'+btn('edit','修改资料','plain')+'</div>'+
    btn('sound','提示音 · '+(sound?'开':'关'))+btn('motion','减弱动效 · '+(reduced?'开':'关'))+
    tip(api.standalone?'本机单机存档，不连接其他玩家。移动文件或清除浏览器数据可能丢失进度。':'每次操作由街区服务器自动保存。本机浏览器保留匿名凭证，清除站点数据会失去访问权。')+btn('reload',api.standalone?'读取本机存档':'同步最新存档','primary'))
}
function retry(){
  sheet('街区连接中断',tip('请检查网络。未确认的行动会使用原编号重试，避免重复扣发。')+btn('retry','重新连接','primary'))
}
async function sync(command,after){
  if(busy)return
  busy=true
  const prev=state?.day
  try{
    state=await api.send(command)
    error=false
  }catch(e){
    busy=false
    if(e.status===409){
      close()
      await sync()
      say('街区已更新，请重新选择。')
    }else if(!state&&api.active&&e.status&&!api.pending){
      error=true
      sheet('存档无法读取',tip('已保留原有数据。'+esc(e.message))+btn('retry','再次读取','primary'))
    }else if(!e.status||api.pending){
      error=true;retry()
    }else say(e.message)
    return
  }
  busy=false
  close()
  draw()
  if(after&&!state.trip)after()
  if(command && prev!==undefined){
    if(state.day>prev)say('新的一天 · '+state.weather+'。'+state.log.at(-1).text)
    else if(command.type==='profile')say('资料已更新')
    else if(!state.trip&&!state.story)say(state.log.at(-1).text)
  }
}
const menus={layout,people,map:explore,build,stock,night,log:journal,social,settings}
document.addEventListener('input',e=>{
  const k=e.target.id
  if(screen==='角色设定' && (k==='nickname'||Object.hasOwn(choices,k))){
    draft[k]=e.target.value
    $('#preview').innerHTML=avatar(draft)
  }
})
document.addEventListener('click',e=>{
  const node=e.target.closest('[data-do]')
  if(!node||busy)return
  const [type,arg,extra]=node.dataset.do.split(':')
  if(type==='close')return error&&!state?undefined:close()
  if(type==='retry')return sync()
  if(error)return retry()
  chime()
  if(state?.trip&&!['log','deeper','return','settings','motion','sound','reload'].includes(type)){
    return say('请先带回探索物资。')
  }
  if(arg===undefined&&menus[type])return menus[type]()
  switch(type){
    case 'random':
      draft.nickname=random(['方圆','阿松','木槿','初阳','小满','青禾','南星'])
      for(const [k,values] of entries(choices))if(!state||['hair','skin','outfit'].includes(k))draft[k]=random(values)
      return dialog.open?edit():draw()
    case 'edit':if(state)draft={...state.profile};return edit()
    case 'save':
      draft.nickname=draft.nickname.trim()||'小满'
      if(!/^[一-龥a-zA-Z0-9]{1,10}$/.test(draft.nickname))return say('昵称限 1 到 10 个汉字、字母或数字')
      if(state)return sync({type:'profile',profile:draft})
      close();return draw()
    case 'skip':return sync({})
    case 'join':return sync(draft)
    case 'reload':return sync()
    case 'refresh':return sync(null,social)
    case 'motion':reduced=!reduced;localStorage.motion=reduced?'off':'on';return settings()
    case 'sound':sound=!sound;localStorage.sound=sound?'on':'off';return settings()
    case 'visit':return visit(+arg)
    case 'task':return sync({type,person:arg,task:$('#task'+arg).value})
    case 'talk':return sync({type,person:arg})
    case 'choose':return sync({type,index:+arg})
    case 'explore':return sync({type,place:arg,person:$('#scout').value||null})
    case 'move':return sync({type:'layout',i:+arg,j:+extra})
    case 'build':return sync({type,building:arg})
    case 'craft':return sync({type,recipe:arg})
    case 'mission':return sync({type,step:state.social.mission.step,choice:arg},social)
    case 'offer':return sync({type,give:$('#give').value,want:$('#want').value},social)
    case 'gift':return sync({type,to:+arg,item:$('#gift').value},social)
    case 'trade':return sync({type,to:+arg,id:+extra},social)
    case 'kin':return sync({type,to:+arg,...(extra?{accept:+extra}:{})},social)
    case 'decline':case 'block':case 'unblock':case 'report':return sync({type,to:+arg},social)
    case 'donate':case 'cancel':return sync({type},social)
    default:return sync({type})
  }
})
window.addEventListener('online',()=>{if(error)sync()})
if(api.active)sync()
else draw()
