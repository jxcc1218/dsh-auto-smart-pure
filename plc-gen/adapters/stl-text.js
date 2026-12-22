// adapters/stl-text.js
// ============================================================================
// 参考适配器：把中性模型渲染成人类/通用可读的 STL 风格文本。
// 作用：在不依赖任何厂商逆向的前提下，端到端验证【模型 → 适配器 → 文件】。
// S7-200 SMART / S7-1200 的 STL 源非常接近这种线性助记符序列，因此本文件
// 也是将来 smart200 适配器的“指令文本层”雏形（真正落 .smart 还需要格式层）。
// ============================================================================

import { validateProgram } from '../lib/model.js'

function pointToText(p) {
  let a = p.area.toUpperCase()
  if (a === 'DB') a = `DB${p.db}.DBX`
  return p.name || `${a}${p.offset}${p.bit !== undefined ? '.' + p.bit : ''}`
}

function insnText(i) {
  const parts = [i.mnemonic]
  for (const op of i.operands || []) {
    if (op.kind === 'point') parts.push(pointToText(op.point))
    else if (op.kind === 'const') parts.push(op.value === true ? 'TRUE' : op.value === false ? 'FALSE' : String(op.value))
    else if (op.kind === 'label') parts.push(String(op.value))
    else if (op.kind === 'blockStart') parts.push(`(${op.subKind || ''}`)
    else if (op.kind === 'blockEnd') parts.push(')')
  }
  return parts.join(' ')
}

function renderBlock(b) {
  const lines = [`// ${b.kind.toUpperCase()} ${b.name}  ${b.number || ''}`]
  for (const n of b.networks) {
    lines.push(`NETWORK ${n.name}${n.comment ? ' // ' + n.comment : ''}`)
    for (const insn of n.insns) lines.push('    ' + insnText(insn))
    lines.push('')
  }
  return lines.join('\n')
}

function renderSymbols(symbols) {
  if (!symbols || symbols.length === 0) return '// (no symbols)'
  const head = '// Symbol table'
  const rows = symbols.map((s) => {
    const addr = s.name
    let area = s.area.toUpperCase()
    if (area === 'DB') area = `DB${s.db}.DBX`
    return `${addr}  ${area}${s.offset}${s.bit !== undefined ? '.' + s.bit : ''}  // ${s.type}`
  })
  return [head, ...rows].join('\n')
}

export const stlTextAdapter = {
  target: 'stl-text',
  describe: () => '把中性程序模型渲染成 STL 风格纯文本源（.stl/.txt），无厂商依赖，用于验证流水线端到端。',

  async generate(prog) {
    const errs = validateProgram(prog)
    if (errs.length) throw new Error('invalid program:\n  ' + errs.join('\n  '))

    const out = [
      `// Title: ${prog.title}`,
      `// Description: ${prog.description || ''}`,
      '',
      renderSymbols(prog.symbols),
      '',
    ]
    for (const b of prog.blocks || []) out.push(renderBlock(b))

    return {
      files: [{ path: `${prog.title.replace(/[^\w\u4e00-\u9fa5-]+/g, '_') || 'program'}.stl`, content: out.join('\n') }],
      notes: ['STL 文本仅供核对逻辑；导入 MicroWIN SMART/TIA 仍需各自的工程文件层。'],
    }
  },
}

export default stlTextAdapter
