import { appearance } from './avatar.js'

// 长明便利店。坐标以店内后墙拐角为原点，x 向右下、y 向左下、z 向上。
// 环境装饰使用固定序列，重绘和动效不会消耗世界随机数。
export function drawScene(c, width, height, state, time = 0) {
  c.save()
  // 长屏优先延伸街景，保留整间店。短屏先裁掉下方车道。
  const scale = Math.max(width / 390, Math.min(width / 344, height / 370))
  const extra = height / scale - 370
  const offset = extra >= 0 ? extra * .52 : extra * .25
  const top = Math.min(0, -offset)
  const span = Math.max(370, height / scale)
  c.translate((width - scale * 390) / 2, offset * scale)
  c.scale(scale, scale)
  c.lineJoin = c.lineCap = 'round'
  const { buildings: b = {}, weather = '', hour = 8, profile = {}, residents = [] } = state
  const layout = state.layout?.length === 3 ? state.layout : ['shelf','bench','garden']
  const rain = /雨/.test(weather), snow = /雪/.test(weather)
  const night = hour >= 19 || hour < 6
  const dusk = (hour >= 16 || hour < 8) && !night
  const lit = state.stock?.power > 0
  const t = time * .001
  const { cos, sin, PI, floor, abs } = Math
  let random = 422
  const rand = () => (random = random * 16807 % 2147483647) / 2147483647
  const one = a => a[floor(rand() * a.length)]
  const pos = (x, y, z = 0) => [195 + x - y, 112 + (x + y) / 2 - z]
  const rect = (x, y, w, h, color) => {
    c.fillStyle = color
    c.fillRect(x, y, w, h)
  }
  function path(points, color, lineWidth = 0) {
    c.beginPath()
    c.moveTo(points[0], points[1])
    for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1])
    if (lineWidth) {
      c.lineWidth = lineWidth
      c.strokeStyle = color
      c.stroke()
    } else {
      c.closePath()
      c.fillStyle = color
      c.fill()
    }
  }
  const line = (x, y, u, v, color, w = 1) => path([x, y, u, v], color, w)
  function oval(x, y, w, h, color) {
    c.save()
    c.translate(x, y)
    c.scale(w, h)
    c.beginPath()
    c.arc(0, 0, 1, 0, 2 * PI)
    c.fillStyle = color
    c.fill()
    c.restore()
  }
  function fade(x, y, u, v, a, d) {
    const gradient = c.createLinearGradient(x, y, u, v)
    gradient.addColorStop(0, a)
    gradient.addColorStop(1, d)
    return gradient
  }
  function halo(x, y, r, color) {
    const g = c.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, color)
    g.addColorStop(1, 'rgba(252,176,71,0)')
    rect(x - r, y - r, 2 * r, 2 * r, g)
  }
  function surface(x, y, z, side, fn) {
    c.save()
    c.translate(...pos(x, y, z))
    if (side === 'top') c.transform(1, .5, -1, .5, 0, 0)
    else c.transform(1, side === 'left' ? .5 : -.5, 0, 1, 0, 0)
    fn()
    c.restore()
  }
  function box(x, y, z, w, d, h, top, left = '#866044', right = '#593c37') {
    const [u, v] = pos(x, y, z + h)
    const a = u + w, q = v + w / 2, l = u - d, r = v + d / 2
    const f = a - d, g = q + d / 2
    path([l,r, f,g, f,g+h, l,r+h], left)
    path([f,g, a,q, a,q+h, f,g+h], right)
    path([u,v, a,q, f,g, l,r], top)
  }
  function shadow(x, y, w, d, z = 0) {
    surface(x, y, z, 'top', () => {
      rect(-3, 0, w + 8, d + 4, 'rgba(58,30,30,.16)')
      rect(0, 0, w + 2, d + 2, 'rgba(58,30,30,.27)')
    })
  }
  function wires(x, y, u, v, slack, color, thickness = 1) {
    c.strokeStyle = color
    c.lineWidth = thickness
    c.beginPath()
    c.moveTo(x, y)
    c.quadraticCurveTo((x + u) / 2, (y + v) / 2 + slack, u, v)
    c.stroke()
  }
  function lettering(text, x, y, size, color) {
    c.font = 'bold ' + size + 'px sans-serif'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillStyle = color
    c.fillText(text, x, y)
  }
  const dark = '#282f34'
  function foliage(x, y, r, colors = ['#283f39','#3e6250','#758351','#9eab60']) {
    for (let i = 0; i < 4; i++) {
      for (let k = 0; k < 7; k++) {
        const w = r * (.1 + rand() * .27)
        const dx = x + (rand() - .5) * r * (1.8 - .18 * i)
        const dy = y + r * (.35 * rand() - .25 * i)
        oval(dx, dy, w, w * .85, colors[i])
      }
    }
    if (r > 10) for (let i = 0; i < 28; i++) {
      const u = x + (rand() * 1.4 - .7) * r, v = y - rand() * r * .86
      const w = r * (.06 + rand() * .09), h = w * (rand() - .5) * 2
      path([u,v,u+w,v+h,u+.35*w,v-.6*w], one(['rgba(248,214,97,.44)','rgba(28,57,50,.44)']))
    }
  }

  // 远处老居民楼，明暗交错的防盗窗、空调外机和雨水管。
  function flats(x, y, side, bays, light) {
    c.save()
    c.transform(side, .44, 0, 1, x, y)
    const wall = light ? '#868d81' : '#586d74'
    rect(0, -260, 48 * bays, 260, wall)
    for (let i = 0; i < bays; i++) {
      const u = i * 48
      rect(u, -240, 2, 240, '#52666a')
      for (let j = -4; j < 0; j++) {
        const v = j * 61
        rect(u, v, 48, 4, '#4a5c60')
        rect(u, v, 48, 1, '#989e90')
        rect(u + 7, v + 9, 30, 34, '#3d5058')
        for (let k = 0; k < 3; k++) {
          const a = u + 9 + k * 9
          const glass = night && (a + j) % 7 === 1 ? '#e0ad57' : one(['#60727a','#344959','#425863'])
          rect(a, v + 11, 8, 20, glass)
          rect(a, v + 32, 8, 9, '#4c656a')
          rect(a, v + 11, 1, 30, '#9da396')
        }
        rect(u + 5, v + 43, 34, 4, '#42565d')
        rect(u + 5, v + 43, 34, 1.5, '#a0aaa0')
        if (rand() > .5) {
          rect(u + 1, v + 35, 18, 14, '#3f575c')
          rect(u, v + 33, 18, 12, '#a1a396')
          oval(u + 7, v + 39, 4.7, 4.7, '#536267')
          for (let a = 0; a < 4; a++) rect(u + 12, v + 36 + 2 * a, 4, .7, '#656e68')
        }
        for (let k = 0; k < 7; k++) {
          rect(u + rand() * 42, v + 47, rand() * 6, rand() * 11, 'rgba(52,65,65,.23)')
        }
      }
    }
    c.restore()
  }
  rect(0, top, 390, span, '#344852')
  flats(115, 19, 1, 6, false)
  flats(200, 28, -1, 5, true)
  flats(65, 86, -1, 2, false)
  flats(300, 64, 1, 2, true)
  rect(0, top, 390, 193 - top, fade(0, 0, 0, 170, 'rgba(187,209,202,.34)', 'rgba(55,79,87,.33)'))
  if (top < -12) {
    for (let i = 0; i < 3; i++) wires(-10, -92 + i * 6, 430, -131, 80 + 17 * i, '#3b4c51', 1.25)
    rect(317, -99, 6, 143, '#626e6d')
    rect(316, -99, 1, 143, '#99a598')
    line(306, -89, 332, -80, '#425257', 3)
  }
  for (let i = 0; i < 3; i++) wires(-5, i * 7, 320, -55, 95 + i * 26, '#394d52', .8)
  for (let i = 0; i < 4; i++) wires(320, -45, 395, 93 + i * 7, 1, '#354a50', .8)
  foliage(23, 106, 27)
  foliage(63, 94, 17)
  foliage(356, 130, 25)
  foliage(387, 104, 28)

  // 破损的地砖与柏油路。
  surface(-40, -40, -11, 'top', () => {
    rect(0, 0, 267, 243, '#616967')
    for (let i = 0; i < 11; i++) for (let j = 0; j < 10; j++) {
      rect(i * 24, j * 24, 23.2, 23.2, one(['#7b8580','#888d81','#81897e','#858b80']))
    }
    rect(259, 0, 3, 390, '#acaf98')
    rect(0, 240, 262, 6, '#afb1a2')
    rect(0, 246, 264, 5, '#536368')
    for (let i = 0; i < 5; i++) rect(43 + i * 69, 277, 42, 3, '#908a66')
    for (let i = 0; i < 8; i++) rect(229, 290 + i * 18, 80, 9, '#8b9690')
    for (let i = 0; i < 24; i++) {
      const x = rand() * 360, y = rand() * 330
      path([x,y, x+3,y+6, x-2,y+14, x+8,y+24, x+6,y+31], 'rgba(29,44,47,.42)', .9)
    }
    for (let i = 0; i < 250; i++) {
      rect(rand() * 390, rand() * 370, 2 + rand() * 4, .7 + rand() * 2,
        one(['#515d5b','#a18d52','#c09053','#8c8358','rgba(37,56,58,.52)']))
    }
  })
  for (let i = 0; i < 8; i++) {
    const x = rand() * 390, y = 307 + rand() * 63
    oval(x, y, 20 + rand() * 48, 2 + rand() * 4, 'rgba(115,149,156,.29)')
    line(x + 10, y, x + 30, y, '#839799', .6)
  }
  rect(0, top, 390, span, 'rgba(24,49,62,.21)')

  // 基座、地板与墙面。
  shadow(-5, -4, 172, 175, -11)
  box(-4, -4, -11, 168, 168, 10, '#b8b09c', '#76675d', '#594b43')
  box(-4, -4, -5, 168, 168, 3, '#9b8b71', '#978573', '#746658')
  surface(0, 0, 0, 'top', () => {
    rect(-3, -3, 165, 165, '#af8153')
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
      rect(i * 20, j * 20, 19.3, 19.3, one(['#edc183','#e9b77c','#e1aa70','#e1b57a']))
    }
    rect(0, 0, 160, 160, fade(0, 0, 112, 127, 'rgba(74,35,15,.54)', 'rgba(255,195,124,0)'))
    if (weather === '晴' && !night) {
      for (let i = 0; i < 5; i++) {
        const y = 60 + i * 15.6
        const u = 48 - (hour - 8) * 2
        path([u,y, u+50,y-10, u+50,y+2, u,y+12], 'rgba(255,238,137,.27)')
      }
    }
    for (let i = 0; i < 10; i++) rect(20 + i * 13, 154, 7, 1, '#b68656')
  })
  const trim = '#364044', cedar = '#9b5031'
  box(-6, -5, 0, 6, 166, 74, trim, '#2f3236', '#d19362')
  box(0, -5, 0, 161, 5, 74, trim, '#ae6748', '#2f3236')
  surface(0, 0, 73, 'left', () => {
    rect(0, 0, 160, 73, fade(0, 0, 0, 73, '#754136', '#e9a458'))
    for (let i = 0; i < 8; i++) rect(0, i * 9, 160, .65, '#8a4f36')
    rect(0, 10, 160, 3, '#633934')
  })
  surface(0, 160, 72, 'right', () => {
    rect(0, 0, 160, 72, fade(0, 0, 0, 72, '#b16944', '#ffd085'))
    rect(0, 45, 160, 27, '#974e30')
    for (let i = 0; i < 16; i++) rect(10 * i, 45, 1, 27, '#66372e')
    rect(0, 43, 160, 3, '#6b4538')
    rect(22, 10, 82, 32, '#553a32')
    for (let i = 0; i < 5; i++) {
      const x = 25 + i * 15.6
      rect(x, 12, 13.8, 27, fade(0, 12, 0, 40, '#5c8994', '#f4bc75'))
      path([x,19, x+9,12, x+13,12, x,25], 'rgba(255,241,208,.42)')
      rect(x, 30, 14, 1.3, '#694c42')
    }
    path([28,15, 40,35, 55,11, 65,34], '#cab38e', 1.5)
    rect(20, 41, 86, 2, '#ffcf82')
    rect(114, 14, 30, 26, '#714135')
    rect(117, 16, 24, 22, '#efd29a')
    rect(117, 16, 24, 5, '#b5342a')
    lettering('值班', 129, 28, 8, '#694333')
    rect(119, 34, 17, 1, '#9d7a58')
    path([16,1, 16,10, 10,12, 15,16, 9,34], '#75463a', .75)
    line(15, 16, 18, 22, '#75463a', .6)
    for (let i = 0; i < 3; i++) rect(24 + i * 4, 49, 3, 1, '#b97b50')
  })
  box(0, 0, 0, 4, 4, 75, '#b98558', '#744534', '#603432')
  box(-6, -7, 72, 10, 170, 4, '#8c9280', '#494038', '#574039')
  box(2, -7, 72, 161, 10, 4, '#b4ac8d', '#60453c', '#463538')
  box(155, -5, 0, 8, 9, 75, '#ae9876', '#714433', '#443633')
  box(-6, 154, 0, 10, 9, 75, '#c9a27a', '#784531', '#553832')

  // 塑料筐与生产设施。
  function crate(x, y, z, w, color = '#c08048') {
    shadow(x, y, w, w * .75, z)
    box(x, y, z, w, w * .75, 12, '#e4ad63', color, '#9a5b37')
    surface(x, y, z + 12, 'top', () => {
      rect(w * .47, 0, w * .13, w * .75, '#ffcf87')
    })
    surface(x, y + w * .75, z + 12, 'left', () => {
      rect(w * .47, 0, w * .13, 4, '#ffcf87')
      rect(2, 6, 6, 4, '#f8d590')
      rect(3, 7, 4, .6, '#74523c')
    })
  }
  if (b.kitchen) {
    box(5, 9, 0, 23, 32, 18, '#e9bf82')
    oval(...pos(16, 22, 20), 9, 5, '#454047')
    oval(...pos(16, 22, 22), 8, 4, '#d47938')
    for (let i = 0; i < 3; i++) {
      const a = (t * .45 + i / 3) % 1
      oval(...pos(16 + sin(a * 6) * 3, 22, 24 + a * 20), a * 5, a * 5, 'rgba(255,246,212,.48)')
    }
  } else {
    crate(7, 10, 0, 19)
    crate(9, 11, 12, 16)
    crate(8, 26, 0, 16)
  }

  function goods(x, y, w, h) {
    let i = 0
    const colors = ['#d55934','#ffc65a','#ffeeae','#356c6a','#9dbf86','#eb743b','#8abec0']
    while (i < w - 4) {
      const n = 3 + rand() * 4
      const m = h * (.46 + rand() * .54)
      const u = x + i, v = y - m
      rect(u, v, n - .7, m, one(colors))
      rect(u + .6, v + m * .42, n - 1.7, 1.8, '#f9dd9c')
      rect(u, v, n - 1, .7, '#ffd180')
      if (n < 4.5) rect(u + .7, v - 2, 1.8, 2, '#e3bc85')
      i += n
    }
  }
  function shelves(x, y, w, rows, stocked, z = 0) {
    const h = 4 + 13 * rows
    shadow(x, y, w, 13, z)
    box(x, y, z, w, 13, h, '#eeb16a', '#552f24', '#733c2c')
    surface(x, y + 13, z + h, 'left', () => {
      for (let i = 0; i < rows; i++) {
        const v = (i + 1) * 13
        goods(3, v, stocked ? w - 3 : w * (.24 + rand() * .36), 10)
        rect(0, v, w, 2.1, '#eca450')
        rect(0, v, w, .7, '#ffd788')
        for (let j = 0; j < w - 8; j += 14) rect(j + 5, v, 4, 1.5, '#fff6cb')
      }
      rect(0, 0, 2, h, '#b56936')
      rect(w - 2, 0, 2, h, '#ac622d')
      rect(w * .52, 0, 1.6, h - 2, '#ac6731')
    })
  }
  // 三个可换位区域。显示顺序与走道取决于位置，设施等级始终来自同一份存档。
  function place(slot) {
    const item = layout[slot]
    const [x,y,z,w,d] = [[47,62,0,52,16],[88,4,0,32,16],[183,69,-11,40,16]][slot]
    if (!b[item]) {
      if (slot === 0) {
        shadow(48, 63, 49, 15)
        box(48, 63, 0, 49, 15, 7, '#a26737')
        crate(50, 64, 7, 13)
      } else if (slot === 1) shelves(88, 3, 31, 3, false)
      return
    }
    if (item === 'garden') {
      if (slot === 1) surface(x, 0, 55, 'left', () => {
        rect(0, 0, w, 33, '#603a30')
        rect(2, 2, w - 4, 29, fade(0, 0, 0, 33, '#5c8994', '#f4bc75'))
        path([2,24, 23,2, 29,2, 2,30], 'rgba(255,246,209,.46)')
        rect(w / 2, 0, 1.5, 33, '#724436')
        rect(0, 25, w, 1.5, '#724436')
      })
      const [u,v,a,h] = slot === 2 ? [188,36,27,67] : [x,y,w,d]
      shadow(u, v, a, h, z)
      box(u, v, z, a, h, 9, '#c18c51')
      box(u + 2, v + 2, z + 9, a - 4, h - 4, 1, '#53332b')
      const nx = Math.floor(a / 10), ny = Math.max(1, Math.floor(h / 12))
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const [px, py] = pos(u + (i + .5) * a / nx, v + (j + .5) * h / ny, z + 11)
        if (state.crop) foliage(px, py - 2, 3 + Math.min(4, Number(state.crop) || 1))
        else oval(px, py, 4, 2, '#72402c')
      }
      return
    }
    const rack = item === 'shelf', rows = b.shelf > 1 ? 3 : 2
    if (rack) shelves(x, y, w, rows, true, z)
    else {
      shadow(x, y, w, d, z)
      box(x, y, z, w, d, 18, '#dd9a52')
      box(x + w - 16, y + 2, z + 18, 12, 8, 7, '#e46143', '#b23b2b', '#742d2a')
      line(...pos(x + 2, y + 9, z + 19), ...pos(x + 8, y + 2, z + 19), dark, 2)
      line(...pos(x + 4, y + 1, z + 19), ...pos(x + 12, y + 4, z + 19), dark, 4)
      surface(x, y + d, z + 18, 'left', () => {
        for (let i = 0; i < 2; i++) {
          rect(2, 2 + i * 7, w - 4, 6, '#a26739')
          rect(w * .5 - 3, 4 + i * 7, 6, 1.5, '#ffe19e')
        }
      })
    }
    if (slot === 2) {
      const h = rack ? 5 + 13 * rows : 32
      for (const dx of [0, w - 2]) box(x + dx, y, z, 2, 2, h, '#925431')
      box(x - 2, y - 2, z + h, w + 4, d + 3, 2, '#508379', '#316760', '#254c50')
      for (let dx = 0; dx < w; dx += 8) box(x + dx, y - 2, z + h + 2, 3, d + 3, .5, '#eac689')
    }
  }
  shelves(32, 3, 54, 4, b.shelf > 0)
  place(1)
  random = 501

  box(122, 3, 0, 31, 18, 51, '#dac9a2', '#d4ad73', '#80593f')
  surface(122, 21, 51, 'left', () => {
    rect(1, 1, 29, 7, '#be4727')
    lettering('冷 饮', 15, 4.5, 6, '#ffefaa')
    rect(2, 9, 27, 39, '#393739')
    for (let i = 0; i < 3; i++) {
      const y = 21 + 12 * i
      goods(4, y, 23, 9)
      rect(2, y, 27, 1, '#fff3bb')
    }
    rect(3, 9, 25, 38, lit ? 'rgba(78,207,215,.38)' : 'rgba(20,27,37,.48)')
    rect(15, 9, 2, 38, '#e1b671')
    rect(3, 9, 1, 38, '#ffecad')
    path([3,29, 25,9, 28,9, 3,35], 'rgba(255,255,221,.36)')
  })
  // 门头和屋顶的光伏组件。招牌下沿压在后墙横梁上。
  box(7, -8, 65, 151, 9, 28, '#83a49c', '#134a49', '#293c3f')
  surface(7, 1, 93, 'left', () => {
    rect(1, 1, 149, 24, '#ffdb94')
    rect(3, 3, 145, 20, '#215956')
    rect(1, 25, 149, 2.6, '#cd522d')
    for (let i = 0; i < 5; i++) lettering('长明便利店'[i], 41 + i * 21, 13, 17, '#ffe9ac')
    rect(8, 9, 17, 10, '#f2b55b')
    rect(11, 12, 5, 7, '#1a5553')
    rect(18, 12, 5, 4, '#1a5553')
    for (let i = 0; i < 6; i++) rect(7 + i * 3.1, 6, 3.1, 4, i % 2 ? '#eb5d36' : '#ffe7a2')
    rect(134, 7, 8, 1, '#ffd387')
    rect(134, 12, 8, 1, '#ffd387')
    rect(134, 17, 8, 1, '#ffd387')
  })
  if (b.solar) {
    box(-17, 35, 76, 22, 82, 3, '#a5b5ac')
    surface(-17, 35, 79, 'top', () => {
      for (let i = 0; i < 3; i++) for (let j = 0; j < 9; j++)
        rect(i * 7 + 1, j * 9 + 1, 6.5, 8, '#305971')
    })
  }
  if (b.bed) {
    shadow(7, 62, 25, 52)
    box(7, 62, 0, 25, 52, 9, '#c9864a')
    box(8, 62, 9, 23, 51, 4, '#ffe3a8', '#d49b62', '#c38058')
    box(10, 64, 13, 19, 10, 3, '#fff3ca', '#edc17f', '#bc8056')
    box(8, 83, 10, 24, 30, 4, '#69997d', '#547758', '#3d5846')
    box(8, 85, 11, 24, 3, 4, '#bfd08c', '#739e7a', '#496346')
  } else {
    shadow(5, 79, 20, 40)
    box(5, 79, 0, 20, 40, 13, '#be7537')
    box(6, 79, 13, 17, 9, 1, '#ffcb70')
    surface(5, 91, 13, 'top', () => {
      rect(0, 0, 20, 23, '#794630')
      for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) {
        oval(3.5 + i * 6, j * 5 + 3, 3.1, 3, one(['#b04429','#ee822c','#f6b335']))
      }
    })
  }
  if (b.clinic) {
    box(6, 123, 0, 19, 23, 31, '#ffe5a1', '#d69a5d', '#986244')
    surface(25, 146, 30, 'right', () => {
      rect(1, 1, 21, 25, '#ffeaae')
      rect(4, 9, 15, 5, '#387661')
      rect(9, 4, 5, 15, '#387661')
    })
  } else crate(8, 126, 0, 16)
  // 同行者出发之后不再显示在店内。将行走路线限制在各自的走道中。
  let guard = 0, gardener = 0
  const positions = [[118,49],[120,91],[38,88],[44,38],[141,116],[40,130]]
  const people = residents.slice(0, 6).map((resident, i) => {
    if (resident.away) return null
    let [x, y] = positions[i]
    const {task} = resident
    const idle = task === '休息' || resident.sick
    if (!idle && task === '值守' && guard < 2) {
      x = 148
      y = 87 - 37 * guard++
    }
    if (!idle && task === '种植' && b.garden && gardener < 2) {
      const slot = layout.indexOf('garden')
      const [u,v,step] = [[66,45,24],[78,33,22],[176,50,31]][slot]
      x = u + (slot === 2 ? 0 : step * gardener)
      y = v + (slot === 2 ? step * gardener : 0)
      gardener++
    }
    const onBed = idle && b.bed && !i
    if (onBed) {x = 26; y = 90}
    const phase = t * .75 + i
    const z = x > 160 ? -11 : onBed ? 13 : 0
    const walk = !idle && task !== '值守' && task !== '种植'
    const offset = walk ? sin(phase) * 8 : 0
    const stride = walk ? cos(phase) : 0
    const identity = parseInt(resident.id?.slice(1), 10)
    return {x, y, paint: () => character(x, y + offset, z, Number.isNaN(identity) ? i : identity,
      stride < 0 ? 1 : -1, stride, idle, resident.look)}
  }).filter(Boolean)
  const rear = p => p.x < 102 && p.y < 62
  for (const person of people) if (rear(person)) person.paint()
  place(0)

  function character(x, y, z, id, dir, stride, rest = false, look = '') {
    const player = id === -1
    const { skin, outfit, hair, hairColor } = appearance(player ? profile : { id: 'p' + id, look,
      age: state.visitor?.id === 'p' + id ? state.visitor.age : residents.find(r => r.id === 'p' + id)?.age })
    const phase = t * 2.3 + id * 4
    const swing = rest ? 0 : stride * sin(phase * 3)
    c.save()
    c.translate(...pos(x, y, z))
    c.scale(dir, 1)
    oval(0, .3, 11, 4, 'rgba(63,24,18,.32)')
    const a = rest ? 6 : 0
    for (const h of [-1, 1]) {
      const foot = h * (3.2 + swing * 3) + a
      line(h * 3, -14 + a, foot, -2, '#2a3644', 4.6)
      line(foot - .6, -1, foot + 2.5, -1, '#25272c', 3.7)
      line(foot - 1, .5, foot + 3, .5, '#cf9767', .8)
    }
    c.translate(0, a + sin(phase) * .45 - abs(swing))
    line(5, -23, 7 + swing * 2, -15, dark, 5)
    oval(8 + swing * 2, -14, 2.3, 2.3, skin)
    if (hair === '长发') oval(-6, -27, 5, 9, hairColor)
    path([-7,-12, -6,-24, -3,-28, 3,-28, 6,-25, 7,-12], '#34262a')
    path([-6,-13, -5,-24, -3,-27, 3,-27, 5,-24, 6,-13], outfit)
    path([-5,-24, 5,-23, 6,-13, -5,-13], 'rgba(46,23,26,.21)')
    line(3, -22, 4, -14, '#ffd490', .8)
    if (/帆布包/.test(look)) {
      rect(-11, -23, 6, 11, '#73492f')
      rect(-11, -22, 4, 8, '#d59853')
      line(-8, -23, -3, -24, '#efc584', 1.3)
    }
    line(-6, -22, -7 - swing * 3.4, -16, '#4c3840', 5.5)
    line(-6, -23, -7 - swing * 3.4, -17, outfit, 4.5)
    oval(-7 - swing * 3.4, -14.5, 2, 2.4, skin)
    path([-6,-26, 4,-27, 7,-24, 3,-22, -5,-23], player ? '#ffca4e' : '#ffeed2')
    if (/格子围巾/.test(look)) {
      rect(-4, -25, 10, 3, '#a23524')
      for (let i = 0; i < 3; i++) rect(-3 + i * 3, -25, 1, 3, '#fba557')
    }
    const black = hairColor
    if (hair === '马尾') {
      oval(-9, -32, 3, 6, black)
      rect(-10, -36, 3, 1.5, '#d97432')
    }
    oval(0, -32, 8.6, 8.1, black)
    oval(2, -30.7, 6.8, 6.3, skin)
    oval(-4.6, -29, 2, 2, skin)
    path([-7,-36, 0,-41, 6,-39, 9,-34, 6,-34, 3,-36, 0,-33, -3,-30, -5,-32, -7,-29], black)
    if (hair === '卷发') {
      for (let i = 0; i < 5; i++) oval(-6 + i * 3.5, -36 - sin(i * .8) * 2.5, 3, 3, black)
    }
    line(-5, -37, -1, -39, '#785441', 1.2)
    for (const dx of [1, 7]) oval(dx, -30, .85, rest ? .4 : 1.4, dark)
    if (/眼镜/.test(look)) {
      line(-4, -30, 8, -30, black, .7)
      for (const dx of [1, 7]) {
        c.beginPath()
        c.arc(dx, -30, 2.3, 0, 2 * PI)
        c.lineWidth = .8
        c.strokeStyle = '#3f3835'
        c.stroke()
      }
    }
    line(3, -26.7, 5, -26.7, '#935135', .75)
    c.restore()
  }
  const walker = 12 * sin(t * .8)
  if (state.profile && !state.trip) character(85 + walker, 107, 0, -1, cos(t * .8) < 0 ? -1 : 1, cos(t * .8))
  // 收银台、秤、零钱盒、排队标线与门口脚垫。
  shadow(51, 123, 59, 17)
  box(51, 123, 0, 59, 17, 17, '#7c4630', '#9d5736', '#6e392b')
  box(50, 122, 16, 61, 19, 3, '#ffcf7b', '#dc8c48', '#ad5a32')
  surface(51, 140, 16, 'left', () => {
    rect(1, 0, 57, 3, '#e07834')
    rect(1, 3, 57, 1, '#fed27e')
    rect(1, 4, 57, 7, '#316a59')
    lettering('收 银 台', 29, 7.5, 6, '#ffedbd')
  })
  box(61, 125, 19, 15, 12, 4, '#c6ab83', '#a67854', '#86543c')
  box(62, 129, 23, 13, 3, 8, '#858278', '#3d4041', '#30383b')
  box(88, 127, 19, 14, 8, 2, '#6b5846')
  box(89, 128, 21, 11, 6, .5, '#fff6b8')
  surface(119, 127, 0, 'top', () => {
    rect(0, 0, 27, 29, '#95664d')
    rect(2, 2, 23, 25, '#ab4931')
    for (let i = 0; i < 4; i++) rect(3, 4 + i * 6, 21, .7, '#e89960')
  })
  for (const person of people) if (!rear(person) && person.x < 160) person.paint()

  // 灯具与落地光斑。
  function lantern(x, y, z, red) {
    const [u, v] = pos(x, y, z)
    line(u, v - 17, u, v - 6, dark, 1.3)
    if (red) {
      oval(u, v, 8, 8, '#972826')
      oval(u, v, 6, 8, '#ee4924')
      oval(u, v, 3, 8, '#ff752e')
      line(u, v + 7, u, v + 15, '#e0391e', 2)
      rect(u - 4, v + 6, 8, 2, '#f8ac37')
      rect(u - 4, v - 9, 8, 2, '#f8ac37')
    } else {
      path([u-10,v, u-3,v-8, u+3,v-8, u+10,v], '#314239')
      oval(u, v, 10, 1.6, '#d88e34')
      oval(u, v + 2, 4, 3, lit ? '#fffbd3' : '#aa957a')
    }
    if (lit) {
      halo(u, v + 3, 25, 'rgba(255,219,94,.56)')
      halo(u, v + 15, 45, 'rgba(255,199,81,.27)')
    }
  }
  lantern(2, 48, 57, false)
  lantern(72, 7, 54, false)
  lantern(153, 9, 56, true)
  lantern(4, 152, 57, true)

  // 街边的雨棚、收纳区与门槛，前墙剖开以便看到店内活动。
  box(0, 157, 0, 106, 5, 13, '#b98554', '#73402e', '#593128')
  box(0, 157, 8, 106, 5, 3, '#f9b64f', '#f4ac4e', '#9c5629')
  box(0, 156, 12, 106, 7, 3, '#487064', '#214e46', '#1f3b36')
  box(157, 0, 0, 5, 81, 13, '#b98554', '#73402e', '#593128')
  box(157, 0, 8, 5, 81, 3, '#f9b64f', '#f4ac4e', '#9c5629')
  box(156, 0, 12, 7, 81, 3, '#487064', '#214e46', '#1f3b36')
  for (let i = 0; i < 3; i++)
    box(108, 162 + 5 * i, -11, 49, 5, 9 - i * 3, '#cda773', '#79574a', '#634537')
  if (b.gate) {
    const h = 16 + b.gate * 7
    box(157, 83, 0, 6, 66, h, '#9b9c91', '#494e50', '#6e7570')
    surface(163, 149, h, 'right', () => {
      for (let i = 1; i < h; i += 3) {
        rect(0, i, 66, 1, '#4c5356')
        rect(0, i + 1, 66, .8, '#a2a89e')
      }
      rect(0, h - 4, 66, 4, '#714c38')
      for (let i = 0; i < 66; i += 10) path([i,h, i+4,h-4, i+8,h-4, i+4,h], '#ffc160')
      rect(0, 0, 3, h, '#3a464d')
      rect(63, 0, 3, h, '#3a464d')
    })
  }
  for (const person of people) if (person.x > 160) person.paint()
  if (state.brace) {
    for (let i = 0; i < 2; i++) for (let j = 0; j < 4 - i; j++) {
      const [x, y] = pos(171, 106 + i * 5 + j * 11, i * 6 - 6)
      oval(x, y + 1, 9, 5, '#79583d')
      oval(x, y - 1, 8.7, 4.5, '#b18755')
      oval(x - 1, y - 2.5, 7.5, 2.7, '#d4b478')
    }
  }
  if (state.visitor) {
    const id = parseInt(state.visitor.id?.slice(1), 10) || 0
    character(131, 191, -11, id, 1, 0, false, state.visitor.look)
  }
  if (b.warehouse) {
    crate(22, 165, -11, 22)
    crate(22, 166, 1, 20)
    crate(45, 165, -11, 18)
  }
  if (b.filter) {
    const [x, y] = pos(174, 22, -9)
    oval(x, y, 10, 5, '#263f45')
    rect(x - 10, y - 22, 20, 22, '#466f78')
    for (let i = 0; i < 3; i++) oval(x, y - i * 8, 10, 4, '#5e929c')
    oval(x, y - 22, 10, 4, '#abc5ae')
    rect(x - 5, y - 21, 5, 22, 'rgba(210,245,240,.28)')
  }
  place(2)
  random = 1762
  if (state.coop) {
    // 旧板材围出的鸡舍。已投喂时两只鸡会低头啄食。
    shadow(173, 130, 44, 42, -11)
    box(173, 130, -11, 44, 42, 2, '#a07a42')
    box(175, 131, -9, 22, 19, 24, '#b79356', '#c88242', '#7b4433')
    surface(175, 150, 15, 'left', () => {
      for (let i = 1; i < 22; i += 4) rect(i, 0, .7, 24, '#92522c')
      rect(5, 8, 12, 16, '#49362d')
      oval(11, 8, 6, 4, '#49362d')
    })
    box(173, 129, 15, 26, 23, 3, '#91482c')
    for (let i = 0; i < 6; i++) box(174 + 4 * i, 129, 18, 3, 23, 1, '#c87242')
    const [u,v] = pos(197, 160, -7)
    oval(u, v, 9, 4, '#63362a')
    oval(u, v - 1, 8, 3, state.fed ? '#ffc24d' : '#8d6141')
    for (const dir of [1,-1]) {
      c.save()
      c.translate(u - dir * (state.fed ? 11 : 14 + sin(t * 2)), v + dir * 3)
      c.scale(dir, 1)
      const color = dir > 0 ? '#fff0b9' : '#ed983a'
      const bob = state.fed ? (1 + cos(t * 6 + dir)) * 4 : sin(t * 3 + dir)
      oval(0, 1, 7, 3, 'rgba(45,32,20,.4)')
      for (const x of [-2,2]) line(x,-4,x,0,'#f4aa29',1.5)
      path([-4,-6,-10,-13,-9,-6,-3,-4], '#654130')
      oval(0, -7, 6.5, 5, color)
      oval(-1, -8, 4.5, 3, 'rgba(126,65,25,.21)')
      c.translate(4 + bob * .45, -12 + bob)
      oval(0, -3, 2, 2, '#e73a22')
      oval(0, 0, 3.5, 3.5, color)
      oval(1, -.5, .8, .9, dark)
      path([3,0,6,2,3,2], '#f48527')
      c.restore()
    }
    for (let i = 0; i < 7; i++) {
      box(174 + i * 7, 172, -11, 2, 2, 9, '#daa35b')
      box(217, 130 + i * 7, -11, 2, 2, 9, '#daa35b')
    }
    box(174, 173, -6, 44, 1, 2, '#e3b271')
    box(218, 130, -6, 1, 44, 2, '#e3b271')
  } else {
    for (let i = 0; i < 26; i++) {
      const x = 145 + rand() * 85, y = 130 + rand() * 28
      if (x < 170) continue
      box(x, y, -11, 3 + rand() * 7, 3 + rand() * 6, 2 + rand() * 6, '#988d76', '#645951', '#4a4644')
    }
    foliage(266, 295, 12)
    foliage(238, 286, 17)
    foliage(259, 287, 11)
  }
  random = 3984
  foliage(25, 222, 26)
  foliage(13, 246, 23)
  c.save()
  c.transform(1, .45, 0, 1, 82, 285)
  oval(0, 2, 40, 7, 'rgba(25,34,36,.48)')
  for (const x of [-18, 18]) {
    oval(x, -6, 9, 10, '#1d292e')
    oval(x, -6, 6, 7, '#84938d')
    oval(x, -6, 4, 5, '#444c47')
  }
  line(18, -6, 12, -38, '#20272b', 3)
  path([-26,-13,-18,-26,-6,-24,1,-11,8,-11,11,-23,15,-21,14,-6,-4,-6], '#7a2926')
  path([-26,-15,-18,-26,-6,-24,1,-11,8,-11,11,-23,15,-21,12,-9,-4,-9], '#d95333')
  line(-21, -23, -5, -23, '#352c2a', 7)
  line(-20, -26, -6, -26, '#a5896b', 2)
  line(3, -32, 20, -36, dark, 3)
  line(3, -32, 1, -42, dark, 1.2)
  oval(1, -42, 4, 2.5, '#788e89')
  rect(14, -34, 8, 11, '#604a42')
  rect(15, -33, 8, 9, '#b38b5d')
  for (let i = 0; i < 4; i++) rect(15, -32 + 2 * i, 8, .8, '#825434')
  oval(14, -35, 4, 4, '#ffd69a')
  c.restore()

  foliage(388, 318, 65)
  foliage(336, 338, 36)
  foliage(355, 352, 47)
  foliage(356, 319, 26, ['#3c3931','#685033','#ad7137','#d09441'])
  foliage(8, 355, 50)
  foliage(64, 376, 36)
  for (let i = 0; i < 4; i++) {
    const v = 177 + i * 9
    wires(368 + i * 3, v, 397, v - 13, 5, '#202c32', 1.4)
    wires(368 + i * 3, v, 100, 393 + i * 12, 85, '#202c32', 1.4)
  }
  rect(368, 165, 11, 165, '#273740')
  rect(369, 165, 3, 165, '#586466')
  line(354, 187, 387, 171, dark, 5)
  for (let i = 0; i < 4; i++) rect(354 + i * 10, 177 - i * 5, 4, 10, dark)
  rect(367, 233, 12, 23, '#c9b692')
  rect(369, 235, 8, 4, '#923a2c')
  for (let i = 0; i < 4; i++) rect(369, 242 + 3 * i, 7, 1, '#635643')

  if (extra > 0) {
    foliage(398, 409, 76)
    foliage(363, 411, 48)
    foliage(36, 416, 52)
    foliage(89, 423, 39)
    for (let i = 0; i < 4; i++) {
      const y = 393 + i * 12
      const x = 100
      wires(x, y, -13, y + 70, 8, '#202c32', 1.3)
    }
    for (let i = 0; i < 27; i++) {
      const x = rand() * 330, y = 382 + rand() * 108
      line(x,y,x+3,y+2,one(['#526364','#776349','#32444e']),1.7)
    }
  }
  if (state.lit) {
    line(370, 211, 346, 200, '#273740', 3)
    oval(344, 200, 9, 4, '#273740')
    oval(344, 203, 8, 2, night || dusk ? '#ffe995' : '#d0c3ac')
  }

  if (/风/.test(weather)) {
    for (let i = 0; i < 23; i++) {
      const x = (rand() * 390 + t * 123) % 390
      const y = top + rand() * span + 15 * sin(t * 4 + i)
      line(x, y, x + 6 * cos(t * 6 + i), y - 3, '#e5b751', 1.7)
    }
  }
  if (dusk) rect(0, top, 390, span, fade(0, 0, 370, 320, 'rgba(255,158,62,.35)', 'rgba(60,32,66,.38)'))
  if (night || rain || snow) {
    const darkness = c.createRadialGradient(195, 158, 62, 195, 158, 193)
    const dim = night ? 'rgba(9,22,49,.68)' : 'rgba(19,52,75,.24)'
    darkness.addColorStop(0, lit ? 'rgba(18,13,32,.11)' : dim)
    darkness.addColorStop(1, dim)
    rect(0, top, 390, span, darkness)
    if (state.lit && night) halo(344, 203, 55, 'rgba(255,226,121,.75)')
    if (lit) {
      halo(151, 146, 111, 'rgba(255,166,61,.15)')
      halo(260, 151, 100, 'rgba(255,173,74,.19)')
      for (const [x, y] of [[149,82],[260,99],[339,137],[47,133]]) halo(x, y, 27, 'rgba(255,208,85,.4)')
    }
  }
  if (snow || rain) for (let i = 0; i < 80; i++) {
    const y = top + (rand() * span + t * (snow ? 33 : 210)) % (span + 20) - 10
    const x = (rand() * 390 + 390 - y * .2) % 390
    if (rain) line(x, y, x - 3, y + 15, 'rgba(218,241,246,.42)', .8)
    else oval(x + sin(i + t) * 4, y, 1.4, 1.4, 'rgba(255,255,250,.72)')
  }
  const vignette = c.createRadialGradient(195, 180, 114, 195, 180, 257)
  vignette.addColorStop(0, 'rgba(8,25,35,0)')
  vignette.addColorStop(1, 'rgba(10,24,28,.54)')
  rect(0, top, 390, span, vignette)
  c.restore()
}
