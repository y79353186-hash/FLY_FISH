import { DatabaseSync, backup } from 'node:sqlite'
import { closeSync, existsSync, mkdirSync, openSync } from 'node:fs'
import { dirname } from 'node:path'
import { verify } from './storage.js'

// 备份与恢复都使用 SQLite 的一致性快照 API，目标必须为空闲的新文件。
export async function copyVerified(rules, source, target) {
  const db = new DatabaseSync(source, { readOnly: true })
  try {
    mkdirSync(dirname(target), { recursive: true, mode: 0o700 })
    if (['-wal', '-shm', '-journal'].some(s => existsSync(target + s))) throw Error('目标路径仍有数据库旁文件')
    closeSync(openSync(target, 'wx', 0o600))
    await backup(db, target)
  } finally {
    db.close()
  }
  const copy = new DatabaseSync(target)
  try {
    copy.exec('PRAGMA journal_mode=DELETE')
    return verify(copy, rules)
  } finally {
    copy.close()
  }
}

if (import.meta.main) {
  const [mode, source, target] = process.argv.slice(2)
  if (!['backup', 'restore'].includes(mode) || !source || !target) {
    throw Error('用法 node server/backup.js backup|restore <源路径> <新路径>')
  }
  const rules = await import('../core/game.js')
  const version = await copyVerified(rules, source, target)
  console.log(JSON.stringify({ mode, verified: true, version }))
}
