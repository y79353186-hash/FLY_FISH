import assert from 'node:assert/strict'
import test from 'node:test'
import { runInNewContext } from 'node:vm'
import { once } from 'node:events'
import { setImmediate } from 'node:timers/promises'
import { compileMini } from '../scripts/mini.js'
import { createApp } from '../server/http.js'
import { openGame } from '../server/storage.js'
import * as rules from '../core/game.js'
import { local, snapshotStore } from '../mini/local.js'
import { remote } from '../mini/session.js'

const memory = () => {
  const data = new Map()
  return { getStorageSync: key => data.get(key), setStorageSync: (key,v) => data.set(key,v) }
}

// 没有 DOM、浏览器网络和 Node 全局对象。模拟绘图和原生输入，不模拟设备性能。
async function boot(platform, code, storage) {
  let draw, onTouch, hide, show, keyboard
  const calls = []
  const ctx = {
    fillText: (text, x, y) => calls.push({ text, x, y }),
    measureText: text => ({ width: [...text].length*15 }),
    createRadialGradient: () => ({ addColorStop() {} }),
    createLinearGradient: () => ({ addColorStop() {} })
  }
  for (const method of 'arc beginPath closePath fill fillRect lineTo moveTo quadraticCurveTo restore save scale stroke transform translate'.split(' '))
    ctx[method] = () => {}
  const info = { windowWidth: platform==='wx'?390:320, windowHeight: platform==='wx'?844:568, pixelRatio:2 }
  const host = {
    ...storage,
    createCanvas: () => ({ getContext: () => ctx }),
    onTouchEnd: fn => { onTouch=fn },
    onHide: fn => { hide=fn }, onShow: fn => { show=fn },
    onKeyboardConfirm: fn => { keyboard=fn }, showKeyboard: () => keyboard({ value:'安然' }),
    [platform==='wx'?'getWindowInfo':'getSystemInfoSync']: () => info
  }
  runInNewContext(code, { [platform]: host, requestAnimationFrame: fn => { draw=fn } })
  async function frame() {
    await setImmediate()
    calls.length = 0
    draw()
  }
  const labels = () => calls.map(call => call.text)
  async function tap(text) {
    const match = calls.find(c => c.text.startsWith(text))
    assert.ok(match, '未见按钮 ' + text + '，当前 ' + labels().join(','))
    const { x, y } = match
    assert.ok(y >= 0 && y < info.windowHeight, '超出窗口 ' + text)
    onTouch({ changedTouches: [platform==='wx' ? {clientX:x,clientY:y} : {screenX:x,screenY:y}] })
    await frame()
  }
  hide(); show()
  await frame()
  return { tap, labels }
}

for (const platform of ['wx','tt']) {
  test(platform + ' 编译产物在模拟宿主内创建、收留、探索、中途重启、交换、修复及过夜', async () => {
    const files = await compileMini(platform)
    assert.equal(JSON.parse(files['game.json']).deviceOrientation,'portrait')
    assert.equal(files['bell.wav'].toString('ascii',0,4),'RIFF')
    const code = Buffer.from(files['game.js']).toString()
    const disk = memory()
    const snapshot = () => JSON.parse(disk.getStorageSync('changming/v1/solo'))
    let app = await boot(platform,code,disk)
    await app.tap('创建店主')
    await app.tap('昵称')
    assert.ok(app.labels().includes('昵称  安然'))
    for (let i=0; i<5 && !app.labels().includes('开门营业'); i++) await app.tap('下一页')
    await app.tap('开门营业')
    assert.equal(snapshot().game.stores[0].profile.nickname,'安然')
    for (const btn of ['来客','邀请住下','探索','菜市场','自己去','继续深入']) await app.tap(btn)
    assert.equal(snapshot().game.stores[0].trip.depth,2)
    app = await boot(platform,code,disk)
    for (const btn of ['带回便利店','来客','交换物资','建设','货架','过夜','结束今天']) await app.tap(btn)
    const {game} = snapshot()
    assert.ok(game.day>0)
    assert.ok(Object.values(game.stores[0].goals).every(Boolean))
    assert.ok(game.stores[0].residents.length)
    assert.ok(app.labels().includes('店志'))
    rules.validate(game)
  })
  test(platform + ' 联机包不含单机世界或 HTTP 地址', async () => {
    await assert.rejects(compileMini(platform,'http://example.org'))
    const files = await compileMini(platform,'https://example.org')
    const code = Buffer.from(files['game.js']).toString()
    assert.ok(code.includes('https://example.org'))
    assert.ok(!code.includes('changming/v1/solo'))
  })
}

test('单机写入失败不会提前推进，拒绝非法指令', async () => {
  const host = memory()
  const save = local(host)
  const state = await save({})
  await assert.rejects(save({type:'deeper'}))
  host.setStorageSync = () => { throw Error('quota') }
  await assert.rejects(save({type:'rest'}),/未写入/)
  assert.deepEqual(await save(),state)
})

test('小游戏网络适配层与真实本机 HTTP SQLite 服务重连，提交后丢包只结算一次', async t => {
  const store = openGame(rules,{file:':memory:'})
  const server = createApp(store,{log:()=>{}})
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(() => { server.close(); store.close() })
  const api = 'http://127.0.0.1:' + server.address().port
  let drop = false
  const disk = { ...memory(), async request({ url, method, header, data, success, fail }) {
    const response = await fetch(url, { method, headers:header, body:method==='POST'?JSON.stringify(data):undefined })
    const body = await response.text()
    if (drop && method==='POST') { drop=false; return fail() }
    success({ statusCode:response.status, data:body })
  } }
  const play = remote(disk,api)
  drop=true
  await assert.rejects(play({}),/连接中断/)
  const start = await remote(disk,api)()
  assert.equal(start.id,0)
  drop=true
  await assert.rejects(play({ type:'rest' }),/连接中断/)
  const next = await remote(disk,api)()
  assert.equal(next.day,start.day+1)
  assert.deepEqual(await play(),next)
  await assert.rejects(play({type:'deeper'}))
  assert.deepEqual(await play(),next)
})

test('大档单片不超过 1 MB，分片中断不覆盖上次进度，损坏可检测', () => {
  const disk = memory()
  const write = disk.setStorageSync
  let pieces=0
  disk.setStorageSync = (key, text) => {
    assert.ok(Buffer.byteLength(text)<1_000_000)
    if (++pieces===5) throw Error('模拟第二轮第二片写入中断')
    write(key, text)
  }
  const save = snapshotStore(disk)
  const state = {game: {log: '街坊'.repeat(185000)}}
  save.write(state)
  assert.deepEqual(snapshotStore(disk).read(), state)
  const next = { ...state, day:1 }
  assert.throws(()=>save.write(next), /未写入/)
  assert.deepEqual(snapshotStore(disk).read(), state)
  save.write(next)
  assert.deepEqual(snapshotStore(disk).read(), next)
  write('changming/v1/solo/1/1','已损坏')
  assert.throws(()=>save.read(), /校验/)
})

test('两份联机包共享 SQLite 街区，原生触控刷新、赠送和跨店寻亲', async t => {
  const origin = 'https://example.org'
  const game = openGame(rules,{file:':memory:'})
  t.after(() => game.close())
  let serial = 0
  async function connect(platform) {
    const files = await compileMini(platform, origin)
    const disk = memory()
    const host = { ...disk, request({url, header, data, success}) {
      const cmd = url.slice((origin + '/api/').length)
      const token = header.Authorization?.slice(7)
      try {
        const result = cmd==='nonce' ? {key:String(++serial).padStart(32,'0')}
          : cmd==='state' ? game.state(token) : game.mutate(cmd,data,token)
        success({statusCode:200, data:result})
      } catch (error) {
        success({statusCode:error.status || 500, data:{error:error.message}})
      }
    } }
    const app = await boot(platform, Buffer.from(files['game.js']).toString(), host)
    const click = async (...labels) => {
      for (const label of labels) {
        for (let i=0; i<4 && !app.labels().some(s=>s.startsWith(label)) && app.labels().includes('下一页');i++)
          await app.tap('下一页')
        await app.tap(label)
      }
    }
    await click('跳过设置','来客','邀请住下')
    return { click, read: () => game.state(JSON.parse(disk.getStorageSync('changming/v1/'+origin)).token).state }
  }
  const wx = await connect('wx')
  const tt = await connect('tt')
  await wx.click('邻里','刷新街区','邻里','第 2 店','赠送物资','送给第 2 店 1 饮水')
  assert.equal(tt.read().stock.water,13)
  await wx.click('邻里','第 2 店','寻亲')
  await tt.click('邻里','刷新街区','邻里','第 1 店','同意居民迁往')
  assert.equal(wx.read().residents.length,2)
  assert.equal(tt.read().residents.length,0)
})
