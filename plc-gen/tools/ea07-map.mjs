// tools/ea07-map.mjs — 在一个网络区域里列出 ea07 元素头与 operand(02 00 <bit>…) 的相对布局
// 用法: node tools/ea07-map.mjs <file.inflated> <netStart> <netEnd>
import { readFileSync } from 'node:fs'
const [f, sS, eS] = process.argv.slice(2)
const b = readFileSync(f)
const start = parseInt(sS, 10), end = parseInt(eS, 10)
const hex = (s, e) => Array.from(b.slice(s, e)).map(x => x.toString(16).padStart(2, '0')).join(' ')
const rows = []
for (let i = start; i < end - 1; i++) {
  if (b[i] === 0xea && b[i + 1] === 0x07) {
    rows.push(`${String(i).padStart(5)} ea07       after12: ${hex(i + 2, i + 2 + 12)}  before8: ${hex(i - 8, i)}`)
    i += 1
  } else if (b[i] === 0x02 && b[i + 1] === 0x00) {
    const type = b[i + 2]
    if (type === 0x01 || type === 0x02 || type === 0x04 || type === 0x08) {
      const area = b[i + 3]
      rows.push(`${String(i).padStart(5)} operand  type=${type.toString(16)} area=${area.toString(16).padStart(2, '0')} off=${b[i + 7] | (b[i + 8] << 8)}`)
      i += 1
    }
  }
}
console.log(rows.join('\n'))
