import { inflateSync } from 'node:zlib'
import fs from 'node:fs'
function body(p){const b=fs.readFileSync(p);const t=b.subarray(0,4).toString('latin1')
  return inflateSync(b.subarray(t==='DEM\0'?0x44:0x70))}

// 强锚点：8 字节签名 `02 00 00 00 10 00 00 00` 在 stride=20 上连出 6 次
const SIG = Buffer.from([0x02,0,0,0, 0x10,0,0,0])
function findTables(B) {
  const res=[]
  for (let p=0;p+8<=B.length;p++){
    if (B.compare(SIG,0,8,p,p+8)!==0) continue
    const base = p - 12           // 签名在 record +12
    if (base < 0) continue
    let n=1
    while (n<6 && base+n*20+20<=B.length && B.compare(SIG,0,8,base+n*20+12,base+n*20+20)===0) n++
    if (n===6) res.push(base)
  }
  return res
}
const cases = [
  ['template(DEM原始)', 'D:/smart200/template.smart'],
  ['b(API基线DEM)', '_sb/ctl/b.smart'],
  ['c(API改4562)', '_sb/ctl/c.smart'],
  ['d(6槽)', '_sb/ctl/d.smart'],
  ['示例(SH3,VB0-4561)', 'samples/_sbprobe/示例系统块.smart'],
  ['产物 中央供料(SH3)', 'samples/中央供料/中央供料/中央供料.smart'],
  ['产物 骅国(SH3)', 'samples/中央供料/骅国/骅国.smart'],
  ['产物 天海合聚(SH3)', 'samples/中央供料/天海合聚/天海合聚.smart'],
  ['骅国真机(SH3)', 'C:/Users/shinidg/Desktop/自动化项目/骅国.smart'],
  ['基础工艺真机(SH3)', 'samples/中央供料/中央供料系统基础工艺/中央供料系统基础工艺程序.smart'],
  ['天水华天真机(SH3)', 'C:/Users/shinidg/Desktop/天水华天科技/天水华天科技.smart'],
]
for (const [n,p] of cases){
  if(!fs.existsSync(p)){console.log(n,'缺');continue}
  const B=body(p)
  const t=findTables(B)
  console.log('\n=== '+n+'  inflate='+B.length+'  表数='+t.length)
  for(const base of t.slice(0,3)){
    const rows=[]
    for(let i=0;i<6;i++){
      const at=base+i*20
      rows.push('off='+B.readUInt32LE(at)+',NE='+B.readUInt16LE(at+4))
    }
    console.log('  base=0x'+base.toString(16)+'  '+rows.join(' | '))
  }
}
