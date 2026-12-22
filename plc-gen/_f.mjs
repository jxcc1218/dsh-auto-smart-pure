import { inflateSync } from 'node:zlib'
import fs from 'node:fs'
function body(p){const b=fs.readFileSync(p);const t=b.subarray(0,4).toString('latin1')
  return inflateSync(b.subarray(t==='DEM\0'?0x44:0x70))}
const B = body('_sb/ctl/b.smart')   // 基线：NE=0
const C = body('_sb/ctl/c.smart')   // 改后：NE=4562
console.log('基线 inflate', B.length, '  改后', C.length, '  差', C.length-B.length)
const n = Math.min(B.length,C.length)
const d=[]
for(let i=0;i<n;i++) if(B[i]!==C[i]) d.push(i)
console.log('差异字节数 =', d.length)
if (d.length) {
  const gs=[]
  for(const p of d){const l=gs[gs.length-1]; if(l&&p===l.to+1)l.to=p; else gs.push({from:p,to:p})}
  console.log('连续区段', gs.length, '个:')
  for(const g of gs.slice(0,10)) {
    const bb = Array.from(B.subarray(g.from, g.to+1)).map(x=>x.toString(16).padStart(2,'0')).join(' ')
    const cc = Array.from(C.subarray(g.from, g.to+1)).map(x=>x.toString(16).padStart(2,'0')).join(' ')
    console.log('  0x'+g.from.toString(16)+'..0x'+g.to.toString(16)+' ('+(g.to-g.from+1)+'B)')
    console.log('     基线: '+bb)
    console.log('     改后: '+cc)
  }
}
