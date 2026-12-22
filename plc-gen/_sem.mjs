import { inflateSync, deflateSync } from 'node:zlib'
import fs from 'node:fs'
function split(p){const b=fs.readFileSync(p);const t=b.subarray(0,4).toString('latin1')
  const off=t==='DEM\0'?0x44:0x70
  return {head:Buffer.from(b.subarray(0,off)), body:inflateSync(b.subarray(off))}}
const {head, body} = split('_sb/ctl/b.smart')
const B = Buffer.from(body)
const base = 0x5c3
B.writeUInt32LE(4561, base+20+4)
fs.writeFileSync('_sb/ctl/f_4561.smart', Buffer.concat([head, deflateSync(B,{level:9})]))
console.log('ok 写出 f_4561.smart, 字段=4561, head头=', head.subarray(0,4))
