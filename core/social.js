import { buildings, capacity, labels } from './rules.js'

// 同一街区共用流水号。没有挂单或寻亲行为的旧存档可直接读取。
export const socialRules = { dailyGifts: 3, lampCost: 6 }
const empty = () => ({
  serial: 0, offers: {}, invitations: [], reunions: [], reports: [],
  gifts: {}, blocks: {}, contributions: {}, progress: 0
})
const keys = Object.keys(labels)
const isItem = item => keys.includes(item)
const shop = s => '第' + (s.id + 1) + '店'
const visible = (b, s, t) => s.id !== t.id && t.profile &&
  !b.blocks[s.id]?.includes(t.id) && !b.blocks[t.id]?.includes(s.id)
const between = (entry, s, t) =>
  entry.from === s.id && entry.to === t.id || entry.from === t.id && entry.to === s.id
const sentToday = (g, b, s) => b.gifts[s.id]?.day === g.day ? b.gifts[s.id].count : 0
const active = (g, id) => Number.isSafeInteger(id) && !!g.stores[id]?.profile
export const streetLit = g => (g.street?.progress ?? 0) >= socialRules.lampCost

function requireThat(ok, reason) {
  if (!ok) throw Error(reason)
}

// 两地公布的寻亲线索仅在本人愿意且世界生成时就有共同家庭时相符。
function match(g, s, t, invitation) {
  const resident = (p, store) => p?.alive && p.age >= 18 && p.store === store.id &&
    store.residents.includes(p.id) && store.visitor !== p.id
  const lookup = id => g.people.find(p => p.id === id)
  for (const id of s.residents) {
    const host = lookup(id)
    if (!resident(host, s) || (invitation && host.id !== invitation.host)) continue
    for (const relative of host.family) {
      const guest = lookup(relative)
      if (resident(guest, t) && guest.family.includes(id) &&
          (!invitation || guest.id === invitation.guest) &&
          host.relations[guest.id] > 0 && guest.relations[host.id] > 0) return [host, guest]
    }
  }
}

export function neighborhood(g, s) {
  const b = g.street ?? empty()
  const neighbors = g.stores.filter(t => visible(b, s, t)).map(t => {
    const invitation = b.invitations.find(i => between(i, s, t))
    let kin = null
    if (invitation) kin = invitation.from === s.id ? 'sent' : 'received'
    else if (match(g, s, t)) kin = 'clue'
    else if (b.reunions.some(i => between(i, s, t))) kin = 'reunited'
    const offer = b.offers[t.id]
    const publicLevels = Object.fromEntries(Object.keys(buildings).map(k => [k, t.buildings[k] ?? 0]))
    return {
      id: t.id, buildings: publicLevels, level: Object.values(publicLevels).reduce((a, v) => a + v, 0),
      residents: t.residents.length, kin, request: invitation?.id ?? null,
      offer: offer && t.stock[offer.give] > 0 && t.stock[offer.want] < capacity(t) ? { ...offer } : null
    }
  })
  return {
    neighbors, blocked: [...(b.blocks[s.id] ?? [])],
    offer: b.offers[s.id] ? { ...b.offers[s.id] } : null,
    giftsLeft: socialRules.dailyGifts - sentToday(g, b, s),
    project: { progress: b.progress, goal: socialRules.lampCost,
      mine: b.contributions[s.id] ?? 0, done: streetLit(g) }
  }
}

function canSend(s, t, item) {
  requireThat(isItem(item), '未知物资')
  requireThat(s.stock[item] > 0, shop(s) + '缺少' + labels[item])
  requireThat(t.stock[item] < capacity(t), shop(t) + '放不下更多' + labels[item])
}

function canMeet(s, p) {
  requireThat(s.trip?.person !== p.id && s.story?.person !== p.id, '当事人还有未完成的事')
  requireThat(!p.sick && p.fatigue < 4 && p.mood >= 18, '当事人想先安顿休息')
}

// 邀请只指向一对特定居民。双方同时点“邀请”不会被解释为同意搬家。
function kinAction(g, b, s, t, a, log) {
  const pending = b.invitations.find(i => between(i, s, t))
  const close = () => { b.invitations = b.invitations.filter(i => i !== pending) }
  if (a.type === 'decline') {
    requireThat(pending, '没有需要处理的寻亲邀请')
    close()
    log(g, s, '已取消这次寻亲邀请。')
    log(g, t, shop(s) + '暂时搁下了寻亲的事。')
    return
  }
  if (a.accept === undefined) {
    requireThat(!pending, '已有寻亲邀请，请先核实再决定')
    const pair = match(g, s, t)
    requireThat(pair, '尚无线索相符的亲属')
    const [host, guest] = pair
    canMeet(s, host)
    requireThat(s.residents.length < 2 + 2 * s.buildings.bed, '先腾出床位再邀请家人')
    b.invitations.push({ from: s.id, to: t.id, host: host.id, guest: guest.id, day: g.day, id: ++b.serial })
    log(g, s, host.name + '把寻亲启事托人带去' + shop(t) + '，盼着回信。')
    log(g, t, guest.name + '接到' + shop(s) + '的寻亲回信，想核实后搬去团聚。')
    return
  }
  requireThat(pending?.id === a.accept && pending?.to === s.id, '寻亲邀请已变更')
  const pair = match(g, t, s, pending)
  requireThat(pair, '无法核实两地人员，请撤回邀请')
  const [host, guest] = pair
  canMeet(s, guest)
  requireThat(!guest.plans?.length, '当事人想先兑现给本店的承诺')
  canMeet(t, host)
  requireThat(t.residents.length < 2 + 2 * t.buildings.bed, '亲属所在的店已住满')
  close()
  b.reunions.push({ ...pending, met: g.day })
  s.residents.splice(s.residents.indexOf(guest.id), 1)
  t.residents.push(guest.id)
  guest.store = t.id
  guest.task = '自主'
  const text = guest.name + '从' + shop(s) + '走到' + shop(t) + '，与' + host.name + '团聚。'
  for (const [person, other] of [[guest, host], [host, guest]]) {
    person.memories.push({ type: 'reunion', actors: [person.id, other.id], day: g.day, text })
    person.relations[other.id] = Math.min(10, person.relations[other.id] + 1)
    if (person.wish === '与失散的家人取得联系') person.wish = '和家人一起吃顿团圆饭'
  }
  log(g, s, text)
  log(g, t, text)
}

export function social(g, s, a, log) {
  requireThat(active(g, s.id) && g.stores[s.id] === s, '尚未在街区落脚')
  const b = g.street ?? empty()
  const { type, to, give, want, item } = a
  if (type === 'offer') {
    requireThat(isItem(give) && isItem(want) && give !== want, '请选择两种不同的物资')
    requireThat(s.stock[give] > 0 && s.stock[want] < capacity(s), '请确认余量和仓位')
    b.offers[s.id] = { give, want, id: ++b.serial }
    log(g, s, '已挂单，用一份' + labels[give] + '换一份' + labels[want] + '。')
  } else if (type === 'cancel') {
    requireThat(b.offers[s.id], '本店没有挂单')
    delete b.offers[s.id]
    log(g, s, '已取下交换单。')
  } else if (type === 'donate') {
    requireThat(!streetLit(g), '街角路灯已修好')
    requireThat(s.stock.wood > 0, '还需要一份建材')
    s.stock.wood--
    b.progress++
    b.contributions[s.id] = (b.contributions[s.id] ?? 0) + 1
    log(g, s, '给街角路灯添了一份建材。')
    if (b.progress === socialRules.lampCost) {
      for (const t of g.stores) if (t.profile) log(g, t, '街角的太阳能路灯修好了，夜里也能看清回家的路。')
    }
  } else {
    requireThat(active(g, to) && to !== s.id, '店号无效')
    const t = g.stores[to]
    if (type !== 'unblock') requireThat(visible(b, s, t), '无法与这家店互动')
    switch (type) {
      case 'block':
        ;(b.blocks[s.id] ??= []).push(to)
        b.invitations = b.invitations.filter(i => !between(i, s, t))
        log(g, s, '已屏蔽' + shop(t) + '。')
        break
      case 'unblock':
        requireThat(b.blocks[s.id]?.includes(to), '未屏蔽这家店')
        b.blocks[s.id] = b.blocks[s.id].filter(id => id !== to)
        log(g, s, '已取消屏蔽' + shop(t) + '。')
        break
      case 'report':
        requireThat(!b.reports.some(r => r.from === s.id && r.to === to), '已有待处理的举报')
        b.reports.push({ from: s.id, to, day: g.day })
        log(g, s, '已记录对' + shop(t) + '的举报，等待人工处理。')
        break
      case 'kin':
      case 'decline':
        kinAction(g, b, s, t, a, log)
        break
      case 'gift': {
        const count = sentToday(g, b, s)
        requireThat(count < socialRules.dailyGifts, '今天的赠送次数已用完')
        canSend(s, t, item)
        s.stock[item]--
        t.stock[item]++
        b.gifts[s.id] = { day: g.day, count: count + 1 }
        log(g, s, '给' + shop(t) + '送去一份' + labels[item] + '。')
        log(g, t, '收到' + shop(s) + '送来的一份' + labels[item] + '。')
        break
      }
      case 'trade': {
        const o = b.offers[to]
        requireThat(o && a.id === o.id, '交换单已变更或成交')
        canSend(s, t, o.want)
        canSend(t, s, o.give)
        s.stock[o.want]--
        t.stock[o.want]++
        t.stock[o.give]--
        s.stock[o.give]++
        delete b.offers[to]
        log(g, s, '向' + shop(t) + '交出一份' + labels[o.want] + '，换回一份' + labels[o.give] + '。')
        log(g, t, shop(s) + '接下挂单，用一份' + labels[o.want] + '换走一份' + labels[o.give] + '。')
        break
      }
      default: throw Error('不支持的邻里操作')
    }
  }
  g.street = b
}

// 存档断言。团聚是历史，不要求两位成员此后永远同住或存活。
export function checkSocial(g) {
  const b = g.street
  if (b === undefined) return true
  const natural = n => Number.isSafeInteger(n) && n >= 0
  const inPast = day => natural(day) && day <= g.day
  const seen = new Set()
  const unique = id => {
    requireThat(natural(id) && id > 0 && id <= b.serial && !seen.has(id), '重复或非法的街区单号')
    seen.add(id)
  }
  requireThat(natural(b.serial), '街区流水号非法')
  for (const table of [b.blocks, b.gifts, b.offers, b.contributions]) {
    for (const key of Object.keys(table)) {
      requireThat(String(+key) === key && active(g, +key), '街区记录指向未开门的店')
    }
  }
  let contributed = 0
  for (const n of Object.values(b.contributions)) {
    requireThat(natural(n), '建材投入异常')
    contributed += n
  }
  requireThat(contributed === b.progress && contributed <= socialRules.lampCost, '街灯工程账实不符')
  for (const { give, want, id } of Object.values(b.offers)) {
    unique(id)
    requireThat(isItem(give) && isItem(want) && give !== want, '交换单物资异常')
  }
  for (const { count, day } of Object.values(b.gifts)) {
    requireThat(natural(count) && count <= socialRules.dailyGifts && inPast(day), '赠送频次异常')
  }
  for (const [from, list] of Object.entries(b.blocks)) {
    requireThat(new Set(list).size === list.length &&
      list.every(id => active(g, id) && id !== +from), '屏蔽记录异常')
  }
  for (const row of [...b.reports, ...b.invitations, ...b.reunions]) {
    requireThat(active(g, row.from) && active(g, row.to) && row.from !== row.to && inPast(row.day), '街区事件来源异常')
  }
  const pending = new Set()
  for (const i of b.invitations) {
    const key = [i.to, i.from].sort().join('-')
    requireThat(!pending.has(key) && visible(b, g.stores[i.from], g.stores[i.to]), '重复或已屏蔽的邀请')
    pending.add(key)
  }
  for (const i of [...b.invitations, ...b.reunions]) {
    unique(i.id)
    const a = g.people.find(p => p.id === i.host)
    const c = g.people.find(p => p.id === i.guest)
    requireThat(a?.family.includes(i.guest) && c?.family.includes(i.host), '亲属记录不一致')
  }
  for (const i of b.reunions) {
    requireThat(inPast(i.met) && i.met >= i.day, '团聚时间错误')
  }
  return true
}
