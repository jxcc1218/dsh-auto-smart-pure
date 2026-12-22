/**
 * S7-200 SMART STL → LAD 结构树
 *
 * 依据 MicroWIN 的 LAD→STL 序列化规则(官方):LD/A/AN/O/ON 操作逻辑栈顶,
 * ALD/OLD 合并栈顶两层,LPS/LRD/LPP 存取栈。反推就是同一套栈语义的逆运算 ——
 * 谁的 TOS 是什么,就决定了触点怎么串并联。
 *
 * rung = 一行梯形图:{ branches: 左侧条件树, output: 右侧线圈或盒, pinTrees: 盒的引脚条件 }
 * 树节点:
 *   { kind:'contact', neg, addr, cmp }   常开/常闭;cmp 非空时为比较触点
 *   { kind:'edge', dir:'P'|'N' }         上升/下降沿
 *   { kind:'series', items:[] }          串联
 *   { kind:'parallel', items:[] }        并联
 *   { kind:'coil', form:'='|'S'|'R', addr, n }
 *   { kind:'box', mnemonic, operands:[] }
 *
 * ★ 两条语义(2026-12-11 用主人 _verify/电表.awl 实证,不是推测):
 *   1) 连续盒指令默认各自成支路 —— 每个盒的 EN 都来自当前栈顶,后一盒不继承前一盒的 ENO。
 *      依据:N6 的 ITD/DTR 四条之间没有 AENO,而主人 LAD 就是 4 条独立支路。
 *      只有 AENO 才把后一盒串在前一盒的 ENO 上。
 *   2) = L60.0 / = L63.7 是 MicroWIN 从 LAD 编译时自动插入的 EN 缓存位,LAD 里看不见。
 *      反推时只把条件记进 enCache,不出 rung;CALL 参数里出现该位 ⇒ 变成该引脚的独立条件树。
 */

import { ARITH_FROM_STL, STL_TO_LAD, TIMER_BOX_NAMES, callPinNames, timerMs } from './instructions.mjs'

// 触点族:LD / LDN / A / AN / O / ON / LDB= / AW<> / LDW>= ...
const RE_CONTACT = /^(LD|A|O)(N)?(B|W|D|R|I)?(=|<>|>=|<=|>|<)?$/

// MicroWIN 自动插入的 EN 缓存位(LAD 不可见)
const RE_EN_CACHE = /^L6[0-3]\.[0-7]$/

function normLine(s) {
  return String(s || '').replace(/\s+/g, ' ').trim()
}

/** 拆一行 STL:MNEMONIC 操作数;线圈行以 = 开头 */
function splitInsn(line) {
  const t = normLine(line)
  if (!t) return null
  if (t.startsWith('=')) return { mnemonic: '=', operands: t.slice(1).trim() }
  // 运算指令以符号开头:+R -R *R /R +I *D ...(原正则只认字母开头,导致 *R 整行被吞)
  const m = /^([A-Z][A-Z0-9_]*[=<>]*|[+\-*/][A-Z][A-Z0-9_]*)\s*(.*)$/.exec(t)
  if (!m) return null
  return { mnemonic: m[1], operands: m[2].trim() }
}

function ser(a, b) {
  if (!a) return b
  if (!b) return a
  const items = []
  if (a.kind === 'series') items.push(...a.items); else items.push(a)
  if (b.kind === 'series') items.push(...b.items); else items.push(b)
  return { kind: 'series', items }
}

function par(a, b) {
  if (!a) return b
  if (!b) return a
  const items = []
  if (a.kind === 'parallel') items.push(...a.items); else items.push(a)
  if (b.kind === 'parallel') items.push(...b.items); else items.push(b)
  return { kind: 'parallel', items }
}

function splitOperands(s) {
  const t = String(s || '').trim()
  if (!t) return []
  return t.split(',').map((x) => x.trim()).filter(Boolean)
}

function pinsOfIndex(k, lib) {
  // 库块引脚顺序统一来自 lib/instructions.mjs 的 LIBRARY_BLOCKS
  const arr = callPinNames(lib)
  const i = Number(k)
  return arr && arr[i] ? arr[i] : null
}

/** 结构相等:LAD 里同一个触点写两次(L63.7 与 L60.0 各存一份)仍是同一个触点 */
function sameTree(a, b) {
  if (a === b) return true
  if (!a || !b || a.kind !== b.kind) return false
  if (a.kind === 'contact') return !!a.neg === !!b.neg && a.addr === b.addr && (a.cmp || '') === (b.cmp || '')
  if (a.kind === 'edge') return a.dir === b.dir
  if (a.kind === 'series' || a.kind === 'parallel') {
    return a.items.length === b.items.length && a.items.every((x, i) => sameTree(x, b.items[i]))
  }
  return false
}

/** 一个网络(若干 STL 行) → rung 数组
 *
 * ★ 结构语义(2026-12-11/16 用主人 MicroWin 截图 + _verify/电表.awl 双向核对):
 *   - 同一条 LD 之后、**没有 AENO 隔开**的连续盒 ⇒ LAD 里是**并联支路**(共享同一个 EN 条件,画一条竖线分叉)。
 *     依据:N6 的四条 ITD/DTR 主人 LAD 是一个 SM0.0 分叉到 4 个盒;N8 的 3 个 MUL_R 同理。
 *   - 有 AENO ⇒ 下一盒串在前一盒的 ENO 上(N8 的第 3、4 个 MUL_R 串联)。
 *   - MicroWIN 把 MUL_R 盒存成 `MOVR A,B` + `*R C,B` 两条 ⇒ 反推合回一个三引脚盒。
 */
export function buildRungs(lines, callMap) {
  const rungs = []
  const stack = []
  let tos = null
  let curEn = null
  let branches = []          // [{ items: [box, ...] }] 同 EN 下的并联支路;AENO 往最后一条追加
  let aeno = false
  const enCache = {}

  const mkBranch = (b) => (b.items.length === 1 ? b.items[0] : { kind: 'series', items: b.items })
  const flush = () => {
    if (!branches.length) { branches = []; curEn = null; aeno = false; return }
    for (const b of branches) for (const it of b.items) if (it.kind === 'box' && curEn) it._enLive = true
    let output
    if (branches.length === 1) output = mkBranch(branches[0])
    else output = { kind: 'parallel', items: branches.map(mkBranch) }
    rungs.push({ branches: curEn, output, pinTrees: null })
    branches = []
    curEn = null
    aeno = false
  }

  const pushBox = (box) => {
    const lastBranch = branches[branches.length - 1]
    const lastBox = lastBranch && lastBranch.items[lastBranch.items.length - 1]
    // ① MOVR(A,B) 紧跟算术盒(C,B) ⇒ 合回一个三引脚盒(先搬后乘 = MUL_R)
    // 判据用**原始 STL 名**(盒子可能已被改名为 MOV_R;算术盒也要先看未改名的)
    const lbStl = lastBox && lastBox.kind === 'box' ? (lastBox._stl || lastBox.mnemonic) : null
    if (lbStl === 'MOVR' && box.kind === 'box' && ARITH_FROM_STL[box.mnemonic]) {
      const dst = lastBox.operands[1]
      const d2 = box.operands[1]
      if (dst && d2 && String(dst).toUpperCase() === String(d2).toUpperCase()) {
        lastBranch.items[lastBranch.items.length - 1] = arithBox(box.mnemonic, lastBox.operands[0], box.operands[0], d2)
        return
      }
    }
    // ② 单独的 `*R IN1, OUT` ⇒ LAD 三引脚盒:IN1=IN1, IN2=OUT, OUT=OUT
    //    (依据:主人截图 N7 是 IN1=0.1 / IN2=VD7424 / OUT=VD7424)
    if (box.kind === 'box' && ARITH_FROM_STL[box.mnemonic]) {
      const o = box.operands[1]
      box = arithBox(box.mnemonic, box.operands[0], o, o)
    }
    // 显示名:STL 助记符 → MicroWin LAD 盒名(判据都在上面用原始名做完)
    const rawMn = box.mnemonic
    if (STL_TO_LAD[rawMn]) { box._stl = rawMn; box.mnemonic = STL_TO_LAD[rawMn] }
    if (aeno && lastBranch) { lastBranch.items.push(box); aeno = false; return }
    if (branches.length && curEn !== tos) flush()
    if (!branches.length) curEn = tos
    branches.push({ items: [box] })
    aeno = false
  }

  for (const raw of lines) {
    const ins = splitInsn(raw)
    if (!ins) continue
    const mn = ins.mnemonic

    if (mn === 'ALD') { const l = stack.shift(); tos = ser(l, tos); continue }
    if (mn === 'OLD') { const l = stack.shift(); tos = par(l, tos); continue }
    if (mn === 'LPS') { stack.unshift(tos); continue }
    if (mn === 'LRD') { tos = stack.length ? stack[0] : tos; continue }
    if (mn === 'LPP') { tos = stack.length ? stack.shift() : tos; continue }

    if (mn === 'AENO') { aeno = true; continue }
    if (mn === 'NOT') { tos = { kind: 'not', inner: tos }; continue }

    if (mn === '=' || mn === 'S' || mn === 'R') {
      const ops = splitOperands(ins.operands)
      const addr = ops[0] || ''
      if (mn === '=' && RE_EN_CACHE.test(addr)) { enCache[addr] = tos; continue }
      flush()
      rungs.push({ branches: tos, output: { kind: 'coil', form: mn, addr, n: ops[1] || '' }, pinTrees: null })
      continue
    }

    if (mn === 'EU' || mn === 'ED') {
      tos = ser(tos, { kind: 'edge', dir: mn === 'EU' ? 'P' : 'N' })
      continue
    }

    if (RE_CONTACT.test(mn)) {
      const m = RE_CONTACT.exec(mn)
      // LD L60.0 ⇒ 取回缓存的条件树(LAD 里就是那个触点本身)
      if (m[1] === 'LD' && enCache[ins.operands]) { tos = enCache[ins.operands]; continue }
      // 比较触点的 LAD 写法:>=W 显示成 >=I(T160 是整数)、>=D/>=R/>=B 各自后缀
      const width = m[3] || ''
      const op = m[4] || ''
      const cmp = op ? op + ({ B: 'B', W: 'I', D: 'D', R: 'R', I: 'I' }[width] || '') : ''
      const node = { kind: 'contact', neg: !!m[2], addr: ins.operands, cmp }
      if (m[1] === 'LD') {
        if (branches.length) flush()
        if (tos) stack.unshift(tos)
        tos = node
      } else if (m[1] === 'A') { tos = ser(tos, node) }
      else { tos = par(tos, node) }
      continue
    }

    // 其余一律当盒指令
    const ops = splitOperands(ins.operands)
    let box = { kind: 'box', mnemonic: mn, operands: ops }
    // 定时器盒:第一个操作数是**盒编号**(`TON T160, 15` 的 T160),MicroWin 画在盒正上方;
    // 时基由编号决定(TON/TOF:T37–T63/T101–T255=100 ms …),右下角脚注显示 `100 ms`。
    if (TIMER_BOX.test(mn) && box.operands.length >= 2) {
      box.topLabel = box.operands[0]
      box.operands = box.operands.slice(1)
      const ms = timerMs(mn, box.topLabel)
      if (ms) box.footLabel = ms
    }
    if (mn === 'CALL') {
      const tgt = ops[0]
      const lib = (callMap || {})[tgt]
      if (lib) {
        // CALL SBR26, Mode, Baud, ... 对应 LAD 里的 MBUS_CTRL 盒。
        // CALL 参数表不含 EN(EN 来自能流)⇒ 首位补 '' 让 operands 与引脚槽对齐。
        const rest = ops.slice(1)
        const vals = ['']
        const pt = {}
        rest.forEach((v, i) => {
          if (enCache[v]) { pt[i + 1] = enCache[v]; vals.push('') }
          else vals.push(v)
        })
        box = { kind: 'box', mnemonic: lib, operands: vals, callTarget: tgt }
        const named = {}
        for (const k in pt) {
          const pk = pinsOfIndex(k, lib) || ('pin' + k)
          named[pk] = pt[k]
        }
        const pinTrees = Object.keys(named).length ? named : null
        if (pinTrees) box.pinTrees = pinTrees
      } else {
        box = { kind: 'box', mnemonic: 'CALL', operands: ops, callName: tgt }
      }
    }
    pushBox(box)
  }
  flush()
  return rungs
}

// ── 算术盒的还原 ───────────────────────────────────────────────
// MicroWIN 存盘时把 LAD 的 MUL_R / DIV_R / ADD_R / SUB_R 盒编译成两条 STL:
//     MOVR IN1, OUT      <- 先搬 IN1
//     *R   IN2, OUT      <- 再就地算 (OUT = OUT op IN2)
// 所以单看 STL 会画成两个盒,而主人 LAD 里是一个三引脚盒。反推时必须合回去,
// 否则图形与他的梯形图对不上(主人 m13974 明确要求:一模一样,不许自己改)。
// 定时器盒名集合与 STL→LAD 显示名表都在 lib/instructions.mjs(单一真相源)
const TIMER_BOX = new RegExp('^(' + TIMER_BOX_NAMES.join('|') + ')$')

function arithBox(mn, a, b, o) {
  // _stl 记住原始 STL 助记符(判据要用它)
  return { kind: 'box', mnemonic: ARITH_FROM_STL[mn], operands: [a, b, o], _stl: mn }
}
/** 把 .awl 文本拆成 块 → 网络 → 行 */
export function parseAwl(text, opts) {
  const callMap = (opts && opts.callMap) || null
  const lines = String(text).split(/\r?\n/)
  const blocks = []
  let block = null
  let net = null
  for (const raw of lines) {
    const t = normLine(raw)
    const mb = /^(ORGANIZATION_BLOCK|SUBROUTINE_BLOCK|INTERRUPT_BLOCK)\s+(.+?)(?::(\S+))?$/.exec(t)
    if (mb) {
      block = { kind: mb[1], name: mb[2], type: mb[3] || '', title: '', networks: [] }
      blocks.push(block); net = null
      continue
    }
    if (t.startsWith('TITLE=')) { if (block) block.title = t.slice(6); continue }
    if (t === 'BEGIN') continue
    if (t.startsWith('END_')) { if (net) { net.rungs = buildRungs(net.lines, callMap); block.networks.push(net); net = null } continue }
    const mn = /^Network\s+(\d+)\s*$/.exec(t)
    if (mn) {
      if (net) { net.rungs = buildRungs(net.lines, callMap); block.networks.push(net) }
      net = { no: Number(mn[1]), comment: [], lines: [], rungs: [] }
      continue
    }
    if (!net) continue
    if (t.startsWith('//')) { net.comment.push(t.replace(/^\/\/\s?/, '')); continue }
    if (t) net.lines.push(t)
  }
  if (net && block) { net.rungs = buildRungs(net.lines, callMap); block.networks.push(net) }
  return blocks
}

export default { buildRungs, parseAwl }
