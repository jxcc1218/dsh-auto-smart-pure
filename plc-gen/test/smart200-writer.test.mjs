import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { readSmart, writeSmart } from '../lib/smart200-container.mjs'
import { scanSymbolRecords } from '../lib/parse-smart-symbols.mjs'

const src = readFileSync('samples/T1b.smart') // 符号1 V0.0

test('identity round-trip preserves inflated bytes', () => {
  const out = writeSmart(src, (b) => b)
  const a = readSmart(src).inflated
  const b = readSmart(out).inflated
  assert.equal(Buffer.compare(a, b), 0)
  // header: SH3 + zlib at 112 starts 78 9C
  assert.equal(out[0], 0x53)
  assert.equal(out[112], 0x78)
  assert.equal(out[113], 0x9c)
  // 0x6C = inflated length
  assert.equal(out.readUInt32LE(0x6c), a.length)
})

test('edit symbol: V0.0 -> M3.5 with name S1', () => {
  const out = writeSmart(src, (inflated) => {
    const recs = scanSymbolRecords(inflated)
    assert.ok(recs.length >= 1, 'should find a symbol record')
    const rec = recs[0]
    const buf = Buffer.from(inflated)
    Buffer.from('S1   ', 'ascii').copy(buf, rec.nameStart, 0, 5) // 等长 ASCII
    const afterName = rec.nameStart + rec.nameLen
    buf[afterName + 5] = 0x20 // M
    buf[afterName + 9] = 3 * 8 + 5 // bitaddr 29 = M3.5
    return buf
  })
  const parsed = scanSymbolRecords(readSmart(out).inflated)
  const hit = parsed.find((r) => r.name.trim() === 'S1')
  assert.ok(hit, 'edited symbol should parse back')
  assert.equal(hit.area, 'M')
  assert.equal(hit.byteOffset, 3)
  assert.equal(hit.bit, 5)
})
