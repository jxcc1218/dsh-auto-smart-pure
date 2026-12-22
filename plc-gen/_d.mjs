import { inflateSync } from 'node:zlib'
import fs from 'node:fs'
function sb(p){const b=fs.readFileSync(p);const t=b.subarray(0,4).toString('latin1')
  const inf=inflateSync(b.subarray(t==='DEM\0'?0x44:0x70));const s=inf.toString('latin1')
  const m=/CPU[ \t]+[A-Z]{1,3}\d{2}[a-z]? {2,}/.exec(s);const slot=m.index,len=inf.readUInt16LE(slot-2)
  return {cpu:inf.subarray(slot,slot+16).toString('latin1').replace(/\0/g,'').trimEnd(),
          p:inf.subarray(slot+16,slot+16+len)}}

const A = sb('D:/smart200/template.smart')                       // 原：IsDefaults=1, NE=0
const B = sb('_sb/work/p17_out.smart')                           // 改后：NE(0)=100
console.log('template  :', A.cpu, 'payload', A.p.length)
console.log('p17_out   :', B.cpu, 'payload', B.p.length)
const d = []
for (let i=0;i<Math.min(A.p.length,B.p.length);i++) if (A.p[i]!==B.p[i]) d.push(i)
console.log('\n差异字节数 =', d.length)
for (const i of d) console.log('  +'+String(i).padStart(3)+'  0x'+A.p[i].toString(16).padStart(2,'0')+' -> 0x'+B.p[i].toString(16).padStart(2,'0')+'  ('+A.p[i]+' -> '+B.p[i]+')')
