// lib/parse-smart-symbols.mjs
// 只读解析器:从解包后的 .smart 内部字节流中,扫描并解析"用户符号表记录"。
//
// 字段布局基于受控 diff 还原(BOOL/位地址符号,见 docs/smart200-format-plan.md):
//   记录: [02 00] [len uint16 LE] [name GBK/ASCII] ... [area@name+10] ... [bitaddr@name+14]
//   区域编码: V=0x10, M=0x20 ;位地址 = byte_offset*8 + bit
//
// 解析是启发式的(只对已知区域的 BOOL 位符号可靠)。先用于验证可控小样例的 layout。
import { inflateSync } from 'node:zlib'
import { readFileSync } from 'node:fs'

export const AREA_CODE = { 0x10: 'V', 0x20: 'M' }
const AREA_AFTER_NAME = 5 // 区域字节相对"名字结束处"的偏移
const BITADDR_AFTER_NAME = 9 // 位地址相对"名字结束处"的偏移

function decodeGBK(bytes) {
  // 优先用 Node 的 TextDecoder + gb18030(兼容 GBK);不可用时退回 hex 标记
  try {
    return new TextDecoder('gb18030').decode(bytes)
  } catch {
    let out = ''
    for (let i = 0; i < bytes.length; i++) {
      const b = bytes[i]
      out += b >= 32 && b < 127 ? String.fromCharCode(b) : '[' + b.toString(16).padStart(2, '0') + ']'
    }
    return out
  }
}

export function scanSymbolRecords(stream) {
  const out = []
  const n = stream.length
  for (let i = 0; i < n - 44; i++) {
    if (stream[i] !== 0x02 || stream[i + 1] !== 0x00) continue
    const len = stream[i + 2] | (stream[i + 3] << 8)
    if (len < 1 || len > 64) continue
    const ns = i + 4 // name start
    if (ns + len + 20 > n) continue
    let ok = true
    for (let k = 0; k < len; k++) {
      const b = stream[ns + k]
      if (b === 0 || (b < 32) || (b >= 127 && b < 0x80)) { ok = false; break }
    }
    if (!ok) continue
    const afterName = ns + len
    const areaByte = stream[afterName + AREA_AFTER_NAME]
    const area = AREA_CODE[areaByte]
    if (area === undefined) continue
    const bitAddr = stream[afterName + BITADDR_AFTER_NAME]
    out.push({
      recStart: i, nameStart: ns, nameLen: len,
      nameHex: Array.from(stream.slice(ns, ns + len), (x) => x.toString(16).padStart(2, '0')).join(' '),
      name: decodeGBK(stream.slice(ns, ns + len)),
      areaCode: areaByte.toString(16).padStart(2, '0'),
      area, bitAddr, byteOffset: Math.floor(bitAddr / 8), bit: bitAddr % 8,
    })
  }
  return out
}

export function unpack(path) {
  const b = readFileSync(path)
  let z = 0
  for (let i = 0; i < b.length - 1; i++) if (b[i] === 0x78 && b[i + 1] === 0x9c) { z = i; break }
  return inflateSync(b.slice(z))
}

const file = process.argv[2]
const isCli = process.argv[1] && import.meta.url.endsWith(process.argv[1].split(/[\\/]/).pop())
if (file && isCli) {
  const stream = file.endsWith('.smart') ? unpack(file) : readFileSync(file)
  const recs = scanSymbolRecords(stream)
  const seen = new Set()
  const uniq = recs.filter((r) => { const k = r.area + r.byteOffset + '.' + r.bit + '|' + r.nameHex; if (seen.has(k)) return false; seen.add(k); return true })
  console.log(`candidates=${recs.length} unique=${uniq.length}`)
  for (const r of uniq.slice(0, 300)) console.log(`${r.name.padEnd(12)} ${r.area}${r.byteOffset}.${r.bit}  (area=0x${r.areaCode} bitaddr=${r.bitAddr} rec@${r.recStart})`)
}
