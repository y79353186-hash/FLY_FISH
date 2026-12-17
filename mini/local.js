import { newGame, join, act, validate, view } from '../core/game.js'
import { storage } from './session.js'

export function local(host) {
  const save = storage(host, 'changming/v1/solo')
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
