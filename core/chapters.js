// 仅定义条件、对白和效果，选项不会在查表或展示时执行。
const option = (label, result, effects = {}) => ({ label, result, ...effects })
const invest = (label, item, amount, result, effects) =>
  option(label, result, { item, amount, trust: 1, ...effects })
const saw = (p, type) => p.memories.some(m => m.type === type)
const after = (key, index, days) => (g,s,p) => p.memories.some(m =>
  m.type === 'result-' + key && m.index === index && g.day >= m.day + days)
// 必须亲自见到并返程。物件留在原店，搬家只带走记忆。
const found = (place,word) => (g,s,p) => p.memories.some((m,i) =>
  m.type === 'find' && (m.place ? m.place===place : m.text.includes(word)) &&
  p.memories.slice(i+1).some(n => n.type === 'return' && (!n.place || n.place===place) && n.day >= m.day))
const chapter = (key, title, line, when, yes, no) => ({ key, title, line, when, options:[yes,no] })

export const chapters = [
  chapter('letter','捎一封平安信','我在{home}长大，明天有车往那边走。我想给老街坊捎封信，车队还缺点水。',()=>true,
    invest('分两份水给车队','water',2,'车队捎走了那封平安信。回信还得等，司机留下了下次见面的暗号。'),
    option('抄下车队的班次','照着班次表等到了车队，托司机口头报了平安。')),
  chapter('radio','杂音里的报时','短波里像是有人在报供水时间。再听一晚，还是明早自己去问？',()=>true,
    invest('留一格电复听','power',1,'听清了报时，核对过水站的公告，记下开放时间。',{ schedule:true }),
    option('天亮后去水站核实','在水站排了队，核实过开放时间。',{ gain:['water',3] })),
  chapter('school','灯下的小黑板','我想办个夜校，教大家一点{skill}。要不要拿几块板子做黑板？',(g,s,p)=>p.trust>=3,
    invest('拿出两份建材','wood',2,'把第一堂课的笔记留在黑板上，居民们约好轮流讲课。',{ classXP:1 }),
    option('在包装纸背面试讲','把试讲的那张纸贴在柜台，背面还看得见旧条码。')),
  chapter('garden','窗台边的芽','这些日子我常去看菜苗。要不要留点种子，和街坊换些新菜种？',(g,s)=>s.crop>0,
    invest('拿一份种子交换','seed',1,'用自留种和街坊换了两小包不同的菜种。',{ gain:['seed',2] }),
    option('照看现在的菜苗','按窗台上的日影，画了一张浇水时刻表。')),
  chapter('supplies','被雨打湿的纸箱','上次出门回来，我发现箱底有点软。下回咱们怎么装东西？',(g,s,p)=>saw(p,'return'),
    invest('拿一份日用品做防雨套','goods',1,'缝好了防雨套，背包里多了一个干燥的口袋。',{ xp:3 }),
    option('改成分批背回来','试走了一条短路，画好分批搬运的路线。',{ xp:1 })),

  chapter('reunionTable','迟到的团圆饭','这回终于又和家人坐到一张桌前。是一起补顿饭，还是慢慢说说这几个月？',
    (g,s,p)=>saw(p,'reunion')&&p.family.some(id=>s.residents.includes(id)),
    invest('匀两份食物加菜','food',2,'把两副碗筷挨着摆好。大家各讲了一件在别处受过的照应。',{ groupMood:7 }),
    option('留一晚慢慢聊','和家人在旧挂历上连起两条辗转的路线，才知道曾经只隔了一条街。',{ rest:2, mood:10 })),
  chapter('borrowers','谁还欠一本书','那摞没盖归还章的卡，我总惦记着。现在连书架都找不全了，还要登人名吗？',found('school','借阅卡'),
    invest('用建材做匿名还书箱','wood',1,'把还书箱摆在门口，收回的旧书只记书名，不追问谁借过。',{ groupMood:4 }),
    option('先讲讲记得的故事','把最喜欢的一段读给来客听。有人记得另一个结尾，索性两版都留着。',{ mood:12 })),
  chapter('roster','最后一格','九月一日那张值班表，到最后一格就断了。我们能不能也给轮班的人留个交接办法？',found('clinic','值班表'),
    invest('用日用品制交班夹','goods',1,'把交班夹挂到门旁。空白页留给接班人，写清缺什么物资。',{ teamRest:1 }),
    option('轮流口头复述','请接班人复述一遍要紧事，自己也练习把长话说短。',{ xp:1 })),
  chapter('ramp','纸上的出口','地铁站那幅疏散图没标台阶。看着近的出口，拉小车未必好走。',found('metro','疏散线路图'),
    invest('带一份水走查','water',1,'沿地面查看出入口，给推车绕行的位置补了标记，地下路段仍留白。',{ xp:3, delay:2 }),
    option('先画待核的路段','把凭记忆画的路线用虚线描出来，告诉大家出发前还得看现场。',{ trust:1 })),
  chapter('matineeSeat','八月的座位','看到八月底的电影票，我想起散场时的灯。咱们也能给夜班的人留点消遣。',found('mall','电影票'),
    invest('用一格电办小放映','power',1,'打开手机放了一段自己拍的街景，画面里还有赶末班车的人。',{ groupMood:8 }),
    option('口述一个新结尾','把记得的电影讲到一半就停下，换身边的人续讲。故事没散场，壶里的水先凉了。',{ mood:11 })),
  chapter('seasoning','一勺是多少','早市那本油渍斑斑的菜谱，分量只写了“适量”。我想试试按人头分。',found('market','早市合影'),
    invest('拿一份食物试做','food',1,'把试好的咸淡和饭量记进本子，试吃的人把最后一口也分干净了。',{ teamRest:1, groupMood:5 }),
    option('写下家里的做法','把小时候家里量米的办法记在掌心大的纸上，给今晚的掌勺人作参考。',{ mood:9 })),
  chapter('neighbors','没有收信人的信','居民楼那封感谢信写给整栋楼。也许帮忙的人从来没听过那声谢谢。',found('home','整栋楼'),
    invest('留一份日用品做留言簿','goods',1,'把簿子翻到空白页，只请大家写受到的帮助，不写住址。',{ groupMood:6 }),
    option('亲自向当班人道谢','跟值班的人道了谢，又替了一会儿班。',{ trust:1, mood:8 })),

  chapter('signal','暗号要交给谁','车队留的暗号我还记得。万一我不在，别人怎么知道该不该代收回信？',after('letter',0,4),
    invest('拿一份日用品封存','goods',1,'把暗号封进了信封，约好本人不在只记到访日期，不拆信。',{ mood:10 }),
    option('只由本人接信','在自己袖口里侧缝了个记号。先把手边的活做好，回信的事慢慢等。',{ rest:1 })),
  chapter('voiceNote','一句话能带多远','上次托人口头报平安，回想起来我连约好在哪儿等都忘了说。',after('letter',1,4),
    invest('用一格电录留言','power',1,'在手机里录下约见办法，等熟悉的车队再来时先问能否捎带。',{ mood:10 }),
    option('记下三条要紧事','把捎话的顺序编成三句顺口溜，练到闭眼也能说全。',{ xp:1 })),
  chapter('waterTurn','开闸前半小时','自从核准水站开门时间，早起就有了准头。总让一个人去排队也不是办法。',after('radio',0,6),
    invest('用一份建材做轮值牌','wood',1,'把轮值牌翻到下一班。值早班的人可以提前回铺位。',{ teamRest:2 }),
    option('自己多跑一趟','赶在收摊前帮水站搬空桶，领到一桶余水。',{ gain:['water',2] })),
  chapter('secondLesson','把讲台让出去','头一堂课讲的是{skill}，我站在前头说了半天，没听到后排提问。',after('school',0,12),
    invest('用一格电开晚间实习课','power',1,'把练习交给听课的人来演示，自己站到后排记下了最难看懂的两步。',{ classXP:2, delay:2 }),
    option('改成单独答疑','腾了一段闲工夫坐在货架边，等想问的人自己走过来。',{ mood:10, trust:1 })),
  chapter('paperSeed','交换来的小纸包','那次和街坊换过种子，我才发现，同一种菜各家叫法都不同。',after('garden',0,9),
    invest('分一份种子给苗圃','seed',1,'拿着空纸包和苗圃对照品种，换来一袋育苗用的旧夹子。',{ gain:['goods',2] }),
    option('画一份叶形对照图','按平时见过的菜叶画了小图，没种过的那一栏先留着。',{ mood:9 })),
  chapter('apprentice','第一件教具','我会{skill}，可光看我做，旁人很难学会。拿什么来练手？',
    (g,s,p)=>g.day>=9&&['木作','检修','缝补'].includes(p.skill),
    invest('拿两份建材做练习架','wood',2,'拆装了三遍练习架，最后一遍只指给旁人看，让他们自己试。',{ classXP:2 }),
    option('拆一件废品讲原理','拆开报废的旧把手，能复用的部件交进了材料箱。',{ gain:['wood',1] })),
  chapter('quiet','留一段安静','我做{skill}的时候，听人说过最想要的是好好睡一觉。店里能不能留个安静角落？',
    (g,s,p)=>g.day>=16&&s.buildings.bed&&['护理','教学','统筹'].includes(p.skill),
    invest('拿两份日用品挂隔帘','goods',2,'把隔帘挂在床边。夜班回来的人终于不用跟着天光醒。',{ teamRest:2 }),
    option('约定安静时段','把交班谈话挪到门边，自己也趁安静补了个觉。',{ rest:3 })),
  chapter('archive','这一页写到哪天','来到这儿也有些日子了。再过几年，会不会连自己第一天吃了什么都记不得？',
    (g,s,p)=>g.day>=30&&p.trust>=3&&p.memories.some(m=>m.type==='admit'&&g.day-m.day>=25),
    invest('用一份日用品装订手记','goods',1,'按亲历日期整理了手记，听来的故事另放一页，给后来的人留下查证余地。',{ groupMood:9, delay:3 }),
    option('先写自己的那一页','给自己写下一封留到明年再读的信，把余下的纸让给后来的人。',{ mood:14 })),
  chapter('almanac','下一年的第一班','整理过手记后，我想让新来的人也能接手值班。总得给他们留个起点。',after('archive',0,20),
    invest('用一份建材钉交接板','wood',1,'把交接板分成已做、待办和待核三栏，换班的人照着走了一遍。',{ classXP:2, teamRest:1 }),
    option('试一次口头交接','请同伴挑出听不明白的地方，把交接词缩短到三句。',{ trust:1, mood:8 }))
]

export const byKey = new Map(chapters.map(c => [c.key,c]))
