import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { deflateSync, inflateSync } from 'node:zlib'
import {
  MODULE_BLOCK, DEL_BYTES_PER_MODULE, SEG_A_NAME_HEAD, SEG_A_FIXED_TAIL, segAAt,
  CPU_IN_RECORDS, CPU_OUT_RECORDS, existingModuleBytes,
  harvestTemplate, patchBlock, applyModuleBitFlags, encodeGbk, zlibOffset,
  bodyLenOffset, writeBody, readBody,
} from '../platform/smart-modules-write.mjs'

// 扩展模块清单「写入」（2026-10-23）
//
// 这里的测试只用**合成字节**，不依赖主人给的 m0..m4 样本（那 5 份在桌面，不入库）。
// 真实样本的往返精度由 docs/kb/project/ 那篇文档记录，测试只守住结构性不变量。

/** 造一个 segA：按 [型号, ident] 顺序拼接若干块，块内只写 ident */
function fakeSegA(models) {
  const parts = []
  for (const m of models) {
    const b = Buffer.alloc(MODULE_BLOCK[m], 0)
    const ident = { DR08: 0x80003002, DR32: 0x80003006, QR16: 0x80003018 }[m]
    b.writeUInt32LE(ident, 0)
    b[0x31] = 0x7f // 槽号占位，后面 patchBlock 会改
    parts.push(b)
  }
  return Buffer.concat(parts)
}

/**
 * 造一个完整 body，头部按真实布局：
 *   [0..46) 任意填充 → [46..48) u16 工程名长度 → 工程名 → 1981 字节固定尾 → segA → 尾巴
 * 注意 [at-4..at) 必须写哨兵 `06 00 00 00`，否则 segAAt 的校验会拒。
 */
function fakeBody(models, nameLen = 2) {
  const segAt = SEG_A_NAME_HEAD + nameLen + SEG_A_FIXED_TAIL
  const head = Buffer.alloc(segAt, 0x11)
  head.writeUInt16LE(nameLen, 46)
  head.write('P'.repeat(nameLen), 48, 'latin1')
  head.writeUInt32LE(6, segAt - 4) // 哨兵
  return Buffer.concat([head, fakeSegA(models), Buffer.alloc(64, 0x22)])
}

test('MODULE_BLOCK / DEL_BYTES_PER_MODULE 与实际结构一致', () => {
  assert.equal(MODULE_BLOCK.DR08, 103)
  assert.equal(MODULE_BLOCK.QR16, 135)
  assert.equal(MODULE_BLOCK.DR32, 177)
  assert.equal(DEL_BYTES_PER_MODULE, 8)
  assert.equal(CPU_IN_RECORDS, 36)
  assert.equal(CPU_OUT_RECORDS, 24)
})

test('harvestTemplate 按 ident 逐块扫描，不会恒取第一块', () => {
  // donor 的槽0 是 DR32、槽1 才是 QR16（正是 m2 的形态）
  const donor = fakeBody(['DR32', 'QR16'])

  // ★ 回归点：旧实现恒取插入点处第一块，导致 QR16 被 DR32 的字节填充
  const q = harvestTemplate(donor, 'QR16')
  assert.equal(q.length, MODULE_BLOCK.QR16)
  assert.equal(q.readUInt32LE(0), 0x80003018, 'QR16 块的 ident 必须是 0x80003018')

  const d = harvestTemplate(donor, 'DR32')
  assert.equal(d.length, MODULE_BLOCK.DR32)
  assert.equal(d.readUInt32LE(0), 0x80003006)
})

test('harvestTemplate 在 donor 缺该型号时抛错（不静默给错块）', () => {
  const donor = fakeBody(['DR32'])
  assert.throws(() => harvestTemplate(donor, 'QR16'), /找不到 QR16/)
})

// ── ★ 回归：插入点必须随工程名长度变，不许写死（2026-12-01 事故）────────────
// 事故：早期把插入点写死成 0x7ef，只对「工程名 2 字节」的样本成立。
//       用户存出的新工程名是 10/14 字节 ⇒ segA 被插进工程名字段里，
//       产物在 MicroWIN 里「闪退」（m07995）或「无限转圈」（m08481）。
test('segAAt 随工程名长度线性变化（实体样本实测三点）', () => {
  // 8 份真实样本实测：ident0 = 48 + nameLen + 1981
  const cases = [
    { nameLen: 2, expect: 0x7ef },   // m1..m4，工程名 "m1"
    { nameLen: 10, expect: 0x7f7 },  // 示例系统块（GBK 5 汉字）
    { nameLen: 14, expect: 0x7fb },  // 模块测试_1模块（GBK 7 汉字）
  ]
  for (const { nameLen, expect } of cases) {
    const b = fakeBody([], nameLen)
    assert.equal(segAAt(b), expect, `nameLen=${nameLen} 时插入点应为 0x${expect.toString(16)}`)
  }
})

test('segAAt 在哨兵缺失时抛错（不静默算错偏移）', () => {
  const b = fakeBody([], 2)
  b.writeUInt32LE(0, segAAt(b) - 4) // 抹掉 `06 00 00 00`
  assert.throws(() => segAAt(b), /segA 插入点校验失败/)
})

test('existingModuleBytes 在 0 模块基线上返回 0，在带模块基线上返回模块区总长', () => {
  assert.equal(existingModuleBytes(fakeBody([]), segAAt(fakeBody([]))), 0)
  const one = fakeBody(['DR32'])
  assert.equal(existingModuleBytes(one, segAAt(one)), MODULE_BLOCK.DR32)
  const two = fakeBody(['DR32', 'QR16'])
  assert.equal(existingModuleBytes(two, segAAt(two)), MODULE_BLOCK.DR32 + MODULE_BLOCK.QR16)
})

test('harvestTemplate 多 donor 时能各取所需（DR08 来自另一份 donor）', () => {
  const a = fakeBody(['DR32', 'QR16'])
  const b = fakeBody(['DR08'])
  assert.equal(harvestTemplate(b, 'DR08').readUInt32LE(0), 0x80003002)
  assert.throws(() => harvestTemplate(a, 'DR08'))
})

test('patchBlock 只改 4 个随槽号变化的字段，其余字节不动', () => {
  const donor = fakeBody(['QR16'])
  const tpl = harvestTemplate(donor, 'QR16')
  const p = patchBlock(tpl, 2, 16, 20)

  assert.equal(p.length, tpl.length)
  assert.equal(p.readUInt32LE(0x0c), 16 * 256, '输入起始 = 字节×256')
  assert.equal(p.readUInt32LE(0x10), 20 * 256, '输出起始 = 字节×256')
  assert.equal(p.readUInt32LE(0x18), 2 * 256, '槽号×256')
  assert.equal(p[0x31], 2, '第二记录里的槽号')

  // 除上述 4 处外必须逐字节相同
  const touched = new Set([0x0c, 0x0d, 0x0e, 0x0f, 0x10, 0x11, 0x12, 0x13, 0x18, 0x19, 0x1a, 0x1b, 0x31])
  for (let i = 0; i < tpl.length; i++) {
    if (touched.has(i)) continue
    assert.equal(p[i], tpl[i], `0x${i.toString(16)} 不该被修改`)
  }
})

test('applyModuleBitFlags 只把 04 00 04 00 的第三字节改成 14', () => {
  const b = Buffer.from([0x04, 0x00, 0x04, 0x00, 0x04, 0x00, 0x04, 0x00, 0xff])
  const n = applyModuleBitFlags(b)
  assert.equal(n, 2)
  assert.deepEqual([...b], [0x04, 0x00, 0x14, 0x00, 0x04, 0x00, 0x14, 0x00, 0xff])
})

test('applyModuleBitFlags 对已是 14 的字节不重复计数', () => {
  const b = Buffer.from([0x04, 0x00, 0x14, 0x00])
  assert.equal(applyModuleBitFlags(b), 0)
  assert.deepEqual([...b], [0x04, 0x00, 0x14, 0x00])
})

test('encodeGbk 覆盖符号名用到的字符，遇到未知字符报错', () => {
  assert.deepEqual([...encodeGbk('EM0_输入1')],
    [0x45, 0x4d, 0x30, 0x5f, 0xca, 0xe4, 0xc8, 0xeb, 0x31])
  assert.deepEqual([...encodeGbk('输出')], [0xca, 0xe4, 0xb3, 0xf6])
  assert.throws(() => encodeGbk('龘'), /GBK 码表缺字符/)
})

test('zlibOffset 按容器头选起点（DEM 0x44 / SH3 0x70）', () => {
  const dem = Buffer.alloc(0x80); dem.write('DEM\0', 0, 'latin1')
  const sh3 = Buffer.alloc(0x80); sh3.write('SH3\0', 0, 'latin1')
  assert.equal(zlibOffset(dem), 0x44)
  assert.equal(zlibOffset(sh3), 0x70)
})

test('bodyLenOffset 按容器头选偏移（DEM 0x40 / SH3 0x6C）', () => {
  // 实测：6 个 SH3 样本的 0x6C 全部等于其 inflate 长度；template.smart(DEM) 的 0x40 亦然
  const dem = Buffer.alloc(0x80); dem.write('DEM\0', 0, 'latin1')
  const sh3 = Buffer.alloc(0x80); sh3.write('SH3\0', 0, 'latin1')
  assert.equal(bodyLenOffset(dem), 0x40)
  assert.equal(bodyLenOffset(sh3), 0x6c)
})

// ★ 回归点：本模块会**改变 body 长度**，头里的 inflate 长度字段必须同步重写。
//   踩过：第一版产物回读解析全对（模块、符号、位标志都对），但 MicroWIN 打开报
//   「指定的文件是无效项目文件」—— 唯一原因就是 0x6C 还留着基线的旧长度。
test('writeBody 同步重写头里的 inflate 长度（否则 MicroWIN 判文件无效）', () => {
  const dir = mkdtempSync(join(tmpdir(), 'wr-'))
  const p = join(dir, 'x.smart')

  // 造一个 SH3 容器：header 0x70 字节，0x6C 写旧长度 100
  const hdr = Buffer.alloc(0x70, 0)
  hdr.write('SH3\0', 0, 'latin1')
  hdr.writeUInt32LE(100, 0x6c)
  const oldBody = Buffer.alloc(100, 0xaa)
  const raw = Buffer.concat([hdr, deflateSync(oldBody)])
  writeFileSync(p, raw)

  // 用更长的 body 重写
  const newBody = Buffer.alloc(12345, 0xbb)
  writeBody(p, readFileSync(p), newBody)

  const after = readFileSync(p)
  assert.equal(after.subarray(0, 4).toString('latin1'), 'SH3\0', '容器 tag 不能被改')
  assert.equal(after.readUInt32LE(0x6c), 12345, '0x6C 必须等于新 body 长度')
  const back = inflateSync(after.subarray(zlibOffset(after)))
  assert.equal(back.length, 12345, '解压长度必须与新 body 一致')
  assert.deepEqual([...back.subarray(0, 4)], [0xbb, 0xbb, 0xbb, 0xbb])
})

test('writeBody 对 DEM 容器写 0x40', () => {
  const dir = mkdtempSync(join(tmpdir(), 'wr2-'))
  const p = join(dir, 'y.smart')
  const hdr = Buffer.alloc(0x44, 0)
  hdr.write('DEM\0', 0, 'latin1')
  hdr.writeUInt32LE(7, 0x40)
  writeFileSync(p, Buffer.concat([hdr, deflateSync(Buffer.alloc(7, 0))]))

  writeBody(p, readFileSync(p), Buffer.alloc(4321, 0xcc))
  const after = readFileSync(p)
  assert.equal(after.readUInt32LE(0x40), 4321)
  // DEM 头只有 0x44 字节，写不到 0x6C；能正确解压即说明没越界破坏头部
  assert.equal(inflateSync(after.subarray(zlibOffset(after))).length, 4321)
})
