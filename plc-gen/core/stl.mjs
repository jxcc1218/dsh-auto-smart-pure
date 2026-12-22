// core/stl.mjs
// ============================================================================
// 内核 · STL 渲染工具(工艺无关)
//
// 从 processes/中央供料/tools/gen-multicircuit.mjs 抽出(2026-09-14 架构重构 阶段1)。
// 抽出时**逐行原样搬运**,未改任何逻辑 —— 产物逐字节不变由测试守住。
// ============================================================================

/** STL 助记符列对齐(照 MicroWIN 导出格式:操作数从第 8 列开始) */
export function ins(mnemonic, operands) {
  const pad = ' '.repeat(Math.max(1, 7 - mnemonic.length))
  if (operands === undefined || operands === null || operands === '') return mnemonic
  return `${mnemonic}${pad}${operands}`
}

/** 向上对齐到 n 的整数倍(地址规划用) */
export function alignUp(v, n) {
  return Math.ceil(v / n) * n
}

/** 工作区偏移地址:`w0(c, off)` → `VW{workBaseNum+off}`(工艺无关小工具) */
export function w0(c, off) { return `VW${c.workBaseNum + off}` }
