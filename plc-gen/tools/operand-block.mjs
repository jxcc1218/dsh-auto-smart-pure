// tools/operand-block.mjs — 打印 MOV_W/MOV_* 指令的操作数区,按 operand 边界分段
// operand 以 '01 03 01 00 00 00 00 01 00 00 00 00' 为前导? 或 '02 00' 地址记录。启发式打印区段。
import { readFileSync } from 'node:fs'
const buf = readFileSync(process.argv[2])
const hex = (s, e) => Array.from(buf.slice(s, Math.min(e + 1, buf.length)), (x) => x.toString(16).padStart(2, '0')).join(' ')
const lat = Buffer.from(buf).toString('latin1')
const mov = lat.indexOf('MOV_W') >= 0 ? lat.indexOf('MOV_W') : lat.indexOf('MOV_DW')
const eno = lat.indexOf('ENO', mov)
console.log(`MOV@${mov} ENO@${eno}`)
// destination operand after ENO (find last '02 00 <type 04/08> 10' before end-of-block), print from ENO+3 for 140 bytes
const s = eno + 3
console.log('hex from ENO+3:', hex(s, s + 150))
// also print which look like the source (immediate) vs dest
