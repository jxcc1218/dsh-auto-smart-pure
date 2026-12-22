import test from 'node:test'
import assert from 'node:assert/strict'
import {
  INSTRUCTIONS, STL_TO_LAD, ARITH_FROM_STL, LAD2STL, LIBRARY_BLOCKS,
  pinsOfMnemonic, callPinNames, timerMs, boxOf,
} from '../lib/instructions.mjs'
import { ladToStl } from '../lib/lad2stl.mjs'
import { pinsOf } from '../lib/lad-svg.mjs'

// 指令模块表:一条梯形图指令 = 一条定义。
// 这里锁的是「三处散表已合并」这件事 —— 生成器(lad2stl)、反推(stl2lad)、画图(lad-svg)
// 必须给出同一套答案;任一处再各写一份表就会在这里红。

test('instructions: 每个指令都有 kind;盒指令有 STL 名(库块除外)', () => {
  for (const [name, def] of Object.entries(INSTRUCTIONS)) {
    assert.ok(def.kind, name + ' 缺 kind')
    if (def.kind === 'box' || def.kind === 'call') {
      assert.ok(def.stl, name + ' 是盒指令却没有 STL 名')
    }
  }
  // 库块单独一张表(受保护,没有 STL 助记符 —— .awl 里是 CALL SBRxx)
  assert.ok(LIBRARY_BLOCKS.MBUS_CTRL && LIBRARY_BLOCKS.MBUS_MSG)
})

test('instructions: STL_TO_LAD 由表派生(ITD->I_DI、DTR->DI_R、MOVR->MOV_R)', () => {
  assert.equal(STL_TO_LAD.ITD, 'I_DI')
  assert.equal(STL_TO_LAD.DTR, 'DI_R')
  assert.equal(STL_TO_LAD.MOVR, 'MOV_R')
  assert.equal(STL_TO_LAD.IBCD, 'I_BCD')
  // 反向(生成)与正向(反推)互为逆:同一个 LAD 名两表都能查回来
  for (const [lad, def] of Object.entries(INSTRUCTIONS)) {
    const stl = Array.isArray(def.stl) ? def.stl[0] : def.stl
    if (!stl) continue
    assert.equal(ladToStl(lad), stl, lad + ' 的 STL 名不一致')
    assert.equal(STL_TO_LAD[stl], lad, stl + ' 反查不回 ' + lad)
  }
})

test('instructions: 算术族是累加器式两操作数 ⇒ LAD 画三引脚(IN1/IN2/OUT)', () => {
  assert.equal(ARITH_FROM_STL['*R'], 'MUL_R')
  assert.equal(ARITH_FROM_STL['/R'], 'DIV_R')
  assert.equal(ARITH_FROM_STL['+D'], 'ADD_DI')
  assert.deepEqual(pinsOfMnemonic('MUL_R'), { in: ['EN', 'IN1', 'IN2'], out: ['ENO', 'OUT'] })
  // 操作数顺序(STL IN1,OUT ⇒ OUT=OUT op IN1):LAD 三引脚是 IN1/IN2/OUT,别写反
  assert.equal(INSTRUCTIONS.MUL_R.arith, true)
  assert.equal(INSTRUCTIONS.MOV_R.arith, undefined)
})

test('instructions: 库块引脚序列 = CALL 参数表顺序(MBUS_CTRL 8 项 / MBUS_MSG 9 项)', () => {
  assert.deepEqual(callPinNames('MBUS_CTRL'), ['EN', 'Mode', 'Baud', 'Parity', 'Port', 'Timeout', 'Done', 'Error'])
  assert.deepEqual(callPinNames('MBUS_MSG'), ['EN', 'First', 'Slave', 'RW', 'Addr', 'Count', 'DataPtr', 'Done', 'Error'])
  assert.equal(pinsOfMnemonic('MBUS_CTRL').in[0], 'EN')
  assert.equal(pinsOfMnemonic('MBUS_MSG').out[1], 'Error')
  assert.equal(pinsOfMnemonic('NOT_A_REAL_BLOCK'), null)
})

test('instructions: 渲染器 pinsOf 与指令表同源(不再自带 BOX_PINS)', () => {
  assert.deepEqual(pinsOf({ mnemonic: 'MUL_R', operands: [] }), pinsOfMnemonic('MUL_R'))
  assert.deepEqual(pinsOf({ mnemonic: 'MBUS_MSG', operands: [] }), pinsOfMnemonic('MBUS_MSG'))
  // 未登记的指令回退:按操作数个数猜(3 个 ⇒ EN/IN1/IN2)
  assert.deepEqual(pinsOf({ mnemonic: 'SOME_NEW_BOX', operands: ['a', 'b', 'c'] }).in, ['EN', 'IN1', 'IN2'])
  assert.deepEqual(pinsOf({ mnemonic: 'SOME_NEW_BOX', operands: ['a'] }).out, ['ENO', 'OUT'])
})

test('instructions: 定时器时基由编号决定(TON/TOF 与 TONR 分组不同)', () => {
  assert.equal(timerMs('TON', 'T160'), '100 ms')
  assert.equal(timerMs('TON', 'T33'), '10 ms')
  assert.equal(timerMs('TON', 'T32'), '1 ms')
  assert.equal(timerMs('TON', 'T101'), '100 ms')
  assert.equal(timerMs('TONR', 'T0'), '1 ms')
  assert.equal(timerMs('TONR', 'T5'), '100 ms')
  assert.equal(timerMs('TON', 'XX'), '')
})

test('instructions: LAD2STL 保留历史映射(生成器仍可用)', () => {
  assert.equal(ladToStl('ADD_I'), '+I')
  assert.equal(ladToStl('ADD_R'), '+R')
  assert.equal(ladToStl('MOV_W'), 'MOVW')
  assert.equal(ladToStl('I_DI'), 'ITD')
  assert.equal(ladToStl('WAND_W'), 'ANDW')
  assert.equal(ladToStl('INV_W'), 'INVW')
  assert.equal(ladToStl('BLKMOV_W'), 'BMW')
  assert.equal(ladToStl('TON'), 'TON')
  assert.equal(ladToStl('LD'), 'LD')
  assert.equal(ladToStl('UNKNOWN_X'), 'UNKNOWN_X')
  assert.equal(LAD2STL.BLKMOV_D, 'BMD')
})

test('instructions.boxOf: 按引脚名填值(数据框),自动排成 STL 操作数顺序', () => {
  // MUL_R 三引脚:IN1 / IN2 / OUT(EN、ENO 是能流,不写进 operands)
  assert.deepEqual(boxOf('MUL_R', { IN1: 'VD7424', IN2: '0.1', OUT: 'VD7424' }), {
    kind: 'box', mnemonic: 'MUL_R', operands: ['VD7424', '0.1', 'VD7424'],
  })
  // 定时器:编号走 topLabel,PT 是唯一操作数,时基自动查表
  const ton = boxOf('TON', { topLabel: 'T160', PT: 15 })
  assert.equal(ton.topLabel, 'T160')
  assert.equal(ton.footLabel, '100 ms')
  assert.deepEqual(ton.operands, [15])
  // 库块:按引脚名填,顺序对上 CALL 参数表
  const msg = boxOf('MBUS_MSG', { First: '', Slave: 1, RW: 0, Addr: 48193, Count: 36, DataPtr: '&VB7300', Done: 'V7372.1', Error: 'VB7400' })
  // operands 含 EN / First 两个空槽(渲染器按 pins.in 的索引取输出值,槽位必须对齐)
  assert.deepEqual(msg.operands, ['', '', 1, 0, 48193, 36, '&VB7300', 'V7372.1', 'VB7400'])
  // 条件型引脚 First 传非空值要报错
  assert.throws(() => boxOf('MBUS_MSG', { First: 'X0.0' }), /条件型引脚/)
  // 缺的引脚留空串,不抛错
  assert.deepEqual(boxOf('MOV_R', { IN: 'VD1' }).operands, ['VD1', ''])
  // 拼错引脚名必须抛错(不静默丢弃)
  assert.throws(() => boxOf('MUL_R', { IN1: 'a', IN2: 'b', OUT: 'c', IN3: 'x' }), /没有引脚 IN3/)
  assert.throws(() => boxOf('NO_SUCH_BOX', {}), /未知指令/)
})
