// tools/rows.mjs — 把一段解包流按固定字节宽打印成 offset+hex+ascii 行
// 用法: node tools/rows.mjs <file.inflated> <start> <len> [width]
import { readFileSync } from 'node:fs'
const [ , , f, startS, lenS, wS] = process.argv
const buf = readFileSync(f)
const start = parseInt(startS, 10), len = parseInt(lenS, 10)
const width = wS ? parseInt(wS, 10) : 32
const end = Math.min(start + len, buf.length)
for (let off = start; off < end; off += width) {
  const e = Math.min(end, off + width)
  const hex = Array.from(buf.slice(off, e), (x) => x.toString(16).padStart(2, '0')).join(' ')
  const asc = Array.from(buf.slice(off, e), (x) => (x >= 32 && x < 127 ? String.fromCharCode(x) : '.')).join('')
  console.log(String(off).padStart(6) + '  ' + hex.padEnd(width * 3 - 1) + '  |' + asc + '|')
}
