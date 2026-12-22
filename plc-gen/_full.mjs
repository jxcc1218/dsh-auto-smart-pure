import { inflateSync } from 'node:zlib'
import fs from 'node:fs'
function body(p){const b=fs.readFileSync(p);const t=b.subarray(0,4).toString('latin1')
  return inflateSync(b.subarray(t==='DEM\0'?0x44:0x70))}
const bases = { 'template':'D:/smart200/template.smart', 'b(API基线)':'_sb/ctl/b.smart', 'c(API4562)':'_sb/ctl/c.smart', 'd(6槽)':'_sb/ctl/d.smart', '示例':"samples/_sbprobe/示例系统块.smart" }
const BASE = { 'template':0x5a8, 'b(API基线)':0x5c3, 'c(API4562)':0x5c3, 'd(6槽)':0x5c3, '示例':0x5c7 }
for (const [n,p] of Object.entries(bases)) {
  const B=body(p), base=BASE[n]
  console.log('\n=== '+n+'  base=0x'+base.toString(16))
  for (let i=0;i<7;i++){
    const at=base+i*20
    if (at+20>B.length) break
    console.log('  rec'+i+' @0x'+at.toString(16)+'  '+Array.from(B.subarray(at,at+20)).map(x=>x.toString(16).padStart(2,'0')).join(' ')
      +'  u32_0='+B.readUInt32LE(at)+' u16_4='+B.readUInt16LE(at+4))
  }
}
