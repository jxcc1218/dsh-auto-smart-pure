import { inflateSync } from 'node:zlib'
import fs from 'node:fs'
function body(p){const b=fs.readFileSync(p);const t=b.subarray(0,4).toString('latin1')
  return inflateSync(b.subarray(t==='DEM\0'?0x44:0x70))}

const files = {
  'template(DEM)': ['D:/smart200/template.smart', 0x5db],
  '示例(SH3)':    ['samples/_sbprobe/示例系统块.smart', 0x5de],
  'c.smart(我改的DEM)': ['_sb/ctl/c.smart', 0x5db],
}
for (const [n,[p,off]] of Object.entries(files)) {
  const B = body(p)
  console.log('\n=== ' + n + '  保持范围字段 @0x' + off.toString(16) + ' = ' + B.readUInt16LE(off))
  // 往前找「记录头」：看看 0x60 字节内的规律
  const from = Math.max(0, off - 96), to = off + 96
  for (let i=from;i<to;i+=8){
    const c=B.subarray(i,Math.min(i+8,B.length))
    const mark = (i<=off && off<i+8) ? '  <<< 保持范围' : ''
    console.log('  0x'+i.toString(16).padStart(5,'0')+'  '+Array.from(c).map(x=>x.toString(16).padStart(2,'0')).join(' ')+mark)
  }
}
