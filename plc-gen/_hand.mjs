import { inflateSync, deflateSync } from 'node:zlib'
import fs from 'node:fs'
function split(p){const b=fs.readFileSync(p);const t=b.subarray(0,4).toString('latin1')
  const off=t==='DEM\0'?0x44:0x70; return {head:b.subarray(0,off), body:inflateSync(b.subarray(off))}}
// 拿 c.smart (API 写的 NE=4562)，手工把 NE 改成 3000，看引擎是否认
const {head, body} = split('_sb/ctl/c.smart')
const h2 = Buffer.from(body)
// 用定位器找 base
function locate(B){for(let base=0;base+140<=B.length;base++){
  if(!(B[base+4]===0&&B[base+5]===0&&B[base+6]===0&&B[base+7]===1))continue
  if(B.readUInt32LE(base+8)!==0)continue
  if(B.readUInt32LE(base+12)!==2)continue
  if(B.readUInt32LE(base+16)!==16)continue
  let ok=true
  for(let i=1;i<=6;i++){const at=base+i*20;if(B.readUInt32LE(at)>20479){ok=false;break};if(B.readUInt16LE(at+4)>20479){ok=false;break};if(B.readUInt32LE(at+8)>0xFFFF){ok=false;break}}
  if(ok)return base}return -1}
const base = locate(h2)
console.log('base=0x'+base.toString(16))
console.log('改前 slot1 NE =', h2.readUInt16LE(base+20+4))
h2.writeUInt16LE(3000, base+20+4)
console.log('改后 slot1 NE =', h2.readUInt16LE(base+20+4))
const out = Buffer.concat([head, deflateSync(h2, {level:9})])
fs.writeFileSync('_sb/ctl/e_hand.smart', out)
console.log('写出 _sb/ctl/e_hand.smart', out.length, 'B  容器头', out.subarray(0,4))
