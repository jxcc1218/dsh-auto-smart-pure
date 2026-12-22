// test/smart-io-symbol-table.test.mjs
// ============================================================================
// platform/smart-io-symbol-table.mjs 的单元测试(R8:改二进制改写代码必须同时动测试)。
// 只测**纯逻辑与字节布局**,不测 createIoTable(它要调外部 iotable.exe + D:\smart200)。
// ============================================================================
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { deflateSync, inflateSync } from 'node:zlib'
import {
  buildIoSymbolMap, isIqAddress, filterIqRows, formatIoNameMap,
  ioRowsFor, makeIoRowTail, locateIoTable, parseIoRows, rewriteIoRows,
  loadSmart, patchIoRows, DEFAULT_DI,
} from '../platform/smart-io-symbol-table.mjs'
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

// ---- 构造工具 ------------------------------------------------------------

const IO_NAME = Buffer.from([0x49, 0x2f, 0x4f, 0x20, 0xb7, 0xfb, 0xba, 0xc5]) // 'I/O 符号'(GBK)

/**
 * 造一条 21 字节尾(API 写出的形态,签名照 q1a.smart 实测:[1]=03 [13]=02,行号在 [19..20])。
 * ⚠️ [17] 不是常量:有名字的行 2c、空名行 2a(见 G59,写死 2c 会让空名行全判不符)。
 */
function mkApiTail(hasName = true, rowNo = 1) {
  const b = Buffer.alloc(21)
  b[1] = 0x03
  b[13] = 0x02
  b[17] = hasName ? 0x2c : 0x2a
  b.writeUInt16LE(rowNo & 0xffff, 19)
  return b
}

/** 造一张表:表头(30+nameLen) + 行数 dword + 若干行,每行 hdr(4)+名字+行尾 */
// ⚠️ 行尾必须带**真实签名**,否则 parseIoRows 的严格匹配认不出来(它不靠长度猜)
function mkTable(nameBuf, rowNames, tailLen) {
  const head = Buffer.alloc(4)
  head[0] = 0x02; head[1] = 0x00
  head.writeUInt16LE(nameBuf.length, 2)
  const body = Buffer.alloc(18 + 4)
  body.writeUInt32LE(0xffffffff, 18)
  const cnt = Buffer.alloc(4)
  cnt.writeUInt32LE(rowNames.length, 0)
  const parts = [head, nameBuf, body, cnt]
  for (let i = 0; i < rowNames.length; i++) {
    const nm = rowNames[i]
    const nb = Buffer.from(nm, 'latin1')
    const h = Buffer.alloc(4)
    h[0] = 0x02; h[1] = 0x00; h.writeUInt16LE(nb.length, 2)
    const tail = tailLen === 32 ? makeIoRowTail(1, i, i + 1) : mkApiTail(nb.length > 0, i + 1)
    parts.push(h, nb, tail)
  }
  return Buffer.concat(parts)
}

/** 造一份能过 loadSmart 的假容器:头 112 字节(含 LE32 = body 长度)+ deflate(body) */
function mkContainer(body, off = 0x70) {
  const head = Buffer.alloc(off)
  head.write('SH3\u0000', 0, 'latin1')
  head.writeUInt32LE(body.length, 0x6c)
  return Buffer.concat([head, deflateSync(body, { level: 9 })])
}

// ---- 纯函数 --------------------------------------------------------------

test('isIqAddress 只认 I/Q 位地址', () => {
  for (const a of ['I0.0', 'Q12.7', ' I3.4 ']) assert.equal(isIqAddress(a), true, a)
  for (const a of ['V100.0', 'M0.1', 'IW0', 'Q8']) assert.equal(isIqAddress(a), false, a)
  assert.equal(isIqAddress('I0.8'), false, '位号只能是 0-7')
  assert.equal(isIqAddress(''), false)
  assert.equal(isIqAddress(null), false)
})

test('buildIoSymbolMap 把 I0.0/Q12.7 折成 bitIndex,并给出各区最大值', () => {
  const tables = [{
    name: 't',
    rows: [['a', 'I0.0', ''], ['b', 'I4.4', ''], ['c', 'Q0.0', ''], ['d', 'Q12.7', ''], ['e', 'V100.0', '']],
  }]
  const m = buildIoSymbolMap(tables)
  assert.equal(m.entries.length, 4)
  assert.equal(m.maxI, 4 * 8 + 4)
  assert.equal(m.maxQ, 12 * 8 + 7)
  const q = m.entries.find((e) => e.area === 'Q' && e.bitIndex === 103)
  assert.equal(q.name, 'd')
})

test('buildIoSymbolMap 同一 bitIndex 只留第一个名字', () => {
  const m = buildIoSymbolMap([{ name: 't', rows: [['first', 'I1.1', ''], ['second', 'I1.1', '']] }])
  assert.equal(m.entries.length, 1)
  assert.equal(m.entries[0].name, 'first')
})

test('buildIoSymbolMap 没有 I/Q 时 maxI/maxQ = -1', () => {
  const m = buildIoSymbolMap([{ name: 't', rows: [['a', 'V1.0', '']] }])
  assert.equal(m.entries.length, 0)
  assert.equal(m.maxI, -1)
  assert.equal(m.maxQ, -1)
})

test('filterIqRows 剔掉 I/Q 但不动其它行、也不改原对象', () => {
  const src = [{ name: 't', rows: [['a', 'I0.0', ''], ['b', 'V1.0', ''], ['c', 'Q0.0', '']] }]
  const out = filterIqRows(src)
  assert.equal(out[0].rows.length, 1)
  assert.equal(out[0].rows[0][0], 'b')
  assert.equal(src[0].rows.length, 3, '原数组必须不变')
})

test('ioRowsFor:DI + maxQ + 1,无 Q 时退回 DI', () => {
  assert.equal(ioRowsFor(99, 36), 136)
  assert.equal(ioRowsFor(0, 36), 37)
  assert.equal(ioRowsFor(-1, 36), 36)
  assert.equal(ioRowsFor(NaN, 36), 36)
  assert.equal(DEFAULT_DI, 36)
})

test('formatIoNameMap 首行是注释,每行 区|bitIndex|名字', () => {
  const s = formatIoNameMap([{ area: 'I', bitIndex: 3, name: '甲' }, { area: 'Q', bitIndex: 8, name: '乙' }])
  const lines = s.trimEnd().split('\n')
  assert.equal(lines[0], '# area|bitIndex|name')
  assert.equal(lines[1], 'I|3|甲')
  assert.equal(lines[2], 'Q|8|乙')
})

// ---- 行尾字节布局(★ 两处字节序不同,写错一行整表失步) --------------------

test('makeIoRowTail:地址大端、行号小端、区码在 [5]', () => {
  const t = makeIoRowTail(2, 0x0102, 7)
  assert.equal(t.length, 32)
  assert.equal(t[0], 0x00)
  assert.equal(t[1], 0x01)
  assert.equal(t[2], 0x02)
  assert.equal(t[4], 0x01)
  assert.equal(t[5], 2, '区码')
  assert.deepEqual([...t.subarray(6, 10)], [0x00, 0x00, 0x01, 0x02], '地址必须大端')
  assert.equal(t[17], 0x02)
  assert.equal(t[20], 0x60)
  assert.equal(t.readUInt16LE(22), 0, '注释长度 = 0')
  assert.equal(t[24], 0x02)
  assert.deepEqual([...t.subarray(30, 32)], [0x07, 0x00], '行号必须小端')
})

test('makeIoRowTail:addr=0 与 大端/小端 反例(把字节序搞反会读出不同值)', () => {
  const t = makeIoRowTail(1, 0x12345678, 0x0102)
  assert.equal(t.readUInt32BE(6), 0x12345678)
  assert.notEqual(t.readUInt32LE(6), 0x12345678, '若相等说明写成了小端')
  assert.equal(t.readUInt16LE(30), 0x0102)
  assert.notEqual(t.readUInt16BE(30), 0x0102, '若相等说明写成了大端')
})

// ---- 定位与解析 ----------------------------------------------------------

test('locateIoTable 找到表头并读出 rows dword 与行区起点', () => {
  const pre = Buffer.alloc(50, 0xaa)
  const tbl = mkTable(IO_NAME, ['aa', 'bb'], 21)
  const body = Buffer.concat([pre, tbl, Buffer.alloc(30, 0xbb)])
  const t = locateIoTable(body)
  assert.ok(t)
  assert.equal(t.dword, 2)
  assert.equal(t.ti, 50)
  assert.equal(t.rowsStart, 50 + 4 + IO_NAME.length + 18 + 4 + 4)
})

test('locateIoTable 没有该表时返回 null', () => {
  assert.equal(locateIoTable(Buffer.alloc(200, 0)), null)
})

test('parseIoRows 自动识别 21 字节尾(API 写出的形态)', () => {
  const tbl = mkTable(IO_NAME, ['aa', 'bb', 'cc'], 21)
  const body = Buffer.concat([Buffer.alloc(10), tbl, Buffer.alloc(20)])
  const t = locateIoTable(body)
  const r = parseIoRows(body, t.rowsStart, t.dword)
  assert.equal(r.tail, 21)
  assert.equal(r.rows.length, 3)
  assert.equal(r.rows[0].name.toString('latin1'), 'aa')
  assert.equal(r.rows[2].name.toString('latin1'), 'cc')
})

test('parseIoRows 自动识别 32 字节尾(真机形态)且不改写', () => {
  const tbl = mkTable(IO_NAME, ['aa', 'bb'], 32)
  const body = Buffer.concat([Buffer.alloc(10), tbl, Buffer.alloc(20)])
  const t = locateIoTable(body)
  const r = parseIoRows(body, t.rowsStart, t.dword)
  assert.equal(r.tail, 32)
  assert.equal(r.rows.length, 2)
})

test('parseIoRows 认 21 字节尾里的空名行([17]=2a,中央供料实测形态)', () => {
  // 真实工程 136 行里 74 行是空名字;[17]=2a 而非 2c。旧实现写死 2c ⇒ 从 row19 起判不符，
  // 3f 段必然回退成「I/Q 混进系统符号表」。这里必须整表解析通过。
  const names = []
  for (let i = 0; i < 25; i++) names.push(i < 19 ? 'n' + i : '')
  const tbl = mkTable(IO_NAME, names, 21)
  const body = Buffer.concat([Buffer.alloc(10), tbl, Buffer.alloc(20)])
  const t = locateIoTable(body)
  const r = parseIoRows(body, t.rowsStart, t.dword)
  assert.equal(r.tail, 21)
  assert.equal(r.rows.length, 25)
  assert.equal(r.rows[18].len, 3, '第 19 行仍是有名字的')
  assert.equal(r.rows[19].len, 0, 'row19 起是空名行')
  assert.equal(r.rows[24].len, 0)
})

test('parseIoRows 同时含 2c 与 2a 两种行也只能认 21 字节尾', () => {
  const tbl = mkTable(IO_NAME, ['a', '', 'b', ''], 21)
  const body = Buffer.concat([Buffer.alloc(4), tbl, Buffer.alloc(8)])
  const t = locateIoTable(body)
  const r = parseIoRows(body, t.rowsStart, t.dword)
  assert.equal(r.tail, 21)
  assert.equal(r.rows.length, 4)
  assert.equal(r.end, t.rowsStart + 4 * 4 + 2 + 4 * 21)
})

test('parseIoRows 遇到行尾长度全都不匹配时抛错', () => {
  const body = Buffer.concat([Buffer.from([0x02, 0x00, 0x02, 0x00]), Buffer.from('aa', 'latin1'), Buffer.alloc(7, 0)])
  assert.throws(() => parseIoRows(body, 0, 1), /无法解析/)
})

// ---- 改写 ---------------------------------------------------------------

test('rewriteIoRows 把 22 字节尾改成 32 字节,并保留表头后的行数 dword', () => {
  const tbl = mkTable(IO_NAME, ['aa', 'bb'], 21)
  const pre = Buffer.alloc(16, 0x11)
  const post = Buffer.alloc(24, 0x22)
  const body = Buffer.concat([pre, tbl, post])
  const t0 = locateIoTable(body)
  const r = rewriteIoRows(body, 1)
  assert.equal(r.changed, true)
  assert.equal(r.tail, 21)
  // 每行 +11 字节(32 - 21)
  assert.equal(r.body.length, body.length + 22)
  // 表头与行数 dword 一个字节都不能动
  const t1 = locateIoTable(r.body)
  assert.equal(t1.dword, 2, '行数 dword 必须保留(写成 rowsStart-4 会把它切掉)')
  assert.deepEqual(
    [...r.body.subarray(t1.ti, t1.rowsStart)],
    [...body.subarray(t0.ti, t0.rowsStart)],
    '表头逐字节不变',
  )
  // 前后数据不变
  assert.deepEqual([...r.body.subarray(0, 16)], [...pre])
  assert.deepEqual([...r.body.subarray(r.body.length - 24)], [...post])
  // 行内容:区码 I=1 / Q=2,addr=行内序号,行号从 1 起
  const p = parseIoRows(r.body, t1.rowsStart, t1.dword)
  assert.equal(p.tail, 32)
  const tail0 = r.body.subarray(p.rows[0].start + 4 + p.rows[0].len, p.rows[0].start + 4 + p.rows[0].len + 32)
  const tail1 = r.body.subarray(p.rows[1].start + 4 + p.rows[1].len, p.rows[1].start + 4 + p.rows[1].len + 32)
  assert.equal(tail0[5], 1, 'row0 是 I 区')
  assert.equal(tail0.readUInt32BE(6), 0)
  assert.equal(tail0.readUInt16LE(30), 1)
  assert.equal(tail1[5], 2, 'row1 是 Q 区')
  assert.equal(tail1.readUInt32BE(6), 0, 'Q 区 addr = idx - di = 1 - 1 = 0')
  assert.equal(tail1.readUInt16LE(30), 2)
})

test('rewriteIoRows 遇到已经是 32 字节尾时不改(changed=false)', () => {
  const body = Buffer.concat([Buffer.alloc(10), mkTable(IO_NAME, ['aa'], 32), Buffer.alloc(20)])
  const r = rewriteIoRows(body, 1)
  assert.equal(r.changed, false)
  assert.equal(r.body.length, body.length)
})

test('rewriteIoRows 没有 I/O 表时抛错', () => {
  // ⚠️ 不能用正则字面量匹配这条消息:里面含 `/`(I/O),会把正则提前结束
  assert.throws(() => rewriteIoRows(Buffer.alloc(300, 0), 36), (e) => e.message.includes('没有「I/O 符号」表'))
})

// ---- 容器读写 -----------------------------------------------------------

test('patchIoRows 回写容器头 inflated 长度(漏了 PRJ_Open 报 0xA00003F6)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'iotbl-'))
  try {
    const body = Buffer.concat([Buffer.alloc(10), mkTable(IO_NAME, ['aa', 'bb'], 21), Buffer.alloc(20)])
    const src = join(dir, 'a.smart')
    writeFileSync(src, mkContainer(body))
    const r = patchIoRows(src, join(dir, 'b.smart'), 2)
    assert.equal(r.changed, true)
    assert.equal(r.oldLen, body.length)
    assert.equal(r.newLen, body.length + 22)
    assert.equal(r.patched, 1, '头里必须正好有 1 处等于旧 inflated 长度')
    const out = loadSmart(join(dir, 'b.smart'))
    assert.equal(out.off, 0x70)
    assert.equal(out.body.length, body.length + 22, '解压后长度必须等于新长度')
    assert.equal(out.head.readUInt32LE(0x6c), body.length + 22, '0x6c 处的 LE32 必须已回写')
    const t = locateIoTable(out.body)
    assert.equal(parseIoRows(out.body, t.rowsStart, t.dword).tail, 32)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('patchIoRows 已经是 32 字节尾时不动文件', () => {
  const dir = mkdtempSync(join(tmpdir(), 'iotbl-'))
  try {
    const body = Buffer.concat([Buffer.alloc(10), mkTable(IO_NAME, ['aa'], 32), Buffer.alloc(20)])
    const src = join(dir, 'a.smart')
    const raw = mkContainer(body)
    writeFileSync(src, raw)
    const r = patchIoRows(src, src, 1)
    assert.equal(r.changed, false)
    assert.equal(loadSmart(src).body.length, body.length)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('loadSmart 认得 DEM 头(0x44)与 SH3 头(0x70)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'iotbl-'))
  try {
    const body = Buffer.from('hello body', 'latin1')
    const dem = Buffer.alloc(0x44)
    dem.write('DEM\u0000', 0, 'latin1')
    const p1 = join(dir, 'dem.smart')
    writeFileSync(p1, Buffer.concat([dem, deflateSync(body)]))
    assert.equal(loadSmart(p1).off, 0x44)
    const p2 = join(dir, 'sh3.smart')
    writeFileSync(p2, mkContainer(body, 0x70))
    assert.equal(loadSmart(p2).off, 0x70)
    assert.deepEqual([...loadSmart(p2).body], [...body])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})