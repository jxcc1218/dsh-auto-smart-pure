import { inflateSync } from 'node:zlib'
import fs from 'node:fs'
function body(p){const b=fs.readFileSync(p);const t=b.subarray(0,4).toString('latin1')
  return inflateSync(b.subarray(t==='DEM\0'?0x44:0x70))}
for (const [n,p] of [['骅国真机','C:/Users/shinidg/Desktop/自动化项目/骅国.smart'],
                     ['天水华天真机','C:/Users/shinidg/Desktop/天水华天科技/天水华天科技.smart'],
                     ['基础工艺真机(命中)','samples/中央供料/中央供料系统基础工艺/中央供料系统基础工艺程序.smart']]) {
  const B = body(p)
  console.log('\n=== ' + n + '  0x5A0..0x660')
  for (let i=0x5a0;i<0x660;i+=16){
    const c=B.subarray(i,i+16)
    console.log('  0x'+i.toString(16).padStart(5,'0')+'  '+Array.from(c).map(x=>x.toString(16).padStart(2,'0')).join(' '))
  }
}
