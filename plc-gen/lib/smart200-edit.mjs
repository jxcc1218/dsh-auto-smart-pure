// lib/smart200-edit.mjs
// ============================================================================
// .smart 解包流(inflated)的【就地编辑】函数 —— 格式层,纯函数,不碰磁盘。
//
// 这些函数在"已被受控 diff 还原 + MicroWIN 实测"的字段偏移上做字节改写:
//   符号表记录(见 parse-smart-symbols.mjs / make-edit-sample.mjs / 已实测 edited_M3p5.smart):
//     [02 00][len uint16 LE][name][...][area @ name+5][bitaddr @ name+9]
//     区域 V=0x10 M=0x20; bitaddr = byte*8+bit
//   网络操作数记录(见 smart200-network-operands.mjs / docs/ladder-network-stage2 §9):
//     [02 00][type][area][00 00 00][offlo][offhi]  (bit 用 byte*8+bit; B/W/DW 用纯字节偏移)
//
// ⚠️ 覆盖范围与已实测边界:
//   - 符号名"等长或缩短、以空格补齐"才安全(名变长会整体位移,留作后续,勿臆测)。
//   - 改网络操作数地址需同步"主块体 + 网络内 usage 副本"(多份),且避开静态操作数目录区;
//     块头 4B 校验不必重算 —— 已 MicroWIN 实测:MicroWIN 打开时会自行重算(见 adapters/smart200.js,
//     验证产物 samples/base_i01_edit.smart)。
// ============================================================================

import { scanSymbolRecords } from './parse-smart-symbols.mjs'
import { scanNetworkOperands, AREA_CODE } from './smart200-network-operands.mjs'

const AREA_TO_CODE = { I: 0x01, Q: 0x02, V: 0x10, M: 0x20, SM: 0x40 }

/** 把 area 字符串('I'/'V'/'M'/'Q')规范为记录内 area 字节码;不识别则抛错。 */
function areaCodeOf(area) {
  const c = AREA_TO_CODE[String(area).toUpperCase()]
  if (c === undefined) throw new Error(`unsupported area "${area}" for symbol/operand write`)
  return c
}

/**
 * 改写符号记录。
 * @param {Buffer} inflated  解包流
 * @param {Array<Object>} edits  每个:
 *   { index?:number,  matcher?:{name?:string},  // 二选一标识要改的记录
 *     area?:string, byteOffset?:number, bit?:number,  // 新地址(至少给其一)
 *     name?:string }  // 可选新名,须 <= 原记录名长度(等长/缩短,不足补空格;超长抛错)
 * @returns {Buffer} 新解包流(原地改了一份 Buffer,仍返回以便链式)
 */
export function editSymbolRecords(inflated, edits) {
  const buf = Buffer.from(inflated) // 副本,不动调用方
  const recs = scanSymbolRecords(buf)
  for (const e of edits) {
    let rec
    if (e.index !== undefined) rec = recs[e.index]
    else if (e.matcher) rec = recs.find((r) => (e.matcher.name === undefined || r.name === e.matcher.name))
    if (!rec) throw new Error(`editSymbolRecords: no matching symbol record (edit=${JSON.stringify(e)})`)
    const afterName = rec.nameStart + rec.nameLen
    if (e.area !== undefined) buf[afterName + 5] = areaCodeOf(e.area)
    if (e.byteOffset !== undefined) {
      const bit = e.bit !== undefined ? e.bit : 0
      buf[afterName + 9] = e.byteOffset * 8 + bit
    }
    if (e.name !== undefined) {
      const nb = Buffer.from(e.name, 'ascii')
      if (nb.length > rec.nameLen) throw new Error(`editSymbolRecords: new name "${e.name}" (${nb.length}B) longer than record slot (${rec.nameLen}B); shrink or skip (length-change not yet supported)`)
      // 等长/缩短写,剩余补空格
      const padded = Buffer.alloc(rec.nameLen, 0x20)
      nb.copy(padded, 0)
      padded.copy(buf, rec.nameStart)
    }
  }
  return buf
}

/**
 * 改写一个网络操作数的地址(同步"主块体 + usage"多份副本)。
 * 只改落在 [regionStart, regionEnd) 内的网络操作数 —— 避开静态操作数目录区
 * (base 里目录 @29735..32430 把 I0.0..Q2.7 全列出,若误改会损坏;目录区也绝不该动)。
 * @param {Buffer} inflated
 * @param {Object} spec {
 *   from:{area,byteOffset,bit?}|addrStr,  to:{...}|addrStr,
 *   regionStart?, regionEnd?   // 网络窗口下限/上限;默认 [2350, 3120)
 * }
 * @returns {{buffer:Buffer, changed:Array<number>}} 新解包流 + 已改位置
 */
export function editNetworkOperand(inflated, spec) {
  const regionStart = spec.regionStart !== undefined ? spec.regionStart : 2350
  const regionEnd = spec.regionEnd !== undefined ? spec.regionEnd : 3120
  const buf = Buffer.from(inflated)
  const recs = scanNetworkOperands(buf).filter((r) => r.recStart >= regionStart && r.recStart < regionEnd)
  const from = normalizeOp(spec.from, 'from')
  const to = normalizeOp(spec.to, 'to')
  if (from.area !== to.area) throw new Error('editNetworkOperand: area change not yet supported (cross-area rewrites unsupported); only offset/bit within same area')
  const isBitTarget = from.type === 'bit' || (from.bit !== undefined)
  // 匹配: type + area + (byteOffset,bit for bit; 或 byteOffset for B/W/DW) 一致的位置
  const changed = []
  for (const r of recs) {
    const isBit = r.typeName === 'bit'
    if (r.area !== from.area) continue
    if (r.byteOffset !== from.byteOffset) continue
    if (isBitTarget && !isBit) continue // 改 bit,跳过 byte/word/dword 记录
    if (!isBitTarget && isBit) continue
    if (isBit && from.bit !== undefined && r.bit !== from.bit) continue
    const newOff = isBit ? to.byteOffset * 8 + (to.bit !== undefined ? to.bit : 0) : to.byteOffset
    buf.writeUInt16LE(newOff, r.recStart + 7) // offlo/offhi
    changed.push(r.recStart)
  }
  return { buffer: buf, changed }
}

/** 规范化 from/to:接受 'I0.0' 式字符串或 {area,byteOffset,bit}。 */
function normalizeOp(op, label) {
  if (typeof op === 'string') {
    const m = /^([IQVM])(?:([BW]|D)?)(\d+)(?:\.(\d))?$/i.exec(op.trim())
    if (!m) throw new Error(`editNetworkOperand: cannot parse ${label} addr "${op}"`)
    const width = (m[2] || 'B').toUpperCase()
    const type = !m[4] && !m[2] ? 'byte' : !m[4] ? (width === 'W' ? 'word' : width === 'D' ? 'dword' : 'byte') : 'bit'
    const area = m[1].toUpperCase()
    const byteOffset = parseInt(m[3], 10)
    return { type, area, byteOffset, bit: m[4] !== undefined ? parseInt(m[4], 10) : undefined }
  }
  return { type: op.bit !== undefined ? 'bit' : op.type || 'byte', area: op.area, byteOffset: op.byteOffset, bit: op.bit }
}

/**
 * 批量重映射网络操作数地址(模板复用:把一套逻辑里的操作数整体改成另一组地址)。
 * 一次扫描 [regionStart,regionEnd) 内全部网络操作数;凡命中某个 from 即改写其 offset 为对应 to。
 * @param {Buffer} inflated
 * @param {Object} spec {
 *   mappings: [{from, to, ...}],   // from/to 与 editNetworkOperand 同型(字符串或对象)
 *   regionStart?, regionEnd?
 * }
 * @returns {{buffer:Buffer, applied:Array<{from,to,positions:number[]}>}}
 */
export function remapNetworkOperands(inflated, spec) {
  const regionStart = spec.regionStart !== undefined ? spec.regionStart : 2350
  const regionEnd = spec.regionEnd !== undefined ? spec.regionEnd : 3120
  const buf = Buffer.from(inflated)
  const recs = scanNetworkOperands(buf).filter((r) => r.recStart >= regionStart && r.recStart < regionEnd)
  // 预解析 mappings
  const maps = spec.mappings.map((m) => ({ from: normalizeOp(m.from, 'mapping.from'), to: normalizeOp(m.to, 'mapping.to') }))
  const applied = maps.map((m) => ({ from: m.from, to: m.to, positions: [] }))
  for (const r of recs) {
    const isBit = r.typeName === 'bit'
    for (let mi = 0; mi < maps.length; mi++) {
      const m = maps[mi]
      if (m.from.area !== r.area || m.from.byteOffset !== r.byteOffset) continue
      if (m.from.bit !== undefined && !isBit) continue
      if (!m.from.bit && isBit) continue // from 无 bit(指 B/W/DW),跳过 bit 记录
      if (isBit && m.from.bit !== undefined && r.bit !== m.from.bit) continue
      const newOff = isBit ? m.to.byteOffset * 8 + (m.to.bit !== undefined ? m.to.bit : 0) : m.to.byteOffset
      buf.writeUInt16LE(newOff, r.recStart + 7)
      applied[mi].positions.push(r.recStart)
    }
  }
  return { buffer: buf, applied }
}

export const edit = { editSymbolRecords, editNetworkOperand, remapNetworkOperands }
export default edit
