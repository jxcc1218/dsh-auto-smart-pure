// tools/struct-net.mjs — 把 MAIN 块网络体区域按"网络元素描述符"分段列出(带偏移)
// 从网络区起始 offset 起, 检测每处 'ea 07 09 00 01 00 07 00 0f 00' 特征(元素头), 打印其后的若干字节。
// 用法: node tools/struct-net.mjs <file.inflated> <netStart> <netEnd>
import { readFileSync } from 'node:fs'
const [ , , f, sS, eS] = process.argv
const buf = readFileSync(f)
const start = parseInt(sS, 10), end = parseInt(eS, 10)
const hex = (s, e) => Array.from(buf.slice(s, e), (x) => x.toString(16).padStart(2, '0')).join(' ')
// element header feature: ea 07 09 00 01 00 07 00 0f 00
const feat = [0xea, 0x07, 0x09, 0x00, 0x01, 0x00, 0x07, 0x00, 0x0f, 0x00]
let i = start
console.log(`network region ${start}..${end}, element-header feature = ${hex(0,0).length ? '' : ''}`)
let hits = 0
while (i < end - feat.length) {
  let match = true
  for (let k = 0; k < feat.length; k++) if (buf[i + k] !== feat[k]) { match = false; break }
  if (match) {
    hits++
    console.log(`\n[elHeader @${i}]  after-feature 12B: ${hex(i + feat.length, i + feat.length + 12)}`)
    console.log(`  before-feature 8B : ${hex(i - 8, i)}`)
    i += feat.length
  } else i++
}
console.log(`\ntotal element headers = ${hits}`)
