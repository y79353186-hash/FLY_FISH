import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { createWorld, date } from '../core/world.js'
import { catalogue, simulate } from '../core/sim.js'

const dir = process.env.SIM_DIR ?? 'evidence'
mkdirSync(dir, { recursive: true })
const seeds = process.argv.length > 2 ? process.argv.slice(2).map(Number) : [91, 2030, 20261217, 8723, 987654321]
const fmt = x => Number(x.toFixed(4))
const mean = xs => xs.length ? fmt(xs.reduce((a, b) => a + b, 0) / xs.length) : null
const hash = data => createHash('sha256').update(data).digest('hex')
const count = a => new Set(a).size
const narrative = []
const summaries = []
const coverage = new Set()

for (const seed of seeds) {
  const initial = createWorld(seed)
  const { world, log } = simulate(initial)
  const lines = log.map(r => JSON.stringify(r)).join('\n') + '\n'
  if (seed === seeds[0]) writeFileSync(dir + '/sim-first.jsonl.gz', gzipSync(lines, { level: 9 }))
  const actions = log.filter(r => r.type !== 'meal')
  const stories = actions.filter(r => catalogue.get(r.type).story)
  const meals = log.filter(r => r.type === 'meal')
  const branches = actions.filter(r => r.cause !== null)
  const signatures = new Map()
  const lastStory = new Map()
  const worldSignatures = new Set()
  const gaps = []
  let shortRepeats = 0
  for (const r of actions) coverage.add(r.type)
  for (const r of stories) {
    const e = catalogue.get(r.type)
    const semantic = [e.motivation, e.action, e.effect].join('|')
    worldSignatures.add(semantic)
    const key = r.store + '|' + semantic
    if (signatures.has(key) && r.day - signatures.get(key) <= 7) shortRepeats++
    signatures.set(key, r.day)
    if (lastStory.has(r.store)) gaps.push(r.day - lastStory.get(r.store))
    lastStory.set(r.store, r.day)
  }
  const stocks = Object.fromEntries(Object.keys(initial.stores[0].stock).map(k => {
    const values = world.stores.map(s => s.stock[k])
    return [k, { initial: initial.stores[0].stock[k], min: Math.min(...values), mean: mean(values), max: Math.max(...values) }]
  }))
  summaries.push({
    seed, logSHA256: hash(lines), worldSHA256: hash(JSON.stringify(world)), actions: actions.length,
    observedTypes: count(actions.map(r => r.type)), stories: stories.length, linkedOutcomes: branches.length,
    distinctBranches: count(branches.map(r => r.type)), storyRepeatStore: fmt(1 - signatures.size / stories.length),
    storyRepeatWorld: fmt(1 - worldSignatures.size / stories.length),
    storyRepeat7days: fmt(shortRepeats / stories.length), meanGapDays: mean(gaps),
    uniqueLifeCourses: count(world.people.map(p => p.memories.filter(m => m.actors[0] === p.id).map(m => m.type).join('/'))),
    shortageStoreDays: meals.filter(r => r.short).length, stocks
  })
  narrative.push('## 种子 ' + seed, '')
  const shown = new Set()
  for (const b of branches) {
    const root = log[b.cause]
    if (shown.has(root.type)) continue
    shown.add(root.type)
    narrative.push('**' + (root.store + 1) + ' 号店 · ' + root.actors[0] + '**', '',
      ...[root, b].map(r => '- ' + date(r.day) + ' (#' + r.seq + ') ' + r.text), '')
    if (shown.size === 3) break
  }
}
const report = { stores: 10, people: 100, days: 100, catalogue: catalogue.size,
  observed: coverage.size, unobserved: [...catalogue.keys()].filter(k => !coverage.has(k)), summaries }
writeFileSync(dir + '/sim-summary.json', JSON.stringify(report, null, 2) + '\n')
writeFileSync(dir + '/sim-stories.md', '# 跨日因果样本\n\n每轮按日志次序取前三个不同前因的已兑现分支。括号内为该种子的事件序号。\n\n' + narrative.join('\n'))
console.log({ catalogue: report.catalogue, observed: report.observed, unobserved: report.unobserved })
console.table(summaries.map(({ logSHA256, worldSHA256, stocks, ...rest }) => rest))
