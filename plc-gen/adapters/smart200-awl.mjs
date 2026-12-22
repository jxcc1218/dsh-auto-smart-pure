// adapters/smart200-awl.mjs
// ============================================================================
// MicroWIN SMART .awl(STL 文本)生成适配器 —— 把 PlcProgram 中性模型渲染成 MicroWIN 能导入、
// 并渲染成梯形图(LAD)的 .awl 文件。
//
// 背景(权威依据):见 docs/project-requirements.md §4-§5。MicroWIN 导入 .awl 会把 LAD 可映射
// 指令画成梯形图(已实测:触点/线圈/TON/CTU/CTD/CTUD/MOV/比较)。格式照 refbase.awl(真实导出)。
//
// 模型约定:模型里每条指令是 STL 形状的助记符 + 操作数(如 LD / AN / = / TON / CTU / MOVW …)。
// 本适配器负责:① 组块(OB/SBR)→ ② 组网络(Network N)→ ③ 助记符列对齐渲染 → ④ GB18030/GBK 编码。
//
// 编码:MicroWIN .awl 为 GB18030/GBK(CRLF)。用 lib/gbk-encode.mjs(纯 Node 查表,零依赖)编码,支持中文。
// ============================================================================
import { encodeGBK } from '../lib/gbk-encode.mjs'
import { isMultiArity, stlEntry } from '../lib/stl-dict.mjs'
import { ladToStl } from '../lib/lad2stl.mjs'

// --- 助记符列对齐:STL 助记符宽度 ---
const MNEMONIC_COL = 7

// 每个程序块(OB/SBR/INT)真网之后、END 之前追加的空程序段数及其占位注释。
// 学习(MicroWIN 实测,主人给 加5空程序段.awl):MicroWIN 的 .awl **无法表达"纯空"程序段**——
// 纯 `Network N `(无任何内容)会被 MicroWIN 丢弃/不生成空段。要留可用的空白段,每段必须**至少带一行注释**
// (如 `// 预留`),MicroWIN 才会在导入时把它当作一个"内容仅注释"的程序段。主人确认空段注释写"预留"。
// 默认每块尾留 DEFAULT_TRAILING_EMPTY_SEGMENTS 段;可用 opts.trailingEmptySegments 覆盖(0=不留)。
const DEFAULT_TRAILING_EMPTY_SEGMENTS = 5
const TRAILING_EMPTY_COMMENT = '预留'

// area -> STL 前缀。I/Q/V/M/SM/S/L + 宽度字母;T(定时器)/C(计数器) 为裸编号。
// noPlus=true 时,数字立即数裸输出(不加 + 前缀,用于 SLW/SRW 的移位计数等)
function operandToText(op, noPlus = false) {
  if (!op) return ''
  if (op.kind === 'point') {
    const p = op.point
    const area = String(p.area).toUpperCase()
    if (area === 'T' || area === 'C') return `${area}${p.offset}`
    const widthCode = {
      bool: p.bit !== undefined ? '' : 'B',
      byte: 'B', word: 'W', dword: 'D', int: 'W', dint: 'D', real: 'R',
    }[p.type]
    if (p.bit !== undefined && p.type === 'bool') return `${area}${p.offset}.${p.bit}`
    return `${area}${widthCode || 'B'}${p.offset}`
  }
  if (op.kind === 'const') {
    const v = op.value
    if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE'
    if (typeof v === 'number') {
      // S7 立即数:负= -n;正= +n 默认,但部分指令(如移位计数 SLW 的 N)不要 '+' 前缀
      if (noPlus) return v < 0 ? '-' + Math.abs(v) : String(v)
      return (v < 0 ? '-' : '+') + Math.abs(v)
    }
    return String(v)
  }
  if (op.kind === 'label') return String(op.value)
  return ''
}

// 助记符的操作数列表渲染:单操作数直接;多操作数以 ", " 分隔(对照 TON T110, +30 / MOVW +0, VW1998)
// 注意:STL 中部分指令的立即数不加 '+' 前缀(如 SLW/SRW 的 N),由 dict 的 constPref:'none' 决定。
function insnToSTL(i) {
  const ops = (i.operands || []).filter((o) => o.kind !== 'blockStart' && o.kind !== 'blockEnd')
  const m = ladToStl(i.mnemonic)
  if (i.mnemonic === '//') return ops.map((o) => operandToText(o)).join(' ')
  if (ops.length === 0) return m
  const entry = stlEntry.get(m)
  const noPlus = entry && entry.constPref === 'none'
  if (ops.length === 1) return m + '  ' + operandToText(ops[0], noPlus)
  if (isMultiArity(m, ops.length)) return m + '  ' + ops.map((o) => operandToText(o, noPlus)).join(', ')
  return m + '  ' + ops.map((o) => operandToText(o, noPlus)).join(' ')
}

// 把助记符行排版成列对齐 "LD     I0.0"(助记符占 MNEMONIC_COL,不足补空格)
function padMnemonic(stl) {
  const sp = stl.indexOf(' ')
  if (sp < 0) return stl
  const mnem = stl.slice(0, sp)
  const rest = stl.slice(sp).trimStart()
  return mnem.padEnd(MNEMONIC_COL) + ' ' + rest
}

function renderNetwork(n, idx) {
  const lines = [`Network ${idx + 1} `]
  for (const insn of n.insns || []) {
    const stl = insnToSTL(insn)
    if (!stl) continue
    if (insn.mnemonic === '//') { lines.push(stl) } // 注释行
    else lines.push(padMnemonic(stl))
  }
  return lines
}

function renderBlock(b, emptySegs = DEFAULT_TRAILING_EMPTY_SEGMENTS) {
  const isOB = /^OB|^ob/.test(b.kind)
  const blockWord = isOB ? 'ORGANIZATION_BLOCK' : 'SUBROUTINE_BLOCK'
  const typeSuffix = isOB ? 'OB1' : (b.number ? `SBR${b.number.replace(/\D/g, '')}` : 'SBR0')
  // ★ OB 默认名必须是 MAIN(不是中文『程序块』):smart-engine 只认 `ORGANIZATION_BLOCK MAIN:OB1`,
  //   其它 OB 名(程序块/主程序/PROG/Main)会返回 ok=true、errorCount=0,但 result.pous 为空 ——
  //   整个程序被静默丢弃(E2:captain 2026-12-07 对照实验,OB=MAIN → POU=1/网络=6;其它 → POU=0/网络=0)。
  //   显式传 name(含中文)时仍原样保留,能力不回退。SBR 名不受影响(中文可用)。
  const name = b.name || (isOB ? 'MAIN' : `SBR_${b.number || 0}`)
  const lines = []
  lines.push(`${blockWord} ${name}:${typeSuffix}`)
  if (b.title !== undefined) lines.push(`TITLE=${b.title}`)
  else if (b.comment) lines.push(`TITLE=${b.comment}`)
  else lines.push('TITLE=')
  lines.push('BEGIN')
  let netIdx = 0
  for (const n of b.networks || []) {
    // 网络注释
    if (n.comment) lines.push(`// ${n.comment}`)
    lines.push(...renderNetwork(n, netIdx++))
  }
  // ★ 块尾空程序段(每段带一行注释才被 MicroWIN 识别,主人实测 2025-06)
  for (let k = 0; k < emptySegs; k++) {
    lines.push(`Network ${netIdx + 1} `, `// ${TRAILING_EMPTY_COMMENT}`)
    netIdx++
  }
  lines.push(isOB ? 'END_ORGANIZATION_BLOCK' : 'END_SUBROUTINE_BLOCK')
  return lines
}

// 编码为 GB18030/GBK 字节(CRLF)。中文块名/注释/符号名经 encodeGBK 查表编码。
function toGBKBytes(text) {
  return encodeGBK(text)
}

export const smart200AwlAdapter = {
  target: 'smart200-awl',
  describe: () =>
    '生成 MicroWIN SMART 的 .awl(STL 文本,GBK 编码,支持中文块名/注释),MicroWIN 导入后渲染成梯形图(LAD)。' +
    '支持:触点/线圈/TON/计数器(CTU/CTD/CTUD)/MOV/比较等 STL 指令(已 MicroWIN 实测可转 LAD)。',

  async generate(prog, opts = {}) {
    if (!prog || !prog.title) throw new Error('smart200-awl.generate: program.title required')
    const lines = []
    for (const b of prog.blocks || []) lines.push(...renderBlock(b, opts.trailingEmptySegments))
    // .awl 以块序列组织;title 放每个块 TITLE(与 MicroWIN 导出一致,块自含 title)
    let text = lines.join('\r\n')
    // 结尾换行
    text = text.replace(/\r?\n/g, '\r\n') + '\r\n'
    const bytes = toGBKBytes(text)
    const outName = opts.outName || (prog.title.replace(/[^\w\u4e00-\u9fa5-]+/g, '_') || 'program') + '.awl'
    return {
      files: [{ path: outName, bytes, content: text }],
      notes: [
        'MicroWIN 导入此 .awl 会把 LAD 可映射指令渲染成梯形图;触点/线圈/TON/CTU/CTD/CTUD/MOV/比较已实测。',
        '编码为 GB18030/GBK(CRLF),支持中文块名/注释/符号名。',
        '计数器需按 STL 栈约定:CTU=LD CU/LD R/CTU;CTD=LD CD/LD LD装载/CTD;CTUD=LD CU/LD CD/LD R/CTUD。',
      ],
    }
  },
}

export default smart200AwlAdapter
