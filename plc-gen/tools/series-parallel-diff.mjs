// tools/series-parallel-diff.mjs — base(串联) vs par2(并联):打印差异字节的干净前后对照
// 用法: node tools/series-parallel-diff.mjs
import { readFileSync } from 'node:fs'
const A = readFileSync('E:/DSH_work/plc-gen/samples/base.inflated.bin')
const B = readFileSync('E:/DSH_work/plc-gen/samples/par2.inflated.bin')
const hex = (b, s, e) => Array.from(b.slice(s, e)).map(x => x.toString(16).padStart(2, '0')).join(' ')
// 找 [48,3094) 所有差异起始,聚成连续组
let groups = []
let i = 48
const end = 3094
while (i < end) {
  if (A[i] !== B[i]) {
    let j = i
    while (j < end && A[j] !== B[j]) j++
    groups.push([i, j])
    i = j
  } else i++
}
// 打印每组,含前 12 后 16 上下文,并在相同坐标并排
for (const [s, e] of groups) {
  const ctxB = 10, ctxA = 16
  const ls = Math.max(0, s - ctxB), le = Math.min(A.length, e + ctxA)
  console.log(`\n=== diff @${s}..${e} (len ${e - s}) ===`)
  console.log(`A ${hex(A, ls, le)}`)
  console.log(`B ${hex(B, ls, le)}`)
  // caret on differing abs positions within printed range
  let caret = ''
  for (let k = ls; k < le; k++) caret += (A[k] !== B[k] ? '^' : ' ') + (k >= ls && (k - ls + 1) % 1 === 0 ? '' : '')
  // caret per byte: print a 2-char column marker
  let care = ''
  for (let k = ls; k < le; k++) care += (A[k] !== B[k] ? '^^' : '  ') + ' '
  console.log('  ' + care.trimEnd())
  console.log(`abs offset of caret: between ${s} and ${e}`)
}
console.log(`\ntotal differing bytes=${groups.reduce((n, g) => n + (g[1] - g[0]), 0)} groups=${groups.length}`)
