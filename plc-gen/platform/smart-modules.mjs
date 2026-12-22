// platform/smart-modules.mjs
// ============================================================================
// 读 `.smart` 的「扩展模块清单」—— 纯 Node，零依赖
//
// ⚠️ 本模块**只读**。写入尚未实现（见文末「为什么还没做写入」）。
//
// ---------------------------------------------------------------------------
// 结构是怎么解出来的（2026-10-23，靠主人提供的 4 份渐进样本）
// ---------------------------------------------------------------------------
// 主人按「空程序 + 递增加模块」做了 4 份样本：
//   m0 = 0 模块、m1 = 1 个 DR32、m2 = +1 个 QR16、m3 = 再 +1 个 QR16
// 纯 Node diff 直接暴露了结构（**不需要引擎能打开文件，也不需要 DEM 容器**）：
//
//   m0: 无记录
//   m1: 2 条记录    m2: 4 条    m3: 8 条
//   ⇒ 记录数 = 模块数 × 2（每个模块有「输入侧」和「输出侧」两条）
//
// 定位锚点（实测）：字节序列 `30 00 80` 后跟 `01`（输入侧）或 `03`（输出侧），
// 且紧接的 `u32 @+4` 在 `0x06000000` 高字节形态。
//
// 单条记录 41 字节（后接 1 字节衔接）：
//   +0x00  30 00 80 XX        XX = 01 输入侧 / 03 输出侧
//   +0x04  u32 = 0x01800030（type=1 时；type=3 时是 0x03800030）
//   +0x08  u32 = 1
//   +0x0C  u32 输入起始字节      ← 实测 8 / 12 / 16 / 20
//   +0x10  u32 输出起始字节      ← 实测 8 / 12 / 16 / 20
//   +0x14  u32 = 0
//   +0x18  u32 槽号              ← 实测 0 / 1 / 2 / 3
//   +0x1C  u32 = 0
//   +0x20  u32 = 0
//   +0x24  u32 = 0
//   +0x28  标识码（跨到下一条 +0x0）
//           DR32 → 0x80003006 / QR16 → 0x80003018
//
// ⚠️ 标识码与 `SMART_MODULE_DATA.bin` 里的枚举差 1：
//     bin 里 DR32=0x3005、QR16=0x3017；容器里是 0x3006 / 0x3018。
//     推测「+1」是"已配置"标志位，但**未证实**，所以下面用显式映射表，不做算术推导。
//
// ---------------------------------------------------------------------------
// 校验依据：主人提供的 MicroWIN「系统块」截图
// ---------------------------------------------------------------------------
//   截图：EM0 DR32 I8.0 Q8.0 / EM1 DR32 I12.0 Q12.0
//         EM2 QR16 I16.0 Q16.0 / EM3 QR16 Q20.0
//   本模块对 m3 输出：槽0 入8 出8 DR32 / 槽1 入12 出12 DR32
//                    槽2 入16 出16 QR16 / 槽3 入20 出20 QR16
//   ⇒ **逐项一致**。
// ============================================================================
import { inflateSync } from 'node:zlib'
import { readFileSync } from 'node:fs'
import { zlibOffset } from './smart-retentive.mjs'

/** 容器内的模块标识码 → 型号短名（实测映射，不做算术推导） */
export const MODULE_IDENT = {
  // ⚠️ 这些是**实测**值（来自主人提供的样本 + 截图交叉验证），不是从 ID 推导的
  0x80003002: 'DR08',    // 实测：示例系统块 EM4（截图：EM DR08 8DQ Relay）
  0x80003006: 'DR32',    // 实测：m1/m2/m3 的 EM0/EM1（截图：EM DR32）
  0x80003018: 'QR16',    // 实测：m3 的 EM2/EM3（截图：EM QR16）
}

/**
 * 型号短名 → 该模块在容器里占用的**总字节数**（实测，2026-10-23）
 *
 * 怎么测出来的：主人做了"空程序 + 递增加模块"的 5 份样本，
 * 体积差恰好等于各模块成本之和（5/5 零误差）：
 *   m0 = 0 模块  → 基址 49011
 *   m1 = QR16            → 49011 + 853  = 49864  ✔
 *   m2 = DR32 + QR16     → 49011 + 2474 = 51485  ✔
 *   m3 = DR32×2 + QR16×2 → 49011 + 4948 = 53959  ✔
 *   m4 = DR08            → 49011 + 455  = 49466  ✔
 * 型号替换也成立：同一工程把 DR32 换成 QR16，体积恰好 −768（= 1621 − 853）。
 *
 * 三种型号成本：DR08=455（8DQ）/ QR16=853（16DQ）/ DR32=1621（16DI+16DQ）
 *
 * 拆出的两个增量（点数差已核对，不要拿总量直接比）：
 *   QR16 − DR08 = 398，对应 **+8 个输出点**（8DQ → 16DQ）⇒ 约 49.75 B/点
 *   DR32 − QR16 = 768，对应 **+16 个输入点**（Q 端相同，只多 16DI）⇒ 48.0 B/点
 *   ⇒ 每点成本约 48–50 字节，输入与输出**基本相同**。
 *   ⚠️ 这条"每点近常数"只是上面两式相除的结果；样本只有三种型号，
 *      不足以证明线性，遇到新型号仍应实测，不许外推。
 *
 * ⚠️ 基址 49011 **只对"那个空工程"有效**（它含工程名/路径等变长内容）。
 *    所以本表只用来做**相对**推算与自检，不能当绝对尺寸用。
 */
export const MODULE_COST = {
  DR08: 455,    // 实测（m4：单模块 DR08）
  QR16: 853,    // 实测（m1：单模块 QR16）
  DR32: 1621,   // 实测（= QR16 + 768，768 是 16DI 输入参数块）
}

/**
 * 反推「某文件相对同族 0 模块基线」应有的增量。
 * 返回 null 表示有模块成本未知 ⇒ 无法预测（不要瞎猜）。
 */
export function predictFootprint(modules) {
  let total = 0
  for (const m of modules) {
    const c = MODULE_COST[m.model]
    if (c === undefined) return null
    total += c
  }
  return total
}

/** 型号短名 → 输入/输出点数 + 订货号（点数来自主人截图的 I/Q 起始地址） */
export const MODULE_POINTS = {
  DR32: { in: 16, out: 16, order: '6ES7 288-2DR32-0AA0' },
  QR16: { in: 0, out: 16, order: '6ES7 288-2QR16-0AA0' },
  DR08: { in: 0, out: 8, order: '6ES7 288-2DR08-0AA0' },
}

/**
 * ★ 扩展模块 I/Q 起始地址自动推算（2026-11-30）
 *
 * 官方依据（手册 V2.8 §5.2.5 表 5-18，见技能卡 `c024`）：
 *   「数字量 I/O 的过程映像寄存器空间总是以八位（一个字节）递增方式保留。」
 *   固定映射：CPU I0.0/Q0.0、信号板 I7.0/Q7.0、
 *             EM0 I8.0/Q8.0、EM1 I12.0/Q12.0、EM2 I16.0/Q16.0、
 *             EM3 I20.0/Q20.0、EM4 I24.0/Q24.0、EM5 I28.0/Q28.0
 *   ⇒ **数字量每槽 +4 字节，与模块自身点数无关**（不足一字节也占满一字节，
 *      未用位不可回收给后续模块）。
 *
 * 实测交叉验证（6 份工程，全部符合）：
 *   m1 QR16          → s0 I8  Q8
 *   m2 DR32+QR16     → s0 I8  Q8  / s1 I12 Q12
 *   m3 DR32×2+QR16×2 → s0 I8 / s1 I12 / s2 I16 / s3 I20
 *   示例系统块        → 同上 + s4 I24 Q24（DR08）
 *   骅国真机          → s0 I8 / s1 I12 / s2 I16
 *   基础工艺真机      → s0 I8 / s1 I12
 *   天水华天真机      → s0 I8 / s1 I12 / s2 I16 / s3 I20 / s4 I24
 *
 * ⚠️ **输入与输出各自独立编址**：输入链、输出链分别从 I8/Q8 起累加，
 *    所以同一模块的 inStart 与 outStart 数值上相同，但它们属于两条独立的链。
 *    这里因为每槽固定 +4，两条链的槽偏移恰好相等，故共用一个 `+4×slot` 公式。
 */
export const EM_IO_BASE = 8
export const EM_IO_STRIDE = 4
export const EM_SLOT_MAX = 5

/**
 * 按槽号推算该槽的 I/Q 起始字节（input 与 output 各自独立累加，
 * 因每槽固定 +4 而数值相同）。
 * @param {number} slot 0 起的槽号
 * @returns {{inStart:number, outStart:number}}
 */
export function slotAddress(slot) {
  if (!Number.isInteger(slot) || slot < 0 || slot > EM_SLOT_MAX)
    throw new Error(`槽号必须是 0..${EM_SLOT_MAX} 的整数，收到 ${slot}`)
  const base = EM_IO_BASE + EM_IO_STRIDE * slot
  return { inStart: base, outStart: base }
}

/**
 * 把「只写型号」的模块清单展开成带地址的完整清单。
 * 地址一律由 slotAddress 计算，**不接受调用方手填**（手填极易算错，
 * 2026-11-30 就曾把 QR16 写成 I17、DR08 写成 I18，与官方表 5-18 冲突）。
 *
 * @param {Array<{model:string, slot?:number}>} modules
 * @returns {Array<{slot:number, model:string, inStart:number, outStart:number}>}
 */
export function planModuleAddresses(modules) {
  if (!Array.isArray(modules)) throw new Error('modules 必须是数组')
  if (modules.length > EM_SLOT_MAX + 1)
    throw new Error(`最多 ${EM_SLOT_MAX + 1} 个扩展模块，收到 ${modules.length}`)

  const seen = new Set()
  return modules.map((m, i) => {
    const slot = m.slot === undefined ? i : m.slot
    if (slot !== i)
      throw new Error(`第 ${i} 个模块的 slot=${slot} 与顺序不符；模块地址由物理顺序决定，` +
                      `请按实际安装顺序排列，slot 可省略`)
    if (seen.has(slot)) throw new Error(`槽号 ${slot} 重复`)
    seen.add(slot)
    if (!MODULE_POINTS[m.model]) throw new Error(`未知型号 ${m.model}（已知：${Object.keys(MODULE_POINTS).join('/')}）`)
    const { inStart, outStart } = slotAddress(slot)
    return { slot, model: m.model, inStart, outStart }
  })
}

const ANCHOR = Buffer.from([0x30, 0x00, 0x80])

/**
 * 从容器解压体里解析模块清单。
 * @returns {Array<{slot:number, inStart:number, outStart:number, ident:number, model:string|null, at:number}>}
 */
export function parseModules(body) {
  const out = []
  let i = -1
  while ((i = body.indexOf(ANCHOR, i + 1)) >= 0) {
    if (i + 48 > body.length) break
    const kind = body[i + 3]
    if (kind !== 1 && kind !== 3) continue
    // +0 的 u32 必须是 0x01800030(输入侧) 或 0x03800030(输出侧)
    const w0 = body.readUInt32LE(i)
    if (w0 >>> 0 !== 0x01800030 && w0 >>> 0 !== 0x03800030) continue
    if (body.readUInt32LE(i + 4) >>> 0 !== 0x06000000) continue   // +4 恒为 0x06000000
    if (body.readUInt32LE(i + 8) !== 1) continue                  // +8 恒为 1
    // 标识码在 +0x28..+0x2B（如 06 30 00 80 = 0x80003006）
    const ident = body.readUInt32LE(i + 0x28) >>> 0
    out.push({
      at: i,
      kind,                                             // 1=输入侧 3=输出侧
      slot: body.readUInt32LE(i + 0x18),
      inStart: body.readUInt32LE(i + 0x0c),
      outStart: body.readUInt32LE(i + 0x10),
      ident,
      model: MODULE_IDENT[ident] || null,
    })
  }
  return out
}

/** 只取「输入侧」记录并去重成模块列表（每个模块一条） */
export function readModules(smartPath) {
  const buf = readFileSync(smartPath)
  const inf = inflateSync(buf.subarray(zlibOffset(buf)))
  const all = parseModules(inf)
  const seen = new Map()
  for (const r of all) {
    if (r.kind !== 1) continue
    if (seen.has(r.slot)) continue
    seen.set(r.slot, {
      slot: r.slot,
      model: r.model,
      ident: r.ident === 0 ? null : r.ident,
      inStart: r.inStart || null,      // 0 = 该模块无输入点
      outStart: r.outStart || null,    // 0 = 该模块无输出点
      ...(MODULE_POINTS[r.model] || {}),
      at: r.at,
    })
  }
  return {
    container: buf.subarray(0, 4).toString('latin1').replace(/\0/g, ''),
    count: seen.size,
    modules: [...seen.values()].sort((a, b) => a.slot - b.slot),
    /** 原始记录，供调试/对照 */
    rawRecords: all.length,
  }
}

// ---------------------------------------------------------------------------
// 为什么还没做写入
// ---------------------------------------------------------------------------
// 已知「改模块清单」至少要同步 5 个地方，目前只弄清第 1 个：
//   ① 模块记录区（本模块解出的 41B × 2 记录）—— 已解
//   ② 文件头 0x55D 附近的一组 (u16 offset, u16 len) 索引项 —— 只观察到随模块数变化
//      （m0: 370/412/58 → m3: 370/480/52），**联动规则未解**
//   ③ 0x7E0 那个 `06`（模块数？还是段数？）—— 未定
//   ④ 系统块位置会整体后移（位移量 = 增长量，实测完全相等）
//   ⑤ 尾部 17266 字节偏移表 —— 未验证
// 少改任何一处都可能产出一个"打不开"的工程。
// ⇒ 按主人的要求，先只做只读；写入等拿到「②③⑤ 对应的对照样本」或引擎可验证的通道再说。
