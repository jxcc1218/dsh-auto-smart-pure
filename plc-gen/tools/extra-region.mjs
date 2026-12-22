// tools/extra-region.mjs — 打印 base(var_network 的"少一份网络"对照)里多出的网络段
// 思路: base 与 var_network 的公共后缀从尾部起很长; 头部因工程名长度差 shift。
// 但真实目标: 定位 var_network 中"第二个网络"相对 base 独有插入的那一段。
// 直接策略: 从尾部公共后缀起点反推, 找两文件在网络列表区域内"最后一个相同记录结尾",
// 之后 var_network 多出整段 (第二个网络 + 空槽顺移)。
import { readFileSync } from 'node:fs'
const a = readFileSync(process.argv[2])
const b = readFileSync(process.argv[3])
const hex = (buf, s, e) => Array.from(buf.slice(s, Math.min(e, buf.length - 1) + 1), (x) => x.toString(16).padStart(2, '0')).join(' ')
const asc = (buf, s, e) => Array.from(buf.slice(s, Math.min(e, buf.length - 1) + 1), (x) => (x >= 32 && x < 127 ? String.fromCharCode(x) : '.')).join('')
// longest common suffix
let suf = 0
while (suf < Math.min(a.length, b.length) && a[a.length - 1 - suf] === b[b.length - 1 - suf]) suf++
console.log(`A len=${a.length} B len=${b.length} delta=${b.length - a.length} commonSuffix=${suf}`)
console.log(`=> A identical from ${a.length - suf}; B identical from ${b.length - suf}`)
// B's network-list head starts where they diverge; find the boundary of the inserted region by
// locating the LAST maximal common block within the differing head (this is where 2nd network's
// empty-slot tail rejoins base's tail-empty-slot stream).
// Simpler: report B's entire differing span (B[0 .. B.length-suf)).
const wB = b.length - suf
console.log(`\n=== var_network 差异区 B[0..${wB}) 总长 ${wB} ===`)
// print in 32-byte rows with offsets
for (let off = 0; off < wB; off += 48) {
  const e = Math.min(wB - 1, off + 47)
  const rowHex = hex(b, off, e)
  console.log(String(off).padStart(6) + '  ' + rowHex)
}
