// lib/smart200-network-operands.mjs
// 只读解析器:从解包后的 .smart 内部字节流中,扫描并解析"网络操作数记录"。
//
// 字段布局基于受控 diff 还原(见 docs/ladder-network-stage2.md §9/9b/9c):
//   操作数记录: [02 00] [type] [area] [00 00 00] [offlo] [offhi] ...
//   type: bit=01  byte=02  word=04  dword=08 (2^k 型枚举)
//   area: I=01  Q=02  V=10  M=20  (SM 疑 40)   ← 与符号表区域码一致
//   offset: bit 用 "字节偏移×8 + bit"; byte/word/dword 用纯字节偏移
//   - BOOL 触点(I0.0) 记录 = 02 00 01 01 00 00 00 <byte*8+bit lo> <hi> …
//   - MOV_B VB100     = 02 00 02 10 00 00 00 64 00 …
//   - MOV_W VW100     = 02 00 04 10 00 00 00 64 00 …
//   - MOV_DW VD100    = 02 00 08 10 00 00 00 64 00 …
//
// 注意: 同一操作数在解包流里会出现多份(主块体 + 引用/usage 区 + POU 目录区),
//       改地址需同步所有副本。本模块只做只读解析/定位。
import { inflateSync } from 'node:zlib'
import { readFileSync } from 'node:fs'

export const TYPE_WIDTH = { 0x01: 'bit', 0x02: 'byte', 0x04: 'word', 0x08: 'dword' }
export const AREA_CODE = { 0x01: 'I', 0x02: 'Q', 0x10: 'V', 0x20: 'M', 0x40: 'SM' }

/**
 * 扫描解包流里的网络操作数记录。
 * 启发式:匹配 [02 00] <type∈已知> <area∈已知> 00 00 00,并读取地址字段。
 * @returns {Array<{recStart, type, typeName, area, areaCode, offset, width}>}
 *   对 bit 类型,offset = byte*8+bit 解码为 {byteOffset, bit};对 B/W/DW,offset 即字节偏移。
 */
export function scanNetworkOperands(stream) {
  const out = []
  const n = stream.length
  for (let i = 0; i < n - 9; i++) {
    if (stream[i] !== 0x02 || stream[i + 1] !== 0x00) continue
    const type = stream[i + 2]
    const typeName = TYPE_WIDTH[type]
    if (!typeName) continue
    const areaCode = stream[i + 3]
    const area = AREA_CODE[areaCode]
    if (!area) continue
    // 常量/填充 00 00 00(偏移前)
    if (stream[i + 4] !== 0x00 || stream[i + 5] !== 0x00 || stream[i + 6] !== 0x00) continue
    const off = stream[i + 7] | (stream[i + 8] << 8)
    out.push({
      recStart: i,
      type, typeName, area, areaCode: areaCode.toString(16).padStart(2, '0'),
      offset: off,
      byteOffset: typeName === 'bit' ? Math.floor(off / 8) : off,
      bit: typeName === 'bit' ? off % 8 : undefined,
      addr: typeName === 'bit' ? `${area}${Math.floor(off / 8)}.${off % 8}` : `${area}${typeName === 'byte' ? 'B' : typeName === 'word' ? 'W' : 'D'}${off}`,
    })
    i += 8 // 跳过本记录主体(避免把记录内后续 02 00 误判)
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
const startArg = process.argv[3] ? parseInt(process.argv[3], 10) : null
const isCli = process.argv[1] && import.meta.url.endsWith(process.argv[1].split(/[\\/]/).pop())
if (file && isCli) {
  const stream = file.endsWith('.smart') ? unpack(file) : readFileSync(file)
  let recs = scanNetworkOperands(stream)
  if (startArg !== null) recs = recs.filter((r) => r.recStart >= startArg)
  console.log(`network operands=${recs.length}`)
  for (const r of recs) {
    const offField = r.typeName === 'bit' ? `byte*8+bit=${r.offset} (${r.byteOffset}.${r.bit})` : `off=${r.offset}`
    console.log(`@${String(r.recStart).padStart(6)}  ${r.addr.padEnd(10)} type=${r.typeName}(${r.type.toString(16).padStart(2, '0')}) area=${r.area}(0x${r.areaCode}) ${offField}`)
  }
}
