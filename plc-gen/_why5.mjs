import { inflateSync } from 'node:zlib'
import fs from 'node:fs'
function body(p){const b=fs.readFileSync(p);const t=b.subarray(0,4).toString('latin1')
  return inflateSync(b.subarray(t==='DEM\0'?0x44:0x70))}
// 全文件扫：7 条 × 20B，+12..+19 恒定
function find(B){
  const res=[]
  for (let base=0; base+140<=B.length; base++){
    const t = B.toString('hex', base+12, base+20)
    let ok=true
    for(let i=1;i<7;i++) if (B.toString('hex', base+i*20+12, base+i*20+20)!==t) {ok=false;break}
    if(!ok) continue
    // 需要 +2..+3 == 0 (u16) 在每条
    let ok2=true
    for(let i=0;i<7;i++) if (B.readUInt16LE(base+i*20+2)!==0) {ok2=false;break}
    if(!ok2) continue
    res.push({base, tail:t})
  }
  return res
}
for (const [n,p] of [['骅国真机','C:/Users/shinidg/Desktop/自动化项目/骅国.smart'],
                     ['天水华天真机','C:/Users/shinidg/Desktop/天水华天科技/天水华天科技.smart']]) {
  const B = body(p)
  const r = find(B)
  console.log('\n=== ' + n + '  inflate=' + B.length + '  候选 ' + r.length)
  for (const {base,tail} of r.slice(0,5)) {
    console.log('  base=0x'+base.toString(16)+' tail='+tail)
    for (let i=0;i<7;i++){
      const at=base+i*20
      console.log('    rec'+i+' @0x'+at.toString(16)+'  '+Array.from(B.subarray(at,at+20)).map(x=>x.toString(16).padStart(2,'0')).join(' '))
    }
  }
}
