import { createServer } from 'node:http'
import { randomBytes } from 'node:crypto'
import { readFile, realpath } from 'node:fs/promises'
import { extname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Rejection } from './storage.js'

const staticRoot = fileURLToPath(new URL('../client/', import.meta.url))
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg',
  '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.woff2': 'font/woff2'
}

async function serve(res, path) {
  if (path === '/') path = '/index.html'
  const type = mime[extname(path)]
  if (!type || !/^\/(?:[\w-]+\/)*[\w-]+\.[a-z0-9]+$/.test(path)) throw new Rejection(404, '文件不存在')
  const file = ['/rules.js', '/config.js'].includes(path) ? fileURLToPath(new URL('../core' + path, import.meta.url)) : staticRoot + path.slice(1)
  if (await realpath(file).catch(() => null) !== file) throw new Rejection(404, '文件不存在')
  const bytes = await readFile(file)
  res.writeHead(200, { 'Content-Type': type }).end(bytes)
}

const object = x => x && typeof x === 'object' && !Array.isArray(x)
function checkShape(value, depth = 0) {
  if (depth > 8 || (typeof value === 'number' && !Number.isFinite(value))) throw new Rejection(400, '数据超出范围')
  if (!value || typeof value !== 'object') return
  for (const [key, nested] of Object.entries(value)) {
    if (key in Object.prototype || key === 'prototype') throw new Rejection(400, '字段不合法')
    checkShape(nested, depth + 1)
  }
}

async function read(req, kind) {
  if (req.headers['content-type']?.split(';')[0].toLowerCase() !== 'application/json') {
    throw new Rejection(415, '仅支持 JSON')
  }
  const parts = []
  let size = 0
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length
    if (size > 8192) throw new Rejection(413, '数据过大')
    parts.push(chunk)
  }
  let input
  try { input = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(parts))) }
  catch { throw new Rejection(400, '请求无法解析') }
  checkShape(input)
  if (!object(input) || typeof input.key !== 'string' || !/^[a-f0-9]{32}$/.test(input.key)) {
    throw new Rejection(400, '请求编号错误')
  }
  const allowed = kind === 'join' ? ['key', 'profile'] : ['key', 'action', 'version']
  if (Object.keys(input).some(k => !allowed.includes(k))) throw new Rejection(400, '请求字段错误')
  if (kind === 'join') {
    if (!object(input.profile)) throw new Rejection(400, '角色格式错误')
  } else if (!object(input.action) || typeof input.action.type !== 'string' ||
      !/^[a-zA-Z][\w-]{0,47}$/.test(input.action.type) ||
      !Number.isSafeInteger(input.version) || input.version < 0) {
    throw new Rejection(400, '行动格式或存档版本错误')
  }
  return input
}

function authenticate(req) {
  const m = /^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization || '')
  if (!m) throw new Rejection(401, '需要身份凭证')
  return m[1]
}

function limit(perMinute) {
  const buckets = new Map()
  return ip => {
    const now = performance.now()
    if (buckets.size >= 4096) {
      for (const [key, b] of buckets) if (now - b.at > 60000) buckets.delete(key)
    }
    const prior = buckets.get(ip) || { tokens: perMinute, at: now }
    const tokens = Math.min(perMinute, prior.tokens + (now - prior.at) * perMinute / 60000)
    if (tokens < 1 || (!buckets.has(ip) && buckets.size >= 4096)) throw new Rejection(429, '请求过快，请稍后再试')
    buckets.set(ip, { tokens: tokens - 1, at: now })
  }
}

function json(res, value, status = 200) {
  const text = JSON.stringify(value)
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }).end(text)
}

export function createApp(game, { perMinute = 180, log = console.log } = {}) {
  if (!Number.isSafeInteger(perMinute) || perMinute < 1) throw Error('限流参数错误')
  const consume = limit(perMinute)
  return createServer({ requestTimeout: 15000, headersTimeout: 10000, maxHeaderSize: 8192 }, async (req, res) => {
    const path = req.url.split('?')[0]
    const start = performance.now()
    const route = ['/api/act', '/api/state', '/api/join', '/api/health', '/api/nonce'].includes(path) ? path : 'static'
    const requestId = randomBytes(8).toString('hex')
    let reason
    res.setHeader('X-Request-Id', requestId)
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'self'")
    try {
      if (!path.startsWith('/api/')) {
        if (req.method !== 'GET' && req.method !== 'HEAD') throw new Rejection(405, '仅支持读取')
        return await serve(res, path)
      }
      consume(req.socket.remoteAddress)
      if (route === 'static') throw new Rejection(404, '接口不存在')
      const write = path === '/api/join' || path === '/api/act'
      if (req.method !== (write ? 'POST' : 'GET')) throw new Rejection(405, '请求方式错误')
      if (path === '/api/health') return json(res, { ok: !!game.health() })
      if (path === '/api/nonce') return json(res, { key: randomBytes(16).toString('hex') })
      const token = path === '/api/join' ? undefined : authenticate(req)
      if (path === '/api/state') return json(res, game.state(token))
      const kind = path.slice(5)
      const input = await read(req, kind)
      json(res, game.mutate(kind, input, token))
    } catch (e) {
      req.resume()
      const busy = e.errcode === 5 || e.errcode === 6
      const status = e instanceof Rejection ? e.status : busy ? 503 : 500
      if (status === 429) res.setHeader('Retry-After', Math.ceil(60 / perMinute))
      if (status === 503) res.setHeader('Retry-After', '5')
      if (status >= 500) reason = busy ? 'locked' : e.code === 'ERR_SQLITE_ERROR' ? 'sqlite' : 'internal'
      json(res, { error: status >= 500 ? '街区暂时无法响应，请稍后重试' : e.message }, status)
    } finally {
      if (route !== 'static' || reason) {
        log(JSON.stringify({ requestId, route, status: res.statusCode, reason, ms: Math.round(performance.now() - start) }))
      }
    }
  })
}
