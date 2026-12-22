// platform/smart-modules-v01.mjs
// ============================================================================
// 🔴🔴 2026-12-07 真机实测:**本文件配方已判失败,不要使用,不要在其上继续开发** 🔴🔴
//   主人上机结果(全部失败):
//     · `_verify/Z0_B0加3空槽_0模块.smart` → D:\smart200\MWSmart.exe 运行库闪退
//       (Microsoft Visual C++ Runtime Library / Runtime Error! abnormal program termination)
//     · `_verify/Z1_B0加8空槽_0模块.smart` → 报错
//     · `_verify/gen5/骅国.smart`(本文件装 5 模块)→ 报错
//   而当时本地自检全绿(gen5:ok=true err=0 warn=1113、POU=1 网络=11、ident 逐块对上)
//   ⇒ 又一次印证「引擎/自检全绿证明不了产物能打开」(G43)。
//   根因(已查实):真机手存工程**全部是 V02 谱系**(body 48–1100KB),
//   引擎产物**全部是 V01 谱系**(body 16–27KB),而 **V01 谱系里从未出现过带模块的
//   真机实例** ⇒ 拿 V01 骨架头硬拼 V02 的 segA 是谱系错配。
//   (另一条也走死:把真机 V02 重包成 DEM 头当引擎模板,三份全部挂起,程序零字节,见 G44。)
//   现状态:B 方案定案 —— 扩展模块由主人按核对单在 MicroWIN 手工加一次,
//   见 `lib/system-block-checklist.mjs` 的 renderSignalModules 与
//   `docs/kb/project/sysblock-modules-handoff-2026-12-07.md`。
//   本文件**保留未删**,去留等主人决定。下面第 14 行那句「三份不同程序实测全部能被
//   MicroWIN 打开」**已被推翻**,不可再当依据。
// ============================================================================
// 给「引擎产物(V01 谱系)」自动装扩展模块 —— 纯 Node 字节改写,不经 MicroWIN。
//
// 为什么需要这个文件(2026-12-04 实测):
//   引擎 `smart-engine.exe` 生成的 .smart 是 **V01 谱系**:body 约 16–19KB,
//   MAIN 固定 @2015,没有 V02(手存)那套 763B 零区/ea07 时间戳组。
//   `smart-modules-write.mjs`(V02 偏移 0x7ef/0x77d5/0x7c01)对它**完全无效**。
//
//   V01 里模块记录区插在「哨兵之后」,配方 = 骨架 + segA + 程序:
//     骨架 = 引擎基线(B0,SR60/0模块) 的 [0 .. 哨兵+4]
//     基座 = 引擎基线 的 [哨兵+4 .. MAIN]
//     程序 = **目标引擎产物** 的 [MAIN .. 末尾]
//   即: 程序可以换,骨架/基座固定。三份不同程序实测全部能被 MicroWIN 打开。
//
// 首款机型常量(实测,双 DR32+双 QR16+单 DR08):
//   块长 DR32=177 / QR16=135 / DR08=103,segA 总长 = Σ块长 − 8×模块数
//   单块内随槽号变的只有 4 字节: +0x0c/+0x10 (2048+slot*1024)、+0x18 (slot*256)、+0x31 (slot)
//   +0x17 必须 = 0x02(V01 专属,原样照抄 donor 时不能漏)
//
// ⚠️ 槽位上限仍是 6;槽表长度不可变(增槽会崩,已实测)。
// ⚠️ 骨架基线必须由主人上机存出来的「0 模块 V01 工程」派生,不许凭空造。
// ============================================================================
import { inflateSync, deflateSync } from 'node:zlib'
import { readFileSync, writeFileSync } from 'node:fs'

/** 单模块记录块长度(字节) */
export const BLOCK = { DR32: 177, QR16: 135, DR08: 103 }

/** 同一个模块的 ident(实测) */
export const IDENT = { DR08: 0x80003002, DR32: 0x80003006, QR16: 0x80003018 }

/** 每个模块的 I/O 点数(用于地址推算) */
export const POINTS = {
  DR08: { in: 8, out: 8 }, DR16: { in: 16, out: 0 }, DR32: { in: 16, out: 16 },
  QR16: { in: 0, out: 16 }, QR08: { in: 0, out: 8 }, AR04: { in: 0, out: 0 },
}

const MAIN_PAT = Buffer.from([0x0d, 0x00, 0x04, 0x00, 0x4d, 0x41, 0x49, 0x4e])

/** 解出容器的 zlib 起点(0x44=DEM / 0x70=SH3) */
export function zlibOffset(buf) {
  const tag = buf.subarray(0, 4).toString('latin1')
  if (tag === 'DEM\0') return 0x44
  if (buf.readUInt32BE(0) === 0x53483300) return 0x70
  throw new Error('不认识的 .smart 容器头: ' + JSON.stringify(tag))
}

/** 读 body(inflate 后的工程数据) */
export function readBody(p) {
  const raw = readFileSync(p)
  const off = zlibOffset(raw)
  return { raw, off, body: inflateSync(raw.subarray(off)) }
}

/** 写回:只替换 zlib 段,并同步头部声明长度 @0x6c */
export function writeBody(p, raw, off, body) {
  const head = Buffer.from(raw.subarray(0, off))
  head.writeUInt32LE(body.length, 0x6c)
  writeFileSync(p, Buffer.concat([head, deflateSync(body)]))
}

/** 找 MAIN 标记(0d 00 04 00 4d 41 49 4e) */
export function mainAt(body) {
  for (let i = 0; i < body.length - 8; i++) {
    let ok = true
    for (let k = 0; k < 8; k++) if (body[i + k] !== MAIN_PAT[k]) { ok = false; break }
    if (ok) return i
  }
  return -1
}

/**
 * 找「基座」起点 = MAIN 之前最后一个 `06 00 00 00`,且距 MAIN > 100 字节。
 * 返回 { main, base }。
 */
export function baseAt(body) {
  const main = mainAt(body)
  if (main < 0) return { main: -1, base: -1 }
  const sp = Buffer.from([0x06, 0x00, 0x00, 0x00])
  let base = -1
  for (let i = 0; i + 4 <= main; i++) {
    let ok = true
    for (let k = 0; k < 4; k++) if (body[i + k] !== sp[k]) { ok = false; break }
    if (ok && main - i > 100) base = i
  }
  return { main, base }
}

/** 列出 body 里所有 V01 模块 ident 的位置 */
export function identPositions(body) {
  const r = []
  for (let i = 0; i + 4 <= body.length; i++) {
    const v = body.readUInt32LE(i) >>> 0
    if ((v & 0xfffff000) >>> 0 === 0x80003000) r.push(i)
  }
  return r
}

/** 把 donor 里的模块块改成目标槽号的 V01 形态 */
function toV01(src, slot) {
  const o = Buffer.from(src)
  o.writeUInt32LE(2048 + slot * 1024, 0x0c)
  o.writeUInt32LE(2048 + slot * 1024, 0x10)
  o.writeUInt32LE(slot * 0x100, 0x18)
  o[0x17] = 0x02
  o[0x31] = slot
  return o
}

/**
 * 由 donor 的 body 抠出 segA。
 * donor 必须**含目标型号**,且 ident 位置按 BLOCK 顺序连续。
 */
export function buildSegA(donorBody, models) {
  const pos = identPositions(donorBody)
  if (!pos.length) throw new Error('donor 里找不到模块 ident(0x800030xx)')
  let cur = pos[0]
  const blocks = []
  for (const m of models) {
    const len = BLOCK[m]
    if (!len) throw new Error('不支持的模块型号: ' + m)
    if (cur + len > donorBody.length) throw new Error('donor 长度不足,取 ' + m + ' 块溢出')
    blocks.push(donorBody.subarray(cur, cur + len))
    cur += len
  }
  const total = models.reduce((s, m) => s + (BLOCK[m] || 0), 0)
  const segALen = total - 8 * models.length
  if (segALen <= 0) throw new Error('segA 长度非法: ' + segALen)
  return Buffer.concat(blocks.map(toV01)).subarray(0, segALen)
}

/** 位标志: 全部 `04 00 04 00` → `04 00 14 00`(有模块时必须) */
export function applyBitFlags(body) {
  const a = Buffer.from([0x04, 0x00, 0x04, 0x00])
  const t = Buffer.from([0x04, 0x00, 0x14, 0x00])
  let n = 0, p = 0
  while (true) { const i = body.indexOf(a, p); if (i < 0) break; t.copy(body, i); n++; p = i + 4 }
  return n
}

/** 按模块数算 I/O 起始字节(与 readModules 口径一致) */
export function planAddresses(models) {
  const out = []
  let io = 8
  models.forEach((m, slot) => { out.push({ slot, model: m, inStart: io, outStart: io }); io += 4 })
  return out
}

/**
 * 主入口: 把目标引擎产物装上扩展模块。
 *
 * @param {object} o
 * @param {string} o.skeletonPath  V01 骨架基线(0 模块、**CPU 型号已是目标**)的 .smart
 * @param {string} o.targetPath    引擎刚生成的目标程序 .smart(会被就地覆盖)
 * @param {string} o.donorPath     含目标型号的 donor .smart(取 segA 模板)
 * @param {string[]} o.models      如 ['DR32','DR32','QR16','QR16','DR08']
 * @param {string} [o.outPath]     另存路径;省略则覆盖 targetPath
 * @returns {{outPath:string, segALength:number, bitFlags:number, bodyLength:number, planned:object[]}}
 */
export function applyModulesV01(o) {
  const models = (o.models || []).map(m => String(m).toUpperCase())
  if (!models.length) throw new Error('models 为空')
  if (models.length > 6) throw new Error('槽位上限 6(V01 实测,增槽会崩)')

  const SK = readBody(o.skeletonPath)
  const TG = readBody(o.targetPath)
  const DN = readBody(o.donorPath)

  const sk = baseAt(SK.body)
  const tg = baseAt(TG.body)
  if (sk.main < 0 || sk.base < 0) throw new Error('骨架里找不到哨兵/MAIN')
  if (tg.main < 0) throw new Error('目标产物里找不到 MAIN')

  const segA = buildSegA(DN.body, models)

  // 骨架头 + 骨架基座 + 目标程序   → 无模块的全新工程
  const skel = Buffer.concat([
    SK.body.subarray(0, sk.base + 4),
    SK.body.subarray(sk.base + 4, sk.main),
    TG.body.subarray(tg.main),
  ])
  // 再在哨兵后插入 segA
  const merged = Buffer.concat([
    skel.subarray(0, sk.base + 4),
    segA,
    skel.subarray(sk.base + 4),
  ])
  const bitFlags = applyBitFlags(merged)

  const outPath = o.outPath || o.targetPath
  writeBody(outPath, SK.raw, SK.off, merged)
  return { outPath, segALength: segA.length, bitFlags, bodyLength: merged.length, planned: planAddresses(models) }
}
