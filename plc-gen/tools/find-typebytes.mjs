// tools/find-typebytes.mjs — 在解包流里搜 MOV_ 指令文本, 并列出操作数记录里所有出现的"类型字节"值
// 用法: node tools/find-typebytes.mjs <file.inflated> [regionStart] [regionEnd]
import { readFileSync } from 'node:fs'
const buf = readFileSync(process.argv[2])
const rs = process.argv[3] ? parseInt(process.argv[3], 10) : 0
const re = process.argv[4] ? parseInt(process.argv[4], 10) : buf.length
const hex = (s, e) => Array.from(buf.slice(s, Math.min(e + 1, buf.length)), (x) => x.toString(16).padStart(2, '0')).join(' ')
const lat = Buffer.from(buf).toString('latin1')
// instruction text markers
for (const t of ['MOV_B', 'MOV_W', 'MOV_DW', 'MOV_D', 'MOV']) {
  const a = []
  let k = -1
  while ((k = lat.indexOf(t, k + 1)) >= 0) a.push(k)
  if (a.length) console.log(`text "${t}" @ ${a.slice(0, 8).join(', ')}`)
}
console.log('')
console.log(`scanning region ${rs}..${re} for operand records "02 00 <type> <area> 00 00 00"`)
console.log('area codes seen per type-byte:')
const seen = new Map()
for (let i = rs; i < re - 9; i++) {
  if (buf[i] === 0x02 && buf[i + 1] === 0x00) {
    const tb = buf[i + 2]
    const area = buf[i + 3]
    // only consider if bytes 4-6 look like padding 00 00 00 (address follows)
    if (buf[i + 4] === 0x00 && buf[i + 5] === 0x00 && buf[i + 6] === 0x00) {
      // area must be a plausible code: high nibble structure I/Q/V/M/SM etc. accept any for now
      const key = `0x${tb.toString(16).padStart(2, '0')}`
      if (!seen.has(key)) seen.set(key, new Set())
      seen.get(key).add(`0x${area.toString(16).padStart(2, '0')}`)
    }
  }
}
for (const [tb, areas] of [...seen.entries()].sort()) {
  console.log(`  type=0x${tb.replace('0x0','').padStart(2,'0')}  areas={${[...areas].join(',')}}  sample@ ...`)
}
