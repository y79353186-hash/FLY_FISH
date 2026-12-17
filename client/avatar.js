// 角色立绘与基地中的小人共用色板。源字段只用于选取本地路径和颜色。
export function appearance(p) {
  const look = p.look || ''
  const id = Number.parseInt(p.id?.slice(1), 10)
  const player = !Number.isInteger(id) || id < 0
  const skin = player ? (p.skin === '暖棕' ? '#d88e58' : p.skin === '深棕' ? '#945436' : '#ffc18a')
    : ['#de9163','#f6b268','#bb7048'][id % 3]
  const outfit = player ? (p.outfit === '青蓝' ? '#448da0' : p.outfit === '草绿' ? '#6b943c' : '#df5227')
    : /深灰/.test(look) ? '#626979'
    : ['#538b78','#6784a4','#ddb035','#9a5764','#568e9b','#cf813c','#965439'][id % 7]
  const hair = player ? p.hair : !look ? ['短发','卷发','长发'][id % 3]
    : /微卷/.test(look) ? '卷发' : /马尾/.test(look) ? '马尾' : '短发'
  const elder = p.age === '长者' || Number(p.age) >= 55
  const mature = elder || p.age === '中年' || Number(p.age) >= 40
  const hairColor = elder ? '#726968' : '#30282b'
  return { skin, outfit, hair, hairColor, look, elder, mature }
}

export function avatar(p = {}) {
  const { skin, outfit, hair, hairColor, look, elder, mature } = appearance(p)
  const younger = p.age === '少年'
  const long = hair === '长发', pony = hair === '马尾', curl = hair === '卷发'
  const ink = '#35292a', shade = '#77382a', cream = '#ffe9ad'
  const light = elder ? '#bab3a2' : '#785342'
  const scarf = /格子/.test(look)
  const field = outfit === '#df5227' || /深灰/.test(look) ? '#9abdb1' : '#efbe75'
  const path = (d, color, alpha = 1) => `<path d="${d}" fill="${color}" opacity="${alpha}"/>`
  const mark = (d, color, width = 2) =>
    `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round"/>`
  const oval = (x, y, rx, ry, color, alpha = 1) =>
    `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${color}" opacity="${alpha}"/>`
  let svg = oval(48, 48, 48, 48, field)
  svg += path('M1 53Q37 26 95 40A48 48 0 0 1 1 53', '#fff6b7', .3)
  if (long) svg += path('M22 35Q24 16 49 11Q80 10 77 44L81 76Q55 87 13 76Q23 52 22 35', hairColor)
  if (pony) {
    svg += path('M27 27Q9 20 12 51Q14 62 6 60Q23 77 25 49Z', hairColor)
    svg += mark('M17 31L24 37', '#c53c24', 5)
  }
  // 立领棉服、拉链、帆布包与围巾。
  svg += path('M15 81Q17 70 37 66L60 66Q78 71 81 81A48 48 0 0 1 15 81', outfit)
  svg += path('M15 81Q22 68 37 66L45 96Q26 94 15 81', ink, .25)
  svg += mark('M58 80L58 93', cream, 2)
  svg += path('M37 56L61 56L61 70Q51 80 37 69Z', skin)
  svg += path('M37 56L61 56L61 67L42 71L37 69Z', shade, .38)
  svg += path('M30 62L55 71L67 64L72 74L54 83L28 73Z', scarf ? '#a13229' : cream)
  if (scarf) svg += mark('M34 65L32 72M42 68L40 75M50 71L48 78M58 72L61 78M65 69L68 74', '#e3a15d', 3)
  if (/帆布包/.test(look)) svg += mark('M28 72L45 92', '#a36b40', 7) + mark('M27 72L44 92', '#eab067', 3)
  // 三分之四侧脸。
  svg += oval(49, 36, 29, 27, hairColor)
  svg += path(p.gender === '男'
    ? 'M30 39Q32 14 54 18Q72 17 74 37L72 56L59 67Q36 67 30 51Z'
    : 'M30 39Q32 14 54 18Q72 17 74 37Q75 63 57 67Q37 67 30 51Z', skin)
  svg += path('M31 31L64 19L75 37L60 29L39 43Q33 60 55 67Q35 65 30 50Z', shade, .21)
  svg += oval(30, 47, 6, 7, skin)
  svg += mark('M28 46Q31 44 32 48', shade, 1.5)
  svg += path('M24 41Q16 29 29 20L27 14L39 15Q62 1 76 23L80 36Q66 34 58 23Q49 33 39 35L42 30L35 44L32 40Z', hairColor)
  if (curl) for (let i = 0; i < 6; i++) svg += oval(25 + i * 9, 26 - Math.sin(i * .6) * 9, 8, 9, hairColor)
  svg += mark('M31 22Q37 17 45 16M50 15L54 15', light, 3)
  if (mature) {
    svg += mark('M24 31L26 37M27 30L29 33', elder ? '#e5dcc7' : '#969086', 2)
    svg += mark('M39 50L44 51M65 51L69 50', shade, 1)
  }
  svg += mark('M42 39Q46 37 50 38M62 38Q66 37 68 39', hairColor, p.gender === '男' ? 3 : 2)
  for (const x of [47, 65]) {
    svg += oval(x, 45, younger ? 2.7 : 2.2, younger ? 4 : 3.3, ink)
    svg += oval(x + .6, 44, .7, 1, '#fff4d1')
    svg += oval(x - 3, 51, 5, 2.5, '#d44d34', .27)
  }
  if (p.gender === '女') svg += mark('M44 43L42 42M66 43L68 42', ink, 1.4)
  if (/眼镜/.test(look)) svg += mark('M32 42L39 43M54 44L58 44M46 38A7 7 0 1 0 47 38ZM65 38A7 7 0 1 0 66 38Z', ink)
  svg += mark('M56 46L58 51L55 52', shade, 1.3)
  svg += mark('M50 56Q55 60 60 56', ink, 1.7)
  return `<svg xmlns="http://www.w3.org/2000/svg" class="avatar" viewBox="0 0 96 96" aria-hidden="true">${svg}</svg>`
}
