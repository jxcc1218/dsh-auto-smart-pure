// core/branch.mjs
// ============================================================================
// 内核 · 支路链生成与 LAD 规模预算(工艺无关)
//
// 从 processes/中央供料/tools/gen-multicircuit.mjs 抽出(2026-09-14 架构重构 阶段1)。
// 抽出时**逐行原样搬运**,未改任何逻辑 —— "产物逐字节不变"由 150 条测试守住。
//
// 本文件承载两条最重要的工程经验(G13/G14):
//   · 两道独立的墙:每网并行支路 ≤16、LAD 行预算 32
//   · 单支网禁止 LPS(LPS/LRD/LPP 必须成对且对应真实并联分支)
// ============================================================================

import { ins } from './stl.mjs'

export function chunkBy(n, group) {
  const out = []
  for (let i = 1; i <= n; i += group) {
    const g = []
    for (let v = i; v < Math.min(i + group, n + 1); v++) g.push(v)
    out.push(g)
  }
  return out.length ? out : [[]]
}

/**
 * ★ LAD 行数上限 = 32 行(主人实测;官方文档未写)。
 * STL 转 LAD 超过 32 行 → MicroWIN 显示"**无效程序段**"(STL 仍可编译,所以不会报错,只会画不出来)。
 *
 * 行数模型(照实测确立):
 *   · **普通支路 = 1 行**:`A 触点 → ( ) 线圈` 或 `A 触点 → (R) 位`
 *     ⇒ 缺料镜像网每斗 1 行、N1/N11/N12 每斗 1 行 → **每网最多 32 支**
 *   · **置位+复位型支路 = 2 行**:`A 触点 → EU → (S) 位` + `(R) 位`(两个线圈各占一行)
 *     ⇒ 截料每阀 2 行(16 阀 = 32 行到顶,故人工版拆 16+1)
 *     ⇒ CUR 的 N10 异常出口每斗 2 行 —— **17 斗 = 34 行 > 32 → 必须拆网**
 *
 * ⚠️ 教训:先前只在 I_O 用了本上限,**genCur 一个拆网都没有** →
 *    骅国 3#(17 斗)的 CUR_2 N10 超限,MicroWIN 里显示"无效程序段"(主人截图发现)。
 */
export const LAD_MAX_ROWS = 32

/**
 * 实际使用的行预算(默认 = LAD_MAX_ROWS)。
 * 可用 CLI `--lad-max-rows N` 收紧 —— MicroWIN 对"行"的确切口径官方无文档,
 * 若 32 行预算下仍显示"无效程序段",就把本值调小(如 30)重生成。
 */
export let LAD_BUDGET = LAD_MAX_ROWS
export function setLadBudget(n) {
  const v = Number(n)
  if (Number.isFinite(v) && v >= 8 && v <= LAD_MAX_ROWS) LAD_BUDGET = v
  return LAD_BUDGET
}

/** 每网最多可放多少条支路(按每支路行数换算) */
export const branchesPerNet = (rowsPerBranch) => Math.max(1, Math.floor(LAD_BUDGET / rowsPerBranch))

/**
 * 按 LAD 行数预算把 total 条支路切到若干网。
 *
 * @param {number} total        支路数(如料斗数)
 * @param {number} rowsPerBranch 每支占几行(1 = 普通支;2 = 含 S+R 两个线圈)
 * @param {number} headRows      **首网**额外占用的固定行(如 `R 时钟`,与支路无关)
 * @param {number} tailRows      **末网**额外占用的固定行(如 XORD/清场)
 * @returns {number[]} 每网的支路数;装得下时返回 `[total]`(**不拆网 = 保持既有产物不变**)
 *
 * 为什么首/末网容量不同:固定行只出现在首网或末网,不占中间网。
 * 例(N10,每支 2 行,首网 1 行 R 时钟,末网 3 行清场):
 *   17 斗 → 首网 15 支(15×2+1=31 ≤32)+ 末网 2 支(2×2+3=7)  = 15+2
 *   11 斗 → 一网装得下(11×2+1+3=26)→ 不拆
 *
 * ⚠️ 主人实测(G13 补充):**每网并行支路上限 = 16** 才是更贴切的口径 ——
 *   MAIN N9 状态发送链(每斗 1 行 BMW)17 支也"无效程序段",而 11/12 支正常;
 *   I_O 截料 16 阀/网 正常。故 `LAD_MAX_ROWS` 之后还有一道 **16 支硬上限**,两者取严。
 */
export function splitForRows(total, rowsPerBranch, headRows = 0, tailRows = 0) {
  if (total <= 0) return []
  // ★ 双重上限:①行数预算(32 行);②每网并行支路数 ≤16(主人实测口径)
  const cap = (h, t) => Math.min(
    MAX_BRANCHES_PER_NET,
    Math.floor((LAD_BUDGET - h - t) / rowsPerBranch),
  )
  if (total <= cap(headRows, tailRows)) return [total]        // 一网装得下 → 不拆
  let nets = 2
  while (cap(headRows, 0) + (nets - 2) * cap(0, 0) + cap(0, tailRows) < total) nets++
  const out = []
  let left = total
  for (let i = 0; i < nets; i++) {
    const c = cap(i === 0 ? headRows : 0, i === nets - 1 ? tailRows : 0)
    const restMin = nets - 1 - i                              // 后面每网至少留 1 支
    const take = i === nets - 1 ? left : Math.min(c, left - restMin)
    out.push(take)
    left -= take
  }
  return out
}

/** 每网并行支路数硬上限(主人实测:17 支即"无效程序段",16 支正常;R12 斗数上限 32) */
export const MAX_BRANCHES_PER_NET = 16

// ============================================================================
// ★ 通用"按料斗/按阀并联支路链"发射器 —— 这类问题的**一次性解法**
//
// 背景(G12/G13 两次踩坑):凡是"按料斗循环出支路"的网,支路数随斗数线性增长,
// 超过 LAD 32 行就显示"无效程序段"。此前 genIO/genCur/MAIN 各写各的循环,
// 拆网逻辑散落且遗漏(G13:MAIN N7/N8/N9 的状态发送链就没拆)。
//
// 本发射器统一三件事:
//   ① **按行预算拆网**:`splitForRows(支数, 每支行数, 首网固定行, 末网固定行)`;
//   ② **续网重写使能链**(LPS/LRD/LPP 的栈是每网独立的,不重写就没有能流来源);
//   ③ **head 只首网 / tail 只末网**(公共线圈、清场指令只执行一次即可)。
//
// 所有按斗/按阀循环的网(现与将来)都应走这里,不许手写 forEach 直出。
// ============================================================================
/**
 * @param {object} o
 *   o.netStart      起始网号
 *   o.enable        string[] 每网开头的使能装载行(LD/A/…)—— **每个拆出的网都会重写**
 *   o.head          string[] 仅首网写在 LPS 之后的公共线圈(如 `R T37, 3`)
 *   o.tail          string[] 仅末网写在 LPP 之后的收尾行(如 `XORD SD0, SD0`)
 *   o.tailPre       string[] 仅末网写在 LPP **之前**的收尾行(如 `LRD` + `XORD` —— 链内最后一支)
 *   o.headRows/tailRows  上述 head/tail 占的行数(headRows 不含 tailPre;tailPre 计入 tailRows)
 *   o.items         支路数据数组
 *   o.rowsPerItem   每支占几行(1 = 普通支;2 = EU置位+R复位型)
 *   o.comment       (item, globalIndex) => string  支路注释(`//N`)
 *   o.emitBranch    (item) => string[]  该支的指令行(**不含** LRD/LPS 连接器与注释)
 *   o.commentAfter  boolean  支路注释放连接器**后**(仅 N12 的实测写法)
 * @returns {number} 下一个可用网号
 */

export function emitBranchChain(L, o) {
  const sizes = splitForRows(o.items.length, o.rowsPerItem, o.headRows ?? 0, o.tailRows ?? 0)
  let net = o.netStart
  let k0 = 0
  sizes.forEach((cnt, gi) => {
    const first = gi === 0
    const last = gi === sizes.length - 1
    const items = o.items.slice(k0, k0 + cnt)
    L.push(`Network ${net} `)
    net++
    for (const c of o.comments?.(first, last) ?? []) L.push(c)
    for (const e of o.enable) L.push(e)
    // ★ 连接器形态照实测(三种,不能统一):
    //   · 'stack':LPS 在头线圈之前;首支无连接器;中支 LRD;末支 LPP + 末支体
    //     (CUR N1/N10/N11/N12)
    //   · 'comment-then-lps':头注释 //N 在前,LPS 在首支注释之后;
    //     中支 LRD;**末支 LPP 后挂**(I_O 吸料、I_O 镜像、MAIN 拷贝网)
    //   · 'flat' :无 LPS/LRD/LPP,所有支的触点/盒直接串在主线上(I_O 吸料网实测如此)
    const chain = o.chain ?? 'stack'
    // ★ 主人实测判据(2026-09-11):LPS/LRD/LPP 必须成对且对应真实并联分支;
    //   **本网只剩 1 条支路时绝不能发 LPS**(压栈后无 LRD/LPP 配对 → 栈不平衡 → 无效程序段)。
    //   单支网 = 简单串联:支路体直接挂在条件链后面(MAIN N10 / I_O N4 教训)。
    const singleBranch = items.length === 1
    if (chain !== 'flat' && !singleBranch) {
      if (chain === 'stack') L.push(ins('LPS'))
    }
    if (first) for (const h of o.head ?? []) L.push(h)
    const n = items.length
    items.forEach((item, i) => {
      const gi2 = k0 + i
      const c = o.comment?.(item, gi2)
      if (chain === 'flat' || singleBranch) {
        // flat / 单支网:注释 + 支路体,无任何栈连接器
        if (c) L.push(c)
      } else if (i === 0) {
        // 首支:'stack' 的 LPS 已在 head 前发出,这里写首支注释;
        //      'comment-then-lps' 的注释在前,LPS 在注释之后
        if (chain !== 'stack') {
          if (c) L.push(c)
          L.push(ins('LPS'))
        } else {
          if (c) L.push(c)
        }
      } else if (i === n - 1 && !o.lastUsesLrd) {
        // 末支:注释在前,LPP 收链(照实测 MAIN N6 尾://1-8 / LPP / A S0.7...)
        if (c) L.push(c)
        L.push(ins('LPP'))
      } else if (i === n - 1 && o.lastUsesLrd) {
        // 末支(CUR N1 型):注释在前,LRD 开支,**LPP 在支体之后**
        // (照实测 CUR_0 N1 尾://9 / LRD / XORD / LPP / R M14.0)
        if (c) L.push(c)
        L.push(ins('LRD'))
      } else {
        // 中间支:LRD 连接器 + 注释(顺序照 N12 实测或普通实测)
        if (o.commentAfter) {
          L.push(ins('LRD'))
          if (c) L.push(c)
        } else {
          if (c) L.push(c)
          L.push(ins('LRD'))
        }
      }
      for (const l of o.emitBranch(item)) L.push(l)
      // ★ 逐支"或"累加(主人 2026-09-14 给的写法;用于"任一支路成功则置位")
      //   每支路末尾追加:`AENO / O <上一级L位> / = <本级L位>`(首支用 = 不用 O);
      //   末支改为 `AENO / O <上一级> / S <目标位>,1`。
      //   为什么用 L 局部位:每级不同位 ⇒ **不重复写同一位**(过双线圈自检),
      //   且保持 LPS/LRD/LPP 链完整 ⇒ **能画成梯形图**。
      if (o.accumulate) {
        const buf = o.accumulate.bits        // 长度 = 支路数 的 L 位数组(末位不用,末支直接 S)
        const prev = i === 0 ? null : buf[(k0 + i) - 1]
        if (i === n - 1 && last) {
          // 末支:直接置位目标
          L.push(ins('AENO'))
          if (prev) L.push(ins('O', prev))
          L.push(ins('S', `${o.accumulate.target}, 1`))
        } else {
          L.push(ins('AENO'))
          if (prev) L.push(ins('O', prev))
          L.push(ins('=', buf[k0 + i]))
        }
      }
    })
    if (chain !== 'flat' && !singleBranch) {
      if (last) for (const t of o.tailPre ?? []) L.push(t)
      if (chain === 'stack') L.push(ins('LPP'))
      if (last) for (const t of o.tailPost ?? []) L.push(t)
    } else if (chain !== 'flat' && singleBranch && last) {
      // 单支网:head 后直接支路体,再挂 tailPost(无栈操作)
      for (const t of o.tailPost ?? []) L.push(t)
    }
    if (!last) L.push('')
    k0 += cnt
  })
  return net
}

// ---------- 常量(照实测程序,主人 2026-09-10 明确"保持这两个值") ----------
// 初始化时的"宽复位"预留量:不是按实际料斗数算,而是固定的预留值
//   R T110, 90  → 覆盖 T110–T199(预留将来扩展的去抖定时器)
//   R M2.0, 96  → 覆盖 M2.0–M13.7(预留将来扩展的入队标志)
export const WIDE_RESET_DEBOUNCE_COUNT = 90
export const WIDE_RESET_MBIT_COUNT = 96

// ---------- 块生成器:INPUT_TABLE ----------
// 模板来源: 实测程序 L182-L496(18 个网)
//   N1        初始化(首扫复位去抖定时器 + 入队标志)
//   N2..Nk    每斗一个网:去抖 3s → 确认缺料且未报警且已开机 → 上升沿入队
//   (2# 回路的网接在其后,结构相同,只是地址族不同)
//
// 每斗网的固定骨架(照实测):
//   LD SM0.0 / LPS
//   LD I{缺料输入} / O M{入队标志} / ALD / AN S{选择位} / TON T{去抖}, +30
//   LRD / AW>= T{去抖}, +100 / MOVW +30, T{去抖}
//   LPP / A T{去抖} / AN V{报警位} / A V{参数基}.4 / EU
//   ATT {编码}, VW{队列} / S M{入队标志}, 1

export function splitIntoGroups(arr, n) {
  const out = []
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n))
  return out
}
