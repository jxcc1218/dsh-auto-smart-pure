import { inflateSync } from 'node:zlib'
import fs from 'node:fs'
function body(p){const b=fs.readFileSync(p);const t=b.subarray(0,4).toString('latin1')
  return inflateSync(b.subarray(t==='DEM\0'?0x44:0x70))}

// 稳定定位：7 条 × 20B 记录，每条 +12..+19 == 02 00 00 00 10 00 00 00
const TAIL = Buffer.from([0x02,0,0,0, 0x10,0,0,0])
const N_REC = 6, STRIDE = 20
export function locateRetentive(B) {
  const hits = []
  for (let base = 0; base + N_REC*STRIDE <= B.length; base++) {
    let ok = true
    for (let i = 0; i < N_REC; i++) {
      const at = base + i*STRIDE + 12
      if (B.compare(TAIL, 0, 8, at, at+8) !== 0) { ok = false; break }
    }
    if (!ok) continue
    // 附加约束：rec0 的 +4..+7 应为 00 00 00 01
    if (!(B[base+4]===0 && B[base+5]===0 && B[base+6]===0 && B[base+7]===1)) continue
    // 槽 0..5 的 NE / Offset 必须落在合理范围
    let sane = true
    for (let i = 1; i <= 5; i++) {
      const at = base + i*STRIDE
      if (B.readUInt32LE(at) > 20479 || B.readUInt16LE(at+4) > 20479) { sane = false; break }
    }
    if (sane) hits.push(base)
  }
  return hits
}

const cases = [
  ['template(DEM)', 'D:/smart200/template.smart'],
  ['b(API基线)', '_sb/ctl/b.smart'],
  ['c(API 4562)', '_sb/ctl/c.smart'],
  ['d(6槽)', '_sb/ctl/d.smart'],
  ['示例(SH3)', 'samples/_sbprobe/示例系统块.smart'],
  ['产物 中央供料', 'samples/中央供料/中央供料/中央供料.smart'],
  ['产物 骅国', 'samples/中央供料/骅国/骅国.smart'],
  ['产物 天海合聚', 'samples/中央供料/天海合聚/天海合聚.smart'],
  ['产物 考题6路', 'samples/中央供料/考题6路/考题6路.smart'],
  ['骅国真机', 'C:/Users/shinidg/Desktop/自动化项目/骅国.smart'],
  ['基础工艺真机', 'samples/中央供料/中央供料系统基础工艺/中央供料系统基础工艺程序.smart'],
  ['天水华天真机', 'C:/Users/shinidg/Desktop/天水华天科技/天水华天科技.smart'],
]
console.log('定位器: 7 条 × 20B + 尾部签名 + rec0 标记')
for (const [n,p] of cases) {
  if (!fs.existsSync(p)) { console.log('  ' + n.padEnd(16) + ' 缺'); continue }
  const B = body(p)
  const h = locateRetentive(B)
  let info = ''
  if (h.length === 1) {
    const base = h[0], nes = []
    for (let i=1;i<=5;i++) nes.push(B.readUInt16LE(base+i*20+4))
    info = '  NE=[' + nes.join(',') + ']'
  }
  console.log('  ' + n.padEnd(16) + ' inflate=' + String(B.length).padStart(8) + '  命中 ' + String(h.length).padStart(2)
    + (h.length===1 ? '  base=0x'+h[0].toString(16) : '') + info)
}
