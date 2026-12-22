// tools/movw-analyze.mjs — 定位 MOV_W 指令及其字操作数(VW100/VW200)编码
// 打印 MOV_W/EN/ENO 文本上下文, 并搜索紧随的疑似字操作数记录。
import { readFileSync } from 'node:fs'
const buf = readFileSync(process.argv[2])
const hex = (s, e) => Array.from(buf.slice(s, Math.min(e + 1, buf.length)), (x) => x.toString(16).padStart(2, '0')).join(' ')
const asc = (s, e) => Array.from(buf.slice(Math.max(s, 0), Math.min(e + 1, buf.length)), (x) => (x >= 32 && x < 127 ? String.fromCharCode(x) : '.')).join('')
const lat = Buffer.from(buf).toString('latin1')
// MOV_W occurrences
const occ = []
let i = -1
while ((i = lat.indexOf('MOV_W', i + 1)) >= 0) occ.push(i)
console.log('MOV_W text @', occ)
for (const o of occ) {
  console.log(`\n--- MOV_W @${o}  ctx 80B before / 200B after ---`)
  console.log('HEX ' + hex(o - 80, o + 200))
  console.log('ASC ' + asc(o - 80, o + 200))
}
// dump a wide region around the whole instruction (from ~3400 to ~4000) in rows for manual reading
console.log('\n===== full instruction-region rows 3400..3960 =====')
for (let off = 3400; off < 3960; off += 48) {
  const hexs = Array.from(buf.slice(off, Math.min(off + 48, buf.length)), (x) => x.toString(16).padStart(2, '0')).join(' ')
  const ascs = Array.from(buf.slice(off, Math.min(off + 48, buf.length)), (x) => (x >= 32 && x < 127 ? String.fromCharCode(x) : '.')).join('')
  console.log(String(off).padStart(6) + ' ' + hexs + '  |' + ascs + '|')
}
