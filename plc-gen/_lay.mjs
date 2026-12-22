import { inflateSync } from 'node:zlib'
import fs from 'node:fs'
function body(p){const b=fs.readFileSync(p);const t=b.subarray(0,4).toString('latin1')
  return inflateSync(b.subarray(t==='DEM\0'?0x44:0x70))}
const B = body('_sb/ctl/b.smart')   // 基线 NE=0/off=0
const D = body('_sb/ctl/d.smart')   // 6 槽设为 111/222/... + 1000/2000/...
console.log('基线', B.length, '  实验', D.length, '  差', D.length-B.length)
const n = Math.min(B.length,D.length)
const d=[]
for(let i=0;i<n;i++) if(B[i]!==D[i]) d.push(i)
console.log('差异字节数', d.length)
const gs=[]
for(const p of d){const l=gs[gs.length-1]; if(l&&p===l.to+1)l.to=p; else gs.push({from:p,to:p})}
console.log('连续区段', gs.length)
for (const g of gs) {
  const bb=Array.from(B.subarray(g.from,g.to+1)).map(x=>x.toString(16).padStart(2,'0')).join(' ')
  const dd=Array.from(D.subarray(g.from,g.to+1)).map(x=>x.toString(16).padStart(2,'0')).join(' ')
  console.log('  0x'+g.from.toString(16)+'..0x'+g.to.toString(16)+' ('+(g.to-g.from+1)+'B)')
  console.log('     base: '+bb)
  console.log('     new : '+dd)
  if (g.to-g.from+1>=2) console.log('     base u16='+B.readUInt16LE(g.from)+' u32='+B.readUInt32LE(g.from)
    +'  |  new u16='+D.readUInt16LE(g.from)+' u32='+D.readUInt32LE(g.from))
}
