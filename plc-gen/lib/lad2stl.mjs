// lib/lad2stl.mjs
// ============================================================================
// LAD 指令名 → MicroWIN .awl(STL)助记符。
//
// 表本身已并进 lib/instructions.mjs(指令模块表,单一真相源)—— 那里一条指令一条定义,
// 同时给出显示名、引脚名、STL 名;本文件只保留历史入口(ladToStl / LAD2STL)。
//
// 数学(STL 用符号前缀 +I/-I/*I//I,且为两操作数 IN1,OUT;LAD 的 ADD_I 三操作数在模型里也写成
// 两操作数 IN1,OUT,语义 OUT=IN1±*/OUT —— 见 project-requirements 决策,勿自动展开成 MOV+ADD):
//   ADD_I -> +I   SUB_I -> -I   MUL_I -> *I   DIV_I -> /I
//   ADD_DI-> +D ... (同上 D/R 后缀)
// 传送: LAD MOV_B -> STL MOVB,MOV_W -> MOVW,MOV_DW -> MOVDW,MOV_R -> MOVR(官方写作 MOVR,无下划线)
// 命名仅字母大小写/下划线差异类也在此归一。
// ============================================================================

import { LAD2STL as _LAD2STL } from './instructions.mjs'

export const LAD2STL = _LAD2STL

/** LAD 名 -> STL 名;若不在表则原样返回(视为已 STL 名)。 */
export function ladToStl(name) {
  return LAD2STL[name] || name
}

export default ladToStl
