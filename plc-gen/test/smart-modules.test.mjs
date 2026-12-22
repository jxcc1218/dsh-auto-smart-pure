import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, existsSync, copyFileSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { deflateSync, inflateSync } from 'node:zlib'
import { createRequire } from 'node:module'
import { readModules, parseModules, MODULE_IDENT, MODULE_POINTS, MODULE_COST, predictFootprint } from '../platform/smart-modules.mjs'

// 扩展模块清单「只读」解析（2026-10-23）
//
// ★ 结论来源：主人提供的 4 份渐进样本（空程序 + 递增加模块）
//   m0=0模块 / m1=1个DR32 / m2=+1个QR16 / m3=再+1个QR16
//   记录数 = 模块数 × 2（每个模块有输入侧 type=1、输出侧 type=3 两条记录）
//
// ★ 交叉验证：主人提供的 MicroWIN「系统块」截图
//   EM0 DR32 I8.0 Q8.0 / EM1 DR32 I12.0 Q12.0 / EM2 QR16 I16.0 Q16.0 / EM3 QR16 Q20.0
//   本解析器对 m3 的输出与截图**逐项一致**。
//
// ⚠️ 本模块**只读**。写入需要同步 5 处结构（记录区/头部索引/段数/系统块位移/尾部表），
//    目前只解清第 1 处，故不提供写入 —— 见文件尾注释。

const tmp = mkdtempSync(join(tmpdir(), 'mods-'))
const ROOT = join(import.meta.dirname, '..')

// 样本定位(2026-12-08 整理):主人给的 m0–m4.smart 原来平铺在仓库外父目录,
// 顶层整理时收进 test/fixtures/(入库,测试不再依赖仓库外的散落文件)。
// 先找 fixtures,找不到再回退到旧的父目录位置 —— 两条路都保留,换机也不红。
const fixture = (name) => {
  const local = join(ROOT, 'test', 'fixtures', name)
  return existsSync(local) ? local : join(ROOT, '..', name)
}

/** 造一条模块记录（41B + 衔接 1B），type=1 输入侧 */
function mkRec({ slot = 0, inStart = 8, outStart = 8, ident = 0x80003006, kind = 1 } = {}) {
  const b = Buffer.alloc(44, 0)
  b.writeUInt32LE(kind === 1 ? 0x01800030 : 0x03800030, 0)
  b[3] = kind
  b.writeUInt32LE(0x06000000, 4)
  b.writeUInt32LE(1, 8)
  b.writeUInt32LE(inStart, 12)
  b.writeUInt32LE(outStart, 16)
  b.writeUInt32LE(slot, 24)
  b.writeUInt32LE(ident, 40)
  return b
}

/** 造一个最小 .smart：DEM 头 + 一些填充 + 模块记录区 + 尾巴 */
function makeSmart(recs = []) {
  const head = Buffer.alloc(0x100, 0xAA)
  const body = Buffer.concat([head, ...recs, Buffer.alloc(64, 0)])
  const h = Buffer.alloc(0x44)
  h.write('DEM\0', 0, 'latin1')
  h.write('R01.00.00.00', 4, 'latin1')
  h.writeUInt32LE(body.length, 0x40)
  return Buffer.concat([h, deflateSync(body)])
}

test('smart-modules: 0 模块时读不到任何记录', () => {
  const p = join(tmp, 'zero.smart')
  writeFileSync(p, makeSmart([]))
  const r = readModules(p)
  assert.equal(r.count, 0)
  assert.equal(r.rawRecords, 0)
})

test('smart-modules: 单模块 DR32 → 槽0 入8 出8', () => {
  const p = join(tmp, 'one.smart')
  writeFileSync(p, makeSmart([mkRec({ slot: 0, inStart: 8, outStart: 8, ident: 0x80003006 })]))
  const r = readModules(p)
  assert.equal(r.count, 1)
  assert.equal(r.modules[0].slot, 0)
  assert.equal(r.modules[0].model, 'DR32')
  assert.equal(r.modules[0].inStart, 8)
  assert.equal(r.modules[0].outStart, 8)
  assert.equal(r.modules[0].order, '6ES7 288-2DR32-0AA0')
})

test('smart-modules: ★ 与主人截图的 4 模块配置逐项一致', () => {
  // 截图：EM0 DR32 I8.0 Q8.0 / EM1 DR32 I12.0 Q12.0
  //       EM2 QR16 I16.0 Q16.0 / EM3 QR16 Q20.0
  const p = join(tmp, 'four.smart')
  writeFileSync(p, makeSmart([
    mkRec({ slot: 0, inStart: 8, outStart: 8, ident: 0x80003006 }),
    mkRec({ slot: 1, inStart: 12, outStart: 12, ident: 0x80003006 }),
    mkRec({ slot: 2, inStart: 16, outStart: 16, ident: 0x80003018 }),
    mkRec({ slot: 3, inStart: 20, outStart: 20, ident: 0x80003018 }),
  ]))
  const r = readModules(p)
  assert.equal(r.count, 4)
  assert.deepEqual(r.modules.map((m) => [m.slot, m.model, m.inStart, m.outStart]), [
    [0, 'DR32', 8, 8],
    [1, 'DR32', 12, 12],
    [2, 'QR16', 16, 16],
    [3, 'QR16', 20, 20],
  ])
})

test('smart-modules: 只取输入侧(type=1)，输出侧(type=3)不重复计数', () => {
  const p = join(tmp, 'pairs.smart')
  writeFileSync(p, makeSmart([
    mkRec({ slot: 0, kind: 1 }),
    mkRec({ slot: 0, kind: 3 }),
    mkRec({ slot: 1, kind: 1, ident: 0x80003018 }),
    mkRec({ slot: 1, kind: 3, ident: 0x80003018 }),
  ]))
  const r = readModules(p)
  assert.equal(r.rawRecords, 4)     // 4 条原始记录
  assert.equal(r.count, 2)          // 但只有 2 个模块
})

test('smart-modules: DR08 标识码 0x80003002 能识别', () => {
  const p = join(tmp, 'dr08.smart')
  writeFileSync(p, makeSmart([mkRec({ slot: 0, inStart: 24, outStart: 24, ident: 0x80003002 })]))
  const r = readModules(p)
  assert.equal(r.modules[0].model, 'DR08')
  assert.equal(r.modules[0].order, '6ES7 288-2DR08-0AA0')
})

test('smart-modules: 未知标识码不瞎猜 model(留 null)', () => {
  const p = join(tmp, 'unk.smart')
  writeFileSync(p, makeSmart([mkRec({ slot: 0, ident: 0x80003099 })]))
  const r = readModules(p)
  assert.equal(r.modules[0].model, null)
  assert.equal(r.modules[0].ident, 0x80003099)
})

test('smart-modules: 结构不对的字节不会被误认成记录', () => {
  // 只有锚点后两位对、w0 不对 ⇒ 必须跳过
  const bad = Buffer.alloc(48, 0)
  bad[0] = 0x30; bad[1] = 0x00; bad[2] = 0x80; bad[3] = 0x01
  bad.writeUInt32LE(0xDEADBEEF, 4)
  const p = join(tmp, 'bad.smart')
  writeFileSync(p, makeSmart([bad]))
  assert.equal(readModules(p).count, 0)
})

test('smart-modules: 模型表与实际样本文件一致(m0~m3 若存在)', () => {
  // 主人的样本放在仓库外(parent)，有就读，没有就跳过（不因缺样本让测试红）
  const files = {
    'm0.smart': 0, 'm1.smart': 1, 'm2.smart': 2, 'm3.smart': 4, 'm4.smart': 1,
  }
  let checked = 0
  for (const [name, want] of Object.entries(files)) {
    const p = fixture(name)
    if (!existsSync(p)) continue
    const r = readModules(p)
    assert.equal(r.count, want, name + ' 模块数应为 ' + want)
    checked++
  }
  // 真机示例文件（如存在）：5 个模块，顺序 DR32,DR32,QR16,QR16,DR08
  const demo = join(ROOT, 'samples', '_sbprobe', '示例系统块.smart')
  if (existsSync(demo)) {
    const r = readModules(demo)
    assert.equal(r.count, 5)
    assert.deepEqual(r.modules.map((m) => m.model), ['DR32', 'DR32', 'QR16', 'QR16', 'DR08'])
    checked++
  }
  assert.ok(checked > 0, '至少要有一个样本可供校验')
})

// ---- 模块体积成本（2026-10-23，用主人 5 份渐进样本的实测值）----
test('smart-modules: ★ 模块体积成本与实际样本完全吻合', () => {
  // 实测：m0=49011 / m1=+853(QR16) / m2=+2474(DR32+QR16) / m3=+4948(DR32×2+QR16×2) / m4=+455(DR08)
  assert.equal(MODULE_COST.DR08, 455)
  assert.equal(MODULE_COST.QR16, 853)
  assert.equal(MODULE_COST.DR32, 1621)
  // DR32 比 QR16 多 768 = 16DI 输入参数块
  assert.equal(MODULE_COST.DR32 - MODULE_COST.QR16, 768)

  assert.equal(predictFootprint([]), 0)
  assert.equal(predictFootprint([{ model: 'DR08' }]), 455)
  assert.equal(predictFootprint([{ model: 'QR16' }]), 853)
  assert.equal(predictFootprint([{ model: 'DR32' }, { model: 'QR16' }]), 2474)
  assert.equal(predictFootprint([
    { model: 'DR32' }, { model: 'DR32' }, { model: 'QR16' }, { model: 'QR16' },
  ]), 4948)
  assert.equal(predictFootprint([{ model: 'DR08' }, { model: 'QR16' }]), 1308)
})

// ---- 每点成本（2026-10-23，主人纠错后固化）----
test('smart-modules: 每点成本必须按点数换算(不能拿总量直接比)', () => {
  // 错误推理的固化防护：768 对应 16 个输入点，398 对应 8 个输出点。
  // 当时写成 768/398≈1.93 得出“输入贵 1.9 倍”，是错的。
  const dqPerPoint = (MODULE_COST.QR16 - MODULE_COST.DR08) / 8   // 8DQ -> 16DQ
  const diPerPoint = (MODULE_COST.DR32 - MODULE_COST.QR16) / 16  // +16DI
  assert.equal(dqPerPoint, 49.75)
  assert.equal(diPerPoint, 48)
  // 两者基本相同（相差 3.6%），不是 1.9 倍
  const ratio = diPerPoint / dqPerPoint
  assert.ok(ratio > 0.9 && ratio < 1.1, '每点成本应基本相同,实测比值=' + ratio)
  // 显式记录当时的错误值，防止重犯
  assert.notEqual((MODULE_COST.DR32 - MODULE_COST.QR16) / (MODULE_COST.QR16 - MODULE_COST.DR08), diPerPoint / dqPerPoint)
})

test('smart-modules: 未知型号成本必须返回 null(不瞎猜)', () => {
  assert.equal(predictFootprint([{ model: 'UNKNOWN' }]), null)
  assert.equal(predictFootprint([{ model: 'QR16' }, { model: 'UNKNOWN' }]), null)
  // 未实测的型号（DR16/DR08×2 等）同样不得猜测
  assert.equal(predictFootprint([{ model: 'DR16' }]), null)
})

test('smart-modules: ★ 用真实样本验证体积模型(缺样本则跳过)', () => {
  const cases = { 'm0.smart': 0, 'm1.smart': 853, 'm2.smart': 2474, 'm3.smart': 4948, 'm4.smart': 455 }
  let checked = 0
  let base = null
  for (const [name, want] of Object.entries(cases)) {
    const p = fixture(name)
    if (!existsSync(p)) continue
    const buf = readFileSync(p)
    const inf = inflateSync(buf.subarray(buf.subarray(0,4).toString('latin1') === 'DEM ' ? 0x44 : 0x70))
    if (base === null) base = inf.length
    const r = readModules(p)
    assert.equal(predictFootprint(r.modules), want, name + ' 预测增量')
    assert.equal(inf.length - base, want, name + ' 实际增量')
    checked++
  }
  assert.ok(checked > 0, '至少要有一个样本')
})

test('smart-modules: ★ 同槽同地址、只换型号时唯一差异是标识码', () => {
  // 主人 2026-10-23 把 m1 的 DR32 换成 QR16 ⇒ 与 m2 的槽0 构成完美对照
  const p1 = fixture('m1.smart')
  const p2 = fixture('m2.smart')
  if (!existsSync(p1) || !existsSync(p2)) return    // 缺样本跳过
  const r1 = readModules(p1), r2 = readModules(p2)
  assert.equal(r1.modules[0].slot, 0)
  assert.equal(r2.modules[0].slot, 0)
  assert.equal(r1.modules[0].model, 'QR16')
  assert.equal(r2.modules[0].model, 'DR32')
  // 地址相同
  assert.equal(r1.modules[0].inStart, r2.modules[0].inStart)
  assert.equal(r1.modules[0].outStart, r2.modules[0].outStart)
  // 标识码不同
  assert.equal(r1.modules[0].ident, 0x80003018)
  assert.equal(r2.modules[0].ident, 0x80003006)
})
