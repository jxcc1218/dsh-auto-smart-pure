import test from 'node:test'
import assert from 'node:assert/strict'
import { scanSymbolRecords, unpack } from '../lib/parse-smart-symbols.mjs'

// 每个样例的期望: 一个用户符号 {name, area, byteOffset, bit}
const cases = [
  ['T1b', { name: '符号1', area: 'V', byteOffset: 0, bit: 0 }],
  ['a1b', { name: '符号1', area: 'V', byteOffset: 0, bit: 1 }], // V0.1
  ['a2b', { name: '符号1', area: 'V', byteOffset: 10, bit: 0 }], // V10.0
  ['a3b', { name: '符号1', area: 'M', byteOffset: 0, bit: 0 }], // M0.0
  ['r1', { name: '符号2', area: 'V', byteOffset: 0, bit: 0 }],
  ['r2', { name: 'ABC', area: 'V', byteOffset: 0, bit: 0 }],
]
for (const [file, exp] of cases) {
  test(`parse ${file} -> ${exp.name} ${exp.area}${exp.byteOffset}.${exp.bit}`, () => {
    const stream = unpack(`samples/${file}.smart`)
    const recs = scanSymbolRecords(stream)
    // 应至少含目标符号
    const hit = recs.find((r) => r.name === exp.name && r.area === exp.area && r.byteOffset === exp.byteOffset && r.bit === exp.bit)
    assert.ok(hit, `expected record ${JSON.stringify(exp)} not found; got: ${recs.map((r) => r.name + '@' + r.area + r.byteOffset + '.' + r.bit).join(', ') || '(none)'}`)
  })
}
