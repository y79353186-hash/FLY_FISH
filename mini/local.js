import { newGame, join, act, validate, view } from '../core/game.js'
import { storage } from './session.js'

const soloKey = 'changming/v1/solo'
// 按 UTF-16 代码单元分片，即使全是汉字，每片也低于 1 MB。
// 保留两个轮换槽，所有分片写完后才用一次同步写入切换索引。
const chunkSize = 240000
const maxChunks = 5

function digest(text) {
  // 仅检测不完整的存档，不作为联机信任依据。
  let hash = 2166136261
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619)
  return hash >>> 0
}

export function snapshotStore(host) {
  const index = storage(host, soloKey)
  const key = (slot, part) => soloKey + '/' + slot + '/' + part
  return {
    read() {
      const current = index.read()
      if (!current || current.game) return current
      const { slot, chunks, hash } = current
      if (![0,1].includes(slot) || !Number.isSafeInteger(chunks) || chunks<1 || chunks>maxChunks)
        throw Error('存档索引异常，未覆盖原件')
      let data = ''
      for (let i=0; i<chunks; i++) {
        const chunk = host.getStorageSync(key(slot,i))
        if (typeof chunk !== 'string' || !chunk) throw Error('存档分片缺失，未覆盖原件')
        data += chunk
      }
      if (digest(data) !== hash) throw Error('存档校验失败，未覆盖原件')
      return JSON.parse(data)
    },
    write(value) {
      const data = JSON.stringify(value)
      if (data.length <= chunkSize) return index.write(value)
      const chunks = Math.ceil(data.length / chunkSize)
      if (chunks > maxChunks) throw Error('调试存档已满，保留了上次进度')
      const slot = index.read()?.slot === 0 ? 1 : 0
      try {
        for (let i=0; i<chunks; i++)
          host.setStorageSync(key(slot,i), data.slice(i*chunkSize, (i+1)*chunkSize))
      } catch { throw Error('未写入存档，请检查剩余空间') }
      index.write({ slot, chunks, hash: digest(data) })
    }
  }
}

export function local(host) {
  const save = snapshotStore(host)
  return async (command) => {
    // 每次从上次提交的序列化快照重新读取；规则或写入失败时未提交的副本自动丢弃。
    let snapshot = save.read()
    if (snapshot) validate(snapshot.game)
    if (command) {
      try {
        if (snapshot) act(snapshot.game, snapshot.id, command)
        else {
          const game = newGame(1 + Math.floor(Math.random() * 0x7ffffffe))
          snapshot = { game, id: join(game, command) }
        }
        validate(snapshot.game)
      } catch (e) { e.rule = true; throw e }
      save.write(snapshot)
    }
    return snapshot ? view(snapshot.game, snapshot.id) : null
  }
}
