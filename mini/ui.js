import { appearance } from '../client/avatar.js'
import { drawScene } from '../client/scene.js'
import { labels } from '../core/rules.js'
import { menu, player, randomize } from './menus.js'
import { shareCard } from './share.js'
import { storage } from './session.js'

const ink = '#213836', paper = '#fff6df', sage = '#d5e0c8'
const green = '#2d6255', gold = '#f4be66', terra = '#a33d25'

export function run(host, session, online) {
  const canvas = host.createCanvas()
  const c = canvas.getContext('2d')
  const prefs = storage(host, 'changming/v1/options')
  let options = {}
  try { options = prefs.read() || {} } catch {}
  let w, h, zoom, top, bottom, buttons
  let s, draft = player(), stack = [], busy = false, warning = '', retry = false
  let dirty = true, visible = true, audio, last = 0
  const active = () => stack[stack.length - 1]
  function resize() {
    const info = host.getWindowInfo?.() || host.getSystemInfoSync()
    const dpr = Math.min(info.pixelRatio || 1, 2)
    const { windowWidth: width, windowHeight: height, safeArea } = info
    const capsule = host.getMenuButtonBoundingClientRect?.() || host.getMenuButtonLayout?.()
    zoom = Math.min(1.45, Math.max(1, width/420), height/550)
    w = width / zoom; h = height / zoom
    top = Math.max(safeArea?.top || 0, capsule?.bottom || 42) / zoom + 4
    bottom = Math.min(h, (safeArea?.bottom || height) / zoom) - 8
    canvas.width = Math.floor(width*dpr); canvas.height = Math.floor(height*dpr)
    c.scale(zoom*dpr, zoom*dpr)
    dirty = true
  }
  function open(key, arg) {
    if (key === '角色资料' && s) draft = player(s.profile)
    stack.push({ key, arg, page: 0 })
    dirty = true
  }
  function ring() {
    if (!options.sound || !host.createInnerAudioContext) return
    try {
      if (!audio) {
        audio = host.createInnerAudioContext()
        audio.src = 'bell.wav'
      }
      audio.stop()
      audio.play()
    } catch { warning = '音效暂不可用' }
  }
  function toggle(key) {
    options[key] = !options[key]
    try { prefs.write(options) } catch { warning = '设置仅本次生效' }
    if (key === 'sound') ring()
  }
  async function commit(cmd) {
    if (busy) return
    busy = true; retry = false; warning = ''; dirty = true
    try {
      s = await session(cmd)
      stack = []
      if (cmd) ring()
      if (s?.trip) open('在外')
      else if (s?.story && cmd?.type === 'talk') open('故事')
      else if (s && cmd?.type === 'rest') open('店志')
    } catch (e) {
      warning = e.message || '操作失败'
      retry = !e.rule
    } finally { busy = false; dirty = true }
  }
  function nickname() {
    const fallback = () => { warning = '键盘不可用，可选择随机组合'; dirty = true }
    if (host.showKeyboard && host.onKeyboardConfirm) {
      host.showKeyboard({ defaultValue: draft.nickname, maxLength: 10, multiple: false,
        confirmHold: false, confirmType: 'done', fail: fallback })
    } else fallback()
  }
  const platform = typeof wx !== 'undefined' && host===wx ? 'wx' :
    typeof tt !== 'undefined' && host===tt ? 'tt' : null
  const share = online && platform && shareCard(host,platform)
  const ui = { open, commit, nickname, toggle, online, share:share && (() => {
    if (active()?.key !== '分享游戏' || s?.permissions?.share !== true) return
    stack.pop()
    try { share() } catch { warning = '暂时无法打开分享面板' }
  }) }
  host.onKeyboardConfirm?.(({ value }) => {
    if (active()?.key === '角色资料') draft.nickname = value.trim().slice(0, 10)
    dirty = true
  })

  function box(x, y, width, height, color, r = 0) {
    c.fillStyle = color
    if (!r) return c.fillRect(x, y, width, height)
    const a = x+width, b = y+height
    c.beginPath()
    c.moveTo(x+r, y); c.lineTo(a-r, y); c.quadraticCurveTo(a,y,a,y+r)
    c.lineTo(a,b-r); c.quadraticCurveTo(a,b,a-r,b)
    c.lineTo(x+r,b); c.quadraticCurveTo(x,b,x,b-r)
    c.lineTo(x,y+r); c.quadraticCurveTo(x,y,x+r,y)
    c.fill()
  }
  function text(value, x, y, size, color, max, align = 'left', bold = false) {
    c.fillStyle = color
    c.textAlign = align; c.textBaseline = 'middle'
    c.font = (bold ? 'bold ' : '') + size + 'px sans-serif'
    c.fillText(String(value), x, y, max)
  }
  function lines(value, size, width) {
    c.font = size + 'px sans-serif'
    let row = ''
    const result = []
    for (const char of String(value)) {
      if (row && c.measureText(row + char).width > width) {
        result.push(row); row = ''
      }
      row += char
    }
    return [...result, row]
  }
  function tap(x, y, width, height, handle) { buttons.push({ x, y, width, height, handle }) }
  function button(label, x, y, width, handle, bg = sage, color = ink) {
    box(x, y, width, 46, bg, 9)
    text(label, x + width/2, y+23, 16, color, width-10, 'center', true)
    tap(x, y, width, 46, handle)
  }

  function header() {
    box(0,0,w,top+82,ink)
    text(s.date + '  ·  ' + s.hour + ' 时   ' + s.weather, 15,top+14,15,paper,w*.59)
    text('防护 ' + s.guard + ' / 风险 ' + s.danger, w-15,top+14,14,gold,w*.33,'right')
    const cell = (w-20)/4
    Object.entries(labels).forEach(([k,v], i) => {
      const x = 10 + (i%4)*cell, y = top+41+Math.floor(i/4)*24
      text(v, x+4, y, 13, sage, cell*.55)
      text(s.stock[k], x+cell-5, y, 16, paper, cell*.35, 'right', true)
    })
  }
  function home() {
    const y = bottom-224
    box(0,y,w,h-y,paper,0)
    const latest = s.log[s.log.length-1]?.text || '第一位访客已经到了。'
    const goals = [['admit','收留一位街坊'], ['explore','带回物资'], ['exchange','完成交换'], ['build','修复设施']]
    const todo = goals.find(([key]) => !s.goals[key])
    text(s.story ? '待决定 · ' + s.story.title : todo ? '初来乍到 · ' + todo[1] : '长明便利店 · 第 ' + (s.day+1) + ' 天',
      15,y+23,16,terra,w-110,'left',true)
    text('查看店志  ›', w-15,y+23,14,green,84,'right')
    const summary = lines(latest, 15, w-30)
    summary.slice(0,2).forEach((v,i) => text(v + (i && summary.length>2 ? '…' : ''),15,y+49+21*i,15,ink,w-30))
    tap(w-106,y,106,84,() => open('店志'))
    tap(0,y,w-106,84,() => open(s.story ? '故事' : '店志'))
    const cell = (w-18)/4
    ;['来客','探索','建设','生产','街坊','邻里','设置','过夜'].forEach((key,i) => {
      button(key,12+i%4*cell,y+89+52*Math.floor(i/4),cell-6,() => open(key),
        i===0 ? gold : i===7 ? green : sage, i===7 ? paper : ink)
    })
    text(online ? '街区联机  ·  服务器保存' : '单机调试  ·  本机保存',w/2,bottom-12,13,green,w-30,'center')
  }
  function start() {
    const y = bottom-209
    box(0,y,w,h-y,paper)
    text('末日不打烊',18,y+36,29,ink,w-38,'left',true)
    text('2030 年 12 月 1 日  ·  停电后的第 91 天',18,y+72,15,green,w-36)
    button('创建店主',15,y+94,w-30,() => open('角色资料'),green,paper)
    button('随机开局',15,y+149,w/2-19,() => commit(randomize({})))
    button('跳过设置',w/2+4,y+149,w/2-19,() => commit({}),gold)
    text(online ? '联机测试' : '单机调试',w-18,y+36,14,green,80,'right')
  }
  function portrait(character, x, y) {
    const { skin, outfit, hairColor, hair, elder, look } = appearance(character)
    const disc = (dx, dy, r, color) => {
      c.fillStyle = color
      c.beginPath(); c.arc(x+dx, y+dy, r, 0, 2*Math.PI); c.fill()
    }
    disc(0,0,23,sage)
    if (hair === '长发') box(x-14,y-9,28,29,hairColor,8)
    if (hair === '马尾') disc(12,-9,7,hairColor)
    box(x-15,y+9,30,13,outfit,6)
    box(x-4,y+6,8,7,skin,4)
    disc(0,-5,14,hairColor)
    disc(0,-1,12,skin)
    box(x-11,y-16,22,9,hairColor,4)
    if (hair === '卷发') {
      for (let i=-1;i<=1;i++) disc(i*9,-12,6,hairColor)
    } else disc(-6,-10,5,hairColor)
    for (const dx of [-5,5]) {
      if (look.includes('眼镜')) {
        disc(dx,-1,4,ink)
        disc(dx,-1,3,paper)
      }
      disc(dx,-1,1.5,ink)
      if (elder) box(x+dx-2,y-6,4,1,hairColor)
    }
    box(x-2,y+4,5,1.4,'#8b4736')
  }
  function visit(neighbor) {
    const side = Math.min(w, (bottom-top-150)*390/370)
    const height = side*370/390
    const y = top + (bottom-top-height-100)/2
    text('第 ' + (neighbor.id+1) + ' 店 · 参观',w/2,y-22,19,paper,w-32,'center',true)
    c.save()
    c.translate((w-side)/2,y)
    drawScene(c,side,height,{ buildings:neighbor.buildings, layout:neighbor.layout, coop:neighbor.coop,
      weather:s.weather, hour:s.hour, lit:s.lit, trip:true },0)
    c.restore()
    text('公开设施与布局 · 不展示人物和库存',w/2,y+height+26,15,paper,w-30,'center')
    button('返回邻店',15,bottom-46,w-30,() => stack.pop(),gold)
  }
  function sheet() {
    buttons = []
    const scene = active()
    if (scene.key === '参观') return visit(scene.arg)
    const {title,items} = menu(s, scene, draft, options, ui)
    const base = top + (s ? 82 : 0)
    let y = base
    const limit = bottom-y-113
    const pages = [[]]
    let used = 0
    for (const item of items) {
      const rows = item.handle ? [] : lines(item.text,15,w-52)
      const height = item.handle ? (item.detail ? 68 : 52) : 20 + rows.length*21
      if (used && used+height>limit) { pages.push([]); used=0 }
      pages[pages.length-1].push({ ...item, rows, height })
      used+=height
    }
    scene.page = Math.min(scene.page,pages.length-1)
    if (pages.length === 1) {
      y = Math.max(base, bottom-used-78)
      if (y>base) {
        backdrop(base, y, 0)
        box(0,base,w,y-base,'rgba(12,32,35,.26)')
      }
    }
    if (s) header()
    box(0,y,w,h-y,paper)
    const face = scene.key==='角色资料' ? draft : scene.key==='来客' ? s.visitor : scene.key==='档案' ? scene.arg : null
    if (face) portrait(face,38,y+28)
    text(title,face?72:17,y+29,21,ink,w-(face?170:118),'left',true)
    if (scene.key !== '在外')
      button('返回',w-88,y+5,73,() => stack.pop())
    let pos = y+58
    for (const item of pages[scene.page]) {
      const { text: label, rows, height, handle, detail, hot } = item
      if (handle) {
        box(14,pos,w-28,height-6,hot ? green : sage,9)
        text(label,28,pos+(detail?20:23),16,hot ? paper : ink,w-64,'left',true)
        if (detail) text(detail,28,pos+44,14,hot ? paper : green,w-64)
        tap(14,pos,w-28,height-6,handle)
      } else rows.forEach((v,i) => text(v,26,pos+18+i*21,15,ink,w-52))
      pos += height
    }
    if (pages.length>1) {
      if (scene.page>0) button('上一页',14,bottom-46,96,()=>scene.page--)
      text((scene.page+1)+' / '+pages.length,w/2,bottom-23,15,green,70,'center')
      if (scene.page+1<pages.length) button('下一页',w-110,bottom-46,96,()=>scene.page++,green,paper)
    }
  }
  function backdrop(from, to, time) {
    const preview = { profile:draft, buildings:{}, stock:{power:1} }
    c.save()
    c.translate(0,from)
    drawScene(c,w,Math.max(60,to-from),s || preview,options.still ? 0 : time)
    c.restore()
  }
  function paint(now) {
    buttons = []
    box(0,0,w,h,ink)
    if (!active()) {
      const startY = s ? top+82 : 0, endY = bottom - (s ? 224 : 209)
      backdrop(startY,endY,now)
      if (s) { header(); home() }
      else start()
    } else sheet()
    if (warning || busy) {
      buttons = []
      box(0,0,w,h,'rgba(9,27,28,.65)')
      const rows = lines(busy ? '正在读取进度…' : warning,16,w-84)
      const y = h/2 - 62 - rows.length*11
      box(24,y,w-48,108+rows.length*22,paper,16)
      rows.forEach((v,i) => text(v,w/2,y+32+22*i,16,ink,w-84,'center'))
      if (!busy) button(retry ? '重试同步' : '知道了',42,y+44+rows.length*22,w-84,() => {
        warning = ''
        if (retry) commit()
      },green,paper)
    }
  }
  function frame() {
    const now = Date.now()
    if (visible && (dirty || (!options.still && !active() && now-last>65))) {
      paint(now); last = now; dirty = false
    }
    requestAnimationFrame(frame)
  }
  resize()
  host.onWindowResize?.(resize)
  host.onTouchEnd(({ changedTouches }) => {
    if (busy || dirty || !visible || !changedTouches?.length) return
    const t = changedTouches[0]
    const px = (t.clientX ?? t.screenX) / zoom, py = (t.clientY ?? t.screenY) / zoom
    const hit = buttons.find(b => px>=b.x && px<=b.x+b.width && py>=b.y && py<=b.y+b.height)
    if (hit) { hit.handle(); dirty = true }
  })
  host.onHide(() => { visible=false; audio?.stop() })
  host.onShow(() => {
    visible=true; dirty=true
    if (online && s && !active() && !busy && !warning) commit()
  })
  commit()
  requestAnimationFrame(frame)
}
