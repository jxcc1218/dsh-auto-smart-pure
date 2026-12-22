// tools/imm-decode.mjs — 定位并解读 var_imm 的立即数操作数
// 打印 MOV 指令操作数区(EN/ENO 之后,目的地址记录之前),供人工解读立即数记录。
import { readFileSync } from 'node:fs'
const buf = readFileSync(process.argv[2])
const hex = (s, e) => Array.from(buf.slice(s, Math.min(e + 1, buf.length)), (x) => x.toString(16).padStart(2, '0')).join(' ')
const lat = Buffer.from(buf).toString('latin1')
const movIdx = lat.indexOf('MOV_W')
console.log('MOV_W @', movIdx)
// find the destination VW200 operand record (02 00 04 10 ... c8 00) after movIdx
const mk = Buffer.from([0x02, 0x00, 0x04, 0x10, 0x00, 0x00, 0x00, 0xc8, 0x00]).toString('latin1')
const vwIdx = lat.indexOf(mk, movIdx)
console.log('VW200 dest record @', vwIdx)
// dump the whole operand area between ENO and VW200
const enoIdx = lat.indexOf('ENO', movIdx)
console.log('ENO @', enoIdx)
const start = enoIdx + 3
console.log(`\n=== operand area ${start}..${vwIdx + 9} ===`)
for (let off = start; off < vwIdx + 9; off += 32) {
  const e = Math.min(vwIdx + 9, off + 32)
  const hs = Array.from(buf.slice(off, e), (x) => x.toString(16).padStart(2, '0')).join(' ')
  const asc = Array.from(buf.slice(off, e), (x) => (x >= 32 && x < 127 ? String.fromCharCode(x) : '.')).join('')
  console.log(String(off).padStart(6) + ' ' + hs.padEnd(95) + ' |' + asc + '|')
}
// search 500 = f4 01 / 0x1f4
console.log('\n=== search f4 01 (500 LE) occurrences after MOV ===')
let i = movIdx
const f4 = Buffer.from([0xf4, 0x01]).toString('latin1')
let c = 0
while ((i = lat.indexOf(f4, i + 1)) >= 0 && i < vwIdx + 20) { console.log('  500(f4 01) @', i); c++ }
console.log('count', c)
