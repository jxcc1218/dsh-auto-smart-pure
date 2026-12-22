import { inflateSync } from 'node:zlib'
import fs from 'node:fs'
function body(p){const b=fs.readFileSync(p);const t=b.subarray(0,4).toString('latin1')
  return inflateSync(b.subarray(t==='DEM\0'?0x44:0x70))}
// 通用定位：6 条 × 20B，+16..+19 恒定，+12..+15 恒定且 <=3，+2..+3==0, +6..+11==0
function find(B, maxScan) {
  const res=[]
  const lim = Math.min(B.length-120, maxScan)
  for (let base=0; base<lim; base++) {
    const A = B.readUInt32LE(base+12), C = B.readUInt32LE(base+16)
    if (A > 3) continue
    if (C !== 16 && C !== 8 && C !== 32) continue
    let ok=true
    for (let i=0;i<6;i++){
      const at=base+i*20
      if (B.readUInt16LE(at+2)!==0) {ok=false;break}
      if (B.readUInt32LE(at+8)!==0) {ok=false;break}
      if (B.readUInt32LE(at+12)!==A) {ok=false;break}
      if (B.readUInt32LE(at+16)!==C) {ok=false;break}
      if (B.readUInt32LE(at)>20479) {ok=false;break}
      if (B.readUInt16LE(at+4)>20479) {ok=false;break}
    }
    if (ok) res.push({base,A,C})
  }
  return res
}
for (const [n,p,scan] of [
  ['骅国真机','C:/Users/shinidg/Desktop/自动化项目/骅国.smart', 6000],
  ['天水华天真机','C:/Users/shinidg/Desktop/天水华天科技/天水华天科技.smart', 6000],
  ['基础工艺真机','samples/中央供料/中央供料系统基础工艺/中央供料系统基础工艺程序.smart', 6000],
]) {
  const B = body(p)
  const r = find(B, scan)
  console.log('\n=== ' + n + '  候选 ' + r.length)
  for (const {base,A,C} of r.slice(0,3)) {
    const rows=[]
    for(let i=0;i<6;i++){const at=base+i*20; rows.push('off='+B.readUInt32LE(at)+',NE='+B.readUInt16LE(at+4))}
    console.log('  base=0x'+base.toString(16)+' A='+A+' C='+C+'  '+rows.join(' | '))
  }
}
