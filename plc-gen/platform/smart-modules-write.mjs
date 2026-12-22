// platform/smart-modules-write.mjs
// ============================================================================
// 写 `.smart` 的「扩展模块清单」—— 纯 Node 字节改写
//
// ⚠️ 产物**尚未经 MicroWIN 打开验证**。必须交给主人在 MicroWIN 里打开确认
//    才可视为可用（AGENTS.md 铁律 15）。
//
// 证据来源：主人提供的 5 份受控样本 `m0..m4`（同一空工程、程序全空、未编译、
// 只有扩展模块不同）。全部结论都是逐字节实测。
//
// ── 已验证的结构 ──────────────────────────────────────────────────────────
// 1) 模块记录区（segA）：每个模块占一整块，长度按型号固定
//      DR08 = 103 / QR16 = 135 / DR32 = 177
//    块内只有 4 个字节随「槽号」变化：
//      +0x0C u32 输入起始（字节×256）  +0x10 u32 输出起始（字节×256）
//      +0x18 u32 槽号×256              +0x31 u8  第二记录里的槽号
// 2) 插入 segA 的**同时**要从基线里删掉 8×模块数 字节（实测 m1/m2/m4 净增
//    分别为 127/296/95 = Σ块长 − 8n）。
// 3) 符号表：[CPU_输入 36][EM_输入][CPU_输出 24][EM_输出]，每条 = 36B 头 + GBK 名。
//    表首前 2 字节 = 记录总数。
// 4) 全文件 71 处 `04 00 04 00` → `04 00 14 00`（模块存在时的位标志）。
//
// ── 往返精度（以 m0 为基线重建 m1..m4 实测） ───────────────────────────────
//    长度 4/4 精确，残差 12~19 字节（0.02%~0.04%），且残差**全部**属于下面两类
//    「身份/时刻」差异，不是模块结构：
//      a) `0x30` 内嵌工程名（前面 `u16` 是名字长度，后面 0 填充）
//         m0/m1 → "m1"、m2 → "m2"、m3 → "m3"、m4 → "m4"（五份都从 m1 另存派生）
//      b) `0x55C` 起 4 份「保存时刻」副本，每份 = 日期 6B + 时:分:秒 6B + u16
//         m0 内部两处就分别是 9:46:59 与 9:46:58（差 1 秒）⇒ 同文件内不唯一，
//         是保存动作写的快照，**无法也不应由模块配置推导**
//    ⇒ 就地修改用户已有工程时，这两类天然正确，不需要重算。
// ============================================================================
import { inflateSync, deflateSync } from 'node:zlib'
import { readFileSync, writeFileSync } from 'node:fs'
import { MODULE_POINTS, MODULE_IDENT, planModuleAddresses } from './smart-modules.mjs'

/** 单模块在 segA 里的完整块长（实测） */
export const MODULE_BLOCK = { DR08: 103, QR16: 135, DR32: 177 }
/** 每模块要从基线删掉的字节数（实测，恒定 8） */
export const DEL_BYTES_PER_MODULE = 8

/**
 * segA 插入点（⛔ 早期版本把它写死成 0x7ef，只对「工程名 2 字节」的样本成立）。
 *
 * 2026-12-01 实测 8 份样本，插入点随**工程名字节数**线性变化：
 *   ident0（首个模块 ident）位置 = 48 + nameLen + 1981
 *
 * | 样本 | 工程名 | nameLen | 实测 ident0 | 公式 | 误差 |
 * |---|---|---|---|---|---|
 * | m1–m4 | "m1"…"m4" | 2 | 0x7ef | 0x7ef | 0 |
 * | 示例系统块 | "示例系统块"(GBK 10B) | 10 | 0x7f7 | 0x7f7 | 0 |
 * | 模块测试_1/2/4 | "模块测试_1模块"(GBK 14B) | 14 | 0x7fb | 0x7fb | 0 |
 *
 * 几何意义：容器头 0x00..0x2F 共 48 字节；紧跟 `u16 nameLen + GBK 工程名`；
 * 再往后 1981 字节是固定长度的项目头（固件串、槽表、时间戳等）。
 * 插入点前 4 字节恒为 `06 00 00 00`（哨兵），其后即为模块区（0 模块时全 0 / 直接接 POU 表）。
 *
 * ⚠️ **不要再写死偏移**：用户存出的新工程名一变，写死就会把 segA 插进工程名字段里，
 *    产物在 MicroWIN 里表现是「闪退」或「无限转圈」（2026-11-30 m07995 / m08481 两次事故）。
 */
export const SEG_A_NAME_HEAD = 48
export const SEG_A_FIXED_TAIL = 1981

/** 从 body 求 segA 插入点（工程名长度来自头部 `u16`） */
export function segAAt(body) {
  const nameLen = body.readUInt16LE(46)
  if (nameLen < 1 || nameLen > 255) throw new Error(`工程名长度异常 ${nameLen}（读自 body[46]）`)
  const at = SEG_A_NAME_HEAD + nameLen + SEG_A_FIXED_TAIL
  // 哨兵校验：插入点前 4 字节必须是 06 00 00 00
  if (at < 4 || body.readUInt32LE(at - 4) !== 6)
    throw new Error(`segA 插入点校验失败 @0x${at.toString(16)}：前 4 字节不是 06 00 00 00`)
  // 插入点处要么是已知 ident（已有模块），要么不是（0 模块）
  const v = body.readUInt32LE(at)
  if (v !== 0 && !MODULE_IDENT[v] && v > 0x80000000)
    throw new Error(`segA 插入点 @0x${at.toString(16)} 处的 u32=0x${v.toString(16)} 既不是 ident 也不像空槽`)
  return at
}
/** CPU 固定符号条数 */
export const CPU_IN_RECORDS = 36
export const CPU_OUT_RECORDS = 24

const GBK = { 输: [0xca, 0xe4], 入: [0xc8, 0xeb], 出: [0xb3, 0xf6] }

export function encodeGbk(s) {
  const out = []
  for (const ch of s) {
    const c = ch.codePointAt(0)
    if (c < 0x80) out.push(c)
    else if (GBK[ch]) out.push(...GBK[ch])
    else throw new Error(`GBK 码表缺字符「${ch}」`)
  }
  return Buffer.from(out)
}

export function zlibOffset(buf) {
  return buf.subarray(0, 4).toString('latin1') === 'DEM\0' ? 0x44 : 0x70
}

/**
 * 容器头里声明「inflate 长度」的字段偏移。
 * SH3 头 0x6C、DEM 头 0x40（实测：m0 的 0x6C = 49011 = 其 inflate 长度）。
 */
export function bodyLenOffset(buf) {
  return buf.subarray(0, 4).toString('latin1') === 'DEM\0' ? 0x40 : 0x6c
}

export function readBody(p) {
  const raw = readFileSync(p)
  return { raw, body: inflateSync(raw.subarray(zlibOffset(raw))) }
}

/**
 * 写回容器。
 *
 * ⚠️ 必须同步更新头里的 inflate 长度字段（`bodyLenOffset`）：
 *    本模块会**改变 body 长度**（插模块记录 + 重建符号表），头里的长度不变
 *    ⇒ MicroWIN 报「指定的文件是无效项目文件」，直接打不开。
 *    踩过：第一版产物就是这样，回读解析全对、但编辑器拒绝。
 *    （注：`smart-retentive.mjs` 里 body 长度不变，所以那边不需要改头。）
 */
export function writeBody(p, raw, body) {
  const hdr = Buffer.from(raw.subarray(0, zlibOffset(raw)))
  hdr.writeUInt32LE(body.length, bodyLenOffset(hdr))
  writeFileSync(p, Buffer.concat([hdr, deflateSync(body)]))
}

// ── 符号表 ────────────────────────────────────────────────────────────────

/** 在 body 里找符号表首条记录（CPU_输入0）的起点 */
export function findSymbolTable(body) {
  const sig = [0x43, 0x50, 0x55, 0x5f, 0xca, 0xe4, 0xc8, 0xeb, 0x30]
  for (let i = 0; i + 9 < body.length; i++) {
    let ok = true
    for (let k = 0; k < sig.length; k++) if (body[i + k] !== sig[k]) { ok = false; break }
    if (!ok) continue
    const p = i - 6
    if (p >= 0 && body.readUInt16LE(p + 2) === 2 && body.readUInt16LE(p + 4) === 9) return p
  }
  throw new Error('找不到符号表（CPU_输入0 记录）')
}

/** 从起点逐条走链，返回记录数组与表尾 */
export function parseSymbolTable(body, start) {
  const recs = []
  let p = start
  while (p + 42 <= body.length) {
    const seq = body.readUInt16LE(p)
    const c2 = body.readUInt16LE(p + 2)
    const nl = body.readUInt16LE(p + 4)
    if (c2 !== 2 || nl === 0 || nl > 64) break
    recs.push({ seq, at: p, len: 36 + nl, nl, name: body.subarray(p + 6, p + 6 + nl) })
    p += 36 + nl
  }
  return { recs, end: p }
}

function makeRec(name, dir, bitAddr, seq, tailTpl) {
  const nb = encodeGbk(name)
  const r = Buffer.alloc(6 + nb.length + 30)
  r.writeUInt16LE(seq, 0)
  r.writeUInt16LE(2, 2)
  r.writeUInt16LE(nb.length, 4)
  nb.copy(r, 6)
  tailTpl.copy(r, 6 + nb.length)
  const t = 6 + nb.length
  r[t + 5] = dir
  r.writeUInt32LE(bitAddr, t + 9)
  return r
}

// ── 模块记录区 ────────────────────────────────────────────────────────────

/**
 * 从已有该型号的样本里抠出单块模板。
 *
 * ⚠️ 必须按 ident **逐块扫描** donor 的 segA，不能恒取插入点处的第一块：
 *    donor 的第一个模块未必就是所需型号（m2 的槽0 是 DR32、槽1 才是 QR16）。
 *    踩过：只取首块导致 QR16 被 DR32 的字节填充，残差 3/4 全由此产生。
 * ⚠️ segA 起点必须用 `segAAt(donorBody)` 现算（随工程名长度变化），不许写死。
 */
export function harvestTemplate(donorBody, model) {
  const want = MODULE_BLOCK[model]
  if (want === undefined) throw new Error(`未知型号 ${model}`)
  const wantIdent = Number(Object.keys(MODULE_IDENT).find(k => MODULE_IDENT[k] === model))
  let p = segAAt(donorBody)
  while (p + 4 <= donorBody.length) {
    const ident = donorBody.readUInt32LE(p)
    const m = MODULE_IDENT[ident]
    if (!m) break // 走到 segA 之外（ident 不再合法）
    const len = MODULE_BLOCK[m]
    if (!len || p + len > donorBody.length) break
    if (ident === wantIdent) return Buffer.from(donorBody.subarray(p, p + len))
    p += len
  }
  throw new Error(`donor 里找不到 ${model}（ident 0x${wantIdent.toString(16)}）的模块块`)
}

/**
 * 基线在插入点处**已经有模块记录**时，算出这段占多少字节（正常 0 模块基线返回 0）。
 * 逐块按 ident 走，直到 ident 不再合法。
 */
export function existingModuleBytes(body, at) {
  let p = at
  while (p + 4 <= body.length) {
    const ident = body.readUInt32LE(p)
    const m = MODULE_IDENT[ident]
    if (!m) break
    const len = MODULE_BLOCK[m]
    if (!len || p + len > body.length) break
    p += len
  }
  return p - at
}

/** 把单块里 4 个随槽号变化的字段改成目标槽的值 */
export function patchBlock(block, slot, inStartByte, outStartByte) {
  const b = Buffer.from(block)
  b.writeUInt32LE(inStartByte * 256, 0x0c)
  b.writeUInt32LE(outStartByte * 256, 0x10)
  b.writeUInt32LE(slot * 256, 0x18)
  b[0x31] = slot
  return b
}

/** 全文件位标志：`04 00 04 00` → `04 00 14 00` */
export function applyModuleBitFlags(body) {
  let n = 0
  for (let i = 0; i + 3 < body.length; i++) {
    if (body[i] === 4 && body[i + 1] === 0 && body[i + 2] === 4 && body[i + 3] === 0) {
      body[i + 2] = 0x14
      n++
    }
  }
  return n
}

/**
 * 主入口：把 0 模块基线改写成指定模块配置。
 *
 * @param {object} o
 * @param {string} o.baselinePath  0 模块基线（m0 那一类工程）
 * @param {string} o.donorPath     已有这些型号的样本（抠模板块与符号尾模板）
 * @param {object[]} o.modules     目标配置，按槽序 [{model, inStart, outStart}]
 * @param {string} o.outPath       产物
 * @param {boolean} [o.requireSymbols=true]
 *   基线里必须有 I/O 符号表（CPU_输入0 那一段）才重建符号表。
 *   ★ 引擎生成的产物**没有** I/O 符号表（2026-11-30 实测：`CPU_输入` 0 命中，
 *     `template.smart` 同为 0），而 MicroWIN 手存的文件有（36 条输入 + 24 条输出）。
 *     这是两条不同的文件谱系：前者从未被 MicroWIN 打开保存过，
 *     派生数据（I/O 符号）还没生成。
 *   ⇒ 对引擎产物置 false：只写模块记录 + 位标志，不碰符号表。
 *     预期 MicroWIN 打开时会自己补出 I/O 符号（**待主人上机验证**）。
 */
export function setModules({ baselinePath, donorPath, modules, outPath, requireSymbols = true }) {
  if (!modules.length) throw new Error('至少一个模块；清空模块请直接用 0 模块基线')

  // ★ 地址一律自动推算，不许调用方手填（手填极易出错，见 smart-modules.mjs 注释）
  const planned = planModuleAddresses(modules)

  const { raw, body: A } = readBody(baselinePath)
  // donor 可以是单个路径，也可以是路径数组（不同型号来自不同样本时用数组）
  const donors = (Array.isArray(donorPath) ? donorPath : [donorPath]).map(p => readBody(p).body)
  /** 在所有 donor 里按型号找块模板 */
  const template = model => {
    for (const d of donors) {
      try { return harvestTemplate(d, model) } catch { /* 这份 donor 没有该型号，换下一份 */ }
    }
    throw new Error(`所有 donor 里都找不到型号 ${model} 的模块块`)
  }

  // 基线有没有 I/O 符号表，决定走哪个分支
  let tStart = null
  let recs = []
  let tEnd = 0

  // ★ 插入点随工程名长度变化，必须现算（不许写死 0x7ef，见 segAAt 注释）
  const aAt = segAAt(A)
  // 基线若已带模块（极少用，正常是 0 模块基线），要把旧模块区整段替换掉
  const aModLen = existingModuleBytes(A, aAt)
  if (aModLen) throw new Error(`基线已含 ${aModLen} 字节模块记录区，请改用 0 模块基线`)

  try {
    tStart = findSymbolTable(A)
    const parsed = parseSymbolTable(A, tStart)
    recs = parsed.recs
    tEnd = parsed.end
    if (recs.length < CPU_IN_RECORDS + CPU_OUT_RECORDS)
      throw new Error(`基线符号表只有 ${recs.length} 条，少于 CPU 的 60 条`)
  } catch (e) {
    if (requireSymbols) throw e
    tStart = null   // 引擎产物：无 I/O 符号表，跳过符号重建
  }

  // 1) segA：完整块，不截断
  const segA = Buffer.concat(planned.map(m =>
    patchBlock(template(m.model), m.slot, m.inStart, m.outStart)))
  const del = DEL_BYTES_PER_MODULE * planned.length

  let out
  let seq = 0
  if (tStart === null) {
    // ── 无符号表分支：只插模块记录 + 删 8n，尾部整体平移 ──
    out = Buffer.concat([
      A.subarray(0, aAt),
      segA,
      A.subarray(aAt + del),
    ])
  } else {
    // 2) 符号表重建：[CPU_输入 36][EM_输入][CPU_输出 24][EM_输出]
    const cpuIn = recs.slice(0, CPU_IN_RECORDS)
    const cpuOut = recs.slice(CPU_IN_RECORDS, CPU_IN_RECORDS + CPU_OUT_RECORDS)
    const inTail = A.subarray(cpuIn[0].at + 6 + cpuIn[0].nl, cpuIn[0].at + cpuIn[0].len)
    const outTail = A.subarray(cpuOut[0].at + 6 + cpuOut[0].nl, cpuOut[0].at + cpuOut[0].len)
    if (inTail.length !== 30 || outTail.length !== 30)
      throw new Error(`符号记录尾模板长度异常 ${inTail.length}/${outTail.length}`)

    const parts = []
    for (const r of cpuIn) parts.push(Buffer.from(A.subarray(r.at, r.at + r.len)))
    seq = CPU_IN_RECORDS
    planned.forEach(m => {
      for (let i = 0; i < MODULE_POINTS[m.model].in; i++, seq++)
        parts.push(makeRec(`EM${m.slot}_输入${i}`, 1, m.inStart * 8 + i, seq, inTail))
    })
    for (const r of cpuOut) {
      const b = Buffer.from(A.subarray(r.at, r.at + r.len))
      b.writeUInt16LE(seq++, 0)
      parts.push(b)
    }
    planned.forEach(m => {
      for (let i = 0; i < MODULE_POINTS[m.model].out; i++, seq++)
        parts.push(makeRec(`EM${m.slot}_输出${i}`, 2, m.outStart * 8 + i, seq, outTail))
    })
    const table = Buffer.concat(parts)

    // 3) 拼装：插完整 segA + 跳过基线的 8n 字节 + 换符号表
    out = Buffer.concat([
      A.subarray(0, aAt),
      segA,
      A.subarray(aAt + del, tStart),
      table,
      A.subarray(tEnd),
    ])
    const tableStartInOut = aAt + segA.length + (tStart - aAt - del)
    if (tableStartInOut - 2 >= 0) out.writeUInt16LE(seq, tableStartInOut - 2) // 记录总数
  }

  const flags = applyModuleBitFlags(out)

  writeBody(outPath, raw, out)
  return {
    outPath, bodyLength: out.length, segALength: segA.length, deleted: del,
    symbols: seq, bitFlags: flags, withSymbols: tStart !== null,
    /** 实际写入的地址分配（由 slotAddress 自动推算，供调用方核对） */
    planned,
  }
}
