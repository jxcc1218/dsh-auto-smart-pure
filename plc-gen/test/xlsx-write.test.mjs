import test from 'node:test'
import assert from 'node:assert/strict'
import { buildXlsx } from '../lib/xlsx-write.mjs'

test('xlsx-write: basic build produces a non-empty buffer', () => {
  const buf = buildXlsx([{ name: 'T1', rows: [['a', 'b', 'c'], ['x', '1', '备注']] }])
  assert.ok(buf instanceof Buffer, 'should return a Buffer')
  assert.ok(buf.length > 0)
  // ZIP 魔数 PK\x03\x04
  assert.equal(buf[0], 0x50, 'should start with PK')
  assert.equal(buf[1], 0x4b, 'should start with PK')
  assert.equal(buf[2], 0x03, 'should start with PK\\x03')
  assert.equal(buf[3], 0x04, 'should start with PK\\x03\\x04')
})

test('xlsx-write: merge on a single row produces <mergeCell> for that range', () => {
  const buf = buildXlsx([{ name: 'T', rows: [{ cells: ['合并标题'], merge: [1, 3] }, ['S', 'A', 'C']] }])
  const xml = buf.toString('utf8')
  assert.ok(xml.includes('<mergeCell ref="A1:C1"/>'), 'sheet1 should declare A1:C1 merge')
  // A1 仍应有文字
  assert.ok(/<c r="A1"[^>]*>[\s\S]*?合并标题[\s\S]*?<\/c>/.test(xml), 'A1 should hold the title text')
  // 没有意外把合并范围写错
  assert.ok(!xml.includes('<mergeCell ref="A2:C2"/>'), 'should not add A2:C2 merge')
})

test('xlsx-write: chinese symbol name + address + comment round-trip inside sheet XML', () => {
  const buf = buildXlsx([{ name: '我的泵站', rows: [['泵1', 'Q0.2', '1# 泵启动'], ['总启动', 'I0.0', '一键启动按钮']] }])
  const xml = buf.toString('utf8')
  assert.ok(xml.includes('我的泵站'), 'sheet name should appear in workbook.xml')
  assert.ok(xml.includes('泵1') && xml.includes('Q0.2') && xml.includes('一键启动按钮'), 'data row should be encoded as inline strings')
})

test('xlsx-write: multi-sheet workbook with merges is well-formed', () => {
  const buf = buildXlsx([
    { name: '表1', rows: [{ cells: ['表头A1'], merge: [1, 2] }, ['s', 'a']] },
    { name: '表2', rows: [['x']] },
  ])
  const xml = buf.toString('utf8')
  assert.ok(xml.includes('表1') && xml.includes('表2'), 'both sheet names should appear')
  assert.ok(xml.includes('<mergeCell ref="A1:B1"/>'), 'A1:B1 merge in sheet1 should appear')
  assert.ok(!xml.includes('<mergeCell ref="A2:B2"/>'), 'no spurious merges in sheet2')
})
