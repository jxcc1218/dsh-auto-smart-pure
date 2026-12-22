// tools/shift-diff.mjs — 带局部位移对齐的两流差异
// 两份 .smart 若内部工程名长度不同, 会在程序区引入一个近似恒定的位移。
// 这里让用户提供一个"锚点绝对偏移对"(A 里某标记的偏移, B 里同一标记的偏移)以推定 shift,
// 然后打印 A[s..e] 与 B[s+shift..e+shift] 逐字节差异分组(含上下文)。
// 用法: node tools/shift-diff.mjs <A> <B> <anchorInA> <anchorInB> <start> <end>
import { readFileSync } from 'node:fs'
const [ , , fA, fB, aAbs, bAbs, start, end] = process.argv
const a = readFileSync(fA), b = readFileSync(fB)
const shift = parseInt(bAbs, 10) - parseInt(aAbs, 10)
const S = parseInt(start, 10), E = parseInt(end, 10)
const hex = (buf, s, e) => Array.from(buf.slice(s, Math.min(e, buf.length - 1) + 1), (x) => x.toString(16).padStart(2, '0')).join(' ')
const asc = (buf, s, e) => Array.from(buf.slice(s, Math.min(e, buf.length - 1) + 1), (x) => (x >= 32 && x < 127 ? String.fromCharCode(x) : '.')).join('')
console.log(`A=${fA} B=${fB} shift(B-A)=${shift}  window A[${S}..${E})`)
const diffs = []
for (let i = S; i < E; i++) { const j = i + shift; if (j < 0 || j >= b.length || a[i] !== b[j]) diffs.push(i) }
const groups = []
let gs = -1, ge = -1
for (const i of diffs) { if (gs < 0) { gs = i; ge = i } else if (i === ge + 1) { ge = i } else { groups.push([gs, ge]); gs = i; ge = i } }
if (gs >= 0) groups.push([gs, ge])
console.log(`differing bytes=${diffs.length}  contiguous groups=${groups.length}`)
for (const [s, e] of groups) {
  const cs = Math.max(s - 10, 0), ce = Math.min(e + 10, E - 1)
  console.log(`\n-- group A[${s}..${e}] len=${e - s + 1} (A abs)`)
  console.log('A ' + hex(a, cs, ce))
  console.log('  ' + asc(a, cs, ce))
  console.log('B ' + hex(b, cs + shift, ce + shift))
  console.log('  ' + asc(b, cs + shift, ce + shift))
}
