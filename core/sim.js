import { advance, check, createWorld, date, rand } from './world.js'
import { events as local } from './sim-events.js'
import { bulletins, reactions } from './sim-street.js'

const events = [...local, ...reactions]

export const catalogue = new Map(events.map(e => [e.id, e]))
if (catalogue.size !== events.length || events.some(e => e.after && !catalogue.has(e.after))) {
  throw Error('事件定义重复或存在未知前置')
}
for (const e of reactions) {
  if (!e.story || e.after || !e.from.length || !['rumor', 'fact'].includes(e.reads) ||
      e.from.some(id => !catalogue.has(id) || bulletins[id]?.kind !== e.reads) ||
      e.reads === 'rumor' && bulletins[e.id]?.kind === 'fact') throw Error('错误公告来源 ' + e.id)
}

// 临时的分段开放日，避免首周查遍整条街。每件街区物件只能有一个发现者。
// 绿豆盘与家乡食谱是各店独立的私人项目，不消耗同一件街区物件。
const openDay = { voices: 0, atlas: 11, spool: 21, eaves: 34, ledger: 53, matinee: 67 }
const streetOnly = e => !!e.from || Object.hasOwn(openDay, e.id)
const canClaim = (e, street, day) => !streetOnly(e) ||
  (day >= (openDay[e.id] ?? 0) && !street.claims.includes(e.id))

// 留言板抄件沿环形街道每日送到下一家。核实消息到达后，过期传闻不得再作行动依据。
function read(e, street, store, day, size) {
  if (!e.from) return null
  const arrived = b => {
    const distance = Math.abs(b.store - store)
    return day - b.day >= Math.max(1, Math.min(distance, size - distance))
  }
  return street.board.findLast(b => b.store !== store && e.from.includes(b.type) &&
    b.kind === e.reads && arrived(b) && day - b.day <= 16 &&
    !(b.kind === 'rumor' && street.board.some(n => n.type === 'northDesk' && arrived(n))))
}

function publish(street, e, r) {
  if (streetOnly(e)) street.claims.push(e.id)
  const notice = bulletins[e.id]
  if (notice) street.board.push({
    seq: r.seq, type: e.id, day: r.day, store: r.store, kind: notice.kind, note: notice.note
  })
}

const capacity = 100
const clamp = x => Math.min(100, Math.max(0, x))
const valid = (stock, delta) => Object.entries(delta).every(([k, v]) =>
  Number.isSafeInteger(v) && stock[k] + v >= 0 && stock[k] + v <= capacity)
const apply = (stock, delta) => {
  if (!valid(stock, delta)) throw Error('库存变化越界')
  for (const [k, v] of Object.entries(delta)) stock[k] += v
}
const readable = (e, p, q, ref) => (ref
  ? '在街坊留言板看到第' + (ref.store + 1) + '号店的' +
    (ref.kind === 'rumor' ? '未核消息' : '公开记录') + '「' + ref.note + '」'
  : '') + (p.name + '为了' + e.motivation + '，' + e.action + '。' + e.effect + '。')
  .replaceAll('@', p.name).replaceAll('#', q?.name ?? '')

function source(e, p, day) {
  if (!e.after) return null
  return p.memories.findLast(m => m.type === e.after && m.actors[0] === p.id &&
    day > m.day && day - m.day <= 12 && !p.used.includes(m.seq))
}

// 同店的关键故事间隔一天，根事件不可重开。搭档仅参与短暂协助，个人仍有主行动。
function eligible(e, w, s, p, q, cause, ref) {
  if (!canClaim(e, w.street, w.day) || (e.from && !ref)) return false
  // 风雪停运，暂停依赖户外运输的常规补给。
  if (['小雪', '大风'].includes(w.weather) && ['mill', 'well', 'grange', 'courier', 'delivery', 'pallet', 'bakery', 'briquette', 'foodSwap', 'linen'].includes(e.id)) return false
  return (!e.story || (w.day > s.lastStory + 1 && !s.stories.includes(e.id))) &&
    (!e.pair || (q?.alive && q.store === p.store && q.id !== p.id)) &&
    (!e.after || (cause && (!e.samePartner || cause.actors[1] === q?.id))) &&
    valid(s.stock, e.delta) && e.when(s, p, w, q)
}

function choose(w, s, p, others, strategy) {
  const options = []
  let sum = 0
  const needRest = p.fatigue / 100
  const recent = p.memories.slice(-4)
  for (const e of events) {
    if (!canClaim(e, w.street, w.day)) continue
    const ref = read(e, w.street, s.id, w.day, w.stores.length)
    if (e.from && !ref) continue
    const cause = source(e, p, w.day)
    const q = e.pair ? e.samePartner
      ? others.find(other => other.id === cause?.actors[1])
      : others[Math.floor(rand(w) * others.length)] : null
    if (!eligible(e, w, s, p, q, cause, ref)) continue
    const tired = e.tired ?? 1
    const risk = p.risk + (p.mood - 50) / 400
    let weight = e.weight ?? 1
    if (tired > 0) weight *= (.5 + risk) * (1 - .85 * needRest)
    else weight *= (.9 + 2 * needRest)
    if (q) weight *= (strategy === 'mutual' ? 2 : 1) *
      (p.trait === '热心' ? 1.8 : p.trait === '独立' ? .7 : 1) *
      Math.max(.25, 1 + (p.relations[q.id] ?? 0) / 15)
    if (ref) weight *= .18 / (1 + s.stories.length / 4)
    else if (e.story) weight *= cause ? 4 : e.id === 'recipe' || e.id === 'eaves' ? .4 : .095
    if (recent.some(m => m.type === e.id)) weight *= .25
    if (e.id === 'nap' && p.fatigue < 50) weight *= .25
    if (s.stock.food < 12 && e.delta.food > 0) weight *= 4
    if (s.stock.water < 12 && e.delta.water > 0) weight *= 4
    if (weight > 0) options.push({ e, q, cause, ref, ceiling: sum += weight })
  }
  const r = rand(w) * sum
  const option = options.find(o => r < o.ceiling)
  if (!option) throw Error('无合法候选 ' + p.id + ' ' + date(w.day))
  return option
}

function commit(w, s, p, { e, q, cause, ref }, log) {
  if (!p.alive || p.store !== s.id || ref !== read(e, w.street, s.id, w.day, w.stores.length) ||
      cause !== source(e, p, w.day) || !eligible(e, w, s, p, q, cause, ref)) {
    throw Error('参与者或事件前置失效 ' + e.id)
  }
  const record = {
    seq: log.length, day: w.day, store: s.id, type: e.id, actors: q ? [p.id, q.id] : [p.id],
    cause: cause?.seq ?? null, ref: ref?.seq ?? null, delta: { ...e.delta }, text: readable(e, p, q, ref)
  }
  apply(s.stock, e.delta)
  publish(w.street, e, record)
  if (e.story) {
    s.lastStory = w.day
    s.stories.push(e.id)
  }
  if (cause) p.used.push(cause.seq)
  p.fatigue = clamp(p.fatigue + (e.tired ?? 1))
  p.mood = clamp(p.mood + (e.mood ?? 1))
  p.memories.push(record)
  if (q) {
    q.memories.push(record)
    const trust = e.trust ?? 0
    p.relations[q.id] = Math.max(-20, Math.min(20, (p.relations[q.id] ?? 0) + trust))
    q.relations[p.id] = Math.max(-20, Math.min(20, (q.relations[p.id] ?? 0) + Math.sign(trust)))
  }
  log.push(record)
}

function settle(w, s, residents, log) {
  const n = residents.length
  const delta = { food: -Math.min(n, s.stock.food), water: -Math.min(n, s.stock.water),
    power: -Math.min(s.stock.power, Math.ceil(n / 5)) }
  const short = delta.food + delta.water > -2 * n
  apply(s.stock, delta)
  for (const p of residents) {
    p.mood = clamp(p.mood + (short ? -10 : w.weather === '晴' ? -1 : -2))
    p.fatigue = clamp(p.fatigue + (short ? 3 : w.weather === '大风' ? 5 : 0))
  }
  log.push({ seq: log.length, day: w.day, store: s.id, type: 'meal', actors: [], weather: w.weather,
    delta, short, text: (short ? '饮食不足，大家把现存的份额摊薄。' : '一日饮食结清。') + '夜间照明用电' + (-delta.power) + '份。' })
}

// 在副本中运行，失败不修改传入的世界。只有完成日结、硬约束与账本复核才返回。
export function simulate(initial = createWorld(), days = 100, strategy = 'balanced') {
  check(initial)
  if (!Number.isInteger(days) || days < 1 || !['balanced', 'mutual'].includes(strategy)) {
    throw Error('模拟参数不合法')
  }
  if (initial.street) throw Error('模拟实验仅接收未运行的初始世界')
  const w = structuredClone(initial)
  w.street = { claims: [], board: [] }
  for (const s of w.stores) Object.assign(s, { stories: [], lastStory: -2 })
  for (const p of w.people) p.used = []
  const log = []
  for (let d = 0; d < days; d++) {
    for (const s of w.stores) {
      const residents = w.people.filter(p => p.alive && p.store === s.id)
      // 轮换首位，避免固定人物每天抢先消耗紧缺物资。
      for (let i = 0; i < residents.length; i++) {
        const p = residents[(i + d) % residents.length]
        const others = residents.filter(q => q !== p)
        commit(w, s, p, choose(w, s, p, others, strategy), log)
      }
      settle(w, s, residents, log)
    }
    advance(w)
    check(w)
  }
  audit(initial, w, log)
  return { world: w, log }
}

// 独立从期初余额和名册逐笔核账，禁止把后续同名事件错当成前因。
export function audit(initial, w, log) {
  const stocks = initial.stores.map(s => ({ ...s.stock }))
  const people = new Map(initial.people.map(p => [p.id, p]))
  const actions = new Set(), used = new Set(), meals = new Set()
  const street = { claims: [], board: [] }
  let previousDay = initial.day
  for (const [seq, r] of log.entries()) {
    const stock = stocks[r.store]
    const mealKey = r.day + '/' + r.store
    if (r.seq !== seq || !Number.isInteger(r.day) || r.day < previousDay || r.day >= w.day ||
        !stock || meals.has(mealKey)) throw Error('时序或地点错误 ' + seq)
    previousDay = r.day
    if (r.type === 'meal') {
      const n = initial.people.filter(p => p.alive && p.store === r.store).length
      if (r.delta.food !== -Math.min(n, stock.food) || r.delta.water !== -Math.min(n, stock.water) ||
          r.delta.power !== -Math.min(stock.power, Math.ceil(n / 5)) || Object.keys(r.delta).length !== 3 || r.actors.length) throw Error('日结错误 ' + seq)
      meals.add(mealKey)
    } else {
      const e = catalogue.get(r.type)
      const key = r.day + '/' + r.actors[0]
      if (!e || actions.has(key) || r.actors.length !== (e.pair ? 2 : 1) ||
          new Set(r.actors).size !== r.actors.length || r.actors.some(id =>
            !people.get(id)?.alive || people.get(id).store !== r.store)) throw Error('行动冲突 ' + seq)
      actions.add(key)
      const ref = read(e, street, r.store, r.day, stocks.length)
      if (!canClaim(e, street, r.day) || (e.from && !ref) || r.ref !== (ref?.seq ?? null)) {
        throw Error('来源未公开、未送达或重复认领 ' + seq)
      }
      if (r.text !== readable(e, people.get(r.actors[0]), people.get(r.actors[1]), ref)) {
        throw Error('叙述与来源不符 ' + seq)
      }
      publish(street, e, r)
      if (r.cause !== null || e.after) {
        const c = log[r.cause]
        if (!e.after || !c || c.type !== e.after || c.actors[0] !== r.actors[0] ||
            c.day >= r.day || r.day - c.day > 12 || used.has(c.seq) ||
            (e.samePartner && c.actors[1] !== r.actors[1])) throw Error('因果错误 ' + seq)
        used.add(c.seq)
      }
      if (JSON.stringify(e.delta) !== JSON.stringify(r.delta)) throw Error('产耗错误 ' + seq)
    }
    apply(stock, r.delta)
  }
  if (JSON.stringify(street) !== JSON.stringify(w.street)) throw Error('留言板不一致')
  const days = w.day - initial.day
  if (actions.size !== days * initial.people.filter(p => p.alive).length ||
      meals.size !== days * stocks.length) throw Error('结算不完整')
  for (const [i, s] of w.stores.entries()) {
    if (JSON.stringify(s.stock) !== JSON.stringify(stocks[i])) throw Error('库存不平 ' + i)
  }
  return true
}
