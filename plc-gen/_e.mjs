import { inflateSync } from 'node:zlib'
import fs from 'node:fs'
function body(p){const b=fs.readFileSync(p);const t=b.subarray(0,4).toString('latin1')
  return inflateSync(b.subarray(t==='DEM\0'?0x44:0x70))}
const A = body('D:/smart200/template.smart')
const B = body('_sb/work/p17_out.smart')
console.log('template 整容器', A.length, '  p17_out', B.length, ' 长度差', B.length-A.length)
const n = Math.min(A.length,B.length)
const d = []
for (let i=0;i<n;i++) if (A[i]!==B[i]) d.push(i)
console.log('差异字节数 =', d.length, (B.length!==A.length?'（另有长度差，尾部不同）':''))
if (d.length) {
  console.log('\n前 40 处差异:')
  for (const i of d.slice(0,40)) console.log('  0x'+i.toString(16).padStart(6,'0')+'  '+A[i].toString(16).padStart(2,'0')+' -> '+B[i].toString(16).padStart(2,'0')+'  ('+A[i]+'->'+B[i]+')')
  // 聚合连续区段
  const gs=[]
  for(const p of d){const l=gs[gs.length-1]; if(l&&p===l.to+1)l.to=p; else gs.push({from:p,to:p})}
  console.log('\n连续区段 ' + gs.length + ' 个:')
  for(const g of gs.slice(0,20)) console.log('  0x'+g.from.toString(16)+'..0x'+g.to.toString(16)+'  ('+(g.to-g.from+1)+'B)')
}
