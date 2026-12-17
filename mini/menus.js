import { choices, labels, tasks, buildings, destinations as places, recipes, brief, capacity, recipeResult } from '../core/rules.js'

const keys = Object.keys(labels)
const positions = ['店内中央','后墙','门外右侧']
const goals = {admit:'收留', explore:'探索', exchange:'交换', build:'修建'}
const kinState = {clue:'寻亲线索',received:'获邀团聚',sent:'等待回应',reunited:'已团聚'}
const formatEntry = e => '第 ' + (e.day+1) + ' 天 ' + e.hour + ' 时   ' + e.text
function workshop(s, note, action) {
  const b = s.buildings
  note('各类上限 ' + capacity(s) + ' · ' + (s.crop ? '菜苗 ' + s.crop + '/4' : '未播种') +
    (s.coop ? (s.fed ? ' · 已喂鸡' : ' · 待喂鸡') : ''))
  const disabled = {coop:s.coop && '已建成', feed:!s.coop ? '先建鸡舍' : s.fed && '今天已喂过',
      sow:s.crop && '已有菜苗', brace:s.brace && '已经布置', aid:!s.residents.length && '还没有居民'}
  for (const [recipe, [name, cost, needs]] of Object.entries(recipes)) {
    const reason = needs && !b[needs] ? '先建' + buildings[needs][0] : disabled[recipe]
    const label = name + ' · ' + recipeResult(s, recipe)
    if (reason) note(label + '（' + reason + '）')
    else action(label, 'craft', { recipe }, '消耗 ' + brief(cost))
  }
}
const fields = { gender: '角色性别', age: '角色年龄段', hair: '发型', skin: '肤色', outfit: '上衣', background: '背景', interest: '特点' }
const sample = values => values[Math.floor(Math.random() * values.length)]
export function randomize(draft, fields = Object.keys(choices)) {
  draft.nickname = sample(['小雨', '阿川', '老许', '林青', '安禾', '小满'])
  for (const field of fields) draft[field] = sample(choices[field])
  return draft
}

// 同一套功能菜单由两个原生宿主绘制。只有明确点击操作项才提交意图。
export function menu(s, screen, draft, options, ui) {
  const items = []
  const { open, commit, nickname, toggle } = ui
  const note = text => items.push({ text })
  const button = (text, handle, detail = '', hot = false) => items.push({ text, handle, detail, hot })
  const action = (text, type, args = {}, detail = '', hot = false) =>
    button(text, () => commit({ type, ...args }), detail, hot)
  const { key, arg } = screen
  let title = key
  const outfit = ['hair','skin','outfit']
  switch (key) {
    case '角色资料': {
      note(s ? '可修改昵称和外观，既有经历会保留。' : '仅作角色设定。请勿填写真实姓名或生日。')
      button('昵称  ' + draft.nickname, nickname, '点按输入，限 10 个汉字、字母或数字')
      const list = s ? outfit : Object.keys(fields)
      for (const field of list) {
        const values = choices[field]
        button(fields[field] + '   /   ' + draft[field], () => {
          draft[field] = values[(values.indexOf(draft[field]) + 1) % values.length]
        })
      }
      button('随机组合', () => randomize(draft, list))
      button(s ? '保存资料' : '开门营业', () => {
        const profile = { nickname: draft.nickname }
        for (const k of list) profile[k] = draft[k]
        commit(s ? { type: 'profile', profile } : profile)
      }, '', true)
      break
    }
    case '来客': {
      const v = s.visitor
      if (!v) { note('门前暂时没人。'); break }
      note(v.name + ' · ' + v.job + ' · ' + v.trait + '。' + v.look)
      action('邀请住下', 'admit', {}, '消耗 1 食物，占用 1 床位', true)
      if (v.pay) action('交换物资', 'exchange', {}, '给 1 ' + labels[v.need] + '，换回 ' + v.amount + ' ' + labels[v.pay])
      else note('对方拿不出足够的交换物资。')
      action('道别', 'pass')
      break
    }
    case '街坊': {
      title += ' · 床位 ' + s.residents.length + '/' + (2+2*s.buildings.bed)
      if (s.story) button('待决定   /   ' + s.story.title, () => open('故事'), '', true)
      if (!s.residents.length) note('试着邀请门口的访客住下。')
      for (const p of s.residents)
        button(p.name + ' · ' + p.job, () => open('档案', p), p.trait + '   /   ' + p.task + '   /   信任 ' + p.trust)
      break
    }
    case '故事':
      title = s.story.title
      note(s.story.text)
      s.story.options.forEach((label, index) => action(label, 'choose', { index }))
      break
    case '档案':
      title = arg.name + ' · ' + arg.job
      note(arg.age + ' 岁 · ' + (arg.sick ? '生病' : '健康') + ' · 探索经历 ' + arg.experience + ' 次')
      note(arg.skill + ' · 心情 ' + arg.mood + ' · 疲劳 ' + arg.fatigue + '。愿望是' + arg.wish + '。')
      action('聊一会儿', 'talk', { person: arg.id }, '', true)
      button('分工   /   ' + arg.task, () => open('分工', arg))
      if (arg.bio?.length) button('生平与过往', () => open('生平与过往', arg))
      button('共同记忆', () => open('共同记忆', arg))
      break
    case '生平与过往':
      for (const text of arg.bio) note(text)
      break
    case '共同记忆':
      title = arg.name + ' · 共同记忆'
      if (!arg.memories.length) note('从第一次谈心开始。')
      for (const text of [...arg.memories].reverse()) note(text)
      break
    case '分工':
      note('与' + arg.name + '商量今天的安排。')
      for (const task of tasks) action(task, 'task', { task, person: arg.id })
      break
    case '探索':
      note('出发带 1 份饮水，深入后记得撤回物资。')
      for (const [place, [name, a, b]] of Object.entries(places).filter(([key])=>key in s.places))
        button(name + '   /   余量 ' + s.places[place], () => open('出发', place), labels[a] + '、' + labels[b])
      break
    case '出发':
      title = places[arg][0]
      note('选择出发人员，消耗 1 饮水。')
      action('自己去', 'explore', { place: arg, person: null }, '', true)
      for (const p of s.residents)
        action('请' + p.name + '去', 'explore', { place: arg, person: p.id }, p.skill + ' · 疲劳 ' + p.fatigue)
      break
    case '在外':
      title = places[s.trip.place][0] + ' · 第 ' + s.trip.depth + ' 处'
      note(s.trip.text)
      note('随身携带   ' + (brief(s.trip.loot) || '空'))
      action('带回便利店', 'return', {}, '', true)
      if (s.trip.depth < 3) action('继续深入', 'deeper')
      break
    case '建设':
      if (s.layout?.length===3) button('调整布局', () => open('调整布局'), '交换两处设施的位置')
      note('各类物资上限 ' + capacity(s) + '，设施最多 2 级。')
      for (const [building, [name, cost, benefit]] of Object.entries(buildings)) {
        const n = s.buildings[building]
        if (n === 2) note(name + ' 已满级 · ' + benefit)
        else action(name + '   ' + n + ' → ' + (n+1) + '  /  建材 ' + (n+1)*cost, 'build', { building }, benefit)
      }
      break
    case '调整布局':
      for (const [i,id] of s.layout.entries())
        note(positions[i] + ' · ' + buildings[id][0] + (s.buildings[id] ? ' ' + s.buildings[id] + ' 级' : '（待建）'))
      for (const [i,j] of [[0,1],[0,2],[1,2]])
        action('对调 ' + buildings[s.layout[i]][0] + ' 与 ' + buildings[s.layout[j]][0], 'layout', {i,j}, positions[i] + ' ↔ ' + positions[j])
      break
    case '生产':
      workshop(s, note, action)
      break
    case '过夜':
      note('防护 ' + s.guard + '  /  风险 ' + s.danger + '。可提前修卷闸门、分配值守或布置沙袋。')
      note('夜间每人消耗 1 食物、1 饮水。' + (s.guard<s.danger ? '防护不足，物资可能受损。' : '现有防护足以应对风险。'))
      if (!s.brace) action('布置沙袋', 'craft', { recipe: 'brace' }, '消耗 1 日用品 · 今晚防护 +3')
      else note('沙袋已布置。')
      action('结束今天', 'rest', {}, '结算生产、口粮和夜间风险', true)
      break
    case '店志':
      note(Object.entries(goals).map(([k,v]) => (s.goals[k] ? '✓' : '○') + v).join('  '))
      button('按日回看', () => open('按日回看'), '最近 ' + s.log.length + ' 条手记 · 22 时自动过夜')
      if (s.milestones) button('成长足迹',()=>open('成长足迹'))
      if (s.album.length) button('街区拾遗   /   ' + s.album.length + ' 件', () => open('街区拾遗'))
      for (const entry of [...s.log].reverse()) note(formatEntry(entry))
      break
    case '按日回看': {
      const days = new Map()
      for (const entry of s.log) {
        if (!days.has(entry.day)) days.set(entry.day, [])
        days.get(entry.day).push(entry)
      }
      for (const [day, entries] of [...days.entries()].reverse())
        button('第 ' + (day+1) + ' 天 · ' + entries.length + ' 条手记', () => open('当日记录', entries))
      break
    }
    case '当日记录':
      title = '第 ' + (arg[0].day+1) + ' 天'
      for (const entry of arg) note(formatEntry(entry))
      break
    case '成长足迹':
      for(const mark of s.milestones) note((mark.done?'✓ ':'○ ')+mark.title+'　'+mark.goal)
      break
    case '街区拾遗':
      for (const a of s.album) note('第 ' + (a.day+1) + ' 天 · ' + places[a.place][0] + ' · ' + a.title + '。' + a.text)
      break
    case '设置':
      button('角色资料   /   ' + s.profile.nickname, () => open('角色资料'))
      button('动效   /   ' + (options.still ? '减弱' : '正常'), () => toggle('still'))
      button('音效   /   ' + (options.sound ? '开' : '关'), () => toggle('sound'))
      if (ui.share && s.permissions?.share === true) button('分享游戏', () => open('分享游戏'))
      if (ui.online) button('同步街区进展', () => commit())
      note(ui.online ? '联机测试服。进度由服务器保存。' : '单机调试。进度仅在此设备，不上传至多人世界。')
      note('关闭期间不额外扣除物资。第一轮试试收留、探索、交换和修复。')
      break
    case '分享游戏':
      if (!ui.share || s.permissions?.share !== true) break
      note('只分享《末日不打烊》的官方介绍卡片。不会附加昵称、角色资料、店号或存档。')
      button('打开分享面板', ui.share, '在平台面板中选择或取消', true)
      break
    case '邻里': {
      const { neighbors, project, blocked, offer, mission } = s.social
      if (mission) button('街区任务 · ' + mission.title, () => open('街区任务'),
        (mission.done ? '已完成' : '进度 ' + mission.step + '/3') + ' · 本店参与 ' + mission.mine + ' 步', true)
      if (project.done) note('街角路灯已经亮起来了。全街防护 +1。')
      else action('修街灯   ' + project.progress + ' / ' + project.goal, 'donate', {}, '捐 1 建材，已贡献 ' + project.mine + ' · 完工全街防护 +1')
      if (!ui.online) { note('这是独立存档，联机测试服才可与其他玩家互动。'); break }
      button('刷新街区', () => commit())
      if (offer) action('撤回挂单', 'cancel', {}, '用' + labels[offer.give] + '换' + labels[offer.want])
      else button('挂单   /   选出一份物资', () => open('挂单'))
      if (!neighbors.length) note('还没有其他店主。')
      for (const n of neighbors)
        button('第 ' + (n.id+1) + ' 店 · ' + n.residents + ' 人', () => open('邻店', n),
          '设施 ' + n.level + ' 级' + (n.offer ? ' / 有挂单' : '') + (n.kin ? ' / ' + kinState[n.kin] : ''))
      for (const to of blocked) action('取消屏蔽第 ' + (to+1) + ' 店', 'unblock', { to })
      break
    }
    case '街区任务': {
      const m = s.social.mission
      if (!m) break
      title = m.title
      note(m.text)
      note('进度 ' + m.step + '/3 · 本店参与 ' + m.mine + ' 步')
      if (!m.done) {
        note('街区会记住这次选择。可独自完成，也可由邻店接手下一步。')
        for (const option of m.options)
          action(option.label, 'mission', { step:m.step, choice:option.id }, option.cost, true)
      }
      break
    }
    case '挂单':
      for (const item of keys) button('给出 1 ' + labels[item], () => open('换回', item))
      break
    case '换回':
      for (const want of keys) if (arg !== want)
        action('用' + labels[arg] + '换' + labels[want], 'offer', { give: arg, want })
      break
    case '邻店': {
      const { id: to, offer, kin, request } = arg
      title = '第 ' + (to+1) + ' 店'
      button('参观店铺', () => open('参观', arg), '仅显示公开设施与布局', true)
      const built = Object.entries(arg.buildings || {}).filter(([,level]) => level)
      note('设施 · ' + (built.map(([id,level]) => buildings[id][0] + level + '级').join('、') || '还未开始修复') + (arg.coop ? ' · 鸡舍' : ''))
      if (kin === 'clue') action('寻亲 · 邀请来本店团聚', 'kin', { to })
      if (kin === 'received') action('同意居民迁往邻店团聚', 'kin', { to, accept: request })
      if (kin === 'received' || kin === 'sent') action(kin==='received' ? '婉拒邀请' : '撤回邀请', 'decline', { to })
      if (kin === 'reunited') note('失散的家人已团聚。')
      if (offer) action('成交 · 用' + labels[offer.want] + '换' + labels[offer.give], 'trade', { to, id: offer.id })
      button('赠送物资   /   今日余 ' + s.social.giftsLeft + ' 次', () => open('赠送', to))
      action('屏蔽此店', 'block', { to })
      action('举报异常', 'report', { to })
      break
    }
    case '赠送':
      for (const item of keys) action('送给第 ' + (arg+1) + ' 店 1 ' + labels[item], 'gift', { to: arg, item })
      break
  }
  return { title, items }
}

export function player(profile) {
  const draft = { nickname: '小满' }
  for (const [key, values] of Object.entries(choices)) draft[key] = values[0]
  return Object.assign(draft, profile)
}
