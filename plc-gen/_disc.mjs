import { inflateSync } from 'node:zlib'
import fs from 'node:fs'
function body(p){const b=fs.readFileSync(p);const t=b.subarray(0,4).toString('latin1')
  return inflateSync(b.subarray(t==='DEM\0'?0x44:0x70))}
const SIG = Buffer.from([0x02,0,0,0, 0x10,0,0,0])
function allRuns(B){
  const res=[]
  for (let p=0;p+8<=B.length;p++){
    if (B.compare(SIG,0,8,p,p+8)!==0) continue
    const base=p-12; if(base<0) continue
    let n=1
    while(n<6 && base+n*20+20<=B.length && B.compare(SIG,0,8,base+n*20+12,base+n*20+20)===0) n++
    if(n===6) res.push(base)
  }
  // 去重（相邻重复）
  return [...new Set(res)].sort((a,b)=>a-b)
}
for (const [n,p] of [['template','D:/smart200/template.smart'],['示例','samples/_sbprobe/示例系统块.smart']]){
  const B=body(p)
  console.log('\n############ ' + n)
  for (const base of allRuns(B)) {
    const nes=[]
    for(let i=0;i<6;i++) nes.push(B.readUInt16LE(base+i*20+4))
    console.log('  base=0x'+base.toString(16)+'  NE=['+nes.join(',')+']')
    console.log('    slot0: '+Array.from(B.subarray(base,base+20)).map(x=>x.toString(16).padStart(2,'0')).join(' '))
    console.log('    前置16: '+Array.from(B.subarray(base-16,base)).map(x=>x.toString(16).padStart(2,'0')).join(' '))
  }
}
