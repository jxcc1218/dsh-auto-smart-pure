import { inflateSync } from 'node:zlib'
import fs from 'node:fs'
function body(p){const b=fs.readFileSync(p);const t=b.subarray(0,4).toString('latin1')
  return inflateSync(b.subarray(t==='DEM\0'?0x44:0x70))}

// 假设：6 槽 × 20B，起始 base，字段 Offset@base+0(u16) NE@base+4(u16)
// 用"6 条记录的其余字节同构"做锚点，扫全文件找唯一命中
function findRetentiveTable(B) {
  const cands = []
  for (let base = 0; base + 6*20 <= B.length; base++) {
    const tails = []
    for (let i=0;i<6;i++) tails.push(B.subarray(base+i*20+6, base+i*20+20).toString('hex'))
    if (new Set(tails).size !== 1) continue
    // 还需：每个槽的 u16@+2 与 u16@+4 都是小值（<=20479）
    let ok = true
    for (let i=0;i<6;i++) {
      const at = base+i*20
      if (B.readUInt16LE(at+2) > 20479 || B.readUInt16LE(at+4) > 20479) { ok = false; break }
    }
    if (ok) cands.push(base)
  }
  return cands
}
const cases = [
  ['template(DEM)', 'D:/smart200/template.smart'],
  ['c.smart(API改4562)', '_sb/ctl/c.smart'],
  ['d.smart(6槽实验)', '_sb/ctl/d.smart'],
  ['示例(SH3,VB0-4561)', 'samples/_sbprobe/示例系统块.smart'],
  ['骅国真机', 'C:/Users/shinidg/Desktop/自动化项目/骅国.smart'],
  ['基础工艺真机', 'samples/中央供料/中央供料系统基础工艺/中央供料系统基础工艺程序.smart'],
  ['天水华天真机', 'C:/Users/shinidg/Desktop/天水华天科技/天水华天科技.smart'],
]
for (const [n,p] of cases) {
  if (!fs.existsSync(p)) { console.log(n,'缺'); continue }
  const B = body(p)
  const c = findRetentiveTable(B)
  console.log('\n=== ' + n + '  inflate=' + B.length + '  候选 ' + c.length)
  for (const base of c.slice(0,4)) {
    const rows=[]
    for (let i=0;i<6;i++) rows.push('('+B.readUInt16LE(base+i*20+2)+','+B.readUInt16LE(base+i*20+4)+')')
    console.log('  base=0x'+base.toString(16)+'  6槽(?,NE)= '+rows.join(' '))
  }
}
