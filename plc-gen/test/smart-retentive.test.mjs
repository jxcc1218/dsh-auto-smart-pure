import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { deflateSync } from 'node:zlib'
import {
  RECORD_SIZE, SLOT_COUNT,
  readRetentive, writeRetentive, parseRetentiveSpec,
} from '../platform/smart-retentive.mjs'

// 保持范围读写(2026-10-22)
//
// ★ 实测结论(守在这里):
//   · 容器 inflate 后有一段 7 条 × 20B 的记录表:rec0=表头, rec1..rec6 = 6 个保持范围槽;
//   · 槽内 +0x00=起始偏移(u32), +0x04=元素个数(u32), +0x08=标志, +0x0C=内存区掩码, +0x10=宽度;
//   · 该表**不在** 212B 系统块载荷里 —— 所以 transplantSystemBlock 改不到它;
//   · 手工改 u32 后 `PRJ_Open` 仍 hr=0 且读回一致 ⇒ 引擎认这 2 字节,不必走 DLL;
//   · DLL 的 `PRJ_Open` 在 SH3 容器上永久挂起,所以本模块**纯 Node**,DEM/SH3 都能处理。

const tmp = mkdtempSync(join(tmpdir(), 'retentive-'))

/** 造一个最小 .smart:DEM/SH3 头 + 表头记录 + 6 个槽 + 尾巴 */
function makeSmart({ tag = 'DEM', slots = [], trailer = 64 } = {}) {
  const recs = Buffer.alloc((1 + SLOT_COUNT) * RECORD_SIZE)
  // rec0 表头
  recs.writeUInt32BE(1, 4)      // +4..+7 == 00 00 00 01（★大端写入，实测字节序如此）
  recs.writeUInt32LE(0, 8)
  recs.writeUInt32LE(2, 12)
  recs.writeUInt32LE(16, 16)
  for (let i = 0; i < SLOT_COUNT; i++) {
    const at = (1 + i) * RECORD_SIZE
    const s = slots[i] || {}
    recs.writeUInt32LE(s.offset || 0, at)
    recs.writeUInt32LE(s.count || 0, at + 4)
    recs.writeUInt32LE(0, at + 8)
    recs.writeUInt32LE(2, at + 12)
    recs.writeUInt32LE(16, at + 16)
  }
  const body = Buffer.concat([Buffer.alloc(96, 0xAA), recs, Buffer.alloc(trailer, 0xBB)])
  let head
  if (tag === 'DEM') {
    head = Buffer.alloc(0x44)
    head.write('DEM\0', 0, 'latin1')
    head.write('R01.00.00.00', 4, 'latin1')
    head.writeUInt32LE(body.length, 0x40)
  } else {
    head = Buffer.alloc(0x70)
    head.write('SH3\0', 0, 'latin1')
    head.write('R02.04.00.00', 4, 'latin1')
    head.writeUInt32LE(body.length, 0x6C)
  }
  return Buffer.concat([head, deflateSync(body, { level: 9 })])
}

test('smart-retentive: 定位表并读出 6 个槽', () => {
  const p = join(tmp, 'a.smart')
  writeFileSync(p, makeSmart({ slots: [{ offset: 0, count: 500 }, { offset: 100, count: 50 }] }))
  const r = readRetentive(p)
  assert.equal(r.container, 'DEM')
  assert.equal(r.slots.length, SLOT_COUNT)
  assert.equal(r.slots[0].count, 500)
  assert.equal(r.slots[0].range, 'VB0 – VB499')
  assert.equal(r.slots[1].offset, 100)
  assert.equal(r.slots[1].range, 'VB100 – VB149')
  assert.equal(r.slots[2].range, null)
})

test('smart-retentive: 写入后读回一致，且原文件不动', () => {
  const src = join(tmp, 'b.smart')
  const out = join(tmp, 'b_out.smart')
  writeFileSync(src, makeSmart({ slots: [{ offset: 0, count: 0 }] }))
  assert.equal(readRetentive(src).slots[0].count, 0)

  const r = writeRetentive(src, [{ index: 0, offset: 0, count: 4561 }], out)
  assert.equal(r.after.slots[0].count, 4561)
  assert.equal(existsSync(out), true)
  assert.equal(readRetentive(src).slots[0].count, 0)      // 原文件不动
  assert.equal(r.after.container, 'DEM')
})

test('smart-retentive: SH3 容器也能读能写(DLL 做不到的事)', () => {
  const p = join(tmp, 'c.smart')
  writeFileSync(p, makeSmart({ tag: 'SH3', slots: [{ offset: 0, count: 100 }] }))
  const r = readRetentive(p)
  assert.equal(r.container, 'SH3')
  assert.equal(r.slots[0].count, 100)
  const w = writeRetentive(p, [{ index: 1, offset: 16, count: 16 }], join(tmp, 'c_out.smart'))
  assert.equal(w.after.slots[1].count, 16)
  assert.equal(w.after.slots[1].range, 'VB16 – VB31')
})

test('smart-retentive: 位置不对必须拒绝(不许猜)', () => {
  const body = Buffer.alloc(4096, 0)
  const head = Buffer.alloc(0x44)
  head.write('DEM\0', 0, 'latin1')
  head.writeUInt32LE(body.length, 0x40)
  const p = join(tmp, 'd.smart')
  writeFileSync(p, Buffer.concat([head, deflateSync(body)]))
  assert.throws(() => readRetentive(p), /找不到「保持范围表」/)
})

test('smart-retentive: 槽位索引与数值越界必须拒绝', () => {
  const p = join(tmp, 'e.smart')
  writeFileSync(p, makeSmart({}))
  assert.throws(() => writeRetentive(p, [{ index: 6, count: 10 }]), /槽位索引越界/)
  assert.throws(() => writeRetentive(p, [{ index: -1, count: 10 }]), /槽位索引越界/)
  assert.throws(() => writeRetentive(p, [{ index: 0, count: 99999 }]), /元素个数必须为/)
  assert.throws(() => writeRetentive(p, [{ index: 0, offset: -5, count: 1 }]), /起始偏移必须为/)
})

test('smart-retentive: parseRetentiveSpec 语义 = 元素个数(不是末地址)', () => {
  // ★ 实测:字段存的是"元素个数"。文件里 4561 ⇒ API 读回 4561 ⇒ 范围是 VB0–VB4560
  assert.deepEqual(parseRetentiveSpec('VB0–VB4561'), { offset: 0, count: 4562 })
  assert.deepEqual(parseRetentiveSpec('VB0-VB4560'), { offset: 0, count: 4561 })
  assert.deepEqual(parseRetentiveSpec('4561'), { count: 4561 })
  assert.deepEqual(parseRetentiveSpec('VB100-VB199'), { offset: 100, count: 100 })
  assert.throws(() => parseRetentiveSpec('VB100-VB0'), /起止颠倒/)
  assert.throws(() => parseRetentiveSpec('乱写'), /无法解析/)
})
