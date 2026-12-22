import { inflateSync } from 'node:zlib'
import fs from 'node:fs'
function body(p){const b=fs.readFileSync(p);const t=b.subarray(0,4).toString('latin1')
  return inflateSync(b.subarray(t==='DEM\0'?0x44:0x70))}
const TAIL = Buffer.from([0x02,0,0,0, 0x10,0,0,0])
for (const [n,p] of [['骅国真机','C:/Users/shinidg/Desktop/自动化项目/骅国.smart'],
                     ['天水华天真机','C:/Users/shinidg/Desktop/天水华天科技/天水华天科技.smart']]) {
  const B = body(p)
  console.log('\n=== ' + n + '  inflate=' + B.length)
  // 放宽：只要 6 条 × 20B 尾部签名 + rec0..+7 任意小整数
  for (let base=0; base+6*20<=B.length; base++) {
    let ok=true
    for(let i=0;i<6;i++){const at=base+i*20+12; if(B.compare(TAIL,0,8,at,at+8)!==0){ok=false;break}}
    if(!ok) continue
    const u32=[]; for(let i=0;i<6;i++) u32.push(B.readUInt32LE(base+i*20+4))
    console.log('  base=0x'+base.toString(16)+'  u32@+4=['+u32.join(',')+']')
    console.log('    rec0: '+Array.from(B.subarray(base,base+20)).map(x=>x.toString(16).padStart(2,'0')).join(' '))
    console.log('    前置16: '+Array.from(B.subarray(Math.max(0,base-16),base)).map(x=>x.toString(16).padStart(2,'0')).join(' '))
    break
  }
}
