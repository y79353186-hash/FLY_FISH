// 街坊没有入住也有自己的生计。每日为每人选择一项活动；决定性经历进入长期记忆。
// 服务站与店外用工属于外部经济，工资进入个人随身物资，不能直接写入玩家仓库。
const jobs={
  检修:['power','帮维修站清点蓄电池'],烹饪:['food','替食堂做了一笼包子'],
  护理:['goods','给卫生站清洗床单'],种植:['seed','帮育苗棚分装菜种'],
  统筹:['water','在水站核对领水票'],木作:['wood','修理旧推车'],
  教学:['goods','在临时教室帮人补课'],驾驶:['fuel','给转运车指路'],
  整理:['goods','帮档案室整理街道门牌'],缝补:['goods','给值夜人补棉衣']
}
function keep(g,p,type,text,other){
  p.memories.push({day:g.day,type,text,actors:other?[p.id,other.id]:[p.id]})
}
export function neighborsDay(g){
  for(const p of g.people){
    if(!p.alive)continue
    const s=g.stores[p.store]
    if(s.residents.includes(p.id)||s.visitor===p.id)continue
    const [item,job]=jobs[p.skill]
    const num=Number(p.id.slice(1))
    if(p.sick||p.fatigue>=4||g.weather==='大风'&&p.risk<.45){
      p.routine='休整'
      p.fatigue=Math.max(0,p.fatigue-2)
      if(p.fatigue===0)p.sick=false
      p.mood=Math.min(100,p.mood+2)
      continue
    }
    if(p.family.length&&p.wish==='与失散的家人取得联系'&&(g.day+num)%9===0){
      p.routine='在安置点核对寻亲登记'
      if(!p.memories.some(m=>m.type==='register'))keep(g,p,'register','给安置点留下了寻亲登记，先等本人核对。')
    }else if((g.day+num)%4===0&&p.trait==='热心'){
      p.routine='在街口为过路人指路'
      p.mood=Math.min(100,p.mood+1)
    }else{
      p.routine=job
      // 日常口粮由外部用工折抵，此处只记每周有结余时的实物报酬。
      if((g.day+num)%7===0&&(p.wallet[item]||0)<6){
        p.wallet[item]=(p.wallet[item]||0)+1
        p.earned=(p.earned||0)+1
        if(p.earned===1)keep(g,p,'work',job+'，第一次领到口粮以外的实物报酬。')
      }
    }
    p.fatigue++
  }
}

// 身份与亲属在生成时确定。关系名称根据双方的记忆与信任变化。
export function bond(p,q){
  if(p.family.includes(q.id))return '手足'
  if(p.partner===q.id && q.partner===p.id)return '伴侣'
  const t=p.relations[q.id]??0
  if(t<0)return '有分歧'
  if(t>=4&&(q.relations[p.id]??0)>=4)return '好友'
  return t>0?'搭档':'邻居'
}
export function connections(g,group,log,s){
  for(const p of group){
    if(!s.residents.includes(p.id)||p.partner||p.age<18||p.mood<55||p.sick)continue
    const q=group.find(q=>q!==p&&s.residents.includes(q.id)&&!q.partner&&q.age>=18&&
      !q.sick&&q.mood>=55&&bond(p,q)==='好友'&&q.interest===p.interest)
    if(!q)continue
    // 两人都愿意才确立关系。店主不能指定配对，亲属、未成年人与单方面好感不参与。
    const willing=(a,b)=>a.relations[b.id]>=6 && a.memories.filter(m=>m.actors.includes(b.id)).length>=6 &&
      a.memories.some(m=>m.type==='admit'&&g.day-m.day>=30)
    if(!willing(p,q)||!willing(q,p))continue
    const text=p.name+'和'+q.name+'原本约着一起'+p.interest+'，在一次次轮班后，两人决定结伴生活。'
    p.partner=q.id
    q.partner=p.id
    keep(g,p,'couple',text,q)
    keep(g,q,'couple',text,p)
    log(g,s,text)
  }
}
