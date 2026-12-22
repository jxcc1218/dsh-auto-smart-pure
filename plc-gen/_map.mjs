import { inflateSync } from 'node:zlib'
import fs from 'node:fs'
function body(p){const b=fs.readFileSync(p);const t=b.subarray(0,4).toString('latin1')
  return inflateSync(b.subarray(t==='DEM\0'?0x44:0x70))}
// d.smart 是 API 设了 6 个互不相同值的那份：API idx0=111 ... idx5=666
const D = body('_sb/ctl/d.smart')
const base = 0x5c3
console.log('API 写入: idx0=111 idx1=222 idx2=333 idx3=444 idx4=555 idx5=666')
console.log('文件里 6 个槽（slot1..slot6，slot0 是表头）:')
for (let i=1;i<=6;i++){
  const at = base + i*20
  console.log('  slot'+i+' @0x'+at.toString(16)+'  NE(readU16@+4)='+D.readUInt16LE(at+4)+
              '  readU32@+4='+D.readUInt32LE(at+4)+'  off='+D.readUInt32LE(at)+
              '  rec='+Array.from(D.subarray(at,at+20)).map(x=>x.toString(16).padStart(2,'0')).join(' '))
}
