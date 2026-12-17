import {tuning} from './config.js'
import {streetLit} from './social.js'
import {destinations} from './rules.js'

// 店主的成长是独立于人物属性的街区里程碑。达成后保留荣誉，即使设施后来磨损。
export function milestones(g,s){
  const b=s.buildings
  const scores=[
    ['开门营业','收留、探索、交换、修建各一次',Object.values(s.goals).every(Boolean)],
    ['生存据点','有床铺、卷闸门和两位居民',b.bed&&b.gate&&s.residents.length>=2],
    ['自给基地','修好菜园、光伏板和净水器并收获一次',b.garden&&b.solar&&b.filter&&s.harvested],
    ['居民街区','安置四人，完成安置点接力和街灯',s.residents.length>=4&&g.street?.mission?.length===3&&streetLit(g)],
    ['街坊社区','十种设施齐备、完成三处拾遗并兑现两次承诺',
      Object.values(b).every(Boolean)&&s.album.length>=3&&(s.kept||0)>=2]
  ]
  return scores.map(([title,goal,done])=>({title,goal,done:!!done||s.marks?.[title]!==undefined}))
}

export function progress(g,s,log){
  const routes=[
    ['garage',s.places.metro<tuning.searchAreas || s.places.mall<=tuning.searchAreas-3,'沿着站外的接驳指示牌找到了公交车场。'],
    ['depot',g.street?.mission?.length===3,'救援通道已通，街道物资站开始值班。'],
    ['library',s.album.length>=2,'把两处拾遗的线索交给街道，换到了档案室地址。'],
    ['greenhouse',s.harvested,'第一茬菜收下后，菜农邀请我们上楼顶参观温室。']
  ]
  for(const [key,open,text] of routes){
    if(!open||s.places[key]!==undefined)continue
    s.places[key]=tuning.extraAreas
    log(g,s,'新去处 · '+destinations[key][0]+'。'+text)
  }
  for(const mark of milestones(g,s)){
    if(!mark.done||s.marks?.[mark.title]!==undefined)continue
    ;(s.marks??={})[mark.title]=g.day
    log(g,s,'店铺里程碑 · '+mark.title+'。'+mark.goal+'，已达成。')
  }
}
