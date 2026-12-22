import { inflateSync } from 'node:zlib'
import fs from 'node:fs'
function body(p){const b=fs.readFileSync(p);const t=b.subarray(0,4).toString('latin1')
  return inflateSync(b.subarray(t==='DEM\0'?0x44:0x70))}

// 我的受控实验产物 vs 示例文件：保持范围都应是 4562，但一个在 0x5db 一个找不到
const C = body('_sb/ctl/c.smart')
const S = body('samples/_sbprobe/示例系统块.smart')
console.log('c.smart(我改的)   长度', C.length, '  0x5db =', C.readUInt16LE(0x5db))
console.log('示例.smart(主人给) 长度', S.length, '  0x5db =', S.readUInt16LE(0x5db))
console.log()
// 在 示例 里找所有 u16 值 == 4562 的位置（各种偏移）
const found=[]
for (let o=0;o<S.length-1;o++) if (S.readUInt16LE(o)===4562) found.push(o)
console.log('示例里 u16LE==4562 的偏移:', found.length ? found.map(x=>'0x'+x.toString(16)).join(' ') : '无')
const found2=[]
for (let o=0;o<S.length-3;o++) if (S.readUInt32LE(o)===4562) found2.push(o)
console.log('示例里 u32LE==4562 的偏移:', found2.length ? found2.map(x=>'0x'+x.toString(16)).join(' ') : '无')
console.log()
// 对比 c.smart 里 0x5d0..0x600 与 示例 同区
console.log('c.smart   0x5d0..0x600:', Array.from(C.subarray(0x5d0,0x600)).map(x=>x.toString(16).padStart(2,'0')).join(' '))
console.log('示例.smart 0x5d0..0x600:', Array.from(S.subarray(0x5d0,0x600)).map(x=>x.toString(16).padStart(2,'0')).join(' '))
