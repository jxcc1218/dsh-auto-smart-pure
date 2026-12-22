import test from 'node:test'
import assert from 'node:assert/strict'
import {
  EM_IO_BASE, EM_IO_STRIDE, EM_SLOT_MAX,
  slotAddress, planModuleAddresses, MODULE_POINTS,
} from '../platform/smart-modules.mjs'

// 扩展模块 I/Q 地址自动推算（2026-11-30）
//
// 权威依据：手册 V2.8 §5.2.5 表 5-18（技能卡 `c024`）
//   「数字量 I/O 的过程映像寄存器空间总是以八位（一个字节）递增方式保留。」
//   EM0 I8.0/Q8.0、EM1 I12.0/Q12.0、EM2 I16.0/Q16.0、
//   EM3 I20.0/Q20.0、EM4 I24.0/Q24.0、EM5 I28.0/Q28.0
//   ⇒ 数字量每槽 +4 字节，与模块自身点数无关。
//
// 实测交叉验证（6 份工程全部符合，见 KB smart-modules-write-2026-10-23.md）。
//
// ★ 为什么必须自动推算：2026-11-30 曾手工填 inStart，把 QR16 写成 I17、
//   DR08 写成 I18，与官方表冲突；产物虽能打开但地址全错。手填这条路必须堵死。

test('官方表 5-18 固定映射：EM0..EM5 = I8/I12/I16/I20/I24/I28', () => {
  const 官方 = [8, 12, 16, 20, 24, 28]
  官方.forEach((expected, slot) => {
    const a = slotAddress(slot)
    assert.equal(a.inStart, expected, `EM${slot} 输入起始应为 I${expected}`)
    assert.equal(a.outStart, expected, `EM${slot} 输出起始应为 Q${expected}`)
  })
})

test('数字量每槽固定 +4 字节，与模块点数无关', () => {
  assert.equal(EM_IO_BASE, 8)
  assert.equal(EM_IO_STRIDE, 4)
  // 即使是只有 8 个输出点的 DR08（1 字节就够），也占满 4 字节
  const qr16 = planModuleAddresses([{ model: 'QR16' }])
  const dr08 = planModuleAddresses([{ model: 'DR08' }])
  assert.equal(qr16[0].outStart, 8)
  assert.equal(dr08[0].outStart, 8)
  // 手册：未使用的位不能再分配给后续模块 ⇒ 下一个模块仍从 +4 起
  const two = planModuleAddresses([{ model: 'DR08' }, { model: 'DR08' }])
  assert.equal(two[1].outStart, 12, 'DR08 只占 1 字节，但下一个模块仍从 Q12 起')
})

test('槽号越界抛错（不许算到不存在的槽）', () => {
  assert.throws(() => slotAddress(-1), /槽号必须是/)
  assert.throws(() => slotAddress(EM_SLOT_MAX + 1), /槽号必须是/)
  assert.throws(() => slotAddress(1.5), /槽号必须是/)
  assert.throws(() => slotAddress('1'), /槽号必须是/)
})

test('planModuleAddresses 按物理顺序给地址，槽号省略时取数组下标', () => {
  const r = planModuleAddresses([
    { model: 'DR32' }, { model: 'DR32' }, { model: 'QR16' },
    { model: 'QR16' }, { model: 'DR08' },
  ])
  assert.deepEqual(r.map(m => m.slot), [0, 1, 2, 3, 4])
  assert.deepEqual(r.map(m => m.inStart), [8, 12, 16, 20, 24])
  assert.deepEqual(r.map(m => m.outStart), [8, 12, 16, 20, 24])
})

test('★ 回归：主人那份 5 模块配置必须算出 I8/I12/I16/I20/I24', () => {
  // 主人要求：CPU SR60 + DR32、DR32、QR16、QR16、DR08
  // 2026-11-30 手工填成了 I8/I12/I16/I17/I18 —— 本测试锁死正确值
  const r = planModuleAddresses([
    { model: 'DR32' }, { model: 'DR32' }, { model: 'QR16' },
    { model: 'QR16' }, { model: 'DR08' },
  ])
  const got = r.map(m => `s${m.slot}:${m.model}:I${m.inStart}:Q${m.outStart}`)
  assert.deepEqual(got, [
    's0:DR32:I8:Q8', 's1:DR32:I12:Q12', 's2:QR16:I16:Q16',
    's3:QR16:I20:Q20', 's4:DR08:I24:Q24',
  ])
})

test('slot 与数组顺序不符时抛错（地址由物理位置决定，不许乱序）', () => {
  assert.throws(
    () => planModuleAddresses([{ model: 'DR32', slot: 0 }, { model: 'QR16', slot: 2 }]),
    /与顺序不符/,
  )
})

test('槽号重复抛错', () => {
  assert.throws(
    () => planModuleAddresses([{ model: 'DR32', slot: 0 }, { model: 'QR16', slot: 0 }]),
    /与顺序不符|重复/,
  )
})

test('未知型号抛错，并列出已知型号', () => {
  assert.throws(() => planModuleAddresses([{ model: 'DR99' }]), /未知型号 DR99/)
  assert.throws(() => planModuleAddresses([{ model: 'DR99' }]), /DR32\/QR16\/DR08/)
})

test('超过 6 个模块抛错（EM 槽位上限 EM0..EM5）', () => {
  const seven = Array.from({ length: 7 }, () => ({ model: 'DR08' }))
  assert.throws(() => planModuleAddresses(seven), /最多 6 个/)
})

test('非数组输入抛错', () => {
  assert.throws(() => planModuleAddresses(null), /必须是数组/)
  assert.throws(() => planModuleAddresses(undefined), /必须是数组/)
})

test('型号点数表与地址推算互不矛盾（每槽 4 字节 ≥ 任何型号单侧点数所需）', () => {
  // 4 字节 = 32 位，足够 16 点（2 字节）；这条守住「点数不会超过槽容量」
  const BYTES_PER_SLOT = EM_IO_STRIDE
  for (const [model, p] of Object.entries(MODULE_POINTS)) {
    for (const side of ['in', 'out']) {
      const needBytes = Math.ceil(p[side] / 8)
      assert.ok(
        needBytes <= BYTES_PER_SLOT,
        `${model}.${side}=${p[side]} 点需要 ${needBytes} 字节，超过每槽 ${BYTES_PER_SLOT} 字节`,
      )
    }
  }
})
