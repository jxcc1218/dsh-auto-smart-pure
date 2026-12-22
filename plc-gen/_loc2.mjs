import { inflateSync } from 'node:zlib'
import fs from 'node:fs'
function body(p){const b=fs.readFileSync(p);const t=b.subarray(0,4).toString('latin1')
  return inflateSync(b.subarray(t==='DEM\0'?0x44:0x70))}

// 记录 0 = 表头：+4..+7 == 00 00 00 01 ，+12..+19 == 02 00 00 00 10 00 00 00
// 其后 6 条 × 20B = 保持范围槽，NE@+4(u16)，Offset@+0(u32)
export function locate(B) {
  const hits = []
  for (let base = 0; base + 7*20 <= B.length; base++) {
    if (!(B[base+4]===0 && B[base+5]===0 && B[base+6]===0 && B[base+7]===1)) continue
    if (B.readUInt32LE(base+8) !== 0) continue
    if (B.readUInt32LE(base+12) !== 2) continue
    if (B.readUInt32LE(base+16) !== 16) continue
    // 6 个槽必须 sane
    let ok = true
    for (let i=1;i<=6;i++) {
      const at = base + i*20
      if (B.readUInt32LE(at) > 20479) { ok=false; break }
      if (B.readUInt16LE(at+4) > 20479) { ok=false; break }
      if (B.readUInt32LE(at+8) > 0xFFFF) { ok=false; break }
    }
    if (ok) hits.push(base)
  }
  return hits
}
const cases = [
  ['template(DEM)', 'D:/smart200/template.smart'],
  ['b(API基线)', '_sb/ctl/b.smart'],
  ['c(API 4562)', '_sb/ctl/c.smart'],
  ['d(6槽 111..666)', '_sb/ctl/d.smart'],
  ['示例(SH3,VB0-4561)', 'samples/_sbprobe/示例系统块.smart'],
  ['产物 中央供料', 'samples/中央供料/中央供料/中央供料.smart'],
  ['产物 骅国', 'samples/中央供料/骅国/骅国.smart'],
  ['产物 天海合聚', 'samples/中央供料/天海合聚/天海合聚.smart'],
  ['产物 考题6路', 'samples/中央供料/考题6路/考题6路.smart'],
  ['骅国真机', 'C:/Users/shinidg/Desktop/自动化项目/骅国.smart'],
  ['基础工艺真机', 'samples/中央供料/中央供料系统基础工艺/中央供料系统基础工艺程序.smart'],
  ['天水华天真机', 'C:/Users/shinidg/Desktop/天水华天科技/天水华天科技.smart'],
]
let pass=0, total=0
for (const [n,p] of cases) {
  if (!fs.existsSync(p)) continue
  total++
  const B = body(p)
  const h = locate(B)
  if (h.length===1) pass++
  let info = ''
  if (h.length===1){
    const b0=h[0], rows=[]
    for(let i=1;i<=6;i++){const at=b0+i*20; rows.push('('+B.readUInt32LE(at)+','+B.readUInt16LE(at+4)+')')}
    info = '  base=0x'+b0.toString(16)+'  [off,NE]=' + rows.join(' ')
  }
  console.log(n.padEnd(18)+' 命中 '+String(h.length).padStart(2)+(h.length===1?'  ✓':'  ✗')+info)
}
console.log('\n唯一定位: ' + pass + '/' + total)
