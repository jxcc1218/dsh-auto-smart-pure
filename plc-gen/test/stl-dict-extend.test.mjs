import test from 'node:test'
import assert from 'node:assert/strict'
import { stlEntry } from '../lib/stl-dict.mjs'
import { ladToStl } from '../lib/lad2stl.mjs'

// 锁住"字逻辑 / 取反 / 块传送"这三族新加入的 STL 助记符形态(主人 MicroWIN 实测样本 2025-06)。
// 只锁字面/形态,不锁 LAD 渲染(那需要 MicroWIN 验 LAD,见 examples/programs/logic_xor_blkmov.json)。

test('stl-dict/lad2stl: word-logic 2-opr IN2,OUT boxes (实测样本:ANDW VW2, VW4)', () => {
  for (const m of ['ANDB', 'ORB', 'XORB', 'ANDW', 'ORW', 'XORW', 'ANDD', 'ORD', 'XORD']) {
    const e = stlEntry.get(m)
    assert.ok(e, `stl-dict 必须含 ${m}`)
    assert.equal(e.kind, 'box')
    assert.equal(e.arity, 'multi', `${m} 是多操作数盒`)
    assert.equal(e.constPref, undefined, `${m} 常数加 + 前缀(默认)`)
  }
  // LAD 盒名 -> STL 助记符
  assert.equal(ladToStl('WAND_W'), 'ANDW')
  assert.equal(ladToStl('WOR_W'), 'ORW')
  assert.equal(ladToStl('WXOR_W'), 'XORW')
  assert.equal(ladToStl('WAND_B'), 'ANDB')
  assert.equal(ladToStl('WOR_B'), 'ORB')
  assert.equal(ladToStl('WXOR_B'), 'XORB')
  assert.equal(ladToStl('WAND_DW'), 'ANDD')
  assert.equal(ladToStl('WOR_DW'), 'ORD')
  assert.equal(ladToStl('WXOR_DW'), 'XORD')
})

test('stl-dict/lad2stl: invert single-opr OUT boxes (实测样本:INVW VW32)', () => {
  for (const m of ['INVB', 'INVW', 'INVD']) {
    const e = stlEntry.get(m)
    assert.ok(e, `stl-dict 必须含 ${m}`)
    assert.equal(e.kind, 'box')
    assert.equal(e.arity, 'single', `${m} 单操作数盒(同 INCW 形态)`)
  }
  assert.equal(ladToStl('INV_W'), 'INVW')
  assert.equal(ladToStl('INV_B'), 'INVB')
  assert.equal(ladToStl('INV_DW'), 'INVD')
})

test('stl-dict/lad2stl: block-move 3-opr IN,OUT,N boxes; N 裸数字 (实测样本:BMW VW40, VW100, 10)', () => {
  for (const m of ['BMB', 'BMW', 'BMD']) {
    const e = stlEntry.get(m)
    assert.ok(e, `stl-dict 必须含 ${m}(之前漏列,渲染会走启发式回退)`)
    assert.equal(e.kind, 'box')
    assert.equal(e.arity, 'multi', `${m} 三操作数 IN,OUT,N`)
    assert.equal(e.constPref, 'none', `${m} 的 N 必须裸数字,不加 +`)
  }
  assert.equal(ladToStl('BLKMOV_W'), 'BMW')
  assert.equal(ladToStl('BLKMOV_B'), 'BMB')
  assert.equal(ladToStl('BLKMOV_D'), 'BMD')
})
