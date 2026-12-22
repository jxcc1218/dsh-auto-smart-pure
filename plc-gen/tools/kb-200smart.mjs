// tools/kb-200smart.mjs
// ============================================================================
// S7-200 SMART 蒸馏技能库 · 查询入口
//
// 为什么有这个工具(主人 2026-10-15 要求):
//   桌面 `S7-200-SMART蒸馏技能/` 是《S7-200 SMART 系统手册》V2.8 蒸馏出的
//   **56 张能力卡**(17 个能力域,每张 R/I/A1/A2/E/B 六段,带 PDF 页锚点),
//   另有机器可读索引 `.cangjie/capabilities/verified.yaml`。
//   主人要求:**"在这个项目中随时随地使用它"** —— 所以做成可检索入口,
//   并把它写进 AGENTS.md 的"先查证后动手"链条(铁律 12),排在官方手册之前或并列。
//
// 为什么它能防错:
//   本项目已两次因"凭印象"吃亏 ——
//     · 臆造 "VW/MW/VD/SD 必须偶数"(官方只要求 **AIW/AQW** 偶数)⇒ 误杀合法程序;
//     · 主时钟写成 `T${37+3i}` ⇒ 回路 10 起落进 T64–T100(TONR 号段)⇒ 编译错误 37。
//   这两条**卡库/手册里都有明确出处**(c024 的"AI/AQ 偶数";§9.17 的定时器号段表)。
//   ⇒ 规则:凡涉及**硬约束、号段、容量、属性**,先查卡库再动手。
//
// 用法:
//   node tools/kb-200smart.mjs list                     # 列全部能力卡(按能力域)
//   node tools/kb-200smart.mjs find <关键词>             # 按意图/关键词/标题检索
//   node tools/kb-200smart.mjs show <卡号或slug>         # 打印卡片全文
//   node tools/kb-200smart.mjs probe <问题>              # 打印检索结果 + 可直接读的卡片路径
//
// 环境变量 KB200SMART_ROOT 可覆盖卡库位置(换机时用)。
// ============================================================================
import { readFileSync, existsSync, readdirSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))

/** 找出卡库根目录:环境变量 > 项目同级 > 项目内 */
function findRoot() {
  const cands = [
    process.env.KB200SMART_ROOT,
    resolve(__dirname, '..', '..', 'S7-200-SMART蒸馏技能'),          // 与 plc-gen 同级
    resolve(__dirname, '..', 'vendor', 'S7-200-SMART蒸馏技能'),       // 随项目携带
    resolve(__dirname, '..', 'docs', 'kb', 'S7-200-SMART蒸馏技能'),
  ].filter(Boolean)
  for (const c of cands) if (existsSync(join(c, 'SKILL.md'))) return c
  return null
}

const ROOT = findRoot()
if (!ROOT) {
  console.error('✗ 找不到 S7-200 SMART 蒸馏技能库。')
  console.error('  期望位置(任一):')
  console.error('    <plc-gen 的上级>/S7-200-SMART蒸馏技能')
  console.error('    <plc-gen>/vendor/S7-200-SMART蒸馏技能')
  console.error('  或用环境变量 KB200SMART_ROOT 指定。')
  process.exit(2)
}
const CARDS = join(ROOT, 'cards')

/** 读 SKILL.md 的路由表 → [{domain, intent, capability, keywords, card, pages}] */
function loadRouter() {
  const md = readFileSync(join(ROOT, 'SKILL.md'), 'utf8')
  const out = []
  let domain = ''
  for (const line of md.split(/\r?\n/)) {
    const h = /^##\s+(.+?)(（\d+ 张）)?\s*$/.exec(line)
    if (h && !/^(使用方式|覆盖与不覆盖|通用裁决规则|能力域总览)$/.test(h[1])) { domain = h[1]; continue }
    const m = /^\|\s*(.+?)\s*\|\s*(.+?)\s*\|\s*(.+?)\s*\|\s*\[`(.+?)`\]\((.+?)\)\s*\|\s*(.+?)\s*\|$/.exec(line)
    if (m) out.push({ domain, intent: m[1], capability: m[2], keywords: m[3], card: m[4], path: m[5], pages: m[6] })
  }
  return out
}

const argv = process.argv.slice(2)
const cmd = argv[0] || 'list'
const q = argv.slice(1).join(' ')

const router = loadRouter()

if (cmd === 'list') {
  const byDomain = new Map()
  for (const r of router) {
    if (!byDomain.has(r.domain)) byDomain.set(r.domain, [])
    byDomain.get(r.domain).push(r)
  }
  console.log(`卡库: ${ROOT}\n能力卡 ${router.length} 张,${byDomain.size} 个能力域\n`)
  for (const [d, arr] of byDomain) {
    console.log(`## ${d}`)
    for (const r of arr) console.log(`   ${r.card}  — ${r.capability}`)
    console.log('')
  }
} else if (cmd === 'find' || cmd === 'probe') {
  if (!q) { console.error('用法: node tools/kb-200smart.mjs find <关键词>'); process.exit(2) }
  const terms = q.split(/\s+/).filter(Boolean)
  const scored = router.map((r) => {
    const hay = `${r.intent} ${r.capability} ${r.keywords}`.toLowerCase()
    let s = 0
    for (const t of terms) {
      const lt = t.toLowerCase()
      if (hay.includes(lt)) s += 1
      if (r.keywords.toLowerCase().includes(lt)) s += 2
    }
    return { r, s }
  }).filter((x) => x.s > 0).sort((a, b) => b.s - a.s)
  if (!scored.length) {
    console.log(`未命中:"${q}"`)
    console.log('建议:node tools/kb-200smart.mjs list  查看全部能力域;或换关键词。')
    process.exit(1)
  }
  console.log(`检索 "${q}" —— 命中 ${scored.length} 张:\n`)
  for (const { r } of scored.slice(0, 8)) {
    console.log(`● ${r.card}   [${r.domain}]`)
    console.log(`   适用:${r.intent.replace(/；/g, ' / ')}`)
    console.log(`   要点:${r.capability}`)
    console.log(`   关键词:${r.keywords}`)
    if (cmd === 'probe') console.log(`   读卡:node tools/kb-200smart.mjs show ${r.card}`)
    console.log('')
  }
} else if (cmd === 'show') {
  if (!q) { console.error('用法: node tools/kb-200smart.mjs show <卡号或slug>'); process.exit(2) }
  let file = null
  if (existsSync(join(CARDS, q))) file = join(CARDS, q)
  else {
    const hits = readdirSync(CARDS).filter((f) => f.includes(q))
    if (hits.length === 1) file = join(CARDS, hits[0])
    else if (hits.length > 1) { console.error(`"${q}" 命中多张:\n  ` + hits.join('\n  ')); process.exit(2) }
  }
  if (!file) { console.error(`找不到卡片 "${q}"`); process.exit(2) }
  console.log(readFileSync(file, 'utf8'))
} else {
  console.error('用法: node tools/kb-200smart.mjs list | find <词> | show <卡> | probe <问题>')
  process.exit(2)
}
