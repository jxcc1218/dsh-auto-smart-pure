import { inflateSync } from 'node:zlib'
import fs from 'node:fs'
function body(p){const b=fs.readFileSync(p);const t=b.subarray(0,4).toString('latin1')
  return inflateSync(b.subarray(t==='DEM\0'?0x44:0x70))}

// 已知:NE@off(u16). 扫 stride 12..40, base 在 off-200..off, 检查 6 条记录的"非NE部分"是否同构
function scan(B, off, ne) {
  const out = []
  for (let stride = 12; stride <= 40; stride++) {
    for (let base = Math.max(0, off-240); base <= off; base++) {
      if (B.readUInt16LE(base) !== ne) continue
      const tails = []
      let ok = true
      for (let i=0;i<6;i++){
        const at = base + i*stride
        if (at+stride > B.length) { ok=false; break }
        tails.push(B.subarray(at+2, at+stride).toString('hex'))
      }
      if (!ok) continue
      if (new Set(tails).size === 1) out.push({ stride, base, tail: tails[0] })
    }
  }
  return out
}
for (const [n,p,off,ne] of [
  ['template', 'D:/smart200/template.smart', 0x5db, 512],
  ['c.smart', '_sb/ctl/c.smart', 0x5db, 4562],
]) {
  const B = body(p)
  const r = scan(B, off, ne)
  console.log('\n=== ' + n + '  NE=' + ne + ' @0x' + off.toString(16) + '  候选 ' + r.length)
  for (const x of r.slice(0,6)) console.log('  base=0x'+x.base.toString(16)+' stride='+x.stride+' tail='+x.tail)
}
