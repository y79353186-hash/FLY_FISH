import {tuning} from './config.js'
// 临时平衡参数，均由服务器读取。客户端仅用于解释成本。
export const choices={
 gender:['不指定','女','男'],age:['不指定','少年','青年','中年','长者'],
 hair:['短发','长发','卷发'],skin:['浅麦','暖棕','深棕'],outfit:['橘红','青蓝','草绿'],
 background:['街坊','店员','学徒','旅人'],interest:['沉稳','乐观','爱种植','喜欢修理','善于沟通']
}
export const labels={food:'食物',water:'饮水',wood:'建材',power:'电力',med:'药品',fuel:'燃料',goods:'日用品',seed:'种子'}
export const tasks=['自主','搜集','种植','值守','休息']
export const buildings={
 shelf:['货架',2,'提高换回的数量'],bed:['床铺',3,'增加两个床位'],
 garden:['菜园',3,'播种后每日生长'],gate:['卷闸门',3,'每级增加两点防护'],
 filter:['净水器',4,'每日耗电制水'],solar:['光伏板',5,'白天蓄电，阴天减产'],
 bench:['工作台',4,'回收旧物制建材'],warehouse:['仓库',4,'各类容量增加 20'],
 kitchen:['厨房',4,'用燃料加工存粮'],clinic:['医务室',5,'患病居民休息后康复']
}
export const capacity=s=>tuning.storage+s.buildings.warehouse*tuning.warehouseBonus
export const places={
 market:['菜市场','food','seed'],school:['小学','goods','water'],clinic:['社区医院','med','water'],
 mall:['百货商场','goods','wood'],metro:['地铁站','power','fuel'],home:['居民楼','wood','food']
}
export const recipes={
 sow:['播种',{seed:1,water:1},'garden'],cook:['炖杂粮粥',{food:1,fuel:1,water:1},'kitchen'],
 recycle:['拆解旧物',{goods:1},'bench'],charge:['应急发电',{fuel:1},null],
 coop:['修建鸡舍',{wood:3,goods:2},null],feed:['喂鸡',{seed:1,water:1},null],
 aid:['照护居民',{med:1},null],brace:['布置沙袋',{goods:1},null]
}
export const brief=stock=>Object.entries(stock).map(([k,v])=>labels[k]+'×'+v).join(' · ')
export const defaultLayout=['shelf','bench','garden']
export const layoutOf=s=>s.layout?.length===3&&defaultLayout.every(k=>s.layout.includes(k))?s.layout:defaultLayout
export const recipeResult=(s,k)=>({
  coop:'向农户换两只母鸡并搭窝',feed:'今晚收蛋，食物 +'+tuning.eggYield,sow:'成熟后食物 +'+(5+s.buildings.garden*3),
  cook:'产出食物 '+(4+s.buildings.kitchen),recycle:'建材 +'+(1+s.buildings.bench),
  charge:'电力 +4',aid:'照护患病居民，恢复体力',brace:'今晚防护 +3'
})[k]
export const outposts={
 garage:['公交停车场','fuel','power'], depot:['街道物资站','goods','med'],
 library:['街道档案室','wood','goods'], greenhouse:['屋顶温室','seed','food']
}
export const destinations={...places,...outposts}
