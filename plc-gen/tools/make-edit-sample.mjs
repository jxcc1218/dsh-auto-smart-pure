// tools/make-edit-sample.mjs — 产出"符号改为 M3.5"的 .smart 供 MicroWIN 验证
import { readFileSync, writeFileSync } from 'node:fs'
import { writeSmart } from '../lib/smart200-container.mjs'
import { scanSymbolRecords } from '../lib/parse-smart-symbols.mjs'

const src = readFileSync('samples/T1b.smart')
const out = writeSmart(src, (inflated) => {
  const recs = scanSymbolRecords(inflated)
  const rec = recs[0]
  if (!rec) throw new Error('no symbol')
  const buf = Buffer.from(inflated)
  Buffer.from('S1   ', 'ascii').copy(buf, rec.nameStart, 0, 5) // 等长名 S1(补空格到5字节)
  const afterName = rec.nameStart + rec.nameLen
  buf[afterName + 5] = 0x20 // area M
  buf[afterName + 9] = 3 * 8 + 5 // bitaddr 29 = M3.5
  return buf
})
writeFileSync('samples/edited_M3p5.smart', out)
console.log('wrote samples/edited_M3p5.smart', out.length, 'bytes (src', src.length, ')')
console.log('此文件应由 MicroWIN 打开后显示一个符号: S1 -> M3.5')
