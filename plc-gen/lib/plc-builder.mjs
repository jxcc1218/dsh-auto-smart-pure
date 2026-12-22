// lib/plc-builder.mjs
// ============================================================================
// 高层梯形图程序构造器 —— 让"自然语言 → PlcProgram 模型"可靠、可维护、可扩展。
//
// 目标:
//   1. 让 LLM/agent/CLI 用直观的声明式写法构造一个 PLC 程序(触点/线圈/置位复位/盒),
//      而不是手工拼 STL 指令串(易错)。
//   2. 自动把"逻辑"转成 MicroWIN 能画成 LAD 的 STL 结构(见 awl-import-breakthrough.md 黄金法则):
//      - 盒指令(TON/CTU/MOV 等)放在"主线链"上:触点 → 盒 → (A 触点 →) 后续;
//      - 置位/复位独立网络。
//   3. 产出是厂商无关的 PlcProgram(model.js),具体落盘由调用方选 adapter(smart200-awl / tia…)。
//
// 用法:
//   const { build, net, rung } = await import('./plc-builder.mjs')
//   const prog = build('电机控制', [
//     ob('程序块', [ net('启动', [ contact('I0.0'), coil('Q0.0') ]) ]),
//   ])
//   然后 smart200AwlAdapter.generate(prog) → .awl
// ============================================================================

import { parseAddr } from './model.js'

// 把 'I0.0'/'VW100'/'T37'/'C0'/'SM0.0' 解析为 model.point(若已是对象则原样)。
function addr(expr) {
  if (expr && typeof expr === 'object' && expr.area) return expr
  // 定时器/计数器/系统 SM 等特殊区
  let m = /^(T|C)(\d+)$/i.exec(String(expr))
  if (m) return { area: m[1].toLowerCase(), offset: parseInt(m[2], 10), type: 'int' }
  m = /^(SM)(\d+)\.(\d)$/i.exec(String(expr))
  if (m) return { area: 'sm', offset: parseInt(m[2], 10), bit: parseInt(m[3], 10), type: 'bool' }
  const p = parseAddr(expr)
  if (!p) throw new Error(`plc-builder: 无法解析地址 "${expr}"`)
  return p
}

/** 常开触点。 */
export function contact(expr) {
  return { mnemonic: 'LD', operands: [{ kind: 'point', point: addr(expr) }] }
}
/** 常闭触点(串在前一条件后用 AN;作网络首条时由 net() 规范成 LDN,见 normalizeLeadingInsn)。 */
export function contactNC(expr) {
  return { mnemonic: 'AN', operands: [{ kind: 'point', point: addr(expr) }] }
}
/** 输出线圈。 */
export function coil(expr) {
  return { mnemonic: '=', operands: [{ kind: 'point', point: addr(expr) }] }
}
/** 置位(独立网络结尾或主线链末)。 */
export function setBit(expr, n = 1) {
  return { mnemonic: 'S', operands: [{ kind: 'point', point: addr(expr) }, { kind: 'const', value: n }] }
}
/** 复位。 */
export function resetBit(expr, n = 1) {
  return { mnemonic: 'R', operands: [{ kind: 'point', point: addr(expr) }, { kind: 'const', value: n }] }
}
/** 常 ON / 常 OFF 系统位触点。 */
export function alwaysOn() { return contact('SM0.0') }
export function firstScan() { return contact('SM0.1') }

/** 盒指令(定时器/计数/传送/数学/比较等)。操作数是地址字符串/数字/布尔 或 已成型操作数对象。
 *  ★ 黄金法则:盒放在主线链上,前面用触点驱动(LD/AN…),故建议 rung([...触点, box(...), ...])。
 */
export function box(mnemonic, ...operands) {
  const list = operands.map((o) => {
    if (o && typeof o === 'object' && o.kind) return o // 已成型操作数(label/point/const)直接透传
    if (o && typeof o === 'object' && o.area) return { kind: 'point', point: o }
    if (typeof o === 'number' || typeof o === 'boolean') return { kind: 'const', value: o }
    return { kind: 'point', point: addr(o) } // 字符串地址
  })
  return { mnemonic, operands: list }
}

/** 与触点(串联,用于盒输出后串接其位/条件)。 */
export function and(expr) {
  return { mnemonic: 'A', operands: [{ kind: 'point', point: addr(expr) }] }
}
/** 与非触点(AN,串联常闭/取反条件,如泵健康=非故障)。 */
export function andNC(expr) {
  return { mnemonic: 'AN', operands: [{ kind: 'point', point: addr(expr) }] }
}
/** 或触点(并联)。 */
export function or(expr) {
  return { mnemonic: 'O', operands: [{ kind: 'point', point: addr(expr) }] }
}
/** 上升沿脉冲。 */
export function rise() { return { mnemonic: 'EU', operands: [] } }
export function fall() { return { mnemonic: 'ED', operands: [] } }

// ---------------------------------------------------------------------------
// 网络首条指令的位置规范化
//
// 依据(官方手册,非假说):docs/kb/manual/instructions/9.1-bit-logic.md:27
//   「网首用 LD/LDN,勿用 A/AN」—— 触点族里只有 LD/LDN 是「装载」(给逻辑栈顶起个新值),
//   A/AN/O/ON 都是「与/或已有栈顶」的串并联指令,没有前一条 LD 就没有可运算的栈顶。
//
// 症状(E4,主人上机实测样本 _verify\s112\单斗吸料控制.smart 能编译):
//   程序段 3 的 STL 是
//     Network 3
//     AN      I0.0
//     R       M0.2, 1
//   首条 AN 无装载起头 ⇒ 该程序段在 MicroWIN 里画不出梯形图(编译不报错,属静默缺陷)。
//   来源:spec 的 rung { kind:'nc' } 经 contactNC() 恒产出 AN,不区分位置。
//
// 规范化规则(只动「首条」,不碰 contactNC() 本身,网中间仍是 AN):
//   AN → LDN  两者 RLO 完全等价(常闭触点作首个条件)
//   A  → LD   同上(常开触点作首个条件;同类无装载起头,一并规范化)
//   O / ON    并联触点必须有前一条 LD 供「或」,首条无等价装载写法 ⇒ 报清晰错误,
//             而不是产出一段画不出、又不报错的 STL(宁可早失败)
// ---------------------------------------------------------------------------
const LEADING_CONTACT_FIX = { AN: 'LDN', A: 'LD' }

function normalizeLeadingInsn(insns, comment) {
  const list = insns || []
  const idx = list.findIndex((i) => i && i.mnemonic !== '//') // 跳过注释行
  if (idx < 0) return list
  const first = list[idx]
  const fixed = LEADING_CONTACT_FIX[first.mnemonic]
  if (fixed) {
    const out = list.slice()
    out[idx] = { ...first, mnemonic: fixed }
    return out
  }
  if (first.mnemonic === 'O' || first.mnemonic === 'ON') {
    const where = comment ? `网络「${comment}」` : '某网络'
    throw new Error(
      `plc-builder: ${where}的首条指令是 ${first.mnemonic}(并联触点),没有等价的装载写法 —— ` +
      `并联必须有前一条 LD/LDN 供「或」。若是本网唯一的常闭条件,请改用 contactNC()/kind:'nc'` +
      `(网络首条会自动规范成 LDN);若是并联分支,请先放一个 contact()/kind:'contact'。`,
    )
  }
  return list
}

/** 一个网络 = 名称/注释 + 指令序列(按主线链顺序)。首条触点按官方规则规范成 LD/LDN。 */
export function net(comment, insns) {
  return { name: '', comment, insns: normalizeLeadingInsn(insns, comment) }
}

/** 一个块(OB/SBR)。kind: 'OB'|'SBR'。OB 用 name + number '1';SBR 用 name + number 0..n */
export function block(kind, name, number, networks) {
  return { kind, name, number: String(number), networks }
}
export function ob(name, networks, number = '1') { return block('OB', name, number, networks) }
export function sbr(name, networks, number = 0) { return block('SBR', name, number, networks) }

/** 组装完整 PlcProgram。 */
export function build(title, blocks, opts = {}) {
  return { title, description: opts.description || '', blocks, symbols: opts.symbols || [] }
}

// 便捷:单常开触点 + 置位(自锁常用第一网)
export function setNetwork(comment, triggerExpr, outExpr) {
  return net(comment, [contact(triggerExpr), setBit(outExpr)])
}
export function resetNetwork(comment, triggerExpr, outExpr) {
  return net(comment, [contact(triggerExpr), resetBit(outExpr)])
}

export const plcBuilder = { contact, contactNC, coil, setBit, resetBit, box, and, or, rise, fall, net, block, ob, sbr, build, alwaysOn, firstScan, setNetwork, resetNetwork }
export default plcBuilder
