// tools/align-after.mjs — 对齐两个解包流到指定锚点之后逐字节比较, 打印差异块的精确 hex
// 用于 "加了若干网络的两份" 定位网络记录体与长度/offset 联动字段。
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
const A = process.argv[2], B = process.argv[3]
const anchor = Buffer.from(process.argv[4] || '55 5f 02 00', 'hex') // default: MAIN 头后锚
const maxDump = process.argv[5] ? parseInt(process.argv[5], 10) : 2400
const a = load(A), b = load(B)
const sa = Buffer.from(a).indexOf(anchor), sb = Buffer.from(b).indexOf(anchor)
console.log(`A=${A} len=${a.length} anchor@${sa}`)
console.log(`B=${B} len=${b.length} anchor@${sb}`)
const hex = (buf, s, e) => Array.from(buf.slice(s, e + 1), (x) => x.toString(16).padStart(2, '0')).join(' ')
const p = sa, q = sb
let i = 0
// find first diff after anchor
while (i < maxDump && (a[p + i] ?? -1) === (b[q + i] ?? -1)) i++
console.log(`identical for ${i} bytes after anchor, first diff at rel ${i} (A abs ${p + i}, B abs ${q + i})`)
console.log('\n=== A region ===')
console.log(hex(a, p + i - 8, Math.min(a.length - 1, p + i + 900)))
console.log('\n=== B region ===')
console.log(hex(b, q + i - 8, Math.min(b.length - 1, q + i + 900)))
