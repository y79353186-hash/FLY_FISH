import * as rules from '../core/game.js'
import { openGame } from './storage.js'
import { createApp } from './http.js'

process.umask(0o077)
const { HOST = '127.0.0.1', PORT = '3000', DB_PATH, SEED = '20301201', LIMIT_PER_MINUTE = '180' } = process.env
const game = openGame(rules, { file: DB_PATH, seed: Number(SEED) })
const server = createApp(game, { perMinute: Number(LIMIT_PER_MINUTE) })
server.listen(Number(PORT), HOST, () => console.log('长明便利店已启动，端口 ' + server.address().port))
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => server.close(() => game.close()))
}
