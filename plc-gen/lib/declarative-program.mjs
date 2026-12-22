// lib/declarative-program.mjs
// ============================================================================
// 声明式程序规格(JSON) -> PlcProgram 中性模型。
// 从 tools/plc-program.mjs 抽出的共享核心，供 .awl 与 .smart 两个入口复用。
// ============================================================================
import { build, ob, sbr, net, contact, contactNC, coil, setBit, resetBit, box, and, or, rise, fall, alwaysOn, firstScan } from './plc-builder.mjs'
import { parseAddr } from './model.js'

// 字符串地址 -> point 对象(insn 原始指令兜底);若含操作数语义再细分。
export function addrOf(s) {
  // T/C 定时器/计数器
  let m = /^(T|C)(\d+)$/i.exec(s)
  if (m) return { area: m[1].toLowerCase(), offset: parseInt(m[2], 10), type: 'int' }
  const p = parseAddr(s)
  if (!p) throw new Error(`plc-program: 无法解析地址 "${s}"`)
  return p
}

export function rungToInsn(r) {
  switch (r.kind) {
    case 'contact': return contact(r.addr)
    case 'nc': return contactNC(r.addr)
    case 'coil': return coil(r.addr)
    case 'set': return setBit(r.addr, r.n !== undefined ? r.n : 1)
    case 'reset': return resetBit(r.addr, r.n !== undefined ? r.n : 1)
    case 'and': return and(r.addr)
    case 'or': return or(r.addr)
    case 'rise': return rise()
    case 'fall': return fall()
    case 'alwaysOn': return alwaysOn()
    case 'firstScan': return firstScan()
    case 'box': return box(r.mnemonic, ...(r.operands || []))
    // 原始 STL 指令(高级用):operands 传已成型操作数对象或字符串地址
    case 'insn': return { mnemonic: r.mnemonic, operands: (r.operands || []).map((o) => (o && typeof o === 'object' ? o : { kind: 'point', point: addrOf(o) })) }
    default: throw new Error(`plc-program: 未知 rung kind "${r.kind}"`)
  }
}

// 写法校验：同一 rung 内只有首位可以出现“新起 LD 链”的加载型元件。
// 实测事故：rung 内第二个 contact 会被编成第二条 LD 链，把前级串联逻辑整段切断；
// 生成器必须直接拒绝，而不是产出一个看似能编译的错误程序。
const LOAD_ONLY_AT_START = new Set(['contact', 'alwaysOn', 'firstScan'])

export function validateSpecRungs(spec) {
  const blocks = (spec && spec.blocks) || []
  for (let bi = 0; bi < blocks.length; bi++) {
    const b = blocks[bi] || {}
    const bname = b.name || (b.type === 'SBR' || b.type === 'sbr' ? `SBR_${b.number}` : 'MAIN')
    const networks = b.networks || []
    for (let ni = 0; ni < networks.length; ni++) {
      const nw = networks[ni] || {}
      const rungs = nw.rungs || []
      for (let ri = 0; ri < rungs.length; ri++) {
        const r = rungs[ri] || {}
        if (ri > 0 && LOAD_ONLY_AT_START.has(r.kind)) {
          const what = r.kind === 'contact'
            ? `contact(${r.addr ?? '?'})`
            : r.kind
          const fix = r.kind === 'contact'
            ? '串联请改用 { "kind": "and", "addr": "..." }，并联请用 { "kind": "or", "addr": "..." }'
            : 'alwaysOn/firstScan 只能作为 rung 第一条；后续串联请用 and'
          throw new Error(`plc-program: 块「${bname}」网络 ${ni + 1} 的第 ${ri + 1} 条 rung 使用了 ${what}；同一 rung 中第二个加载型元件会新起一条 LD 链，切断前级串联逻辑。${fix}。`)
        }
      }
    }
  }
}

export function buildFromSpec(spec) {
  validateSpecRungs(spec)
  const blocks = (spec.blocks || []).map((b) => {
    const networks = (b.networks || []).map((nw) => net(nw.comment || '', (nw.rungs || []).map(rungToInsn)))
    if (b.type === 'SBR' || b.type === 'sbr') return sbr(b.name || `SBR_${b.number}`, networks, b.number !== undefined ? Number(String(b.number).replace(/\D/g, '')) : 0)
    // ★ 未显式命名时默认 MAIN:smart-engine 只认 MAIN:OB1,其它名字会让整个 OB 被静默丢弃
    //   (见 adapters/smart200-awl.mjs renderBlock 注释)。显式 name(含中文)原样保留。
    return ob(b.name || 'MAIN', networks, b.number || '1')
  })
  return build(spec.title || 'program', blocks, { description: spec.description })
}
