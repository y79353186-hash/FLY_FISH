// UTC 日序只用于虚构世界的公历运算，不读取设备时钟。
const DAY = 86_400_000
const START = Date.UTC(2030, 11, 1)
export const disaster = '2030-09-01'
export const date = day => new Date(START + day * DAY).toISOString().slice(0, 10)

export function age(person, day) {
  const today = date(day)
  return Number(today.slice(0, 4)) - Number(person.birth.slice(0, 4)) -
    Number(today.slice(5) < person.birth.slice(5))
}

// Mulberry32，游标单独入档；重连、回放不会重新抽样。
export function rand(w) {
  let x = w.cursor = (w.cursor + 0x6D2B79F5) >>> 0
  x = Math.imul(x ^ (x >>> 15), x | 1)
  x ^= x + Math.imul(x ^ (x >>> 7), x | 61)
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296
}

const careers = [
  ['配电工程师', '检修', '本科', '检修变电站的开关柜'],
  ['烘焙师', '烹饪', '中职', '在面包房轮早班'],
  ['社区护士', '护理', '大专', '在社区卫生站做随访'],
  ['园艺师', '种植', '中职', '照看公园的苗圃'],
  ['物流调度员', '统筹', '大专', '安排同城配送的班次'],
  ['木工', '木作', '中职', '给老小区换过门窗'],
  ['语文老师', '教学', '本科', '带过学校的读书会'],
  ['公交司机', '驾驶', '高中', '开过穿城的夜班车'],
  ['图书管理员', '整理', '本科', '整理地方志的旧底稿'],
  ['裁缝', '缝补', '中职', '给邻居改过冬衣']
]
const dispositions = [
  ['沉稳', '守信', .43], ['热心', '互助', .54], ['谨慎', '安全', .23],
  ['乐观', '好奇', .69], ['独立', '自主', .57]
]

export function createWorld(seed = 1, storeCount = 10, peopleCount = 100) {
  if (![seed, storeCount, peopleCount].every(Number.isSafeInteger) ||
      seed < 1 || seed > 0xffffffff || storeCount < 1 || peopleCount < 0) {
    throw new RangeError('世界初始化参数不合法')
  }
  const w = { seed, cursor: seed, day: 0, weather: '晴', stores: [], people: [] }
  const pick = xs => xs[Math.floor(rand(w) * xs.length)]
  for (let i = 0; i < storeCount; i++) {
    w.stores.push({
      id: i,
      stock: { food: 36, water: 40, power: 12, med: 8, fuel: 10, goods: 12, wood: 14, seed: 6 }
    })
  }
  const names = new Set()
  for (let i = 0; i < peopleCount; i++) {
    // 事前建立一部分兄弟姐妹，出生相隔三年，家庭住址、成长环境一致。
    const sibling = i % 10 === 1 ? w.people[i - 1] : null
    const surname = sibling?.name[0] ?? pick('张王李林俞高秦孙韩钟段唐刘夏周陈赵罗许吴沈季严杜')
    let name
    for (let k = 0; k < 8; k++) {
      name = surname + pick('明安春小雨书之文晓新长远念可平子言知海思星向若清') +
        pick('远宁平松林芳华秋禾云安然蓉冬舟成辉桥宇兰梅山川清凡')
      if (!names.has(name)) break
    }
    names.add(name)
    const year = sibling ? Number(sibling.birth.slice(0, 4)) + 3 : 1971 + Math.floor(rand(w) * 31)
    const birth = new Date(Date.UTC(year, Math.floor(rand(w) * 12), 1 + Math.floor(rand(w) * 28)))
      .toISOString().slice(0, 10)
    const [job, skill, education, before] = pick(careers)
    const [trait, value, baseRisk] = pick(dispositions)
    const p = {
      id: 'p' + i, name, birth, store: i % storeCount, alive: true,
      job, skill, education, trait, value, risk: +(baseRisk + (rand(w) - .5) * .28).toFixed(3),
      home: sibling?.home ?? pick(['合肥', '长沙', '西安', '武汉', '苏州', '成都', '福州', '济南']),
      childhood: sibling?.childhood ?? pick(['厂区家属院', '城郊菜地旁', '沿河老街', '铁路新村']),
      look: pick(['短发', '扎着马尾', '戴眼镜', '头发微卷']) + '，' +
        pick(['穿深灰棉服', '围格子围巾', '背着帆布包', '穿旧冲锋衣']),
      interest: pick(['听戏', '养花', '抄诗', '晒菜干', '拍街景', '拼模型', '剪窗花']),
      wish: pick(['办一场露天电影', '让屋顶长满菜', '修好街角的灯', '重开夜校', '画一张街区地图']),
      history: ['停电前，' + before, pick(['断供后参与过井口值守', '九月帮邻居搬过家',
        '十月在体育馆避难', '十一月参与清理巷道'])],
      family: [], memories: [], relations: {}, mood: 50, fatigue: 0
    }
    p.age = age(p, 0)
    if (sibling) {
      p.family.push(sibling.id)
      sibling.family.push(p.id)
      p.relations[sibling.id] = 6
      sibling.relations[p.id] = 7
      p.wish = sibling.wish = '与失散的家人取得联系'
    }
    w.people.push(p)
  }
  return w
}

export function advance(w) {
  w.day++
  const month = Number(date(w.day).slice(5, 7))
  const wet = month >= 12 || month <= 2 ? '小雪' : '小雨'
  w.weather = ['晴', '晴', '晴', '阴', '阴', '小雨', '大风', wet][Math.floor(rand(w) * 8)]
  for (const p of w.people) if (p.alive) p.age = age(p, w.day)
}

export function check(w) {
  if (!Number.isSafeInteger(w.day) || w.day < 0 || date(w.day) < date(0)) throw Error('世界日期错误')
  const persons = new Map(w.people.map(p => [p.id, p]))
  if (persons.size !== w.people.length) throw Error('重复身份')
  for (const [i, store] of w.stores.entries()) {
    if (store.id !== i) throw Error('错误的店址')
    for (const [key, v] of Object.entries(store.stock)) {
      if (!Number.isSafeInteger(v) || v < 0) throw Error('错误库存 ' + i + '/' + key)
    }
  }
  for (const p of w.people) {
    const fail = reason => { throw Error(p.id + ' ' + reason) }
    if (!/^p\d+$/.test(p.id)) fail('身份非法')
    if (!Number.isSafeInteger(p.store) || !w.stores[p.store]) fail('位置越界')
    if (typeof p.alive !== 'boolean' || (p.alive && p.deathDay != null)) fail('存活标记错误')
    const end = p.alive ? w.day : p.deathDay
    if (!Number.isSafeInteger(end) || end < 0 || end > w.day) fail('死亡日错误')
    if (!/^\d{4}-\d\d-\d\d$/.test(p.birth) ||
        !Number.isFinite(Date.parse(p.birth)) || new Date(p.birth).toISOString().slice(0, 10) !== p.birth ||
        age(p, 0) < 24 || age(p, 0) > 65 || age(p, end) !== p.age) fail('出生或年龄错误')
    for (const other of p.family) {
      if (other === p.id || !persons.get(other)?.family.includes(p.id)) fail('亲属关系错误')
    }
    for (const [other, trust] of Object.entries(p.relations)) {
      if (other === p.id || !persons.has(other) || !Number.isFinite(trust)) fail('关系对象或信任值错误')
    }
    for (const m of p.memories) {
      if (!Number.isSafeInteger(m.day) || m.day < 0 || m.day > end ||
          !Array.isArray(m.actors) || !m.actors.includes(p.id) || m.actors.some(id => {
            const actor = persons.get(id)
            return !actor || (!actor.alive && actor.deathDay < m.day)
          })) fail('记忆时序或参与者错误')
    }
  }
  return true
}
