import { inflateSync } from 'node:zlib'
import fs from 'node:fs'
function body(p){const b=fs.readFileSync(p);const t=b.subarray(0,4).toString('latin1')
  return inflateSync(b.subarray(t==='DEM\0'?0x44:0x70))}
for (const [n,p,base] of [
  ['骅国真机','C:/Users/shinidg/Desktop/自动化项目/骅国.smart',0x5b1],
  ['天水华天真机','C:/Users/shinidg/Desktop/天水华天科技/天水华天科技.smart',0x5c9],
  ['基础工艺真机','samples/中央供料/中央供料系统基础工艺/中央供料系统基础工艺程序.smart',0x5d5],
  ['示例(SH3)','samples/_sbprobe/示例系统块.smart',0x5c7],
]) {
  const B=body(p)
  console.log('\n=== '+n+'  base=0x'+base.toString(16))
  for(let i=0;i<7;i++){
    const at=base+i*20
    console.log('  rec'+i+' @0x'+at.toString(16)+'  '+Array.from(B.subarray(at,at+20)).map(x=>x.toString(16).padStart(2,'0')).join(' ')
      +'  off='+B.readUInt32LE(at)+' NE_u16='+B.readUInt16LE(at+4)+' NE_u32='+B.readUInt32LE(at+4))
  }
}
