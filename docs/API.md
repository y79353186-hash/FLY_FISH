# 交互协议 v1
原生单机使用 core/game.js 的 newGame(正整数 seed) → g，join(g,profile) → 数字店号，act(g,id,action)，validate(g)，view(g,id) → state；通过副本操作，验证后整体替换。联网仅以服务端为准。profile 全部可缺省，含 nickname 字符串1–10汉字/字母/数字，其他见 core/rules.js choices。
state 含 {id,day,date,hour,weather,stock,buildings,profile,residents,visitor,crop,log,trip,places,story,social,guard,danger,goals}。day 从0，店号从0，log 为按时间升序的 {day,hour,text} 数组。visitor 为 null 或 {id,name,job,trait,look,need,pay,amount}，need、pay 是资源key，给1换amount。residents 数组含 {id,name,job,trait,task,mood,fatigue,trust,skill,wish,memories:[字符串]}。places 是 {地点key:余量}。trip 为 null 或 {place,person,depth,loot:资源对象,text}。story 为 null 或 {person,title,text,options:[文字,文字]}。guard 当前防护，danger 今夜风险数值，goals 为 {admit,explore,exchange,build} 四个布尔。social 见 SOCIAL.md。
action 为 {type,...参数}：
- admit 收留、exchange 交换、pass 送别，三者均迎下一位；task {person:居民id,task:中文}，talk {person}，choose {index:0或1}
- explore {place:地点key,person:居民id或null自行} 耗水1，期间仅可 deeper 或 return，深度至多3，return 取回物资
- build {building:key} 建材成本 buildings[key][1]×(现等级+1)，最高2；craft {recipe:key}；rest 结算当日
- profile {profile:{nickname,hair,skin,outfit}}。邻里命令见 SOCIAL.md
