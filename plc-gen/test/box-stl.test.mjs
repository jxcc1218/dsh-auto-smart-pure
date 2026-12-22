import test from 'node:test'
import assert from 'node:assert/strict'
import { boxStl } from '../lib/box-stl.mjs'
import { boxOf } from '../lib/instructions.mjs'
import { ins } from '../core/stl.mjs'

// 生成器不再手拼盒操作数顺序:boxOf 的数据框 → STL 行。
// 锁:各族的 STL 参数顺序 / 算术方向 / 就地转换 / 定时器与计数器编号 / 缺值报错。

test('box-stl: 传送与转换按 STL 参数顺序', () => {
  assert.deepEqual(boxStl('MOV_W', { IN: 'VW2', OUT: 'VW4' }), [ins('MOVW', 'VW2, VW4')])
  assert.deepEqual(boxStl('MOV_B', { IN: 'VB2', OUT: 'VW4' }), [ins('MOVB', 'VB2, VW4')])
  assert.deepEqual(boxStl('B_I', { IN: 'LB0', OUT: 'AC0' }), [ins('BTI', 'LB0, AC0')])
  assert.deepEqual(boxStl('I_B', { IN: 'AC1', OUT: 'LB2' }), [ins('ITB', 'AC1, LB2')])
  assert.deepEqual(boxStl('I_DI', { IN: 'VW2', OUT: 'VD4' }), [ins('ITD', 'VW2, VD4')])
})

test('box-stl: 定时器/计数器编号走 topLabel,单操作数 PT/PV', () => {
  assert.deepEqual(boxStl('TON', { topLabel: 'T160', PT: 15 }), [ins('TON', 'T160, 15')])
  assert.deepEqual(boxStl('TOF', { topLabel: 'T37', PT: 'VW2102' }), [ins('TOF', 'T37, VW2102')])
  assert.deepEqual(boxStl('CTU', { topLabel: 'C0', PV: 'VW16' }), [ins('CTU', 'C0, VW16')])
  assert.deepEqual(boxStl('CTD', { topLabel: 'C1', PV: 5 }), [ins('CTD', 'C1, 5')])
  assert.deepEqual(boxStl('CTUD', { topLabel: 'C2', PV: 'VW20' }), [ins('CTUD', 'C2, VW20')])
  // 编号不许省:缺 topLabel 必须抛错,不能生成无编号的 TON
  assert.throws(() => boxStl('TON', { PT: 15 }), /topLabel/)
  assert.throws(() => boxStl('CTU', { topLabel: 'C0', PV: '' }), /缺少引脚值/)
  // CU/R 是栈上的条件型引脚,不能当数据填
  assert.throws(() => boxStl('CTU', { topLabel: 'C0', PV: 5, CU: 'I0.0' }), /条件型引脚/)
})

test('box-stl: 算术族方向(ADD/MUL 对称,SUB/DIV 非对称)', () => {
  // IN1 与 OUT 同址 ⇒ 单条 op IN2, OUT(OUT = OUT op IN2)
  assert.deepEqual(boxStl('ADD_I', { IN1: 'VW20', IN2: 'VW6', OUT: 'VW20' }), [ins('+I', 'VW6, VW20')])
  assert.deepEqual(boxStl('SUB_I', { IN1: 'VW20', IN2: '+2000', OUT: 'VW20' }), [ins('-I', '+2000, VW20')])
  // 对称运算 IN2 与 OUT 同址 ⇒ 单条 op IN1, OUT
  assert.deepEqual(boxStl('MUL_I', { IN1: 'VW2', IN2: 'VW2', OUT: 'VW2' }), [ins('*I', 'VW2, VW2')])
  assert.deepEqual(boxStl('ADD_I', { IN1: '+20', IN2: 'VW10', OUT: 'VW10' }), [ins('+I', '+20, VW10')])
  // 三址各不相同 ⇒ 先 MOV IN1, OUT 再 op IN2, OUT(LAD IN1-IN2 / IN1÷IN2)
  assert.deepEqual(boxStl('SUB_I', { IN1: 'VW2', IN2: 'VW6', OUT: 'VW20' }), [
    ins('MOVW', 'VW2, VW20'), ins('-I', 'VW6, VW20'),
  ])
  assert.deepEqual(boxStl('DIV_I', { IN1: 'VW2', IN2: 'VW6', OUT: 'VW20' }), [
    ins('MOVW', 'VW2, VW20'), ins('/I', 'VW6, VW20'),
  ])
  // 实数族准备值用 MOVR(无下划线)
  assert.deepEqual(boxStl('MUL_R', { IN1: 'VD4', IN2: '0.5', OUT: 'VD8' }), [
    ins('MOVR', 'VD4, VD8'), ins('*R', '0.5, VD8'),
  ])
  // 非对称运算 IN2 与 OUT 同址且 IN1 不同 ⇒ 无法用 IN2,OUT 表示 IN1-IN2,必须抛错
  assert.throws(() => boxStl('SUB_I', { IN1: 'VW2', IN2: 'VW20', OUT: 'VW20' }), /无法表示/)
  // 缺引脚值必须抛错(不生成残缺 STL)
  assert.throws(() => boxStl('SUB_I', { IN1: 'VW2', OUT: 'VW20' }), /缺少引脚值/)
})

test('box-stl: 字逻辑同算术族(XORD 清零单条)', () => {
  assert.deepEqual(boxStl('WXOR_DW', { IN1: 'VD0', IN2: 'VD0', OUT: 'VD0' }), [ins('XORD', 'VD0, VD0')])
  assert.deepEqual(boxStl('WAND_W', { IN1: 'VW2', IN2: 'VW4', OUT: 'VW4' }), [ins('ANDW', 'VW2, VW4')])
  assert.deepEqual(boxStl('WOR_W', { IN1: 'VW2', IN2: 'VW4', OUT: 'VW8' }), [
    ins('MOVW', 'VW2, VW8'), ins('ORW', 'VW4, VW8'),
  ])
  // 字节族准备值用 MOVB(按位宽选 MOV_B/W/D/R)
  assert.deepEqual(boxStl('WXOR_B', { IN1: 'VB2', IN2: 'VB4', OUT: 'VB8' }), [
    ins('MOVB', 'VB2, VB8'), ins('XORB', 'VB4, VB8'),
  ])
})

test('box-stl: 就地转换(I_BCD/BCD_I)IN 必须与 OUT 同址', () => {
  assert.deepEqual(boxStl('I_BCD', { IN: 'AC1', OUT: 'AC1' }), [ins('IBCD', 'AC1')])
  assert.deepEqual(boxStl('BCD_I', { IN: 'AC0', OUT: 'AC0' }), [ins('BCDI', 'AC0')])
  assert.throws(() => boxStl('I_BCD', { IN: 'AC1', OUT: 'AC2' }), /同址/)
})

test('box-stl: FILL 与块传送是 IN, OUT, N(不是 IN, N, OUT)', () => {
  assert.deepEqual(boxOf('FILL_B', { IN: '+0', OUT: 'VW2100', N: 10 }).operands, ['+0', 'VW2100', 10])
  assert.deepEqual(boxStl('FILL_B', { IN: '+0', OUT: 'VW2100', N: 10 }), [ins('FILL', '+0, VW2100, 10')])
  assert.deepEqual(boxStl('BLKMOV_W', { IN: 'VW100', OUT: 'VW200', N: 10 }), [ins('BMW', 'VW100, VW200, 10')])
  assert.deepEqual(boxStl('BLKMOV_B', { IN: 'VB20', OUT: 'VB100', N: 4 }), [ins('BMB', 'VB20, VB100, 4')])
  assert.deepEqual(boxStl('BLKMOV_D', { IN: 'VD20', OUT: 'VD100', N: 2 }), [ins('BMD', 'VD20, VD100, 2')])
})

test('box-stl: 表与时钟指令按手册参数顺序', () => {
  assert.deepEqual(boxStl('ATT', { DATA: 'VW100', TBL: 'VW200' }), [ins('ATT', 'VW100, VW200')])
  assert.deepEqual(boxStl('FIFO', { TBL: 'VW200', DATA: 'VW400' }), [ins('FIFO', 'VW200, VW400')])
  assert.deepEqual(boxStl('LIFO', { TBL: 'VW200', DATA: 'VW300' }), [ins('LIFO', 'VW200, VW300')])
  assert.deepEqual(boxStl('READ_RTC', { T: 'VB1930' }), [ins('TODR', 'VB1930')])
  assert.deepEqual(boxStl('SET_RTC', { T: 'VB1920' }), [ins('TODW', 'VB1920')])
  assert.throws(() => boxStl('ATT', { DATA: 'VW100' }), /缺少引脚值/)
})

test('box-stl: 非盒/未知指令/拼错引脚都必须抛错', () => {
  assert.throws(() => boxStl('LD', {}), /不是盒指令/)
  assert.throws(() => boxStl('NO_SUCH_BOX', {}), /未知指令/)
  assert.throws(() => boxStl('MOV_W', { IN: 'VW2' }), /缺少引脚值/)
  assert.throws(() => boxStl('MOV_W', { IN: 'VW2', OUT: 'VW4', FOO: 'x' }), /没有引脚 FOO/)
})
