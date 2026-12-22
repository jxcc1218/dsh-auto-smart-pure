import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { deflateSync, inflateSync } from 'node:zlib'
import {
  WRITABLE_FIELDS, READONLY_FIELDS, readCommStartup, writeCommStartup, parseFieldValue,
  BAUD_RATES, MEDIA_TYPES, CPU_MODES,
} from '../platform/smart-comm-startup.mjs'
import { RECORD_SIZE, SLOT_COUNT } from '../platform/smart-retentive.mjs'

// 通信口 + 站地址 + 启动模式
//
// ★ 实测结论（守在这里）:
//   ① 字段位置**不是绝对偏移**，必须用 `tableBase + delta`（addr 另有 0x0a 绝对副本）。
//      一开始用绝对偏移（addr=0x5BA…），对 template 派生文件全对，
//      但读主人给的 `示例系统块.smart` 就错了（addr 两副本读出 2 和 0）。
//      原因：工程名/打印机等变长字段会推移整段结构，tableBase 在 6 份文件里从 0x5a8 变到 0x5d0。
//   ② delta（相对 rec0 表头）: baud=-5, port=-1, media=+3, addr=-9, cpumode=+0xa5。
//   ③ 2026-12-07 主人给的四份真机样本**推翻了 `addr`/`cpumode` 只读的旧结论**:
//      · `启动模式从stop改run.smart` vs 等长工程名基线 ⇒ 归一化后只差 tableBase+0xa5  00→01
//      · `rs485通讯地址从2改3.smart` vs 同一基线 ⇒ 只差 0x0a 与 tableBase-9，两副本同改
//      · 两份样本工程名同为 19 字节，彼此 A/B 差分恰好上述 3 处 ⇒ 互相佐证
//   ④ 旧"cpumode 只读"的错因：受控实验的 tableBase 取自引擎 Open+Save 后的结构(0x5c3)，
//      却拿原始 template(0x5a8) 按同一 delta 写 ⇒ 落点根本不是同一处。**不是 delta 错**。

const tmp = mkdtempSync(join(tmpdir(), 'comm-'))

/** 造一个最小 .smart：DEM 头 + 项目头 + 保持范围表 + 通信口/启动字段 */
function makeSmart({ tableAt = 0x200, baud = 1, port = 0, media = 0, cpumode = 0, addr = 2 } = {}) {
  const size = tableAt + (1 + SLOT_COUNT) * RECORD_SIZE + 0x200
  const body = Buffer.alloc(size, 0)
  // 保持范围表头
  body.writeUInt32BE(1, tableAt + 4)      // +4..+7 == 00 00 00 01
  body.writeUInt32LE(0, tableAt + 8)
  body.writeUInt32LE(2, tableAt + 12)
  body.writeUInt32LE(16, tableAt + 16)
  for (let i = 0; i < SLOT_COUNT; i++) {
    const at = tableAt + (1 + i) * RECORD_SIZE
    body.writeUInt32LE(0, at + 8)
    body.writeUInt32LE(2, at + 12)
    body.writeUInt32LE(16, at + 16)
  }
  // 通信口/启动字段（相对表头；addr 还多一处绝对偏移副本）
  for (const [name, parts] of Object.entries(WRITABLE_FIELDS)) {
    const v = { baud, port, media, cpumode, addr }[name]
    for (const part of parts) body[part.abs !== undefined ? part.abs : tableAt + part.delta] = v
  }
  const head = Buffer.alloc(0x44)
  head.write('DEM\0', 0, 'latin1')
  head.write('R01.00.00.00', 4, 'latin1')
  head.writeUInt32LE(body.length, 0x40)
  return Buffer.concat([head, deflateSync(body, { level: 9 })])
}

test('comm-startup: 用相对定位读出 4 个字段', () => {
  const p = join(tmp, 'a.smart')
  writeFileSync(p, makeSmart({ tableAt: 0x200, baud: 5, port: 1, media: 1 }))
  const r = readCommStartup(p)
  assert.equal(r.container, 'DEM')
  assert.equal(r.tableBase, 0x200)
  assert.equal(r.baud[0].value, 5)
  assert.equal(r.port[0].value, 1)
  assert.equal(r.media[0].value, 1)
  assert.equal(r.baud[0].at, 0x200 - 5)
})

test('comm-startup: ★ 表基址变了，字段跟着走(证明不是写死绝对偏移)', () => {
  const p1 = join(tmp, 'b1.smart')
  const p2 = join(tmp, 'b2.smart')
  writeFileSync(p1, makeSmart({ tableAt: 0x200, baud: 7 }))
  writeFileSync(p2, makeSmart({ tableAt: 0x300, baud: 7 }))   // 表整体右移 0x100
  assert.equal(readCommStartup(p1).tableBase, 0x200)
  assert.equal(readCommStartup(p2).tableBase, 0x300)
  // 两边的 baud 都读得到 7，且落点相差正好 0x100
  assert.equal(readCommStartup(p1).baud[0].value, 7)
  assert.equal(readCommStartup(p2).baud[0].value, 7)
  assert.equal(readCommStartup(p2).baud[0].at - readCommStartup(p1).baud[0].at, 0x100)
})

test('comm-startup: 写入后读回一致，且原文件不动', () => {
  const src = join(tmp, 'c.smart')
  const out = join(tmp, 'c_out.smart')
  writeFileSync(src, makeSmart({ baud: 1 }))
  const w = writeCommStartup(src, { baud: 6, media: 1 }, out)
  assert.equal(w.after.baud[0].value, 6)
  assert.equal(w.after.media[0].value, 1)
  assert.equal(existsSync(out), true)
  assert.equal(readCommStartup(src).baud[0].value, 1)      // 原件不变
})

test('comm-startup: SH3 容器也能读写(DLL 做不到)', () => {
  const p = join(tmp, 'd.smart')
  const bodySize = 0x200 + (1 + SLOT_COUNT) * RECORD_SIZE + 0x200
  const body = Buffer.alloc(bodySize, 0)
  const tA = 0x200
  body.writeUInt32BE(1, tA + 4); body.writeUInt32LE(0, tA + 8)
  body.writeUInt32LE(2, tA + 12); body.writeUInt32LE(16, tA + 16)
  for (let i = 0; i < SLOT_COUNT; i++) {
    const at = tA + (1 + i) * RECORD_SIZE
    body.writeUInt32LE(2, at + 12); body.writeUInt32LE(16, at + 16)
  }
  body[tA - 5] = 4
  const head = Buffer.alloc(0x70)
  head.write('SH3\0', 0, 'latin1')
  head.write('R02.04.00.00', 4, 'latin1')
  head.writeUInt32LE(body.length, 0x6C)
  writeFileSync(p, Buffer.concat([head, deflateSync(body)]))
  const r = readCommStartup(p)
  assert.equal(r.container, 'SH3')
  assert.equal(r.baud[0].value, 4)
  const w = writeCommStartup(p, { baud: 8 }, join(tmp, 'd_out.smart'))
  assert.equal(w.after.baud[0].value, 8)
})

test('comm-startup: ★ addr 可写，且两处副本必须同改', () => {
  // 实测依据(2026-12-07)：主人 `rs485通讯地址从2改3.smart` vs 等长工程名基线，
  // 归一化后差分只剩 2 处 —— body 0x0a 与 tableBase-9，两者同时由 2 变 3。
  const src = join(tmp, 'e.smart')
  const out = join(tmp, 'e_out.smart')
  writeFileSync(src, makeSmart({ addr: 2 }))
  assert.equal(readCommStartup(src).addr.value, 2)
  assert.equal(readCommStartup(src).addr.consistent, true)

  const w = writeCommStartup(src, { addr: 5 }, out)
  assert.equal(w.after.addr.value, 5)
  assert.equal(w.after.addr.relValue, 5)
  assert.equal(w.after.addr.absValue, 5)
  assert.equal(w.after.addr.consistent, true)      // 两副本同步，不能只改一处
  assert.equal(readCommStartup(src).addr.value, 2) // 原件不变
})

test('comm-startup: ★ addr 两副本不一致的文件仍可写(写后强制一致)', () => {
  // 200 份样本普查里 7 份不一致(全是非真机派生物) ⇒ 写入路径必须能把它们掰回来
  const p = join(tmp, 'e2.smart')
  const buf = makeSmart({ addr: 2 })
  const zoff = 0x44
  const body = Buffer.from(inflateSync(buf.subarray(zoff)))
  body[0x200 - 9] = 0
  writeFileSync(p, Buffer.concat([Buffer.from(buf.subarray(0, zoff)), deflateSync(body, { level: 9 })]))
  assert.equal(readCommStartup(p).addr.consistent, false)

  const out = join(tmp, 'e2_out.smart')
  const w = writeCommStartup(p, { addr: 3 }, out)
  assert.equal(w.after.addr.value, 3)
  assert.equal(w.after.addr.consistent, true)
})

test('comm-startup: ★ cpumode 可写(2026-12-07 真机 A/B 推翻旧结论)', () => {
  // 旧结论"cpumode 只读"的错因是拿引擎 Open+Save 后的 tableBase 去套原始 template 的字节，
  // 不是 delta 错。实测：`启动模式从stop改run.smart` vs 基线，归一化后只差 tableBase+0xa5。
  const src = join(tmp, 'ro.smart')
  const out = join(tmp, 'ro_out.smart')
  writeFileSync(src, makeSmart({ cpumode: 0 }))
  assert.equal(readCommStartup(src).cpumode[0].name, 'STOP')

  const w = writeCommStartup(src, { cpumode: 1 }, out)
  assert.equal(w.after.cpumode[0].value, 1)
  assert.equal(w.after.cpumode[0].name, 'RUN')
  assert.equal(readCommStartup(src).cpumode[0].value, 0)   // 原件不变
})

test('comm-startup: cpumode 越界必须拒绝(RUN-retentive=2 是上限)', () => {
  const p = join(tmp, 'ro2.smart')
  writeFileSync(p, makeSmart({}))
  assert.throws(() => writeCommStartup(p, { cpumode: 3 }), /cpumode 只接受 0–2/)
  // 2 是合法值，不能误杀
  const out = join(tmp, 'ro2_out.smart')
  assert.equal(writeCommStartup(p, { cpumode: 2 }, out).after.cpumode[0].name, 'RUN-retentive')
})

test('comm-startup: addr 与 cpumode 可一次写(三处落点互不干扰)', () => {
  const src = join(tmp, 'mix.smart')
  const out = join(tmp, 'mix_out.smart')
  writeFileSync(src, makeSmart({ addr: 2, cpumode: 0 }))
  const w = writeCommStartup(src, { addr: 3, cpumode: 1 }, out)
  assert.equal(w.after.addr.absValue, 3)
  assert.equal(w.after.addr.relValue, 3)
  assert.equal(w.after.cpumode[0].value, 1)
  assert.equal(w.after.baud[0].value, 1)     // 未指定的字段不能被动到
})

test('comm-startup: 未知字段与越界值必须拒绝', () => {
  const p = join(tmp, 'f.smart')
  writeFileSync(p, makeSmart({}))
  assert.throws(() => writeCommStartup(p, { nonsense: 1 }), /不支持的字段/)
  assert.throws(() => writeCommStartup(p, { baud: 999 }), /必须是 0–255/)
  assert.throws(() => writeCommStartup(p, { port: -1 }), /必须是 0–255/)
})

test('comm-startup: 写后保持范围表必须完好', () => {
  const src = join(tmp, 'g.smart')
  const out = join(tmp, 'g_out.smart')
  writeFileSync(src, makeSmart({ tableAt: 0x200 }))
  const beforeBase = readCommStartup(src).tableBase
  writeCommStartup(src, { baud: 3, port: 2, media: 1 }, out)
  assert.equal(readCommStartup(out).tableBase, beforeBase)   // 表没被挤走
})

test('comm-startup: READONLY_FIELDS 已清空(不再有"只读"字段)', () => {
  assert.deepEqual(Object.keys(READONLY_FIELDS), [])
  assert.deepEqual(Object.keys(WRITABLE_FIELDS).sort(),
    ['addr', 'baud', 'cpumode', 'media', 'port'])
})

test('comm-startup: parseFieldValue 支持枚举名', () => {
  // ★ 实测依据：主人截图显示该工程波特率 = 9.6 Kbps，容器里字节 = 1
  //   ⇒ BAUD_RATES[1] 必须是 '9.6k'，索引 0 是"未设置"
  assert.equal(parseFieldValue('baud', '9.6k'), 1)
  assert.equal(parseFieldValue('baud', '19.2k'), 2)
  assert.equal(parseFieldValue('baud', '187.5k'), 3)
  assert.equal(parseFieldValue('baud', '500k'), 4)
  assert.equal(parseFieldValue('media', 'rs232'), 1)
  assert.equal(parseFieldValue('cpumode', 'run'), 1)
  assert.equal(parseFieldValue('cpumode', 'run-retentive'), 2)
  assert.equal(parseFieldValue('cpumode', '1'), 1)
  assert.equal(parseFieldValue('addr', '5'), 5)
  assert.throws(() => parseFieldValue('baud', '999'), /超出 u8/)
  assert.throws(() => parseFieldValue('media', '乱写'), /无法解析/)
})
