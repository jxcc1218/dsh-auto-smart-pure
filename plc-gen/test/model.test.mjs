import test from 'node:test'
import assert from 'node:assert/strict'
import { validateProgram, parseAddr, validatePoint } from '../lib/model.js'
import { getAdapter, listAdapters } from '../adapters/index.js'

test('valid demo program passes validation', () => {
  const prog = {
    title: 't',
    symbols: [{ name: 'x', area: 'i', offset: 0, bit: 0, type: 'bool' }],
    blocks: [{ kind: 'ob', name: 'Main', networks: [{ name: 'n', insns: [{ mnemonic: 'LD', operands: [{ kind: 'point', point: { area: 'i', offset: 0, bit: 0, type: 'bool' } }] }] }] }],
  }
  assert.deepEqual(validateProgram(prog), [])
})

test('bad area is rejected', () => {
  const errs = validatePoint({ area: 'Z', offset: 0, type: 'bool' })
  assert.ok(errs.some((e) => e.includes('area')))
})

test('DB point requires db number', () => {
  const errs = validatePoint({ area: 'DB', offset: 0, type: 'real' })
  assert.ok(errs.some((e) => e.includes('db')))
})

test('parseAddr parses I0.0 and VW10', () => {
  assert.deepEqual(parseAddr('I0.0'), { area: 'i', offset: 0, bit: 0, type: 'bool' })
  assert.equal(parseAddr('VW10').area, 'v')
  assert.equal(parseAddr('VW10').offset, 10)
  assert.equal(parseAddr('DB3.DBX4.2').area, 'db')
  assert.equal(parseAddr('DB3.DBX4.2').db, 3)
})

test('stl-text adapter produces a file', async () => {
  const a = getAdapter('stl-text')
  const prog = { title: 't', symbols: [], blocks: [{ kind: 'ob', name: 'Main', networks: [{ name: 'n', insns: [{ mnemonic: 'LD', operands: [] }] }] }] }
  const r = await a.generate(prog)
  assert.equal(r.files.length, 1)
  assert.ok(r.files[0].content.includes('LD'))
})

test('adapter registry lists stl-text', () => {
  assert.ok(listAdapters().some((x) => x.target === 'stl-text'))
})
