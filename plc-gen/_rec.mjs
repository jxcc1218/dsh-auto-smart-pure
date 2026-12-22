import { inflateSync } from 'node:zlib'
import fs from 'node:fs'
function body(p){const b=fs.readFileSync(p);const t=b.subarray(0,4).toString('latin1')
  return inflateSync(b.subarray(t==='DEM\0'?0x44:0x70))}

// 已知 base：template 0x5d7 / c 0x5d7 / d 0x5d7 / 示例 0x5da
const cases = [
  ['template', 'D:/smart200/template.smart', 0x5d7],
  ['c(4562)',  '_sb/ctl/c.smart',            0x5d7],
  ['d(6槽)',   '_sb/ctl/d.smart',            0x5d7],
  ['示例',     'samples/_sbprobe/示例系统块.smart', 0x5da],
]
for (const [n,p,base] of cases) {
  if (!fs.existsSync(p)) continue
  const B = body(p)
  console.log('\n=== ' + n + '  base=0x' + base.toString(16))
  for (let i=0;i<6;i++){
    const at = base + i*20
    const rec = B.subarray(at, at+20)
    console.log('  slot'+i+' @0x'+at.toString(16)+'  '+Array.from(rec).map(x=>x.toString(16).padStart(2,'0')).join(' ')
      +'   [off='+B.readUInt16LE(at)+' a2='+B.readUInt16LE(at+2)+' NE='+B.readUInt16LE(at+4)+']')
  }
  // 表之前 24 字节 & 之后 24 字节
  console.log('  表前24: '+Array.from(B.subarray(base-24,base)).map(x=>x.toString(16).padStart(2,'0')).join(' '))
  console.log('  表后24: '+Array.from(B.subarray(base+120,base+144)).map(x=>x.toString(16).padStart(2,'0')).join(' '))
}
