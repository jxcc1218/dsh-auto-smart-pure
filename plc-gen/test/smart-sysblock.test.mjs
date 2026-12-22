import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { inflateSync, deflateSync } from 'node:zlib'
import { locateSystemBlock, describeSystemBlock, transplantSystemBlock } from '../platform/smart-sysblock.mjs'

// 系统块移植(2026-10-21)
//
// ★ 实测结论(守在这里):
//   系统块 = [载荷长度 u16][定长槽 16B: "CPU XXX"+空格][载荷 N 字节]
//   载荷里含固件版本 + 输入输出点数 + 保持范围 + 通信口。
//   两套 SR60 工程的载荷长度**都是 212**,可原地覆盖;
//   长度不一致必须**拒绝**(否则容器结构被破坏)。

const tmp = mkdtempSync(join(tmpdir(), 'sdbtrans-'))

/** 造一个带系统块的假 .smart(DEM 容器) */
function makeSmart({ cpu = 'CPU SR60', fw = 'V01.00.00_00.00.00.00', payloadLen = 212, marker = 0 } = {}) {
  const head = Buffer.alloc(0x44, 0)
  head.write('DEM\0', 0, 'latin1')
  head.write('R01.00.00.00', 4, 'latin1')
  const body = Buffer.alloc(2048, 0)
  body.write('PREFIXDATA', 0x10, 'latin1')

  const slotAt = 0x200
  // 载荷长度字段(定长槽前 2 字节)
  body.writeUInt16LE(payloadLen, slotAt - 2)
  // 定长槽:CPU 名 + 空格填充到 16
  body.write(cpu.padEnd(16, ' '), slotAt, 'latin1')
  // 载荷:版本串 + 区分标记
  const payload = Buffer.alloc(payloadLen, 0)
  payload.write(fw, 0, 'latin1')
  payload[40] = marker
  payload.copy(body, slotAt + 16)

  return Buffer.concat([head, deflateSync(body)])
}

test('系统块: 能定位并读出 CPU 与固件版本', () => {
  const f = join(tmp, 'a.smart')
  writeFileSync(f, makeSmart({ cpu: 'CPU SR60', fw: 'V02.05.01_00.00.01.00' }))
  const d = describeSystemBlock(f)
  assert.equal(d.cpu, 'CPU SR60')
  assert.equal(d.firmware, 'V02.05.01_00.00.01.00')
  assert.equal(d.payloadLen, 212)
  assert.equal(d.total, 228)
})

test('系统块: 同长度可移植,载荷内容真的换了', () => {
  const target = join(tmp, 'b_t.smart')
  const donor = join(tmp, 'b_d.smart')
  writeFileSync(target, makeSmart({ cpu: 'CPU SR60', fw: 'V01.00.00_00.00.00.00', marker: 0x11 }))
  writeFileSync(donor, makeSmart({ cpu: 'CPU SR60', fw: 'V02.05.01_00.00.01.00', marker: 0x22 }))

  const r = transplantSystemBlock(target, donor)
  assert.equal(r.ok, true)
  assert.equal(r.to.cpu, 'CPU SR60')

  const after = describeSystemBlock(target)
  assert.equal(after.firmware, 'V02.05.01_00.00.01.00', '固件版本应来自 donor')

  // 载荷内标记字节也应来自 donor
  const buf = readFileSync(target)
  const inf = inflateSync(buf.subarray(0x44))
  const loc = locateSystemBlock(inf)
  assert.equal(inf[loc.slot + 16 + 40], 0x22, '载荷应为 donor 的字节')
})

test('系统块: 载荷长度不一致必须拒绝(不破坏容器)', () => {
  const target = join(tmp, 'c_t.smart')
  const donor = join(tmp, 'c_d.smart')
  writeFileSync(target, makeSmart({ payloadLen: 212 }))
  writeFileSync(donor, makeSmart({ payloadLen: 300 }))
  assert.throws(() => transplantSystemBlock(target, donor), /载荷长度不一致/,
    '长度不等必须抛错,不能写坏文件')
})

test('系统块: 找不到 CPU 定长槽必须拒绝', () => {
  const head = Buffer.alloc(0x44, 0)
  head.write('DEM\0', 0, 'latin1')
  const body = Buffer.alloc(1024, 0)
  body.write('NOCPUSTRINGHERE', 0x100, 'latin1')
  const f = join(tmp, 'd.smart')
  writeFileSync(f, Buffer.concat([head, deflateSync(body)]))
  assert.throws(() => describeSystemBlock(f), /找不到 CPU 定长槽/)
})

test('系统块: 移植不改动系统块以外的数据', () => {
  const target = join(tmp, 'e_t.smart')
  const donor = join(tmp, 'e_d.smart')
  writeFileSync(target, makeSmart({ fw: 'V01.00.00_00.00.00.00', marker: 0x11 }))
  writeFileSync(donor, makeSmart({ fw: 'V02.05.01_00.00.01.00', marker: 0x22 }))

  const beforeInf = inflateSync(readFileSync(target).subarray(0x44))
  transplantSystemBlock(target, donor)
  const afterInf = inflateSync(readFileSync(target).subarray(0x44))

  // 系统块之外必须逐字节一致
  const loc = locateSystemBlock(beforeInf)
  for (const [from, to] of [[0, loc.slot - 2], [loc.slot + loc.total, beforeInf.length]]) {
    for (let i = from; i < to; i++) {
      assert.equal(afterInf[i], beforeInf[i], `偏移 0x${i.toString(16)} 不应被改动`)
    }
  }
})

test.after(() => { rmSync(tmp, { recursive: true, force: true }) })
