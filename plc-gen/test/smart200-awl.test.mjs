import test from 'node:test'
import assert from 'node:assert/strict'
import { smart200AwlAdapter } from '../adapters/smart200-awl.mjs'
import { decodeGBK } from '../lib/gbk-encode.mjs'
import { stlEntry, isMultiArity } from '../lib/stl-dict.mjs'
import { ladToStl } from '../lib/lad2stl.mjs'

test('stl-dict: key instructions classified', () => {
  assert.equal(stlEntry.get('TON').kind, 'box')
  assert.equal(stlEntry.get('LD').kind, 'contact')
  assert.equal(stlEntry.get('=').kind, 'coil')
  assert.equal(stlEntry.get('CTU').arity, 'multi')
  // multi-arity for box/compare
  assert.equal(isMultiArity('TON', 2), true)
  assert.equal(isMultiArity('LD', 1), false)
  assert.equal(isMultiArity('LDW>=', 2), true)
})

test('lad2stl: translates LAD box names to MicroWIN STL', () => {
  assert.equal(ladToStl('ADD_I'), '+I')
  assert.equal(ladToStl('ADD_R'), '+R')
  assert.equal(ladToStl('MOV_W'), 'MOVW')
  assert.equal(ladToStl('MOV_B'), 'MOVB')
  assert.equal(ladToStl('I_DI'), 'ITD')
  assert.equal(ladToStl('TON'), 'TON') // same
  assert.equal(ladToStl('LD'), 'LD') // same
  assert.equal(ladToStl('UNKNOWN_X'), 'UNKNOWN_X') // passthrough
})

test('smart200-awl: renders math via LAD name translated to STL +I', async () => {
  const prog = {
    title: 'm',
    blocks: [{ kind: 'OB', name: '程序块', number: '1', networks: [
      { name: '', comment: '加法', insns: [
        { mnemonic: 'LD', operands: [{ kind: 'point', point: { area: 'i', offset: 0, bit: 0, type: 'bool' } }] },
        { mnemonic: 'MOV_W', operands: [
          { kind: 'const', value: 200 },
          { kind: 'point', point: { area: 'v', offset: 300, type: 'word' } },
        ] },
        { mnemonic: 'ADD_I', operands: [
          { kind: 'point', point: { area: 'v', offset: 100, type: 'word' } },
          { kind: 'point', point: { area: 'v', offset: 300, type: 'word' } },
        ] },
      ]},
    ]}],
  }
  const r = await smart200AwlAdapter.generate(prog)
  const txt = decodeGBK(r.files[0].bytes)
  assert.match(txt, /MOVW\s+\+200, VW300/, 'MOV_W->MOVW: ' + txt)
  assert.match(txt, /\+I\s+VW100, VW300/, 'ADD_I->+I: ' + txt)
})

test('smart200-awl: renders TON network in STL format (GBK round-trip)', async () => {
  const prog = {
    title: 't',
    blocks: [{
      kind: 'OB', name: '程序块', number: '1', networks: [
        { name: '', comment: '测试注释', insns: [
          { mnemonic: 'LD', operands: [{ kind: 'point', point: { area: 'i', offset: 0, bit: 0, type: 'bool' } }] },
          { mnemonic: 'TON', operands: [
            { kind: 'point', point: { area: 't', offset: 37, type: 'int' } },
            { kind: 'const', value: 100 },
          ] },
        ]},
      ],
    }],
  }
  const r = await smart200AwlAdapter.generate(prog)
  const txt = decodeGBK(r.files[0].bytes)
  // ★ 本块**显式**传了 name:'程序块'(第 57 行)⇒ 中文块名原样保留,能力不回退。
  //   未显式命名时默认是 MAIN(见本文件末尾两条测试),因为 smart-engine 只认 MAIN:OB1。
  assert.ok(txt.includes('ORGANIZATION_BLOCK 程序块:OB1'), 'Chinese block name preserved when explicitly given')
  assert.match(txt, /TON\s+T37, \+100/, 'TON rendered: ' + txt)
  assert.ok(txt.includes('测试注释'), 'Chinese comment preserved')
  // bytes are GBK-encodable (ASCII headers + GBK CJK)
  assert.ok(r.files[0].bytes.length > 0)
})

test('smart200-awl: shift instruction immediate N has NO + prefix (SLW VW100, 2 not +2)', async () => {
  const prog = {
    title: 's', blocks: [{ kind: 'OB', name: 'M', number: '1', networks: [
      { name: '', insns: [
        { mnemonic: 'LD', operands: [{ kind: 'point', point: { area: 'i', offset: 0, bit: 0, type: 'bool' } }] },
        { mnemonic: 'SHL_W', operands: [
          { kind: 'point', point: { area: 'v', offset: 100, type: 'word' } },
          { kind: 'const', value: 2 },
        ]},
      ]},
    ]}],
  }
  const r = await smart200AwlAdapter.generate(prog)
  const txt = decodeGBK(r.files[0].bytes)
  // ★ SLW 的 N 立即数不加 '+': 必须是 "SLW    VW100, 2",不能是 "SLW    VW100, +2"
  assert.match(txt, /SLW\s+VW100,\s*2\b/, 'shift N bare (no +): ' + txt)
  assert.doesNotMatch(txt, /SLW\s+VW100,\s*\+2/, 'must NOT have +2: ' + txt)
})

test('smart200-awl: trailing empty segments are emitted WITH a comment (MicroWIN drops bare-empty Networks)', async () => {
  // 学习(主人给 加5空程序段.awl):MicroWIN 的 .awl **无法表达"纯空"程序段**——纯 `Network N `(无内容)会被丢弃。
  // 但每段**带一行注释**就成了可导出的"内容仅注释"空段(主人实测:段内写 //1..//5 后能导出)。
  // 生成器默认每块尾加 N 个"带 // 预留 注释的空段",而非纯空。
  const prog = {
    title: 't', blocks: [{ kind: 'OB', name: 'M', number: '1', networks: [
      { name: '', insns: [{ mnemonic: 'LD', operands: [{ kind: 'point', point: { area: 'i', offset: 0, bit: 0, type: 'bool' } }] }] },
    ]}],
  }
  const r = await smart200AwlAdapter.generate(prog)
  const txt = decodeGBK(r.files[0].bytes)
  assert.match(txt, /Network 1 \r?\nLD/, 'real network renders as-is: ' + txt)
  // 默认 5 个空段,每段 = Network N + // 预留
  assert.match(txt, /Network 2 \r?\n\/\/ 预留\r?\nNetwork 3 \r?\n\/\/ 预留\r?\nNetwork 4 \r?\n\/\/ 预留\r?\nNetwork 5 \r?\n\/\/ 预留\r?\nNetwork 6 \r?\n\/\/ 预留\r?\nEND_ORGANIZATION_BLOCK/, 'trailing 5 commented empty segments: ' + txt)
})

test('smart200-awl: trailing empty segments count configurable (trailingEmptySegments=0 disables)', async () => {
  const prog = {
    title: 't', blocks: [{ kind: 'OB', name: 'M', number: '1', networks: [
      { name: '', insns: [{ mnemonic: 'LD', operands: [{ kind: 'point', point: { area: 'i', offset: 0, bit: 0, type: 'bool' } }] }] },
    ]}],
  }
  const r = await smart200AwlAdapter.generate(prog, { trailingEmptySegments: 0 })
  const txt = decodeGBK(r.files[0].bytes)
  assert.ok(!/Network [2-9]/.test(txt), 'no trailing empty segments when 0: ' + txt)
  assert.match(txt, /Network 1 /, 'real Network 1 present: ' + txt)
})

// ============================================================================
// OB 默认名(smart-engine 只认 MAIN:OB1)
//   实测(E2,captain 2026-12-07):OB 名非 MAIN 时引擎返回 ok=true/errorCount=0/warnCount=0,
//   但 result.pous 为空、networkCount=0 —— 整个程序被静默丢弃。
//   ⇒ 未显式命名默认 MAIN;显式命名(含中文)原样保留。
// ============================================================================

function oneNetOb(name) {
  const b = { kind: 'OB', number: '1', networks: [
    { name: '', insns: [{ mnemonic: 'LD', operands: [{ kind: 'point', point: { area: 'i', offset: 0, bit: 0, type: 'bool' } }] }] },
  ]}
  if (name !== undefined) b.name = name
  return { title: 'def', blocks: [b] }
}

function firstLine(bytes) {
  return decodeGBK(bytes).split(/\r?\n/)[0]
}

test('smart200-awl: 未显式命名的 OB 默认渲染成 ORGANIZATION_BLOCK MAIN:OB1', async () => {
  const r = await smart200AwlAdapter.generate(oneNetOb(undefined))
  assert.equal(firstLine(r.files[0].bytes), 'ORGANIZATION_BLOCK MAIN:OB1', '未命名 OB 必须是 MAIN')
  assert.doesNotMatch(decodeGBK(r.files[0].bytes), /ORGANIZATION_BLOCK 程序块/, '不得回落到中文默认名')
})

test('smart200-awl: 显式传 name 时原样保留(中文块名能力不回退)', async () => {
  const cn = await smart200AwlAdapter.generate(oneNetOb('程序块'))
  assert.equal(firstLine(cn.files[0].bytes), 'ORGANIZATION_BLOCK 程序块:OB1', '显式中文块名必须保留')
  const custom = await smart200AwlAdapter.generate(oneNetOb('主控'))
  assert.equal(firstLine(custom.files[0].bytes), 'ORGANIZATION_BLOCK 主控:OB1', '显式自定义块名必须保留')
  const ascii = await smart200AwlAdapter.generate(oneNetOb('M'))
  assert.equal(firstLine(ascii.files[0].bytes), 'ORGANIZATION_BLOCK M:OB1', '显式 ASCII 块名必须保留')
})
