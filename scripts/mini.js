import { build } from 'esbuild'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

// 自制短促门铃，16kHz / 单声道 PCM，提供给两个小游戏端。
function chime() {
  const rate = 16000, samples = Math.floor(rate * 0.32)
  const wave = Buffer.alloc(44 + samples * 2)
  wave.write('RIFF'); wave.writeUInt32LE(wave.length - 8, 4)
  wave.write('WAVEfmt ', 8); wave.writeUInt32LE(16, 16)
  wave.writeUInt16LE(1, 20); wave.writeUInt16LE(1, 22)
  wave.writeUInt32LE(rate, 24); wave.writeUInt32LE(rate * 2, 28)
  wave.writeUInt16LE(2, 32); wave.writeUInt16LE(16, 34)
  wave.write('data', 36); wave.writeUInt32LE(wave.length - 44, 40)
  const note = (t, f) => t < 0 ? 0 : Math.sin(2 * Math.PI * f * t) * Math.min(1, t * 200) * Math.exp(-22 * t)
  for (let i = 0; i < samples; i++) {
    const t = i / rate
    wave.writeInt16LE(Math.round(6000 * (note(t, 784) + note(t - .08, 587))), 44 + i * 2)
  }
  return wave
}

export async function compileMini(platform, origin = '') {
  if (!['wx', 'tt'].includes(platform)) throw Error('必须指定 wx 或 tt')
  if (origin && (!/^https:\/\/[A-Za-z0-9.-]+$/.test(origin) || new URL(origin).origin !== origin))
    throw Error('MINI_ORIGIN 仅允许 HTTPS 源，不含端口、路径、参数或凭证')
  const game = { deviceOrientation: 'portrait', networkTimeout: { request: 9000 } }
  const project = { description: '末日不打烊', compileType: 'game', setting: { es6: true } }
  const entry = origin ? "import { remote as connect } from './mini/session.js'" : "import { local as connect } from './mini/local.js'"
  const { outputFiles } = await build({
    stdin: {
      contents: `${entry}
        import { run } from './mini/ui.js'
        run(${platform}, connect(${platform}, ${JSON.stringify(origin)}), ${!!origin})`,
      resolveDir: process.cwd()
    },
    bundle: true, write: false, minify: true, format: 'iife', target: 'es2018', charset: 'utf8'
  })
  return {
    'game.js': outputFiles[0].contents,
    'game.json': JSON.stringify(game, null, 2),
    'project.config.json': JSON.stringify(project, null, 2),
    'bell.wav': chime()
  }
}

export async function buildMini() {
  for (const platform of ['wx','tt']) {
    const dir = resolve('dist', platform)
    const files = await compileMini(platform, process.env.MINI_ORIGIN)
    await mkdir(dir, { recursive: true })
    let total = 0
    for (const [name, data] of Object.entries(files)) {
      await writeFile(resolve(dir, name), data)
      total += Buffer.byteLength(data)
    }
    console.log(platform, process.env.MINI_ORIGIN ? '联机' : '单机', total, 'bytes')
  }
}
if (pathToFileURL(process.argv[1]).href === import.meta.url) await buildMini()
