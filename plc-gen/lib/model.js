// lib/model.js
// ============================================================================
// PLC 程序【中性表示层】(neutral program representation)
//
// 目标：把“一份 PLC 程序”表达成与厂商/工具无关的纯 JSON 结构。
// AI / 上层调用者只需构造这个模型，再由某个“后端适配器”把它落成
// 具体工具能打开的文件（.smart / TIA 项目 / STL 文本 …）。
//
// 本文件只负责：类型定义（以 JSDoc + 校验函数形式）、模型不变量检查。
// 不含任何格式逆向或文件 IO —— 那些属于 adapters/。
// ============================================================================

/** @typedef {'smart200'|'tia1200'|'tia1500'} PlcTarget */

/**
 * 一个程序点（符号 / 地址引用）。S7 系列按“区 + 字节偏移 (+位)”寻址，
 * 兼顾符号名（TIA 优化 DB）与绝对地址（smart / S7 classic）。
 *
 * @typedef {Object} PlcPoint
 * @property {string} [name]        符号名（可选；TIA/符号寻址用）
 * @property {string} area          数据区：I / Q / M / V / DB / L / SM（小写亦可）
 * @property {number} [db]          DB 块号（area==='DB' 时有效）
 * @property {number} offset        字节偏移
 * @property {number} [bit]         位号 0-7（bool 用）
 * @property {string} type          数据类型：bool int dint real word dword byte string
 */

/**
 * 一个运算网络的指令序列。
 *
 * @typedef {Object} PlcNetwork
 * @property {string}  name        网络名
 * @property {string}  [comment]   注释
 * @property {Array<PlcInsn>} insns 指令序列
 */

/**
 * 一条指令 = 助记符 + 操作数（地址/符号/立即数/嵌套）。这是与
 * “梯形图图形坐标”解耦的线性中间形态；梯形图由适配器据此排版。
 *
 * @typedef {Object} PlcInsn
 * @property {string} mnemonic   如 LD A / = / TON / MOV_R / CALL
 * @property {Array<PlcOperand>} operands
 */

/**
 * 操作数：地址点、常量、或嵌套块起点/终点。
 *
 * @typedef {Object} PlcOperand
 * @property {string} kind       'point'|'const'|'blockStart'|'blockEnd'|'label'
 * @property {PlcPoint} [point]
 * @property {number|string|boolean} [value]
 * @property {string} [subKind]  blockStart/blockEnd 时：如 'TON'、'FOR'、'SR'
 */

/**
 * 一个可执行单元（组织块/程序块/子程序/中断）。
 *
 * @typedef {Object} PlcBlock
 * @property {string} kind        'OB'|'FC'|'FB'|'SBR'|'INT'  (smart 子程序用 SBR)
 * @property {string} [number]   OB/SBR 编号，如 '1'、'SBR_0'
 * @property {string} name        显示名
 * @property {Array<PlcNetwork>} networks
 */

/**
 * 完整程序模型。
 *
 * @typedef {Object} PlcProgram
 * @property {string}  title
 * @property {string}  [description]
 * @property {Array<PlcPoint>} symbols  符号/变量表
 * @property {Array<PlcBlock>} blocks
 * @property {Object}  [comms]          通信/连接配置（预留）
 */

const AREAS = ['i', 'q', 'm', 'v', 'db', 'l', 'sm']
const TYPES = ['bool', 'int', 'dint', 'real', 'word', 'dword', 'byte', 'string']

/** 校验一个 point，返回错误数组。 */
export function validatePoint(p) {
  const errs = []
  if (!p) return ['point is undefined']
  if (p.name !== undefined && (typeof p.name !== 'string' || !p.name)) errs.push('point.name invalid')
  if (!AREAS.includes(String(p.area).toLowerCase())) errs.push(`point.area "${p.area}" unsupported`)
  if (typeof p.offset !== 'number' || p.offset < 0) errs.push('point.offset must be a non-negative number')
  if (p.bit !== undefined && (p.bit < 0 || p.bit > 7)) errs.push('point.bit must be 0..7')
  if (!TYPES.includes(p.type)) errs.push(`point.type "${p.type}" unsupported`)
  if (String(p.area).toLowerCase() === 'db' && (typeof p.db !== 'number' || p.db < 1)) errs.push('point.db required for DB area')
  return errs
}

/** 校验一条指令。 */
export function validateInsn(i) {
  const errs = []
  if (!i || typeof i.mnemonic !== 'string' || !i.mnemonic) errs.push('insn.mnemonic required')
  if (i.operands) {
    for (const op of i.operands) {
      if (op.kind === 'point') errs.push(...validatePoint(op.point).map((e) => `operand: ${e}`))
    }
  }
  return errs
}

/** 校验一个网络。 */
export function validateNetwork(n) {
  const errs = []
  if (!n || typeof n.name !== 'string') errs.push('network.name required')
  if (!Array.isArray(n.insns) || n.insns.length === 0) errs.push('network.insns must be non-empty array')
  else for (const insn of n.insns) errs.push(...validateInsn(insn))
  return errs
}

/** 校验一个块。 */
export function validateBlock(b) {
  const errs = []
  if (!b || typeof b.name !== 'string') errs.push('block.name required')
  if (!['ob', 'fc', 'fb', 'sbr', 'int'].includes(String(b.kind).toLowerCase())) errs.push(`block.kind "${b.kind}" unsupported`)
  if (b.networks) for (const n of b.networks) errs.push(...validateNetwork(n))
  return errs
}

/** 整份程序做不变量检查；返回错误数组（空 = 合法）。 */
export function validateProgram(prog) {
  const errs = []
  if (!prog || typeof prog.title !== 'string') errs.push('title required')
  if (prog.symbols) for (const s of prog.symbols) errs.push(...validatePoint(s).map((e) => `symbol: ${e}`))
  if (prog.blocks) for (const b of prog.blocks) errs.push(...validateBlock(b))
  return errs
}

/**
 * 便捷：把 '.' 区域表达式解析为 point 形状。支持：
 *   'I0.0' / 'Q0.1' / 'M0.7'        → bool (bit 寻址)
 *   'VW10' 'VD20' 'MB5' 'QB1' 'I'区字节
 *   'DB3.DBX4.2' (TIA 风格 DB 位)    → db 点
 * 返回 null 表示无法解析。
 */
export function parseAddr(expr) {
  const s = String(expr).trim()
  // DB 位/字节: DB3.DBX4.2 或 DB3.DBB4
  let m = /^DB(\d+)\.DB([XBW]?)(\d+)(?:\.(\d))?$/i.exec(s)
  if (m) {
    const width = m[2].toUpperCase()
    return { area: 'db', db: parseInt(m[1], 10), offset: parseInt(m[3], 10), type: widthToType(width), bit: m[4] !== undefined ? parseInt(m[4], 10) : undefined }
  }
  // 位: I0.0 / Q0.1 / M1.7 / SM0.0
  m = /^(I|Q|M|V|SM|L)(\d+)\.(\d)$/i.exec(s)
  if (m) return { area: m[1].toLowerCase(), offset: parseInt(m[2], 10), bit: parseInt(m[3], 10), type: 'bool' }
  // 字节/字/双字（无 .bit）: VW10 / VD20 / MB5 / QW2 / SM0.1 无 bit 时按 byte
  m = /^(I|Q|M|V|SM|L)([XBW]?D?)(\d+)$/i.exec(s)
  if (m) return { area: m[1].toLowerCase(), offset: parseInt(m[3], 10), type: widthToType(m[2].toUpperCase()) }
  return null
}

function widthToType(w) {
  switch (w) {
    case 'X': return 'bool'
    case 'B': return 'byte'
    case 'W': return 'word'
    case 'D': return 'dint'
    default: return 'bool'
  }
}

export const model = { AREAS, TYPES, validatePoint, validateInsn, validateNetwork, validateBlock, validateProgram, parseAddr }
export default model
