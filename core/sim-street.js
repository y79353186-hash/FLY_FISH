// 此表是跨店可知内容的白名单。读者只能据摘要行动，不能直接取另一店的物资或私有记忆。
const fact = note => ({ kind: 'fact', note })
const rumor = note => ({ kind: 'rumor', note })

export const bulletins = {
  spool: fact('旧灯线试亮时只有一半能用。'),
  crossing: fact('巷口曾用灯线引导送水车绕过坑洼。'),
  lantern: fact('可用的旧灯珠已改成手提灯。'),
  sortLamps: fact('旧灯具试亮后用一道刻痕标完好，两道标待修。'),
  toolSigns: fact('借用柜已试用刻痕标记，夜班可凭手感分出待修工具。'),
  darkDrill: fact('熄灯演练发现，戴手套摸不清细刻痕。'),

  voices: rumor('短波里听见“北站”，供货传闻待核。'),
  unverified: rumor('北站广播的日期尚未听清，消息待核。'),
  dateField: rumor('北站消息缺少可供核对的播出日期，暂缓转发。'),
  northDesk: fact('有人在北站按当日告示搬面袋换过粮，后续招工另看现场告示。'),
  shiftTrial: fact('店内试推装粮车，单人很难把满载小车推过高门槛。'),

  ledger: fact('街坊拾获遗失物线索，正在寻找认领渠道。'),
  returned: fact('洗衣店曾通过内部存根联系上失主。'),
  privacy: fact('橱窗启用只列认领办法的招领告示。'),
  findDesk: fact('新试的招领流程将拾得记录和认领登记分开保存。'),
  testClaim: fact('模拟认领时，两条相似的围巾只凭颜色分不开。'),
  coverBook: fact('招领簿试用了遮页板，登记者一次只能看到一行。'),

  sprout: fact('店内已试制带沥水孔的木制育芽盘。'),
  greenTray: fact('湿布育豆芽开始试用换水轮值牌。'),
  simmer: fact('为给夜班留水，一处试种计划已推迟。'),
  trayBench: fact('空盘试水发现，底板直接贴桌会挡住排水孔。'),
  trayStand: fact('将育芽盘用两根木条架高后，下方可以放接水盆。'),
  waterBoard: fact('非饮用水桶改绑粗绳，避免断电时拿错。'),

  atlas: fact('老地图上同一处路口有两种叫法。'),
  signpost: fact('有一处旧地名已按现场路牌补上现名。'),
  footnote: fact('地标对照表已用问号标注待核路名。'),
  drawLandmarks: fact('试画指路图时，几处外形相似的早餐铺很难区分。'),
  stepCount: fact('指路图增加了沿途需过几个路口的数字。'),
  slowWalk: fact('试走时发现，路口数不能反映推车要经过几级台阶。'),

  matinee: fact('活动室试机时能投出画面，扬声器没有出声。'),
  shadow: fact('街坊用投影白光演了手影戏。'),
  storyteller: fact('有一场省电的评书接龙由听众续讲。'),
  silentCards: fact('无声排练用了大字台词牌，后排仍看不清长句。'),
  sceneCards: fact('短句配图的场景牌已用于无声排演。'),
  tactileShow: fact('纸板场景加上了可以摸到的房屋轮廓。'),

  eaves: fact('大风时有一处雨棚的金属压条翘起。'),
  brace: fact('曾松动的雨棚压条已加固，推车试行通过。'),
  detour: fact('雨棚下曾拉起警戒绳，卸货临时改走侧门。'),
  inspectYard: fact('街坊巡查时发现，纸箱堆会挡住观察棚顶的视线。'),
  floorLimit: fact('试划的堆货线保留了一条能从屋里看见棚边的空隙。'),
  handover: fact('交班簿已将“能看清”和“看不清”的巡查结果分栏。'),

  recipe: fact('街坊在整理萝卜糕食谱，米浆稀稠尚未定下。'),
  testCake: fact('两碗米浆的试蒸结果不同，较紧实的那块能切成片。'),
  oral: fact('有店为节省粮食，暂把食谱疑点圈出存档。'),
  cupMeasure: fact('用同一碗生米试量，两种常见茶杯量出的杯数不同。'),
  scoopMark: fact('试做的量勺以刮平的一勺为准，柄上刻了容量。'),
  grainCost: fact('按平勺复核后发现，堆尖舀米会让最后一轮少分。')
}

const openAir = (s, p, w) => ['晴', '阴'].includes(w.weather)
const patient = (s, p) => ['谨慎', '沉稳'].includes(p.trait) || p.skill === '整理'
const maker = (s, p) => ['检修', '木作', '缝补'].includes(p.skill) || p.interest === '拼模型'
const neighbor = (s, p) => p.trait === '热心' || p.value === '守信' || p.skill === '教学'
const teammates = (s, p, w, q) => (p.relations[q.id] ?? 0) >= 0 && p.fatigue < 65
const together = { pair: true, trust: 1, tired: 2 }
function respond(id, from, motivation, action, effect, delta, when, opts) {
  return { id, from, reads: 'fact', motivation, action, effect, delta, when, story: true, weight: 1, ...opts }
}

export const reactions = [
  respond('sortLamps', ['spool'], '不让坏灯混进夜巡包', '照着旧灯线的教训逐盏试亮店里的备用灯', '好灯外壳刻一道，待修的刻两道',
    { power: -1 }, maker),
  respond('toolSigns', ['sortLamps'], '让摸黑借工具的人也能分辨好坏', '把灯具的刻痕办法用在工具牌上', '闭着眼也能从两块牌子里摸出待修的那块',
    { wood: -1 }, patient),
  respond('darkDrill', ['toolSigns'], '试出工具牌在冬夜好不好用', '仿刻了一块工具牌，关掉柜台灯，请#戴手套摸刻痕', '手套隔着木纹，连试两次也没数清刻了几道',
    {}, teammates, { ...together, mood: -1 }),
  respond('knots', ['darkDrill'], '让手套厚的人也能挑对工具', '用粗绳把待修工具单独捆起，给绳尾打个大结', '隔着棉手套一捏就找到了绳结',
    { goods: -1 }, maker, { mood: 3 }),
  respond('wheelLight', ['crossing', 'lantern'], '把街坊的照明经验用到夜间送水上', '和#在院里比了比手提灯挂在车把和车架上的光斑', '灯挂低些，砖缝的影子就长了起来',
    { power: -1 }, (s, p, w, q) => openAir(s, p, w) && teammates(s, p, w, q), together),

  // 待核消息只触发核验、搁置或改进记录，不作招工或到账凭证。
  respond('dateField', ['voices', 'unverified'], '查清北站消息是哪天的', '翻出收听记录，单给播出日期留了一格', '那一格仍空着，没把消息抄上供货板',
    {}, patient, { reads: 'rumor' }),
  respond('tuneAgain', ['dateField'], '补上北站传言里缺的日期', '开机守听了一轮整点报时', '只听清今天的报时，旧消息的日期仍然存疑',
    { power: -1 }, (s, p) => s.stock.power >= 2 && p.fatigue < 55, { reads: 'rumor' }),
  respond('holdCart', ['unverified'], '避免为没准信的北站传闻误了取水', '和#把车次表上的北站一栏改成铅笔字', '送水车照旧排班，去北站还得等准信',
    {}, teammates, { ...together, reads: 'rumor' }),
  respond('shiftTrial', ['northDesk'], '估一估搬粮的活能不能接', '用店里的米袋试装小车，推到门口又退回来', '满载的车单靠一个人很难越过高门槛',
    {}, (s, p) => s.stock.food >= 18 && p.fatigue < 45, { tired: 4 }),
  respond('wedge', ['shiftTrial'], '少让搬粮的人在门口弯腰抬车', '用木料做了一对搭在门槛两侧的短坡', '试推空车时，两个轮子稳稳滑了过去',
    { wood: -3 }, maker, { tired: 4, mood: 2 }),

  respond('findDesk', ['ledger'], '给拾到东西的人留个去处', '在自己店里腾出一角作招领台', '拾得记录和认领登记分别装进了两个纸夹',
    { goods: -1 }, neighbor),
  respond('testClaim', ['findDesk'], '看看分开登记还有什么漏洞', '和#拿两条同色围巾演练了一回认领', '只填颜色，两个人都能把两条围巾认走',
    {}, teammates, { ...together, mood: -1 }),
  respond('coverBook', ['testClaim'], '让认领的人能写下旁人猜不到的细节', '给招领簿做了只露一行的遮页板', '上一位写过的花纹和针脚都藏在了板下',
    { wood: -1 }, patient),
  respond('voiceClaim', ['coverBook'], '让不方便写字的人也能悄悄认领', '同#在柜台边挂起布帘，试着隔帘轻声问答', '排队的地方听不清帘后的细节了',
    { goods: -2 }, teammates, { ...together, trust: 2 }),
  respond('shopSeal', ['privacy', 'returned'], '让失主知道上哪儿问又不泄露细节', '请沿街修补铺把认领流程画成三幅小图', '招贴画上只有店门、柜台和当面核对的手势',
    { goods: -1 }, openAir, { mood: 2 }),

  respond('trayBench', ['sprout'], '试试木盘的沥水孔够不够用', '照样做了一只木盘，摆在平桌上倒入半杯清水', '桌面堵住了孔，水在盘底打转',
    { wood: -1, water: -1 }, (s, p) => s.stock.water >= 20 && (maker(s, p) || p.skill === '种植')),
  respond('trayStand', ['trayBench'], '让育芽盘底下留出水路', '照着公告试做一盘，用两根平行木条托高盘沿', '盘底终于能放下一只接水盆',
    { wood: -2 }, maker),
  respond('waterBoard', ['trayStand'], '防止接水盆里的水混入饮水', '在专放清洁用水的桶柄上缠了粗麻绳', '断电时也能摸出哪只桶不能用来舀水喝',
    { goods: -1 }, patient),
  respond('mopLesson', ['waterBoard'], '试试靠手感分桶的办法', '照样捆好一只空桶，让#闭眼从两只桶里挑出缠绳的那只', '同伴摸对了桶，还提议把拖把也放在桶边',
    { goods: -1 }, teammates, { ...together, mood: 2 }),
  respond('reserveCup', ['greenTray', 'simmer'], '不让育芽挤占值夜人的水', '给储水桶画了一条夜班保留线', '水面低过这条线时，值班表就先划掉试种用水',
    {}, (s, p) => s.stock.water < 30 && p.trait !== '独立'),

  respond('drawLandmarks', ['atlas'], '绕开一处路口两个名字的麻烦', '出门画了一段只靠店招指路的草图', '画到第三家早餐铺，纸上已经有三个相似的蒸笼',
    {}, openAir, { tired: 3 }),
  respond('stepCount', ['drawLandmarks'], '让相像的铺面也能当路标', '在自家指路图上补了沿途经过的路口数', '两幅一样的店招旁有了不同的数字',
    {}, (s, p) => p.skill === '驾驶' || p.wish === '画一张街区地图' || patient(s, p)),
  respond('slowWalk', ['stepCount'], '看看按路口数指路能不能帮到推车人', '沿着自家最近的取水路线数了一遍路口', '路口数对得上，途中要过的台阶却没法从数字上看出来',
    {}, openAir, { tired: 4 }),
  respond('cartMap', ['slowWalk'], '把能步行的路和能推车的路分清', '和#去街口量了台阶旁的斜坡宽度', '两人给窄于车轮间距的地方画上了叉',
    {}, (s, p, w, q) => openAir(s, p, w) && teammates(s, p, w, q), { ...together, tired: 4 }),
  respond('mapDate', ['footnote', 'signpost'], '看得出路名上次核对是什么时候', '在店内地图旁挂了一张查验日历', '新表给路牌原文、核对日期各留了一栏',
    { goods: -1 }, patient),

  respond('silentCards', ['matinee'], '让扬声器坏了也能看懂戏', '请#坐在最后一排试读大字台词牌', '长句写到纸边，后排只看得清开头几个字',
    { goods: -1 }, teammates, together),
  respond('sceneCards', ['silentCards'], '给后排的人省去猜字的工夫', '把一整段台词缩成一句，旁边画了一扇门', '这场无声的叩门戏用一张牌就演完了',
    { goods: -1 }, (s, p) => neighbor(s, p) || p.interest === '剪窗花', { mood: 4 }),
  respond('tactileShow', ['sceneCards'], '让看不清图画的人也能跟上情节', '剪下纸板房子，在屋檐边贴上细绳', '手指沿着凸起的一圈就能摸到大门',
    { goods: -1 }, maker),
  respond('tourKit', ['tactileShow'], '让手摸的场景也能在桌间传递', '和#各做一页纸板街景，用活扣串成册', '街景册摊开放得稳，合起来一只手就能拎走',
    { goods: -2 }, teammates, { ...together, mood: 4 }),
  respond('pauseShow', ['shadow', 'storyteller'], '让短暂歇脚的人也赶得上一段戏', '把街坊演出的点子改成两分钟一折的柜台小戏', '第一折在水壶烧开前就落了幕',
    { fuel: -1, water: -1 }, (s, p) => p.trait === '乐观' || p.interest === '听戏', { mood: 5 }),

  respond('inspectYard', ['eaves'], '早些认出雨棚松动的迹象', '从屋里查看门外的棚边', '堆高的纸箱恰好遮住了一段压条',
    {}, patient),
  respond('floorLimit', ['inspectYard'], '搬货时还能看清屋外的雨棚', '在地面划出一道纸箱不能越过的线', '沿线摆好空箱，仍能从屋里看见棚边',
    { goods: -1 }, (s, p) => p.skill === '统筹' || maker(s, p)),
  respond('handover', ['floorLimit'], '让下一班知道哪里还要再看一眼', '把棚边巡查表改成“能看清”和“看不清”两栏', '视线受挡的地方要单独交班',
    {}, neighbor),
  respond('backlight', ['handover'], '找出巡查表里容易漏掉的逆光时段', '趁天晴和#换了两个角度看棚边', '背着太阳才看清的部位在交班簿上多了一幅站位图',
    {}, (s, p, w, q) => w.weather === '晴' && teammates(s, p, w, q), together),
  respond('sideGate', ['detour', 'brace'], '给突发封路留一条卸货通道', '带着空推车从店内走了一遍备用路线', '移开一把折椅后，车把不再卡在拐角',
    {}, (s, p) => p.fatigue < 50, { tired: 3 }),

  respond('cupMeasure', ['recipe'], '弄明白食谱里的“一杯”究竟有多少', '把同一碗生米倒进两种茶杯来回试量', '一只杯子刚装两回，另一只足足装了三回',
    {}, (s, p) => s.stock.food > 12 && (patient(s, p) || p.skill === '烹饪')),
  respond('scoopMark', ['cupMeasure'], '把各家大小不一的茶杯换成有刻度的量具', '取一只木勺量过容量，在柄上刻下毫升数', '勺口刮平才算一勺的说明也刻进了木柄',
    { wood: -1 }, maker),
  respond('grainCost', ['scoopMark'], '核算用平勺分米能吃上几顿', '和#按这个办法，各用平勺和堆尖的勺子试分同一袋米', '堆尖舀米那一回，最后一只碗只盛到半份',
    {}, (s, p, w, q) => s.stock.food >= 12 && teammates(s, p, w, q), together),
  respond('lastBowl', ['grainCost'], '让排在队尾的人也能吃到整份', '把今日发粮改成先等分入碗再开饭', '最后一碗和第一碗摆到秤上，秤针停在同一处',
    {}, (s, p) => s.stock.food >= 10 && neighbor(s, p), { mood: 4 }),
  respond('kitchenNotes', ['testCake', 'oral'], '下回照着食谱做时能分清试过的分量', '给店里的食谱加了一页试做记录', '真下过锅的配方打勾，凭印象写的暂留空白',
    {}, (s, p) => p.skill === '烹饪' || patient(s, p))
]
