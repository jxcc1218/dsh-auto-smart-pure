// tools/network-delta.mjs — 精确定位两份 .smart(仅差若干网络)之间网络体的差异区间
// 通过对齐公共锚点后, 逐段找出: 完全相同的公共前缀/后缀, 以及中间的差异块。
import { readFileSync } from 'node:fs'
import zlib from 'node:zlib'
function load(path) {
  const b = readFileSync(path)
  if (b.length >= 3 && b[0] === 0x53 && b[1] === 0x48 && b[2] === 0x33) {
    let z = 0
    for (let i = 0; i < b.length - 1; i++) if (b[i] === 0x78 && b[i + 1] === 0x9c) { z = i; break }
    return zlib.inflateSync(b.slice(z))
  }
  return b
}
const [A, B] = process.argv.slice(2)
const a = load(A), b = load(B)
console.log(`A len=${a.length}  B len=${b.length}  delta=${b.length - a.length}`)
// longest common suffix (from tail)
let suf = 0; while (suf < Math.min(a.length, b.length) && a[a.length - 1 - suf] === b[b.length - 1 - suf]) suf++
console.log(`common suffix = ${suf} B (A tail from ${a.length - suf}, B tail from ${b.length - suf})`)
// longest common prefix
let pre = 0; while (pre < Math.min(a.length, b.length) && a[pre] === b[pre]) pre++
console.log(`common prefix = ${pre} B`)
console.log(`middle span  : A [${pre}..${a.length - suf}) len=${a.length - suf - pre}, B [${pre}..${b.length - suf}) len=${b.length - suf - pre}`)
