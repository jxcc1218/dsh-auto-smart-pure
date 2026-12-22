// tools/net-operands.mjs — 用假设的网络操作数记录格式解码 MAIN 网络的操作数
// 记录: 02 00 01 <area> 00 00 00 <addrlo> <addrhi> ...  其中 addr = byte*8 + bit (uint16 LE)
// 区域码(与符号表一致): I=01 Q=02 V=10 M=20
// 用法: node tools/net-operands.mjs <file.inflated> <regionStart> <regionEnd>
import { readFileSync } from 'node:fs'
const [ , , f, sS, eS] = process.argv
const buf = readFileSync(f)
const start = parseInt(sS, 10), end = parseInt(eS, 10)
const AREA = { 0x01: 'I', 0x02: 'Q', 0x10: 'V', 0x20: 'M', 0x40: 'SM' }
const hex = (s, e) => Array.from(buf.slice(s, Math.min(e + 1, buf.length)), (x) => x.toString(16).padStart(2, '0')).join(' ')
// scan for records: 02 00 01 <area in known set> 00 00 00 <addrlo> <addrhi>
function readOperands() {
  const out = []
  for (let i = start; i < end - 10; i++) {
    if (buf[i] === 0x02 && buf[i + 1] === 0x00 && buf[i + 2] === 0x01) {
      const area = buf[i + 3]
      if (AREA[area]) {
        // address at i+7, i+8? verify constant bytes 4-6 are 00 00 00 (in observed cases)
        const addr = buf[i + 7] + buf[i + 8] * 256
        const areaName = AREA[area]
        const byteOff = Math.floor(addr / 8), bit = addr % 8
        out.push({ at: i, area: areaName, areacode: '0x' + area.toString(16).padStart(2, '0'), addr, byteOff, bit, addrStr: `${areaName}${byteOff}.${bit}`, raw: hex(i, i + 12) })
        i += 9 // skip past this record
      }
    }
  }
  return out
}
const ops = readOperands()
console.log(`===== ${f} network operands decoded (region ${start}..${end}) =====`)
for (const o of ops) {
  console.log(`@${String(o.at).padStart(5)}  area=${o.area}(${o.areacode})  addr=${o.addr}  => ${o.byteOff}*8+${o.bit} = ${o.addrStr}`)
  console.log(`            raw: ${o.raw}`)
}
console.log(`total operands: ${ops.length}`)
