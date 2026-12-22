import { inflateSync } from 'node:zlib'
import fs from 'node:fs'
function body(p){const b=fs.readFileSync(p);const t=b.subarray(0,4).toString('latin1')
  return inflateSync(b.subarray(t==='DEM\0'?0x44:0x70))}

// 假设：保持范围 = 6 条记录，每条 20 字节，字段 NE(u32) 在 +0
// 验证：找一条 20 字节模板，要求在文件中连续出现 6 次，且第 0 条的 NE == 已知值
function findTable(B, knownOff, expectNE) {
  const STRIDE = 20
  for (let s = knownOff - 3*STRIDE; s <= knownOff; s++) {
    if (s < 0) continue
    if (B.readUInt32LE(s) !== expectNE) continue
    // 检查 6 条记录的「非 NE 字段」是否同构
    let ok = true
    const tails = []
    for (let i = 0; i < 6; i++) {
      const at = s + i*STRIDE
      if (at + STRIDE > B.length) { ok = false; break }
      tails.push(B.subarray(at+4, at+STRIDE).toString('hex'))
    }
    if (!ok) continue
    if (new Set(tails).size === 1) return { start: s, stride: STRIDE, tail: tails[0] }
  }
  return null
}

const cases = [
  ['template(DEM, 默认)', 'D:/smart200/template.smart', 0x5db, 512],
  ['示例(SH3, VB0-4561)', 'samples/_sbprobe/示例系统块.smart', 0x5de, 4562],
  ['c.smart(API设4562)', '_sb/ctl/c.smart', 0x5db, 4562],
  ['骅国真机', 'C:/Users/shinidg/Desktop/自动化项目/骅国.smart', null, null],
  ['基础工艺真机', 'samples/中央供料/中央供料系统基础工艺/中央供料系统基础工艺程序.smart', null, null],
]
for (const [n,p,off,ne] of cases) {
  if (!fs.existsSync(p)) { console.log(n,'缺文件'); continue }
  const B = body(p)
  if (off === null) { console.log('\n=== ' + n + ' (未知偏移，仅报告长度) inflate=' + B.length); continue }
  const t = findTable(B, off, ne)
  console.log('\n=== ' + n)
  console.log('  已知: NE@0x'+off.toString(16)+' = '+ne)
  if (t) {
    console.log('  ✓ 找到 6 条 × '+t.stride+'B 表，start=0x'+t.start.toString(16))
    console.log('    非NE字段模板: ' + t.tail)
    for (let i=0;i<6;i++) {
      const at=t.start+i*t.stride
      console.log('    slot'+i+' @0x'+at.toString(16)+'  NE='+B.readUInt32LE(at))
    }
  } else console.log('  ✗ 未匹配 20 字节 × 6 结构')
}
