import { events as local } from './sim-events.js'
import { bulletins, reactions } from './sim-street.js'

export const events = [...local, ...reactions]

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
const streetOnly = e => !!e.from || Object.prototype.hasOwnProperty.call(openDay, e.id)
export const canClaim = (e, street, day) => !streetOnly(e) ||
  (day >= (openDay[e.id] ?? 0) && !street.claims.includes(e.id))

// 留言板抄件沿环形街道每日送到下一家。核实消息到达后，过期传闻不得再作行动依据。
function delivered(b, store, day, size) {
  const distance = Math.abs(b.store - store)
  return day - b.day >= Math.max(1, Math.min(distance, size - distance))
}
function matches(e, b, store, day, size) {
  return b.store !== store && e.from.includes(b.type) && b.kind === e.reads &&
    delivered(b, store, day, size) && day - b.day <= 16
}
export function read(e, street, store, day, size, blocks) {
  if (!e.from) return null
  // 也过滤经第三店转述的消息，避免被屏蔽店通过另一个来源间接传播。
  function visible(b) {
    if (!blocks) return true
    while (b) {
      if (blocks[b.store]?.includes(store) || blocks[store]?.includes(b.store)) return false
      const ref = street.history[b.seq].ref
      b = ref === null ? null : street.history[ref]
    }
    return true
  }
  for (let i = street.board.length - 1; i >= 0; i--) {
    const b = street.board[i]
    if (!matches(e, b, store, day, size) || !visible(b)) continue
    if (b.kind === 'rumor' && street.board.some(n =>
      n.type === 'northDesk' && delivered(n, store, day, size) && visible(n))) continue
    return b
  }
}

export function publish(street, e, r) {
  if (streetOnly(e)) street.claims.push(e.id)
  const notice = bulletins[e.id]
  if (notice) street.board.push({
    seq: r.seq, type: e.id, day: r.day, store: r.store, kind: notice.kind, note: notice.note
  })
}

export const readable = (e, p, q, ref) => (ref
  ? '在街坊留言板看到第' + (ref.store + 1) + '号店的' +
    (ref.kind === 'rumor' ? '未核消息' : '公开记录') + '「' + ref.note + '」'
  : '') + (p.name + '为了' + e.motivation + '，' + e.action + '。' + e.effect + '。')
  .replace(/@/g, p.name).replace(/#/g, q?.name ?? '')

// 交互存档单独保存故事顺序。旧版没有可靠的时间和来源，历史保留但不补造公告。
function empty(legacy) {
  const claims = []
  for (const played of legacy) {
    for (const id of played) {
      const e = catalogue.get(id)
      if (!e?.story || e.from) throw Error('旧档故事记录无效')
      if (streetOnly(e) && !claims.includes(id)) claims.push(id)
    }
  }
  return { legacy, claims, board: [], history: [] }
}

export function notices(g) {
  if (!g.notices) g.notices = empty(g.stores.map(s => [...(s.played ?? [])]))
  return g.notices
}

export function rememberStory(g, s, e, memory, cause, ref) {
  const street = notices(g)
  const r = { seq: street.history.length, day: g.day, type: e.id, store: s.id,
    cause: cause?.notice ?? null, ref: ref?.seq ?? null }
  memory.notice = r.seq
  street.history.push(r)
  publish(street, e, r)
}

// 屏蔽关系可随时改变，复核历史只检查当时的合法来源、递送与顺序，不据现状改写历史。
export function checkBoard(g) {
  const memories = new Map()
  for (const p of g.people) {
    for (const m of p.memories) {
      if (m.notice === undefined) continue
      if (memories.has(m.notice) || m.actors[0] !== p.id) throw Error('故事归属错误')
      memories.set(m.notice, m)
    }
  }
  const street = g.notices
  if (!street) {
    if (memories.size || g.stores.some(s => s.played?.some(id => catalogue.get(id)?.from))) {
      throw Error('留言板缺失')
    }
    return true
  }
  if (!Array.isArray(street.legacy) || street.legacy.length !== g.stores.length ||
      !Array.isArray(street.history) || street.history.length !== memories.size) throw Error('留言板记录缺失')
  const replay = empty(street.legacy)
  const played = street.legacy.map(ids => [...ids])
  const resolved = new Set(), previous = []
  let last = -1
  for (const [seq, r] of street.history.entries()) {
    const s = g.stores[r.store], e = catalogue.get(r.type), m = memories.get(seq)
    if (!s?.profile || s.id !== r.store || seq !== r.seq || !e?.story || !m ||
        m.day !== r.day || m.type !== r.type || r.day < last || r.day > g.day ||
        r.day < (previous[r.store] ?? -2) + 2 || played[r.store].includes(e.id) ||
        !canClaim(e, replay, r.day)) throw Error('留言板来源或顺序错误')
    if (e.after) {
      const cause = memories.get(r.cause)
      if (!cause || r.cause >= seq || cause.type !== e.after || cause.actors[0] !== m.actors[0] ||
          street.history[r.cause].store !== r.store || r.day - cause.day > 12 ||
          resolved.has(r.cause)) throw Error('亲历事件因果错误')
      resolved.add(r.cause)
    } else if (r.cause !== null) throw Error('非法亲历记忆')
    const source = replay.board.find(b => b.seq === r.ref)
    if (e.from ? !source || !matches(e, source, r.store, r.day, g.stores.length) : r.ref !== null) {
      throw Error('跨店事件引用无效')
    }
    const [p, q] = m.actors.map(id => g.people.find(actor => actor.id === id))
    if (m.text !== readable(e, p, q, source)) throw Error('留言板记忆与事实不符')
    publish(replay, e, r)
    played[r.store].push(e.id)
    previous[r.store] = last = r.day
  }
  for (const s of g.stores) {
    if (JSON.stringify(played[s.id]) !== JSON.stringify(s.played ?? [])) throw Error('店内故事与留言板不一致')
  }
  if (JSON.stringify(replay.board) !== JSON.stringify(street.board) ||
      JSON.stringify(replay.claims) !== JSON.stringify(street.claims)) throw Error('留言板内容失真')
  return true
}
