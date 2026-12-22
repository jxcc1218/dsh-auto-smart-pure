import { inflateSync } from 'node:zlib'
import fs from 'node:fs'
function sb(p){const b=fs.readFileSync(p);const t=b.subarray(0,4).toString('latin1')
  const inf=inflateSync(b.subarray(t==='DEM\0'?0x44:0x70));const s=inf.toString('latin1')
  const m=/CPU[ \t]+[A-Z]{1,3}\d{2}[a-z]? {2,}/.exec(s);const slot=m.index,len=inf.readUInt16LE(slot-2)
  return {cpu:inf.subarray(slot,slot+16).toString('latin1').replace(/\0/g,'').trimEnd(),
          p:inf.subarray(slot+16,slot+16+len)}}

const S = { '示例(SR60,5模块,VB0-4561)': sb('samples/_sbprobe/示例系统块.smart') }
// 在示例 payload 里搜 4562 的各种编码
const p = S['示例(SR60,5模块,VB0-4561)'].p
console.log('示例 payload 全部 212 字节:')
for (let i=0;i<212;i+=16){
  const c=p.subarray(i,i+16)
  console.log('  +'+String(i).padStart(3)+'  '+Array.from(c).map(x=>x.toString(16).padStart(2,'0')).join(' '))
}
console.log()
console.log('=== 搜 VB0-4561 的 4562 各种编码 ===')
const cands = [
  ['4562 u16LE', Buffer.from([4562&0xff, 4562>>8])],
  ['4561 u16LE', Buffer.from([4561&0xff, 4561>>8])],
  ['4562 u32LE', (()=>{const b=Buffer.alloc(4);b.writeUInt32LE(4562);return b})()],
  ['4562/100=45 u16LE', Buffer.from([45,0])],
  ['4562/2=2281 u16LE', Buffer.from([2281&0xff,2281>>8])],
  ['2281 u16BE', Buffer.from([2281>>8,2281&0xff])],
  ['4561 u16BE', Buffer.from([4561>>8,4561&0xff])],
]
for (const [n,b] of cands){
  const i = p.indexOf(b)
  console.log('  '+n.padEnd(20)+' -> '+(i>=0?'命中 @+'+i:'无'))
}
console.log()
console.log('=== 关键字段候选（按 ASCII 十六进制解读）===')
for (const off of [34,36,70,178,179,182,101,116,124,147,166,168,169,170,171]) {
  console.log('  +'+String(off).padStart(3)+' = 0x'+p[off].toString(16).padStart(2,'0')+' = '+p[off])
}
