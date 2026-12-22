// tools/gen-variant-1f6h4c.mjs
// ============================================================================
// 中央供料变体生成器:1 风机(1 用 1 备) + 6 料斗 + 4 截料阀
// ============================================================================
// 方法:**从主人实测模板 .awl 剪裁/变换**(指令级忠实,不凭记忆重写)。
// 模板:samples/中央供料/中央供料系统基础工艺/中央供料系统基础工艺程序.awl(1780 行,11 块)
//
// 变换规则(依据 process-中央供料.md 的内存规划):
//   保留 1# 回路,整体删除 2# 回路;料斗 8→6;截料阀 8→4。
//   ─ INPUT_TABLE:  保留 N1(初始化)+N2..N7(料斗1-1..1-6);删 N10..N18(2# 八网)
//   ─ MAIN:         N1..N4 保留;删 N5(2#派发)/N7(2#拷贝);N6 1#拷贝剪到 6 分支
//   ─ AUTO_RUN:     保留,但 16 个 .4 位剪到 6 个(V110/130/150/170/190/210.4)
//   ─ CUR_0:        保留;N1/N10/N11 的 8 分支剪到 6(S0.0..S0.5/M2.0..2.5/V10.0..10.5)
//   ─ I_O:          N1 1#膜片剪到 6;N3 1#截料只留 j1..j4(Q2.0..Q2.3);
//                   删 N2(2#膜片)/N4(2#截料)/N6(2#破真空)/N8(2#风机)/N12/N13(2#除尘);
//                   N5 1#破真空 保留;N7 1#风机 保留;N9 备用 保留;N10/N11 1#除尘 保留
//   ─ ALM:          保留全部;缺料判据 VD14(V12..15) 保留(92 位区域不变,含扩展)
//   ─ RTC 四块/初始化:原样保留(初始化 FIFO 表头照旧,2# 表头字保留无害)
//   ─ 2# 专属信号(I1.x/V270..410/S4.x/M3.x/M14.1/V2300/T40系列/C1/Q9.1/9.3/9.5/9.6(2#部分)) 随块删除
//   ─ 备用风机 Q9.6 = M15.0(1#替换) 保留(M15.1 随 2# 删除)
// 输出:GBK/CRLF .awl,不写 .smart(导入/编译由主人 MicroWIN 做)
// ============================================================================
import { readFileSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { encodeGBK } from '../lib/gbk-encode.mjs'

const __dirname = dirname(fileURLToPath(import.meta.url))
const SRC = join(__dirname, '..', 'samples', '中央供料', '中央供料系统基础工艺', '中央供料系统基础工艺程序.awl')

const text = new TextDecoder('gb18030').decode(readFileSync(SRC))
const L = text.split('\r\n')

// ---------- 工具:取块行区间(含 BEGIN..END 前一行) ----------
function blockRange(name) {
  const s = L.findIndex((x) => x.startsWith(`SUBROUTINE_BLOCK ${name}:`) || x.startsWith(`ORGANIZATION_BLOCK ${name}:`))
  const e = L.findIndex((x, i) => i > s && (x.startsWith('END_SUBROUTINE_BLOCK') || x.startsWith('END_ORGANIZATION_BLOCK')))
  return [s, e]
}
function netRange(startLine, netNo) {
  // 返回 [net头行, 下一net头行或块END行)。注意 .awl 的 "Network N " 带尾随空格,不能用 trim 比较
  const s = L.findIndex((x, i) => i >= startLine && /^Network \d+ $/.test(x) && parseInt(x.slice(8), 10) === netNo)
  if (s < 0) return null
  let e = s + 1
  while (e < L.length && !/^Network \d+ $/.test(L[e]) && !L[e].startsWith('END_')) e++
  return [s, e]
}
function cutNet(startLine, netNo) {
  const r = netRange(startLine, netNo)
  if (!r) throw new Error(`net ${netNo} not found from ${startLine}`)
  L.splice(r[0], r[1] - r[0])
}

// 把某块的某网从 N 支剪到 keep 支:抽各支体,按 LPS+(keep-1)×LRD+LPP 骨架重建,保留网头/注释行与尾随空行
function trimBranchesTo(blockName, netNo, keep) {
  const [bs] = blockRange(blockName)
  let be = bs; while (!L[be].startsWith('END_')) be++
  const r = netRange(bs, netNo)
  if (!r) throw new Error(`${blockName} net ${netNo} not found`)
  const [ns, ne] = r
  // 1) 抽各支:从网头之后扫到网尾,按连接器(LPS/LRD/LPP)分段;注释行跟随其后的连接器支
  const head = [L[ns]]  // ★ 网头行("Network N ")必须保留
  const branches = []   // [{conn:'LPS'|'LRD'|'LPP', body:[...]}]
  let cur = null
  let seenFirstConn = false
  const pendingComments = []
  for (let i = ns + 1; i < ne; i++) {
    const raw = L[i]
    const t = raw.trim()
    if (/^(LPS|LRD|LPP)$/.test(t)) {
      seenFirstConn = true
      cur = { conn: t, body: [...pendingComments] }
      pendingComments.length = 0
      branches.push(cur)
      continue
    }
    if (!seenFirstConn) { head.push(raw); continue }
    if (t.startsWith('//')) { pendingComments.push(raw); continue }  // 注释悬挂到下一支
    if (cur) cur.body.push(raw)
  }
  // 网尾悬挂注释(无后续支)归还到最后一支尾
  if (pendingComments.length && branches.length) branches[branches.length - 1].body.push(...pendingComments)
  else if (pendingComments.length) head.push(...pendingComments)
  if (branches.length === 0) throw new Error(`${blockName} N${netNo}: 未找到分支结构`)
  // 去掉每支尾部全空行,记录整体尾空行
  const trailingBlanks = []
  while (branches[branches.length - 1].body.length && branches[branches.length - 1].body[branches[branches.length - 1].body.length - 1].trim() === '') {
    trailingBlanks.push(branches[branches.length - 1].body.pop())
  }
  if (branches.length < keep) throw new Error(`${blockName} N${netNo}: 分支数 ${branches.length} < keep ${keep}`)
  // 分支分类:料斗支(body 含 A S0.x)取前 keep 个;收尾支(含 XORD / R M14.0 / R C0 等网级复位)无条件保留
  const isTailBranch = (br) => br.body.some((x) => /XORD|R      M14\.0|R      C0/.test(x))
  const hopperBranches = branches.filter((br) => !isTailBranch(br))
  const tailBranches = branches.filter(isTailBranch)
  if (hopperBranches.length < keep) throw new Error(`${blockName} N${netNo}: 料斗支 ${hopperBranches.length} < keep ${keep}`)
  const kept = hopperBranches.slice(0, keep).concat(tailBranches)
  // 2) 重建:料斗支 LPS + (keep-1)×LRD + LPP 闭合;收尾支(XORD/R M14.0/R C0 等网级复位)
  //        的 body 平铺在 LPP 之后(原程序里它们经 LRD/LPP 执行,语义=无条件执行,平铺等价)
  const out = []
  head.forEach((x) => out.push(x))
  const hopperKept = hopperBranches.slice(0, keep)
  hopperKept.forEach((br, k) => {
    const conn = k === 0 ? 'LPS' : (k === keep - 1 ? 'LPP' : 'LRD')
    out.push(conn)
    br.body.forEach((x) => out.push(x))
  })
  tailBranches.forEach((br) => { br.body.forEach((x) => out.push(x)) })
  trailingBlanks.forEach((x) => out.push(x))
  // 3) 写回
  L.splice(ns, ne - ns, ...out)
}

// ---------- 1) INPUT_TABLE:删 1-7/1-8(N8/N9) + 2# 的 N10..N18 ----------
let [s, e] = blockRange('INPUT_TABLE')
// 从后往前删,避免行号漂移
for (const n of [18, 17, 16, 15, 14, 13, 12, 11, 10, 9, 8]) cutNet(s, n)

// ---------- 1b) 删除 CUR_1 整块(2# 回路) ----------
{
  const [c1s] = blockRange('CUR_1')
  // 找到块 END 行(含)及其后空行
  let e1 = c1s
  while (!L[e1].startsWith('END_SUBROUTINE_BLOCK')) e1++
  let delEnd = e1 + 1
  while (delEnd < L.length && L[delEnd].trim() === '') delEnd++
  L.splice(c1s, delEnd - c1s)
}

// ---------- 2) MAIN:删 N5(2#派发)、N7(2#拷贝);N6 剪到 6 支 ----------
;[s, e] = blockRange('MAIN')
for (const n of [7, 5]) cutNet(s, n)
trimBranchesTo('MAIN', 6, 6)

// ---------- 3) AUTO_RUN:16 个 .4 → 6 个(删 V230.4/V250.4/V270.4/V290.4/V310.4/V330.4/V350.4/V370.4/V390.4/V410.4 行) ----------
{
  const drop = /^S      V(230|250|270|290|310|330|350|370|390|410)\.4, 1$|^R      V(230|250|270|290|310|330|350|370|390|410)\.4, 1$/
  for (let i = L.length - 1; i >= 0; i--) if (drop.test(L[i].trim())) L.splice(i, 1)
}

// ---------- 4) CUR_0:N1/N10/N11/N12 的 8 料斗支剪到 6(专用重写,结构逐字取自模板) ----------
// 这 4 个网是"无条件首段 + 8 料斗支 + LPP + 无条件尾段"结构,通用剪支函数无法安全处理,故整体重写。
{
  // 6 支骨架(照模板链形):LPS → pre → //1支1 → LRD //2..6支6 → LRD XORD(若收尾含) → LPP → R M14.0 等
  // 模板里 8 支链的最后一个连接器是 LPP(第8支头),剪到 6 支后该 LPP 后移:支6 用 LRD,收尾后统一 LPP。
  const b = (n) => n - 1
  const branchNet = (headLines, preLines, mkBranch, tailLines) => {
    const out = ['Network 1 ', ...headLines, 'LPS', ...preLines]
    for (let n = 1; n <= 6; n++) {
      if (n > 1) out.push('LRD')
      out.push(`//${n}`)
      mkBranch(n).forEach((x) => out.push(x))
    }
    out.push('LPP', ...tailLines)
    return out
  }
  const mkN1 = (n) => [`A      S0.${b(n)}`, `R      M2.${b(n)}, 1`]
  const mkN10 = (n) => [`A      S0.${b(n)}`, 'EU', `S      V10.${b(n)}, 1`, `R      M2.${b(n)}, 1`]
  const mkPlain = (n) => [`A      S0.${b(n)}`, `R      M2.${b(n)}, 1`]
  const nets6 = {
    // N1 模板:LPS / R T37,3 / R C0,1 / 8支 / //9 LRD XORD / LPP R M14.0 → pre=[R T37,R C0], tail=[XORD,R M14.0]
    1: branchNet(['LDD<>  SD0, +0', 'AN     V2100.4', 'AN     T101'],
      ['R      T37, 3', 'R      C0, 1'], mkN1,
      ['XORD   SD0, SD0', 'R      M14.0, 1']),
    // N10 模板:LPS / R T37,3 / 8支(EU+S V10.x) / LPP XORD R C0 R M14.0
    10: branchNet(['LD     V2100.2', 'A      M14.0', 'A      C0'],
      ['R      T37, 3'], mkN10,
      ['XORD   SD0, SD0', 'R      C0, 1', 'R      M14.0, 1']),
    // N11 模板:LPS / R T37,3 / R C0,1 / 8支 / LPP XORD R M14.0
    11: branchNet(['LD     T37', 'AN     M14.0'],
      ['R      T37, 3', 'R      C0, 1'], mkPlain,
      ['XORD   SD0, SD0', 'R      M14.0, 1']),
    // N12 模板:LD SM0.0 / LPS A V2100.0 TON T101,33 / LPP A T101 AN V2100.4 EU / LPS R T37,3 R C0,1 / 8支 / LPP XORD R M14.0
    // ★ 触发沿 = EU(上升沿):主人 2025-09-10 实测更正(原 ED 有误),勿改回
    12: branchNet(['LD     SM0.0', '', 'LPS', 'A      V2100.0', 'TON    T101, 33', '', 'LPP', 'A      T101', 'AN     V2100.4', 'EU'],
      ['R      T37, 3', 'R      C0, 1'], mkPlain,
      ['XORD   SD0, SD0', 'R      M14.0, 1']),
  }
  for (const [netNoStr, content] of Object.entries(nets6)) {
    const netNo = parseInt(netNoStr, 10)
    const [bs] = blockRange('CUR_0')
    const r = netRange(bs, netNo)
    if (!r) throw new Error(`CUR_0 N${netNo} not found`)
    L.splice(r[0], r[1] - r[0], ...content)
  }
}

// ---------- 5) I_O:删 2# 各网;N1 剪到 6;N3 只留 j1..j4 ----------
{
  const [io] = blockRange('I_O')
  for (const n of [13, 12, 8, 6, 4, 2]) cutNet(io, n)
  // N1(1#膜片)剪到 6 支(重建骨架,无需手工修栈)
  trimBranchesTo('I_O', 1, 6)
  // N3 1#截料:双层嵌套网(外层 j 链 + 每支内层 LPS..LPP),通用剪支函数不适用。
  // 用注释标记法:删 //j5 起到网尾,再把 //j4 支的连接头 LRD 改 LPP(闭合外层链)
  {
    const [ios] = blockRange('I_O')
    let ioe2 = ios; while (!L[ioe2].startsWith('END_')) ioe2++
    const r = netRange(ios, 3)
    const iJ5 = L.slice(r[0], r[1]).findIndex((x) => x.includes('//j5'))
    if (iJ5 < 0) throw new Error('//j5 marker not found')
    const startAbs = r[0] + iJ5
    // 删 //j5..网尾(保留网尾空行前的结构:删到 r[1]-1)
    L.splice(startAbs, (r[1] - 1) - startAbs)
    // //j4 支头:找 //j4 注释行的下一非空行(应为 LRD),改 LPP
    const iJ4 = L.findIndex((x, i) => i >= r[0] && x.includes('//j4'))
    if (iJ4 < 0) throw new Error('//j4 marker not found')
    let k = iJ4 + 1
    while (k < ioe2 && L[k].trim() === '') k++
    if (L[k].trim() !== 'LRD') throw new Error(`//j4 connector is ${L[k].trim()}, expect LRD`)
    L[k] = 'LPP'
  }
  // 重编号:上面删网后 I_O 的 Network 号会跳号 —— 需重排为连续
  renumberNets(blockRange('I_O')[0])
}

// ---------- 5b) 清 1# 回路中对 2# 的残余引用 ----------
{
  // ⓪ 删除对已删块(CUR_1=SBR3)的 CALL——删块后 MAIN 里会残留调用,编译报错37
  {
    const [ms] = blockRange('MAIN')
    let me = ms; while (!L[me].startsWith('END_')) me++
    for (let i = me - 1; i >= ms; i--) {
      if (/^CALL   SBR3\b/.test(L[i])) L.splice(i, 1)
    }
  }
  // ① I_O 备用风机网:Q9.6 = M15.0 OR M15.1 → 只留 M15.0(删 "O      M15.1")
  for (let i = L.length - 1; i >= 0; i--) if (L[i].trim() === 'O      M15.1') L.splice(i, 1)
  // ② ALM 绿灯:V2100.0 O V2300.0 → 只留 V2100.0(删 "O      V2300.0")
  for (let i = L.length - 1; i >= 0; i--) if (L[i].trim() === 'O      V2300.0') L.splice(i, 1)
  // ③ 初始化块:删 2# FIFO 表头网(含 FILL VW2200/MOVW +100,VW2200 的 Network)
  {
    const [is] = blockRange('初始化')
    const seg = L.slice(is, is + 40)
    const kF = seg.findIndex((x) => x.includes('FILL   +0, VW2200'))
    if (kF >= 0) {
      // 从该网 Network 头删到块尾(2# 是最后一个网,保留 END_SUBROUTINE_BLOCK)
      let netStart = is + kF
      while (netStart > is && !/^Network \d+ $/.test(L[netStart])) netStart--
      let delEnd = is + kF
      while (delEnd < L.length && !L[delEnd].startsWith('END_SUBROUTINE_BLOCK')) delEnd++
      L.splice(netStart, delEnd - netStart)
    }
  }
}

// ---------- 6) 通用:重编号某块的 Network(从块头扫到 END) ----------
function renumberNets(fromLine) {
  const [, end] = blockRangeLatest(fromLine)
  let n = 0
  for (let i = fromLine; i < end; i++) {
    if (/^Network \d+ $/.test(L[i])) { n++; L[i] = `Network ${n} ` }
  }
}
function blockRangeLatest(fromLine) {
  let e = fromLine
  while (e < L.length && !L[e].startsWith('END_')) e++
  return [fromLine, e]
}

// ---------- 7) 全局重编号所有块(删除/剪枝后 Net 号全重排) ----------
{
  const heads = []
  L.forEach((x, i) => { if (/^(ORGANIZATION_BLOCK|SUBROUTINE_BLOCK)/.test(x)) heads.push(i) })
  for (const h of heads) renumberNets(h)
}

// ---------- 8) 更新 MAIN 标题注释(风机数/料斗数) ----------
{
  const mi = L.findIndex((x) => x.startsWith('ORGANIZATION_BLOCK MAIN:'))
  if (mi >= 0 && L[mi + 1] === 'TITLE=中央供料系统基础工艺程序') {
    L[mi + 1] = 'TITLE=中央供料变体:1风机(1用1备)+6料斗+4截料'
  }
}

// ---------- 9) 自检 ----------
const out = L.join('\r\n')
const problems = []
// 栈平衡:逐块统计 LPS/LPP
{
  const heads = []
  L.forEach((x, i) => { if (/^(ORGANIZATION_BLOCK|SUBROUTINE_BLOCK)/.test(x)) heads.push([i, x]) })
  for (let k = 0; k < heads.length; k++) {
    const from = heads[k][0]
    const to = k + 1 < heads.length ? heads[k + 1][0] : L.length
    let lps = 0, lpp = 0, inNet = false
    for (let i = from; i < to; i++) {
      const t = L[i].trim()
      if (t === 'LPS') lps++
      if (t === 'LPP') lpp++
    }
    if (lps !== lpp) problems.push(`${heads[k][1]}: LPS=${lps} LPP=${lpp} 不平衡`)
  }
}
// 残留 2# 引用检查(应只剩注释/无害字)
const leftover = L.filter((x) => /^(A|AN|O|ON|=|S|R|LD|LDN|TON|TOF|CTU|FIFO|ATT|BMW|FILL|MOVW|\*I|\+I|-I|XORD|AW|LDD|OD|AD|AB)\b.*\b(V23|V2[7-9]0|V3[0-9]0|V4[01]0|S4\.|M3\.|M14\.1|T4[01]|T102|T201|T211|C1\b|Q1\.|Q8\.|Q9\.[135]|M15\.1|VW22|VW23)/.test(x))
if (leftover.length) problems.push(`疑似 2# 残留指令 ${leftover.length} 行:\n` + leftover.slice(0, 10).join('\n'))
// CALL 目标块必须存在(防"删了块忘了删调用"→ MicroWIN 错误37)
{
  const defined = new Set(
    L.filter((x) => /^(ORGANIZATION_BLOCK|SUBROUTINE_BLOCK) (.+?):(OB\d+|SBR\d+)/.test(x))
      .map((x) => x.match(/^(?:ORGANIZATION_BLOCK|SUBROUTINE_BLOCK) (.+?):(SBR\d+|OB\d+)/))
      .filter(Boolean)
      .flatMap((m) => [m[1], m[2]])  // 块名与编号都可被 CALL 引用
  )
  L.forEach((x, i) => {
    const m = x.match(/^CALL   (SBR\d+|OB\d+)(?:,|$)/)
    if (m && !defined.has(m[1])) problems.push(`L${i}: CALL ${m[1]} 指向不存在的块`)
  })
}

// ---------- 输出 ----------
if (process.argv.includes('--check')) {
  console.log(problems.length ? 'CHECK FAIL:\n' + problems.join('\n') : 'CHECK OK')
  process.exit(problems.length ? 1 : 0)
}
if (problems.length) { console.error('自检失败,拒绝输出:\n' + problems.join('\n')); process.exit(1) }
const outPath = process.argv[process.argv.indexOf('-o') + 1] || join(__dirname, '..', 'samples', '中央供料', '中央供料系统基础工艺', '变体_1机6斗4截.awl')
writeFileSync(outPath, encodeGBK(out))
console.log(`wrote ${outPath} (${Buffer.byteLength(encodeGBK(out))} bytes, ${L.length} 行)`)
console.log(problems.length ? `⚠ 自检警告: ${problems.length}` : '自检通过:栈平衡/无2#残留')
