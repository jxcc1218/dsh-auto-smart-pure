// platform/smart-retentive.mjs
// ============================================================================
// 读写 `.smart` 工程里的「保持范围」(Retentive Ranges) —— 纯 Node，零依赖
//
// 为什么纯 Node，不走 DLL:
//   实测 `PRJ_Open` 在 **SH3 容器**上永久挂起(60s 不返回)，只认 DEM；
//   而主人现存工程 550 个里 **533 个是 SH3**。
//   ⇒ DLL 路线对绝大多数真实工程不可用，只能直接改字节。
//
// 结构(实测，12/12 文件唯一定位):
//   容器 zlib 解压后，紧跟项目头有一段**定长记录表**:
//     rec0  = 表头/默认记录:  +4..+7 = 00 00 00 01, +8 = 0, +12 = 2, +16 = 16
//     rec1..rec6 = 6 个保持范围槽，每条 **20 字节**:
//       +0x00  u32  起始偏移 (字节)
//       +0x04  u32  元素个数 (与 SDBRetentiveRanges::GetNumberOfElements 同口径)
//       +0x08  u32  标志(实测恒 0；rec6 上是 0x00000105/0x00000305 之类的版本标记)
//       +0x0C  u32  内存区掩码(实测 2 / 4)
//       +0x10  u32  元素宽度/16?? (实测 16 / 32 / 64 / 128 / 256，随区与尺寸变)
//
// 验证(实测):
//   · API 写 SetNumberOfElements(idx0..5, 111/222/...) ⇒ 文件里 rec1..rec6 依次出现，
//     **槽序与 API 索引一一对应**(rec1 = API idx0)；
//   · 手工改该 u32(4562→3000) 后 `PRJ_Open` hr=0，API 读回 **3000** ⇒ 引擎认这 2 字节。
//
// ⚠️ 该表**不在** 212 字节的「系统块载荷」里(载荷零差异)，是系统块之外的独立区域。
//    所以 `platform/smart-sysblock.mjs` 的整块移植**改不到**保持范围。
// ============================================================================
import { inflateSync, deflateSync } from 'node:zlib'
import { readFileSync, writeFileSync } from 'node:fs'

/** 记录与表参数（实测） */
export const RECORD_SIZE = 20
export const SLOT_COUNT = 6
const HEADER_RECORDS = 1          // rec0 = 表头

/** 容器识别:返回 zlib 流起始偏移 */
export function zlibOffset(buf) {
  const tag = buf.subarray(0, 4).toString('latin1')
  if (tag === 'DEM\0') return 0x44
  if (buf.readUInt32BE(0) === 0x53483300) return 0x70   // "SH3\0"
  throw new Error('不认识的 .smart 容器头: ' + JSON.stringify(tag))
}

/**
 * 在解压后的容器体里定位「保持范围表」。
 * 判据(全部来自实测，缺一不可):
 *   rec0: +4..+7 == 00 00 00 01 ; +8 == 0 ; +12 == 2 ; +16 == 16
 *   6 个槽: 偏移与个数都 <= 20479(V 区上限) ; +8 <= 0xFFFF
 * @returns {number} rec0 的起始偏移
 */
export function locateRetentiveTable(body) {
  const B = body
  const hits = []
  for (let base = 0; base + (HEADER_RECORDS + SLOT_COUNT) * RECORD_SIZE <= B.length; base++) {
    // rec0 表头标记
    if (!(B[base + 4] === 0 && B[base + 5] === 0 && B[base + 6] === 0 && B[base + 7] === 1)) continue
    if (B.readUInt32LE(base + 8) !== 0) continue
    if (B.readUInt32LE(base + 12) !== 2) continue
    if (B.readUInt32LE(base + 16) !== 16) continue
    // 6 个槽必须 sane
    let ok = true
    for (let i = 1; i <= SLOT_COUNT; i++) {
      const at = base + i * RECORD_SIZE
      if (B.readUInt32LE(at) > 20479) { ok = false; break }
      if (B.readUInt32LE(at + 4) > 20479) { ok = false; break }
      if (B.readUInt32LE(at + 8) > 0xFFFF) { ok = false; break }
    }
    if (ok) hits.push(base)
  }
  if (hits.length === 0) throw new Error('容器里找不到「保持范围表」，拒绝处理(结构可能已变)')
  if (hits.length > 1) {
    throw new Error(`「保持范围表」命中 ${hits.length} 处(应为 1)，无法唯一定位，拒绝处理: `
      + hits.slice(0, 8).map((x) => '0x' + x.toString(16)).join(' '))
  }
  return hits[0]
}

/** 读一个 .smart 的保持范围（不解压落盘，只读） */
export function readRetentive(smartPath) {
  const buf = readFileSync(smartPath)
  const zoff = zlibOffset(buf)
  const body = inflateSync(buf.subarray(zoff))
  const base = locateRetentiveTable(body)
  const slots = []
  for (let i = 0; i < SLOT_COUNT; i++) {
    const at = base + (HEADER_RECORDS + i) * RECORD_SIZE
    slots.push({
      index: i,
      offset: body.readUInt32LE(at),
      count: body.readUInt32LE(at + 4),
      flag: body.readUInt32LE(at + 8),
      memArea: body.readUInt32LE(at + 12),
      width: body.readUInt32LE(at + 16),
      /** 人读的地址范围:VB<offset> – VB<offset+count-1>(count=0 时为 null) */
      range: body.readUInt32LE(at + 4) === 0
        ? null
        : `VB${body.readUInt32LE(at)} – VB${body.readUInt32LE(at) + body.readUInt32LE(at + 4) - 1}`,
    })
  }
  return { container: buf.subarray(0, 4).toString('latin1').replace(/\0/g, ''), tableBase: base, slots }
}

/**
 * 写保持范围。
 * @param {string} smartPath 输入
 * @param {Array<{index:number, offset?:number, count:number}>} changes 只改这些槽
 * @param {string} [outPath] 输出；省略则原地写
 * @returns {{ok:boolean, outPath:string, before:object, after:object, bytes:number}}
 */
export function writeRetentive(smartPath, changes, outPath) {
  const buf = readFileSync(smartPath)
  const zoff = zlibOffset(buf)
  const body = Buffer.from(inflateSync(buf.subarray(zoff)))
  const base = locateRetentiveTable(body)

  const before = readRetentive(smartPath)
  for (const ch of changes) {
    if (!Number.isInteger(ch.index) || ch.index < 0 || ch.index >= SLOT_COUNT) {
      throw new Error(`槽位索引越界: ${ch.index}(有效 0–${SLOT_COUNT - 1})`)
    }
    if (!Number.isInteger(ch.count) || ch.count < 0 || ch.count > 20479) {
      throw new Error(`元素个数必须为 0–20479 的整数(收到 ${ch.count})`)
    }
    const at = base + (HEADER_RECORDS + ch.index) * RECORD_SIZE
    if (ch.offset !== undefined) {
      if (!Number.isInteger(ch.offset) || ch.offset < 0 || ch.offset > 20479) {
        throw new Error(`起始偏移必须为 0–20479 的整数(收到 ${ch.offset})`)
      }
      body.writeUInt32LE(ch.offset, at)
    }
    body.writeUInt32LE(ch.count, at + 4)
  }

  // DEM 头 0x40 / SH3 头 0x6C 声明的是 inflate 长度；body 长度不变，无需改头
  const rebuilt = Buffer.concat([Buffer.from(buf.subarray(0, zoff)), deflateSync(body, { level: 9 })])
  const dest = outPath || smartPath
  writeFileSync(dest, rebuilt)
  return { ok: true, outPath: dest, before, after: readRetentive(dest), bytes: rebuilt.length }
}

/** 把 `VB0–VB4561` / `VB0-VB4560` / `4561` 解析成 { offset, count } */
export function parseRetentiveSpec(text) {
  const s = String(text).trim()
  let m = /^V?B?(\d+)\s*[–\-—~]\s*V?B?(\d+)$/i.exec(s)
  if (m) {
    const from = Number(m[1]); const to = Number(m[2])
    if (to < from) throw new Error(`起止颠倒: ${s}`)
    // ⚠️ 语义按「元素个数 = 止 - 起 + 1」；若要"不含止"请直接用 --count
    return { offset: from, count: to - from + 1 }
  }
  m = /^(\d+)$/.exec(s)
  if (m) return { count: Number(m[1]) }
  throw new Error(`无法解析保持范围: ${JSON.stringify(text)}(支持 "VB0-VB4561" 或纯个数 "4561")`)
}
