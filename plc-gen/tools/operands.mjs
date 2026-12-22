// tools/operands.mjs — 在网络操作数区里, 扫描形如 <areaByte> <addr lo> <addr hi> 的操作数记录并解释
// 基于发现: 地址 = uint16 LE(byte*8+bit)。操作数记录含 area 字节 + bit-address。
// 用法: node tools/operands.mjs <file.inflated> <startAbs> <len>
import { readFileSync } from 'node:fs'
const [ , , f, sS, lS] = process.argv
const buf = readFileSync(f)
const start = parseInt(sS, 10), len = parseInt(lS, 10)
const AREA = { 1:'I', 0x10:'V', 0x20:'M', 2:'Q', 0x40:'SM' }
// 已知 var_addr 里 V100.7 的操作数: ... 02 00 01 <10> 00 00 00 <27 03> ...
// 我们在区域内扫描所有 '02 00 01' 后跟的候选结构
const h3 = [0x02, 0x00, 0x01]
let i = start
let count = 0
while (i < start + len - 20) {
  let m = true
  for (let k = 0; k < 3; k++) if (buf[i + k] !== h3[k]) { m = false; break }
  if (m) {
    const b0 = buf[i + 3], b1 = buf[i + 4], b2 = buf[i + 5], b3 = buf[i + 6], b4 = buf[i + 7], b5 = buf[i + 8], b6 = buf[i + 9]
    // try interpret: b0=area? then b1,b2 constant 00 00, then addr at b3,b4?  Actually observed: 02 00 01 | 10 | 00 00 00 | 27 03
    // structure A: [02 00 01][area? b0][00 00?][addr?]  for var_addr b0=0x10,b1=0,b2=0,b3=0,b4=0x27,b5=0x03
    console.log(`02 00 01 @${i}:  next bytes ${Array.from(buf.slice(i+3,i+12),x=>x.toString(16).padStart(2,'0')).join(' ')}`)
    count++
  }
  i++
}
console.log(`total candidates=${count}`)
