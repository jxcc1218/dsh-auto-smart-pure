import { inflateSync } from 'node:zlib'
import fs from 'node:fs'
function body(p){const b=fs.readFileSync(p);const t=b.subarray(0,4).toString('latin1')
  return inflateSync(b.subarray(t==='DEM\0'?0x44:0x70))}

// 验证：在示例系统块.smart（用户给的，VB0-4561）里，0x5db 是否也是 d2 11？
const S = body('samples/_sbprobe/示例系统块.smart')
console.log('示例系统块.smart  @0x5d9..0x5e0:', Array.from(S.subarray(0x5d9,0x5e1)).map(x=>x.toString(16).padStart(2,'0')).join(' '))
console.log('  u16LE @0x5db =', S.readUInt16LE(0x5db), ' (期望 4562)')

// 对照几份真实工程
const refs = {
  '骅国真机':'C:/Users/shinidg/Desktop/自动化项目/骅国.smart',
  '基础工艺真机':'samples/中央供料/中央供料系统基础工艺/中央供料系统基础工艺程序.smart',
  '天水华天真机':'C:/Users/shinidg/Desktop/天水华天科技/天水华天科技.smart',
  'template':'D:/smart200/template.smart',
}
console.log()
for (const [n,p] of Object.entries(refs)) {
  if (!fs.existsSync(p)) { console.log(n,'缺'); continue }
  const B = body(p)
  console.log(n.padEnd(14), '@0x5db u16LE =', String(B.readUInt16LE(0x5db)).padStart(6),
    ' → 保持范围 VB0–VB' + (B.readUInt16LE(0x5db)-1),
    '   附近:', Array.from(B.subarray(0x5d8,0x5e2)).map(x=>x.toString(16).padStart(2,'0')).join(' '))
}
