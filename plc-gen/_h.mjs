import { inflateSync } from 'node:zlib'
import fs from 'node:fs'
function body(p){const b=fs.readFileSync(p);const t=b.subarray(0,4).toString('latin1')
  return inflateSync(b.subarray(t==='DEM\0'?0x44:0x70))}

// 在 示例系统块.smart（用户给的，保持范围 VB0–VB4561）里搜 4562 = 0x11D2
const S = body('samples/_sbprobe/示例系统块.smart')
const pat = Buffer.from([0xd2,0x11])
console.log('=== 示例系统块.smart（VB0–VB4561）里搜 d2 11 ===')
let i=-1, hits=[]
while((i=S.indexOf(pat,i+1))>=0) hits.push(i)
console.log('命中', hits.length, '处:', hits.map(x=>'0x'+x.toString(16)).join(' '))
for (const h of hits.slice(0,5)) {
  console.log('\n  @0x'+h.toString(16)+' 上下文:')
  for (let k=h-24;k<h+24;k+=8){
    const c=S.subarray(k,k+8)
    console.log('    0x'+k.toString(16).padStart(6,'0')+'  '+Array.from(c).map(x=>x.toString(16).padStart(2,'0')).join(' ')+(k<=h&&h<k+8?'  <<<':''))
  }
}
