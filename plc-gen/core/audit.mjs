// core/audit.mjs
// ============================================================================
// 内核 · 工程审查(工艺无关)
//
// 从 processes/中央供料/tools/gen-multicircuit.mjs 抽出(2026-09-14 架构重构 阶段1),逐行原样搬运。
//   · auditDoubleCoils —— 双线圈自检(主人 2026-09-11 立规)
//   · auditRowLimits   —— 栈平衡审计(G14 内置化;AUTO_RUN 白名单)
//   · auditOperandRange —— 操作数寻址范围自检(2026-10-14 新增;对应 MicroWIN 编译错误 37)
// ============================================================================

// 白名单(主人 2026-09-11 拍板"保持现状"):AUTO_RUN —— 连续 S/R 串联链超 32 行
//   显示"无效程序段",但逻辑极简、不需在梯形图里查看调试,主人明确接受。
//   ⚠️ 新加此类豁免须主人明示。
export const LAD_AUDIT_WHITELIST = new Set(['AUTO_RUN'])

export function auditRowLimits(lines) {
  let block = null
  let net = null
  let lps = 0, lrd = 0, lpp = 0
  const problems = []
  const flushNet = () => {
    if (block == null || net == null) return
    if (LAD_AUDIT_WHITELIST.has(block)) return
    if (lps !== lpp) problems.push(`${block} N${net}: 栈不平衡 LPS=${lps} LPP=${lpp}(主人判据:必须成对且对应真实并联分支)`)
    // 支路数粗算 = LPS + LRD(嵌套内的 LPS 会高估,故只对截料型网作提示级检查;
    // 硬校验仍以 emitBranchChain/splitForRows 的预算为准,这里是兜底)
    const branches = lps + lrd
    if (branches > 40) problems.push(`${block} N${net}: 支路结构异常庞大(连接器 ${branches} 个),请人工确认`)
  }
  for (const raw of lines) {
    const l = raw.trimEnd()
    const mb = l.match(/^(SUBROUTINE_BLOCK|ORGANIZATION_BLOCK)\s+([^:]+):/)
    if (mb) { flushNet(); block = mb[2]; net = null; lps = lrd = lpp = 0; continue }
    if (l.startsWith('END_SUBROUTINE_BLOCK') || l.startsWith('END_ORGANIZATION_BLOCK')) { flushNet(); block = null; continue }
    const mn = l.match(/^Network\s+(\d+)/)
    if (mn) { flushNet(); net = Number(mn[1]); lps = lrd = lpp = 0; continue }
    if (block == null || net == null) continue
    const s = l.trim()
    if (s.startsWith('LPS')) lps++
    else if (s.startsWith('LRD')) lrd++
    else if (s.startsWith('LPP')) lpp++
  }
  flushNet()
  if (problems.length) {
    console.error('\n★ 超行数/栈平衡审计:发现异常,拒绝生成 ——')
    for (const p of problems) console.error('   ' + p)
    process.exit(1)
  }
}

/** 线圈指令匹配(=/S/SI/R/RI + 目标位) */
export const COIL_OP = /^(=|S|SI|R|RI)\s+([A-Za-z_][\w.]*),?/

export function auditDoubleCoils(lines) {
  let block = null
  let net = null
  const seen = new Map()   // key = bit → { eq: n, set: n, res: n }
  const problems = []
  const notices = []   // 放行但需主人过目的(S/R 重复、S+R 同网)
  const flushNet = () => {
    for (const [bit, rec] of seen) {
      const bits = []
      // ★ 规则(主人 2026-09-15 定,**要具体情况具体分析**):
      //   · `=` 重复 → **拦**(后写覆盖先写,无例外);
      //   · `=` 与 S/R 混写 → **拦**(语义混乱);
      //   · 同类 `S` 重复 / 同类 `R` 重复 → **放行但提示** ——
      //       `S`/`R` 大多幂等(人工版 MAIN 同网 11 次 `S M1.4`;防呆网 `R M20.5` 两次,均正确),
      //       但**不保证**:若两处条件互斥而扫描序不明,终态就取决于书写顺序 ⇒ 提示主人重点看;
      //   · 同网同一位 **`S` + `R`** → **放行但提示** —— 多是合法锁存对(条件互斥),
      //       但要主人确认"确实是锁存对"。**并非一律安全**。
      if (rec.eq > 1) bits.push(`= ×${rec.eq}`)
      if (rec.eq >= 1 && (rec.set >= 1 || rec.res >= 1)) bits.push(`= 与 S/R 混写`)
      if (bits.length) problems.push(`${block} N${net}: ${bit} —— ${bits.join(';')}`)

      const warns = []
      if (rec.set > 1) warns.push(`S ×${rec.set}`)
      if (rec.res > 1) warns.push(`R ×${rec.res}`)
      if (rec.set >= 1 && rec.res >= 1) warns.push(`S+R 同网`)
      if (warns.length) notices.push(`${block} N${net}: ${bit} —— ${warns.join(';')}`)
    }
    seen.clear()
  }
  for (const raw of lines) {
    const l = raw.trimEnd()
    const mb = l.match(/^(SUBROUTINE_BLOCK|ORGANIZATION_BLOCK)\s+([^:]+):/)
    if (mb) { flushNet(); block = mb[2]; net = null; continue }
    if (l.startsWith('END_SUBROUTINE_BLOCK') || l.startsWith('END_ORGANIZATION_BLOCK')) { flushNet(); block = null; continue }
    const mn = l.match(/^Network\s+(\d+)/)
    if (mn) { flushNet(); net = Number(mn[1]); continue }
    if (block == null || net == null) continue
    const m = l.match(COIL_OP)
    if (!m) continue
    const op = m[1]
    const bit = m[2]
    let rec = seen.get(bit)
    if (!rec) { rec = { eq: 0, set: 0, res: 0 }; seen.set(bit, rec) }
    if (op === '=') rec.eq++
    else if (op === 'S' || op === 'SI') rec.set++
    else rec.res++
  }
  flushNet()
  // 放行但提示(主人 2026-09-15):S/R 重复、S+R 同网 —— 请主人重点核对
  if (notices.length) {
    console.warn('\n⚠ 线圈提示(不阻断生成,请主人重点核对):')
    for (const n of notices) console.warn('   ' + n)
    console.warn('  (S/R 大多幂等;但若两处条件互斥而扫描序不明,终态取决于书写顺序;'
      + 'S+R 同网位须确认是合法锁存对。)')
  }
  if (problems.length) {
    console.error('\n★ 双线圈自检:发现同网内重复/冲突线圈输出,拒绝生成 ——')
    for (const p of problems) console.error('   ' + p)
    console.error('  (拦:= 重复、= 与 S/R 混写。放行的:S/R 重复与 S+R 同网会另列提示。)')
    process.exit(1)
  }
}


// ============================================================================
// 操作数寻址范围自检(2026-10-14 新增)
// ----------------------------------------------------------------------------
// 为什么需要:主人导入天海合聚 .awl 后,MicroWIN 报**编译错误 37「指令操作数的存储器
// 寻址范围无效」**,16 个回路全部中招。根因是生成器**自己拼了 S 区字节前缀**
// (`SB${sBaseByte+i}`)—— 骅国是 S 区策略,拼出 SB0/SB1 合法;而该工程把选择链搬到
// V 区后,同一段代码拼出 **SB6400**(S 区只有 0–31)⇒ 越界。
// 这类错**在生成阶段完全看得出来**,不该等主人在 MicroWIN 里发现。
//
// 检查项(依据《S7-200 SMART 系统手册》存储器寻址范围):
//   · 位号必须 0–7;
//   · I/Q/M/S 字节 ≤ 31;T/C 号 ≤ 255;V 按 CPU 上限(SR60 = 20479);
//   · **AIW/AQW 起始字节必须偶数**(官方 c024/p89-p97:「AI 只读、字长、起始字节地址必须偶数;
//     AQ 只写、字长、必须偶数字节地址」)。
//   ⚠️ 2026-10-15 修正:曾在此**臆造**"VW/MW/SW/VD/MD/SD 必须偶数" —— 官方**没有**这条要求。
//     证据:主人指出 `VW3` 合法(而它覆盖 VB3+VB4);技能库 c024 卡的"偶数"只限定 **AI/AQ**。
//     后果:该臆造规则会**误杀合法程序**(如 `MOVW VW3, VW10`),属于铁律 12 禁止的"凭印象做决定"。
//     故**只对 AIW/AQW 查偶数**,其余字/双字地址只查范围。
// ============================================================================
const V_MAX_BY_CPU_AUDIT = {
  CR20s: 8191, CR30s: 8191, CR40s: 12287, SR40: 12287, SR60: 20479, ST60: 20479,
}
// 注意:必须把长的前缀写在前面(SD 先于 S、VW 先于 V),否则会误配
const OPERAND_RE = /\b(VB|VW|VD|IB|IW|ID|QB|QW|QD|MB|MW|MD|SMB|SMW|SMD|SB|SW|SD|AIW|AQW|HC|LW|LB|LD|V|I|Q|M|S|T|C)(\d+)(?:\.(\d+))?\b/g

export function auditOperandRange(lines, opts = {}) {
  const vMax = V_MAX_BY_CPU_AUDIT[opts.cpuModel] ?? 20479
  const problems = []
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (/^\s*\/\//.test(line)) continue                    // 注释行不查(注释里常写地址举例)
    // ★ 定时器号段规则(官方手册 §9.17 / p438–441):分辨率由编号决定,
    //   TON/TOF 的 100ms 合法段 = T37–T63 与 T101–T255;`T64–T100` 只给 TONR。
    //   实测:主时钟写成 T${37+3i},回路 10 起落进 T64 ⇒ 编译错误 37(操作数 1),21 处。
    const mt = /^\s*(TON|TOF|TONR)\s+T(\d+)/.exec(line)
    if (mt && mt[1] !== 'TONR') {
      const tn = Number(mt[2])
      if (tn >= 64 && tn <= 100) {
        problems.push(`定时器号段非法:${mt[1]} T${tn}(第 ${i + 1} 行) —— `
          + 'T64–T100 仅供 TONR;TON/TOF 的 100ms 段是 T37–T63 与 T101–T255(官方 §9.17)')
      }
    }
    OPERAND_RE.lastIndex = 0
    let m
    while ((m = OPERAND_RE.exec(line))) {
      const kind = m[1], num = Number(m[2]), bit = m[3] === undefined ? null : Number(m[3])
      const at = `${m[0]}(第 ${i + 1} 行)`
      const bitBad = bit !== null && bit > 7
      if (bitBad) { problems.push(`非法位号:${at} —— 位号必须 0–7`); continue }
      // ★ 只有模拟量 AIW/AQW 有"偶数字节地址"硬要求(官方);其余字/双字地址**只查范围**。
      if (kind === 'AIW' || kind === 'AQW') {
        if (num % 2 !== 0) problems.push(`${kind} 起始字节必须偶数:${at}(官方:AI/AQ 字长且必须偶数字节地址)`)
      } else if (kind === 'V' || kind === 'VB') { if (num > vMax) problems.push(`V 区越界:${at} —— 上限 ${vMax}`) }
      else if (kind === 'VW') { if (num + 1 > vMax) problems.push(`V 区越界:${at}`) }
      else if (kind === 'VD') { if (num + 3 > vMax) problems.push(`V 区越界:${at}`) }
      else if (kind === 'SB' || kind === 'S') { if (num > 31) problems.push(`S 区越界:${at} —— S 区只有 0–31`) }
      else if (kind === 'SW') { if (num + 1 > 31) problems.push(`S 区越界:${at} —— S 区只有 0–31`) }
      else if (kind === 'SD') { if (num + 3 > 31) problems.push(`S 区越界:${at} —— S 区只有 0–31`) }
      else if (kind === 'MB' || kind === 'M') { if (num > 31) problems.push(`M 区越界:${at} —— M 区只有 0–31`) }
      else if (kind === 'IB' || kind === 'I') { if (num > 31) problems.push(`I 区越界:${at} —— I 区只有 0–31`) }
      else if (kind === 'QB' || kind === 'Q') { if (num > 31) problems.push(`Q 区越界:${at} —— Q 区只有 0–31`) }
      else if (kind === 'T' || kind === 'C') { if (num > 255) problems.push(`${kind} 号越界:${at} —— 上限 255`) }
    }
  }
  if (problems.length) {
    const uniq = [...new Set(problems)]
    console.error('\n★ 操作数寻址范围审计:发现越界/非法,拒绝生成 ——')
    console.error('  (这类错在 MicroWIN 里表现为**编译错误 37「指令操作数的存储器寻址范围无效」**)')
    for (const p of uniq.slice(0, 20)) console.error('   ' + p)
    if (uniq.length > 20) console.error(`   … 共 ${uniq.length} 类`)
    process.exit(1)
  }
}
