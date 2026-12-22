import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { readSmart, writeSmart } from '../lib/smart200-container.mjs'
import { editSymbolRecords, editNetworkOperand, remapNetworkOperands } from '../lib/smart200-edit.mjs'
import { scanSymbolRecords } from '../lib/parse-smart-symbols.mjs'
import { scanNetworkOperands } from '../lib/smart200-network-operands.mjs'

// 符号改写复刻已验证配方(make-edit-sample / edited_M3p5.smart):T1b 符号1 -> S1 / M3.5
test('edit symbol: T1b first symbol -> name S1 area M3.5 (round-trip via container)', () => {
  const src = readFileSync('samples/T1b.smart')
  const out = writeSmart(src, (inf) => editSymbolRecords(inf, [{ index: 0, name: 'S1', area: 'M', byteOffset: 3, bit: 5 }]))
  const parsed = scanSymbolRecords(readSmart(out).inflated)
  const hit = parsed.find((r) => r.name.trim() === 'S1')
  assert.ok(hit, 'edited symbol parses back')
  assert.equal(hit.area, 'M')
  assert.equal(hit.byteOffset, 3)
  assert.equal(hit.bit, 5)
})

// 改网络操作数地址:base 首触点 I0.0 -> I0.1
// 只应改"主块体 + usage"两份(2414/2688),目录区 @29735 绝不可动。
test('edit network operand: base I0.0 -> I0.1 changes main body + usage copies, not catalog', () => {
  const src = readFileSync('samples/base.smart')
  const inflated = readSmart(src).inflated
  const { buffer, changed } = editNetworkOperand(inflated, { from: 'I0.0', to: 'I0.1', regionStart: 2350, regionEnd: 3120 })
  assert.deepEqual(changed.sort((a, b) => a - b), [2414, 2688]) // 主块体 + usage,不含 29735 目录
  // 主块体三个操作数现为 I0.1 M0.0 Q0.0
  const main = scanNetworkOperands(buffer).filter((r) => r.recStart >= 2410 && r.recStart < 2520)
  assert.equal(main.find((r) => r.recStart === 2414).addr, 'I0.1')
  assert.equal(main.find((r) => r.recStart === 2449).addr, 'M0.0')
  assert.equal(main.find((r) => r.recStart === 2484).addr, 'Q0.0')
  // 目录区 @29735 的 I0.0 不得被改
  const catalog = scanNetworkOperands(buffer).find((r) => r.recStart === 29735)
  assert.ok(catalog, 'catalog I0.0 present')
  assert.equal(catalog.addr, 'I0.0', 'catalog I0.0 must remain I0.0 (untouched)')
})

// 批量重映射(模板复用): var_word 网络2 MOV_W VW100->VW300, VW200->VW400,须同步主+usage 两副本
test('remap network operands: MOV VW100/VW200 -> VW300/VW400 both copies', () => {
  const src = readFileSync('samples/var_word.smart')
  const inflated = readSmart(src).inflated
  const { buffer, applied } = remapNetworkOperands(inflated, {
    mappings: [
      { from: 'VW100', to: 'VW300' },
      { from: 'VW200', to: 'VW400' },
    ],
    regionStart: 3100, regionEnd: 4000,
  })
  // 每个 from 命中主+usage 两份
  assert.deepEqual(applied[0].positions.sort((a, b) => a - b), [3190, 3798])
  assert.deepEqual(applied[1].positions.sort((a, b) => a - b), [3215, 3825])
  const recs = scanNetworkOperands(buffer).filter((r) => r.recStart >= 3100 && r.recStart < 4000)
  const wordRecs = recs.filter((r) => r.typeName === 'word').map((r) => r.addr).sort()
  assert.deepEqual(wordRecs, ['VW300', 'VW300', 'VW400', 'VW400']) // 各两副本
  // 驱动触点 I0.1 不受影响
  assert.ok(recs.find((r) => r.addr === 'I0.1'))
})

// 经适配器 edit 走完整写回管线(含容器重压缩),产物可读回
test('adapter edit: batch remap through container write, output decodes', async () => {
  const { getAdapter } = await import('../adapters/index.js')
  const ed = getAdapter('smart200')
  const src = readFileSync('samples/var_word.smart')
  const r = await ed.edit({
    source: src, outName: '_test_remap',
    changes: { remaps: [{ mappings: [{ from: 'VW100', to: 'VW300' }, { from: 'VW200', to: 'VW400' }], regionStart: 3100, regionEnd: 4000 }] },
  })
  const recs = scanNetworkOperands(readSmart(r.files[0].bytes).inflated).filter((x) => x.recStart >= 3100 && x.recStart < 4000)
  const words = recs.filter((x) => x.typeName === 'word').map((x) => x.addr).sort()
  assert.deepEqual(words, ['VW300', 'VW300', 'VW400', 'VW400'])
  assert.ok(r.notes.some((n) => n.includes('MicroWIN')), 'notes mention MicroWIN-verify')
})

// 我的编辑器只改 operand 副本(主块体+usage),不动目录区。
// ⭐ 已 MicroWIN 实测:base 改 I0.0→I0.1 产物 base_i01_edit.smart 被正常打开、首触点=I0.1 →
//    MicroWIN 打开时会自行重算块头校验与 ea07 引用,故"patch 字节 + 重压缩"即为完整写回。
test('net-operand edit changes exactly the 2 synced operand copies, catalog untouched', () => {
  const base = readSmart(readFileSync('samples/base.smart')).inflated
  const { buffer, changed } = editNetworkOperand(base, { from: 'I0.0', to: 'I0.1', regionStart: 2350, regionEnd: 3120 })
  // 全文件仅 2 处 operand 地址字节变化(main 2414/usage 2688 的 offset),目录区不变
  const off = []
  for (let i = 0; i < base.length; i++) if (base[i] !== buffer[i]) off.push(i)
  assert.deepEqual(off, [2421, 2695]) // 只这两处 offset 字节(I0.0→I0.1 的 byte*8+bit 0→1)
  assert.deepEqual(changed.sort((a, b) => a - b), [2414, 2688])
})
