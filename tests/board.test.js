import test from 'node:test'
import assert from 'node:assert/strict'
import { newGame, act, join, view, validate } from '../core/game.js'
import { catalogue, checkBoard, notices, read } from '../core/board.js'

function fourStores(seed, blocked = false) {
  let g = newGame(seed)
  for (let id = 0; id < 4; id++) {
    join(g, { nickname: '私有昵称' + id })
    if (blocked) for (let to = 0; to < id; to++) act(g, id, { type: 'block', to })
    act(g, id, { type: 'admit' })
    act(g, id, { type: 'admit' })
  }
  for (let d = 0; d < 100; d++) {
    for (let id = 0; id < 4; id++) {
      act(g, id, { type: 'task', person: g.stores[id].residents[0], task: '自主' })
    }
    act(g, 0, { type: 'rest' })
    if (d === 49) g = JSON.parse(JSON.stringify(g))
    validate(g)
    checkBoard(g)
  }
  return g
}

test('交互模式四店百日，存读后保留异店因果和传闻标记，屏蔽不改写历史', () => {
  const g = fourStores(1)
  const { board, history } = g.notices
  const replies = history.filter(r => r.ref !== null)
  assert.ok(replies.length > 0)
  assert.ok(replies.some(r => history[r.ref].ref !== null))
  assert.ok(replies.some(r => catalogue.get(r.type).reads === 'rumor'))
  for (const r of replies) {
    const source = board.find(b => b.seq === r.ref)
    assert.notEqual(source.store, r.store)
    assert.ok(source.day < r.day)
    assert.ok(!('actors' in source || 'text' in source))
    const label = source.kind === 'rumor' ? '未核消息' : '公开记录'
    assert.ok(g.stores[r.store].log.some(line => line.text.includes(label + '「' + source.note + '」')))
    assert.ok(!('notices' in view(g, r.store)))
  }
  act(g, 0, { type: 'block', to: 1 })
  assert.ok(checkBoard(g))
  assert.ok(!JSON.stringify(g.notices).includes('私有昵称'))
  for (const corrupt of [
    b => { b.board[0].kind = 'fact' },
    b => { b.board[0].note = '伪造消息' },
    b => { b.history[replies[0].seq].ref = replies[0].seq },
    b => { b.claims.push(b.claims[0]) },
    b => { b.history.pop() }
  ]) {
    const fake = structuredClone(g)
    corrupt(fake.notices)
    assert.throws(() => checkBoard(fake))
  }
})

test('两方向的屏蔽均隔离新公告，也过滤第三家转述', () => {
  const blocked = fourStores(1, true)
  assert.ok(blocked.notices.history.length > 0)
  assert.ok(blocked.notices.history.every(r => r.ref === null))
  const g = fourStores(1)
  const r = g.notices.history.find(r => r.ref !== null && g.notices.history[r.ref].ref !== null)
  const source = g.notices.history[r.ref]
  const other = g.notices.history[source.ref].store
  const receiver = [0, 1, 2, 3].find(id => id !== other && id !== source.store)
  const lookup = blocks => read(catalogue.get(r.type), g.notices, receiver, source.day + 5, g.stores.length, blocks)
  assert.ok(lookup({}))
  assert.ok(!lookup({ [other]: [receiver] }))
  assert.ok(!lookup({ [receiver]: [other] }))
})

test('旧档里重复出现过的取件联只占用一次，不追造公告', () => {
  const g = newGame(2030)
  for (let i = 0; i < 2; i++) {
    join(g)
    g.stores[i].played = ['ledger']
  }
  assert.ok(checkBoard(g))
  const b = notices(g)
  assert.deepEqual(b.claims, ['ledger'])
  assert.deepEqual(b.board, [])
  assert.deepEqual(b.history, [])
  assert.ok(checkBoard(JSON.parse(JSON.stringify(g))))
})
