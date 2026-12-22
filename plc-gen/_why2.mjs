import { inflateSync } from 'node:zlib'
import fs from 'node:fs'
function body(p){const b=fs.readFileSync(p);const t=b.subarray(0,4).toString('latin1')
  return inflateSync(b.subarray(t==='DEM\0'?0x44:0x70))}
// 找 CPU 定长槽，再往后看系统块；然后在附近找 6 条 20B 的记录尾巴（不要求签名相同，只要求 6 条同构）
for (const [n,p] of [['骅国真机','C:/Users/shinidg/Desktop/自动化项目/骅国.smart'],
                     ['天水华天真机','C:/Users/shinidg/Desktop/天水华天科技/天水华天科技.smart'],
                     ['基础工艺真机(命中样本)','samples/中央供料/中央供料系统基础工艺/中央供料系统基础工艺程序.smart']]) {
  const B = body(p)
  const s = B.toString('latin1')
  const m = /CPU[ \t]+[A-Z]{1,3}\d{2}[a-z]? {2,}/.exec(s)
  const slot = m ? m.index : -1
  console.log('\n=== ' + n + '  CPU槽@0x' + slot.toString(16))
  // 在 slot 之后 3000 字节内找：6 条 × 20B，每条 +12..+19 相同
  let found = 0
  for (let base = Math.max(0,slot-2000); base < Math.min(B.length-120, slot+6000); base++) {
    const t = B.subarray(base+12, base+20).toString('hex')
    let ok = true
    for (let i=1;i<6;i++) if (B.subarray(base+i*20+12, base+i*20+20).toString('hex') !== t) { ok=false; break }
    if (!ok) continue
    console.log('  候选 base=0x'+base.toString(16)+'  尾部签名='+t)
    for (let i=0;i<6;i++){
      const at=base+i*20
      console.log('    rec'+i+' @0x'+at.toString(16)+'  '+Array.from(B.subarray(at,at+20)).map(x=>x.toString(16).padStart(2,'0')).join(' '))
    }
    if (++found>=2) break
  }
  if (!found) console.log('  （系统块附近无 6×20B 同构表）')
}
