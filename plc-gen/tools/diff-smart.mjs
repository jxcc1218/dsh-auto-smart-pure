// tools/diff-smart.mjs
// 对两个 .smart(同项目"另存为"的两份)做逆向 diff。
//
// 关键处理:MicroWIN 保存时头部目录会随内容产生整体位移,导致两份解包流
// 在"相同偏移"上整段错位。本工具先求两流的最优对齐位移(alignShift),
// 再输出"对齐后仍有差异"的区间——这些才是真实的语义变化。
//
// 用法:
//   node tools/diff-smart.mjs <A.smart> <B.smart> [--align] [--ctx N]
//  --align   自动寻找两解包流的最优相对位移并应用(默认开)
//  --ctx N   每个差异区间前后各显示 N 字节的 hex/ascii(默认 16)
import { readFileSync } from 'node:fs'
import zlib from 'node:zlib'

function unpack(path) {
  const b = readFileSync(path)
  if (!(b[0] === 0x53 && b[1] === 0x48 && b[2] === 0x33)) throw new Error(`not SH3: ${path}`)
  let z = 0
  for (let i = 0; i < b.length - 1; i++) if (b[i] === 0x78 && b[i + 1] === 0x9c) { z = i; break }
  return zlib.inflateSync(b.slice(z))
}

// 采样求最佳位移:把 B 相对 A 平移 s(可负),使区间 [lo,hi] 内逐点匹配最多
function bestAlign(a, b, lo = 0, hi = Math.min(a.length, b.length)) {
  let best = 0, bestScore = -1
  const step = Math.max(1, Math.floor((hi - lo) / 30000)) // 控制采样量
  for (let s = -2000; s <= 2000; s++) {
    let m = 0
    for (let i = lo; i < hi; i += step) { const j = i + s; if (j >= 0 && j < b.length && a[i] === b[j]) m++ }
    if (m > bestScore) { bestScore = m; best = s }
  }
  return { shift: best, score: bestScore, sampled: Math.floor((hi - lo) / step) }
}

function rangesWhereDiffer(a, b, shift) {
  const out = []
  const n = Math.max(a.length, b.length + shift)
  let start = -1
  const diffAt = (i) => {
    const da = i < a.length ? a[i] : -1
    const dbJ = i - shift
    const db = dbJ >= 0 && dbJ < b.length ? b[dbJ] : -1
    return da !== db
  }
  for (let i = 0; i < n + 1; i++) {
    const d = i < n ? diffAt(i) : false
    if (d && start < 0) start = i
    if (!d && start >= 0) { out.push([start, i - 1]); start = -1 }
  }
  return out
}

function fmtHex(buf, s, e) { return Array.from(buf.slice(s, e + 1), (x) => x.toString(16).padStart(2, '0')).join(' ') }
function fmtAsc(buf, s, e) { return Array.from(buf.slice(s, e + 1), (x) => (x >= 32 && x < 127 ? String.fromCharCode(x) : '.')).join('') }

function main() {
  const [pA, pB] = process.argv.slice(2)
  const align = !process.argv.includes('--noalign')
  const ci = process.argv.indexOf('--ctx')
  const ctx = ci >= 0 ? parseInt(process.argv[ci + 1], 10) : 16
  if (!pA || !pB) { console.error('usage: node tools/diff-smart.mjs <A.smart> <B.smart> [--noalign] [--ctx N]'); process.exit(1) }
  const a = unpack(pA), b = unpack(pB)
  console.log(`A ${pA}  len=${a.length}`)
  console.log(`B ${pB}  len=${b.length}  (Δlen=${a.length - b.length})`)
  let shift = 0
  if (align) {
    const r = bestAlign(a, b)
    shift = r.shift
    console.log(`align: A 相对 B 平移 shift=${shift} (匹配 ${r.score}/${r.sampled} 采样)`)
  } else {
    console.log('align: off')
  }
  const ranges = rangesWhereDiffer(a, b, shift)
  const total = ranges.reduce((s, r) => s + (r[1] - r[0] + 1), 0)
  console.log(`\n对齐后差异区间数=${ranges.length}  差异总字节=${total}`)
  const shown = ranges.length > 200 ? 200 : ranges.length
  for (let k = 0; k < shown; k++) {
    const [s, e] = ranges[k]
    console.log(`\n-- [${s}..${e}] len=${e - s + 1}`)
    const cs = Math.max(0, s - ctx), ce = Math.min(Math.max(a.length, b.length) - 1, e + ctx)
    // 显示 A 对齐前原始与 B;对 B 用 j=i-shift 对齐
    console.log('  A ' + fmtHex(a, cs, ce) + '\n    ' + fmtAsc(a, cs, ce))
    const bs = cs - shift, be = ce - shift
    console.log('  B ' + fmtHex(b, Math.max(0, bs), Math.min(b.length - 1, be)) + '\n    ' + fmtAsc(b, Math.max(0, bs), Math.min(b.length - 1, be)))
  }
  if (ranges.length > shown) console.log(`\n... 仅显示前 ${shown}/${ranges.length} 个区间`)
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split(/[\\/]/).pop())) main()
export { unpack, bestAlign, rangesWhereDiffer, fmtHex, fmtAsc }
