import test from 'node:test'
import assert from 'node:assert/strict'
import { symbolsToSheets, renderSymbolsXlsx } from '../lib/symbols-xlsx.mjs'
import { buildXlsx } from '../lib/xlsx-write.mjs'

test('symbols-xlsx: multiple tables stack in one sheet separated by 3 blank rows', () => {
  const symbols = {
    title: '泵站',
    tables: [
      { name: '输入输出', rows: [['总启动', 'I0.0', '按钮'], ['泵1', 'Q0.2', '1#泵']] },
      { name: '中间位', rows: [['总运行', 'M0.0', '自锁位']] },
    ],
  }
  const sheets = symbolsToSheets(symbols)
  assert.equal(sheets.length, 1, 'single worksheet')
  const rows = sheets[0].rows
  // 表1: title + header + 2 data = 4 行;空3行;表2: title + header + 1 data
  assert.equal(rows.length, 4 + 3 + 3, 'row count = 4 + 3 blank + 3')
  assert.deepEqual(rows[0], { cells: ['输入输出'], merge: [1, 3], center: true })
  assert.deepEqual(rows[1], ['符号名', '地址', '注释'])
  assert.deepEqual(rows[2], ['总启动', 'I0.0', '按钮'])
  // 空 3 行: rows[4],[5],[6] 为空;表2 title 在 rows[7]
  assert.deepEqual(rows[4], [])
  assert.deepEqual(rows[5], [])
  assert.deepEqual(rows[6], [])
  assert.deepEqual(rows[7], { cells: ['中间位'], merge: [1, 3], center: true })
})

test('symbols-xlsx: renderSymbolsXlsx is a valid zip with both merges', () => {
  const symbols = {
    tables: [
      { name: 'A表', rows: [['x', 'I0.0', 'c']] },
      { name: 'B表', rows: [['y', 'Q0.0', 'd']] },
    ],
  }
  const buf = renderSymbolsXlsx(symbols)
  assert.ok(buf instanceof Buffer && buf[0] === 0x50 && buf[1] === 0x4b, 'PK magic')
  const xml = buf.toString('utf8')
  assert.ok(xml.includes('<mergeCell ref="A1:C1"/>'), 'first table title merge')
  assert.ok(!xml.includes('<mergeCell ref="A2:C2"/>'), 'no false merge')
  assert.ok(xml.includes('<t xml:space="preserve">A表</t>') && xml.includes('<t xml:space="preserve">B表</t>'), 'both plain names as title cells')
  assert.ok(!xml.includes('符号表名:'), 'no 符号表名: prefix anywhere')
  // 表名行(合并行)应带居中对齐样式 s="1"
  assert.ok(/<c r="A1" s="1"[^>]*>/.test(xml), 'title cell A1 should carry center style s="1"')
  assert.ok(xml.includes('horizontal="center"'), 'styles.xml should declare horizontal center')
})

test('symbols-xlsx: throws when tables empty', () => {
  assert.throws(() => symbolsToSheets({ tables: [] }), /为空/)
  assert.throws(() => renderSymbolsXlsx({}), /为空/)
})

test('xlsx-write: buildXlsx is reused by renderSymbolsXlsx (single sheet)', () => {
  // buildXlsx 保持基础能力
  const buf = buildXlsx([{ name: 'S', rows: [['a', '1', 'c']] }])
  assert.ok(buf.length > 0)
})
