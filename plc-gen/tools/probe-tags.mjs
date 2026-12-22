// tools/probe-tags.mjs
// 在已解包(.inflated.bin)或仍压缩(.smart)的真实样例里,搜索 MicroWIN 内部结构标记串,
// 判断 .smart 内部 blob 是否以明文 tagged 区段(ORGANIZATION_BLOCK / Network N / POU Symbols 等)组织。
import { readFileSync } from 'node:fs'
import zlib from 'node:zlib'

function loadBytes(path) {
  const b = readFileSync(path)
  if (b.length >= 3 && b[0] === 0x53 && b[1] === 0x48 && b[2] === 0x33) {
    let z = 0
    for (let i = 0; i < b.length - 1; i++) if (b[i] === 0x78 && b[i + 1] === 0x9c) { z = i; break }
    return zlib.inflateSync(b.slice(z))
  }
  return b // assume already inflated
}

const files = process.argv.slice(2)
const tags = [
  'ORGANIZATION_BLOCK', 'END_ORGANIZATION_BLOCK',
  'SUBROUTINE_BLOCK', 'END_SUBROUTINE_BLOCK',
  'INTERRUPT_BLOCK', 'END_INTERRUPT_BLOCK',
  'function_block', 'end_function_block', 'organization_block',
  'MAIN', 'SBR_0', 'Network 1 ', 'POU Symbols', 'EDT_POU_COMMENT',
  'data_block_tab', 'END_DATA_BLOCK_TAB',
]
for (const f of files) {
  let buf
  try { buf = loadBytes(f) } catch (e) { console.log(`[skip] ${f}: ${e.message}`); continue }
  const ascii = Buffer.from(buf).toString('latin1')
  const found = []
  for (const t of tags) {
    let idx = ascii.indexOf(t)
    if (idx >= 0) {
      const all = []
      let i = -1
      while ((i = ascii.indexOf(t, i + 1)) >= 0) all.push(i)
      found.push(`${t} x${all.length} @[${all.slice(0, 6).join(',')}${all.length > 6 ? ',…' : ''}]`)
    }
  }
  console.log(`\n===== ${f}  (${buf.length} B) =====`)
  if (!found.length) console.log('  (no block tags found)')
  else found.forEach((s) => console.log('  ' + s))
}
