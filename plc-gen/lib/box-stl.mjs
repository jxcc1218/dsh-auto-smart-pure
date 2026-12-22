// lib/box-stl.mjs
// ============================================================================
// 生成侧:用「数据框」写盒指令 → 已对齐的 STL 行(与 MicroWIN 导出一致)
//
// 生成器不再手拼 STL 操作数顺序(引脚顺序写反过一次就很难发现),统一走:
//   boxStl('TON', { topLabel: 'T37', PT: 'VW2102' })      → ['TON    T37, VW2102']
//   boxStl('SUB_I', { IN1: 'VW2', IN2: 'VW6', OUT: 'VW20' }) → ['MOVW   VW2, VW20', '-I     VW6, VW20']
// 返回**行数组**(算术族可能要两条),调用方用 ... / 直接放进数组即可。
//
// 规则(依据 lib/instructions.mjs 的同一张指令表,不再另立一份):
//   - 定时器/计数器:编号走 topLabel,单操作数 PT/PV ⇒ 'TON T37, PT' / 'CTU C0, PV'
//   - 算术/字逻辑(arith):LAD 三引脚 IN1/IN2/OUT,STL 两操作数 IN2,OUT(= OUT op IN2)
//       · IN1 与 OUT 同址 ⇒ 单条 op IN2, OUT
//       · IN2 与 OUT 同址:对称运算(ADD/MUL/AND/OR/XOR) ⇒ 单条 op IN1, OUT;
//         非对称运算(SUB/DIV)无法用两条 STL 表示 ⇒ 抛错
//       · 否则先 MOV IN1, OUT 再 op IN2, OUT(SUB/DIV 此时即 OUT = IN1 - IN2 / IN1 ÷ IN2)
//   - 就地转换(I_BCD/BCD_I):STL 只写 OUT,要求 IN 与 OUT 同址,否则抛错
//   - 其余盒:slots 按 STL 参数顺序排列,缺值直接抛错(不生成残缺 STL)
// ============================================================================
import { boxOf, INSTRUCTIONS, LAD2STL } from './instructions.mjs'
import { ins } from '../core/stl.mjs'

const norm = (v) => String(v == null ? '' : v).trim().toUpperCase()
const isEmpty = (v) => v == null || String(v).trim() === ''

function movFor(name) {
  if (/_R$/.test(name)) return LAD2STL.MOV_R
  if (/_B$/.test(name)) return LAD2STL.MOV_B
  if (/_(DI|DW)$/.test(name)) return LAD2STL.MOV_DW
  return LAD2STL.MOV_W
}

/** 对称运算:IN1 op IN2 = IN2 op IN1 */
function isSymmetric(name) {
  return /^(ADD|MUL|WAND|WOR|WXOR)_/.test(name)
}

function requireSlots(name, slots, op) {
  const missing = []
  slots.forEach((pin, i) => {
    if (pin && isEmpty(op[i])) missing.push(pin)
  })
  if (missing.length) {
    throw new Error('boxStl: ' + name + ' 缺少引脚值: ' + Array.from(new Set(missing)).join(', '))
  }
}

export function boxStl(name, fields = {}) {
  const def = INSTRUCTIONS[name]
  if (!def) throw new Error('boxStl: 未知指令 ' + name)
  if (def.kind !== 'box') throw new Error('boxStl: ' + name + ' 不是盒指令(kind=' + def.kind + ')')
  const stl = LAD2STL[name]
  if (!stl) throw new Error('boxStl: ' + name + ' 没有 STL 名')
  const box = boxOf(name, fields)
  const op = box.operands
  const slots = def.slots || []

  // 定时器/计数器:编号在盒顶,STL 是 <MNE> <T/C号>, <PT/PV>
  if (def.timer || def.counter) {
    if (isEmpty(box.topLabel)) throw new Error('boxStl: ' + name + ' 缺少 topLabel(定时器/计数器编号)')
    requireSlots(name, slots, op)
    return [ins(stl, box.topLabel + ', ' + op[0])]
  }

  // 就地转换:STL 只写一个操作数,IN 必须与 OUT 同址
  if (def.inPlace) {
    requireSlots(name, slots, op)
    const i = slots.indexOf('IN')
    const o = slots.indexOf('OUT')
    if (norm(op[i]) !== norm(op[o])) {
      throw new Error('boxStl: ' + name + ' 是就地转换,IN(' + op[i] + ') 必须与 OUT(' + op[o] + ') 同址')
    }
    return [ins(stl, op[o])]
  }

  // 算术/字逻辑:三引脚数据框 → 累加器式两操作数 STL
  if (def.arith) {
    requireSlots(name, slots, op)
    const [in1, in2, out] = op
    if (norm(in1) === norm(out)) return [ins(stl, in2 + ', ' + out)]
    if (norm(in2) === norm(out)) {
      if (isSymmetric(name)) return [ins(stl, in1 + ', ' + out)]
      throw new Error('boxStl: ' + name + ' 的 IN2 与 OUT 同址而 IN1 不同,STL ' + stl + ' IN2, OUT 无法表示 IN1 op IN2')
    }
    return [ins(movFor(name), in1 + ', ' + out), ins(stl, in2 + ', ' + out)]
  }

  // 其余盒:slots 即 STL 参数顺序
  requireSlots(name, slots, op)
  return [ins(stl, op.join(', '))]
}

export default boxStl
