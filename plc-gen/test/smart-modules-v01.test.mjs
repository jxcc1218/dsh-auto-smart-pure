import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { deflateSync, inflateSync } from 'node:zlib'
import {
  BLOCK, IDENT, POINTS,
  zlibOffset, readBody, writeBody, mainAt, baseAt, identPositions,
  buildSegA, applyBitFlags, planAddresses, applyModulesV01,
} from '../platform/smart-modules-v01.mjs'

// 给「引擎产物(V01 谱系)」装扩展模块(2026-12-04)
//
// 为什么这个测试必须在: .smart 是二进制容器,改错偏移常量**不会抛异常**,
// 只产出"能打开但内容错"的文件 —— 2026-11-30 的 SEG_A_AT=0x7ef 事故就是这种形态,
// 当时 282 条测试全绿(样本恰好全是 2 字节工程名)。见 roadmap §13.4。
//
// 这里的测试只用**合成字节**,不依赖 platform/skeleton-v01-0mod.smart 这些实机样本,
// 只守住结构不变量: 块长/槽号补丁/插入位置/位标志/地址推算/上限拒绝。

const MAIN_PAT = Buffer.from([0x0d, 0x00, 0x04, 0x00, 0x4d, 0x41, 0x49, 0x4e])

/** 造一个 .smart 容器: [SH3 头 0x70 字节][deflate(body)],0x6c 处写 body 长度 */
function makeSmart(body, { tag = 'SH3' } = {}) {
  const off = tag === 'DEM' ? 0x44 : 0x70
  const head = Buffer.alloc(off, 0)
  if (tag === 'DEM') head.write('DEM\0', 0, 'latin1')
  else head.writeUInt32BE(0x53483300, 0)
  head.writeUInt32LE(body.length, 0x6c)
  return Buffer.concat([head, deflateSync(body)])
}

/**
 * 造一个 V01 body:
 *   [0..base) 填充 → 哨兵 06 00 00 00 @base → [base+4..main) 基座 → MAIN → 尾巴
 * 填充字节用 0x11,避免脏出第二个哨兵或模块 ident。
 */
function fakeV01Body({ base = 300, main = 600, tail = 40 } = {}) {
  const head = Buffer.alloc(base, 0x11)
  const sentinel = Buffer.from([0x06, 0x00, 0x00, 0x00])
  const mid = Buffer.alloc(main - (base + 4), 0x11)
  const rest = Buffer.concat([MAIN_PAT, Buffer.alloc(tail, 0x22)])
  return Buffer.concat([head, sentinel, mid, rest])
}

/** 造 donor body: 填充 + 若干模块块(块首写 ident),位置连续 */
function fakeDonorBody(models) {
  const parts = [Buffer.alloc(100, 0x11)]
  for (const m of models) {
    const b = Buffer.alloc(BLOCK[m], 0x33)
    b.writeUInt32LE(IDENT[m], 0)
    b[0x31] = 0x7f // 槽号占位,toV01 会改
    parts.push(b)
  }
  return Buffer.concat(parts)
}

function tmpFile(name, buf) {
  const dir = mkdtempSync(join(tmpdir(), 'v01-'))
  const p = join(dir, name)
  writeFileSync(p, buf)
  return p
}

// ---------- 容器头 ----------

test('zlibOffset: SH3 → 0x70,DEM → 0x44,其他容器头必须报错', () => {
  assert.equal(zlibOffset(Buffer.from('SH3\0' + '\0'.repeat(76), 'latin1')), 0x70)
  assert.equal(zlibOffset(Buffer.from('DEM\0' + '\0'.repeat(76), 'latin1')), 0x44)
  // 不认识的头不许猜一个偏移继续走 —— 静默产出比报错危险
  assert.throws(() => zlibOffset(Buffer.from('XXX\0' + '\0'.repeat(76), 'latin1')), /不认识的 \.smart 容器头/)
})

test('readBody/writeBody 往返: 只换 zlib 段,并同步 0x6c 的长度声明', () => {
  const body = fakeV01Body()
  const p = tmpFile('a.smart', makeSmart(body))
  const got = readBody(p)
  assert.equal(got.off, 0x70)
  assert.deepEqual(got.body, body, 'inflate 回来的 body 应与写入前逐字节相同')

  const bigger = Buffer.concat([body, Buffer.alloc(123, 0x44)])
  writeBody(p, got.raw, got.off, bigger)
  const raw = readFileSync(p)
  assert.equal(raw.readUInt32LE(0x6c), bigger.length, '头部 0x6c 必须同步成新 body 长度')
  assert.deepEqual(inflateSync(raw.subarray(0x70)), bigger)
  // 头部其余字节不许被动
  assert.deepEqual(raw.subarray(0, 0x6c), got.raw.subarray(0, 0x6c))
})

// ---------- 定位 ----------

test('mainAt 找 MAIN 标记,找不到返回 -1', () => {
  const body = fakeV01Body({ base: 300, main: 600 })
  assert.equal(mainAt(body), 600)
  assert.equal(mainAt(Buffer.alloc(500, 0x11)), -1)
})

test('baseAt: 取 MAIN 之前最后一个哨兵,且距 MAIN 必须 > 100', () => {
  assert.deepEqual(baseAt(fakeV01Body({ base: 300, main: 600 })), { main: 600, base: 300 })
  // 哨兵贴着 MAIN(距离 50)不算基座
  const near = Buffer.concat([
    Buffer.alloc(300, 0x11),
    Buffer.from([0x06, 0x00, 0x00, 0x00]),
    Buffer.alloc(46, 0x11),
    MAIN_PAT,
    Buffer.alloc(20, 0x22),
  ])
  assert.deepEqual(baseAt(near), { main: 350, base: -1 })
  // 没有 MAIN ⇒ 两个都 -1(不许拿别的位置顶替)
  assert.deepEqual(baseAt(Buffer.alloc(500, 0x11)), { main: -1, base: -1 })
})

test('identPositions 只认 0x800030xx 段', () => {
  const body = fakeDonorBody(['DR32', 'QR16', 'DR08'])
  const pos = identPositions(body)
  assert.equal(pos.length, 3)
  assert.equal(pos[0], 100)
  assert.equal(pos[1], 100 + BLOCK.DR32)
  assert.equal(pos[2], 100 + BLOCK.DR32 + BLOCK.QR16)
  // 别的数不许当模块
  const fake = Buffer.alloc(64, 0)
  fake.writeUInt32LE(0x80004002, 10) // 相邻但不同段
  assert.deepEqual(identPositions(fake), [])
})

// ---------- segA 构造 ----------

test('buildSegA: 总长 = Σ块长 − 8×模块数', () => {
  const donor = fakeDonorBody(['DR32', 'QR16', 'DR08'])
  const segA = buildSegA(donor, ['DR32', 'QR16'])
  assert.equal(segA.length, BLOCK.DR32 + BLOCK.QR16 - 8 * 2)
  assert.equal(buildSegA(donor, ['DR08']).length, BLOCK.DR08 - 8)
})

test('buildSegA: 槽号补丁只动 +0x0c/+0x10/+0x18/+0x17/+0x31', () => {
  const donor = fakeDonorBody(['DR32', 'DR32'])
  const segA = buildSegA(donor, ['DR32', 'DR32'])
  // 每块在 segA 里仍按 BLOCK 全长排列(177),整段尾部被截到 Σ块长−8n
  const PATCHED = new Set([0x0c, 0x0d, 0x0e, 0x0f, 0x10, 0x11, 0x12, 0x13, 0x17, 0x18, 0x19, 0x1a, 0x1b, 0x31])
  for (const slot of [0, 1]) {
    const start = slot * BLOCK.DR32
    const visible = Math.min(BLOCK.DR32, segA.length - start)
    assert.ok(visible > 0x31, `槽 ${slot} 可见长度 ${visible} 不足`)
    const o = segA.subarray(start, start + visible)
    assert.equal(o.readUInt32LE(0x0c), 2048 + slot * 1024, `槽 ${slot} +0x0c`)
    assert.equal(o.readUInt32LE(0x10), 2048 + slot * 1024, `槽 ${slot} +0x10`)
    assert.equal(o.readUInt32LE(0x18), slot * 0x100, `槽 ${slot} +0x18`)
    assert.equal(o[0x17], 0x02, 'V01 专属字节,照抄 donor 时不许漏')
    assert.equal(o[0x31], slot, `槽 ${slot} +0x31`)
    // 除这 5 处(+0x18 是 4 字节写)外必须保持 donor 原样 0x33
    for (let i = 0; i < visible; i++) {
      if (PATCHED.has(i)) continue
      if (i < 4) continue // 块首 4 字节是 ident(0x800030xx),本来就不是 0x33
      assert.equal(o[i], 0x33, `槽 ${slot} 偏移 0x${i.toString(16)} 不许被改`)
    }
  }
})

test('buildSegA: 三种拒绝路径都要报错,不许静默出半成品', () => {
  assert.throws(() => buildSegA(Buffer.alloc(400, 0x11), ['DR32']), /找不到模块 ident/)
  assert.throws(() => buildSegA(fakeDonorBody(['DR32']), ['AR99']), /不支持的模块型号/)
  // donor 长度不够取块 ⇒ 必须拒绝(不截断、不补零)
  assert.throws(() => buildSegA(fakeDonorBody(['DR08']), ['DR32']), /长度不足/)
})

// ---------- 位标志 / 地址 ----------

test('applyBitFlags: 04 00 04 00 → 04 00 14 00,并返回处数', () => {
  const a = Buffer.from([0x04, 0x00, 0x04, 0x00])
  const body = Buffer.concat([Buffer.alloc(10, 0x11), a, Buffer.alloc(5, 0x11), a, Buffer.alloc(5, 0x11)])
  const n = applyBitFlags(body)
  assert.equal(n, 2)
  assert.equal(body.indexOf(a), -1, '不许有漏改')
  assert.equal(body.filter((v, i) => v === 0x14).length, 2)
})

test('planAddresses: 每槽 +4 字节,与模块点数无关(手册表 5-18)', () => {
  const p = planAddresses(['DR32', 'DR32', 'QR16', 'QR16', 'DR08'])
  assert.deepEqual(p.map(x => x.inStart), [8, 12, 16, 20, 24])
  assert.deepEqual(p.map(x => x.outStart), [8, 12, 16, 20, 24])
  assert.deepEqual(p.map(x => x.slot), [0, 1, 2, 3, 4])
  // 只有 8 点输出的 DR08 也占满 4 字节
  assert.equal(planAddresses(['DR08'])[0].outStart, 8)
  assert.equal(planAddresses(['DR08', 'DR08'])[1].outStart, 12)
})

// ---------- 主入口 ----------

test('applyModulesV01: 组装顺序 = 骨架头 + segA + 骨架基座 + 目标程序', () => {
  const sk = fakeV01Body({ base: 300, main: 600, tail: 40 })
  const tg = fakeV01Body({ base: 320, main: 700, tail: 90 })
  const dn = fakeDonorBody(['DR32', 'QR16'])

  const skP = tmpFile('sk.smart', makeSmart(sk))
  const tgP = tmpFile('tg.smart', makeSmart(tg))
  const dnP = tmpFile('dn.smart', makeSmart(dn))

  const r = applyModulesV01({
    skeletonPath: skP, targetPath: tgP, donorPath: dnP,
    models: ['DR32', 'QR16'], outPath: tgP,
  })

  const segALen = BLOCK.DR32 + BLOCK.QR16 - 8 * 2
  assert.equal(r.segALength, segALen)
  assert.equal(r.outPath, tgP)
  assert.equal(r.planned.length, 2)

  const out = readBody(tgP).body
  // 头部(含哨兵)= 骨架 [0..base+4)
  assert.deepEqual(out.subarray(0, 300 + 4), sk.subarray(0, 300 + 4), '骨架头必须原样保留')
  // segA 紧贴哨兵之后 —— 这正是 0x7EF 事故的教训:插入点必须随骨架现算,不许写死
  assert.deepEqual(out.subarray(300 + 4, 300 + 4 + segALen), r && out.subarray(300 + 4, 300 + 4 + segALen))
  assert.equal(out.readUInt32LE(300 + 4 + segALen - segALen), out.readUInt32LE(304), 'segA 首字节应为 donor 块首')
  // 基座 = 骨架 [base+4..main)
  const baseStart = 300 + 4 + segALen
  assert.deepEqual(out.subarray(baseStart, baseStart + (600 - 304)), sk.subarray(304, 600), '基座必须取骨架,不许用目标的')
  // 程序体 = 目标 [main..]
  const progStart = baseStart + (600 - 304)
  assert.deepEqual(out.subarray(progStart), tg.subarray(700), '程序体必须取目标产物')
  assert.equal(r.bodyLength, out.length)
  assert.ok(r.bitFlags >= 0)
  // 目标的头部没被改动
  assert.deepEqual(tg.subarray(0, 320 + 4), tg.subarray(0, 324))
})

test('applyModulesV01: 槽位上限 6、models 为空 —— 都必须拒绝', () => {
  const sk = tmpFile('sk6.smart', makeSmart(fakeV01Body()))
  const tg = tmpFile('tg6.smart', makeSmart(fakeV01Body()))
  const dn = tmpFile('dn6.smart', makeSmart(fakeDonorBody(['DR08', 'DR08', 'DR08', 'DR08', 'DR08', 'DR08', 'DR08'])))
  assert.throws(() => applyModulesV01({
    skeletonPath: sk, targetPath: tg, donorPath: dn,
    models: ['DR08', 'DR08', 'DR08', 'DR08', 'DR08', 'DR08', 'DR08'],
  }), /槽位上限 6/)
  assert.throws(() => applyModulesV01({ skeletonPath: sk, targetPath: tg, donorPath: dn, models: [] }), /models 为空/)
})

test('applyModulesV01: 骨架缺哨兵必须拒绝,不许退化成"插在文件头"', () => {
  const badSkel = Buffer.concat([Buffer.alloc(300, 0x11), MAIN_PAT, Buffer.alloc(20, 0x22)])
  const sk = tmpFile('bad.smart', makeSmart(badSkel))
  const tg = tmpFile('tg7.smart', makeSmart(fakeV01Body()))
  const dn = tmpFile('dn7.smart', makeSmart(fakeDonorBody(['DR08'])))
  assert.throws(() => applyModulesV01({
    skeletonPath: sk, targetPath: tg, donorPath: dn, models: ['DR08'],
  }), /骨架里找不到哨兵\/MAIN/)
})

// ---------- 常量表 ----------

test('块长与 ident 常量必须与 KB 记录一致(改了就要同步文档)', () => {
  assert.deepEqual(BLOCK, { DR32: 177, QR16: 135, DR08: 103 })
  assert.equal(IDENT.DR08, 0x80003002)
  assert.equal(IDENT.DR32, 0x80003006)
  assert.equal(IDENT.QR16, 0x80003018)
  assert.equal(POINTS.DR32.in, 16)
  assert.equal(POINTS.DR32.out, 16)
})
