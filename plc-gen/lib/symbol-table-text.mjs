// lib/symbol-table-text.mjs
// ============================================================================
// 把 buildSymbolTablesFromPlan 的表列表渲染成 .awl 内嵌 SYMBOL_TABLE 段
// (dsh-plc-smart 引擎路线:符号随 STL 文本一起进 .smart,不再走 xlsx 粘贴)。
//
// ★★ 格式实证(2026-10-21,**与插件 README 不符,以实测为准**):
//     SYMBOL_TABLE 里每行 **只能 3 列**:`名字 <TAB> 地址 <TAB> 注释`
//     插件 README 写的是 4 列(名/址/类型/注释)—— **照它写必然出问题**:
//       引擎 build 仍然 ok=true、errorCount=0、symbolCount 正常,
//       但随后 **export 恒返回 0 字节 / rc=4**(.smart 文件本身在,引擎自己读不回来)。
//     对照实测:同 817 行用 3 列 → export OK;用 4 列 → 全部 FAIL;
//     3 列带注释/不带注释/空注释都 OK,说明问题只在"多出第 4 列"。
//     数据类型由**地址本身**决定,不需要也不允许写在符号行里。
//
// 因此本渲染器**不输出类型列**;typeOf() 仅用于判定"这条地址能不能做符号"
// (T/C 等引擎符号表不接受的地址类型会被跳过)。
// ============================================================================

/** 地址 → 内部判型(仅用于过滤;不写进文本) */
function typeOf(addr) {
  const a = String(addr || '').trim()
  if (/^[IQMV]\d+\.[0-7]$/.test(a) || /^S\d+\.[0-7]$/.test(a)) return 'BOOL'
  const m = /^(VB|VW|VD|SB|SW|SD|MB|MW)\d+$/.exec(a)
  if (!m) return null
  switch (m[1]) {
    case 'VB': case 'MB': return 'BYTE'
    case 'SB': return 'WORD'
    case 'VW': case 'MW': case 'SW': return 'WORD'
    case 'VD': case 'MD': return 'DWORD'
    default: return null
  }
}

/** 注释里不能有 Tab/换行(会破坏分隔) */
const clean = (s) => String(s ?? '').replace(/[\t\r\n]+/g, ' ').trim()

// ★★ 引擎的注释解析规则(2026-12-10 实测):
//    SYMBOL_TABLE 行格式是 `名字 <TAB> 地址 <TAB> 注释`,
//    但引擎**把注释再按半角空格切成词,只保留第 2 个词**:
//      `料斗1-1 吸料时间(秒)`      → 存成 `吸料时间(秒)`   (第 1 词被丢)
//      `自动消除缺料报警的时间间隔(0.1s 单位)` → 存成 `单位)`
//      `A B C`                     → 存成 `B`              (只留第 2 词)
//      `完整注释无空格`(只有 1 个词) → 存成 **空**
//    ⇒ 修法:前面加一个占位词 `-`,并把注释内的半角空格换成**全角空格 U+3000**
//      (引擎不按全角空格切词)。实测:
//        `- 料斗1-1　吸料时间(秒)`                  → 完整保留
//        `- 自动消除缺料报警的时间间隔(0.1s　单位)` → 完整保留
//        `- 完整注释无空格`                         → 完整保留
//    占位词 `-` 本身被引擎当第 1 词丢掉,不会出现在显示里。
const FULLWIDTH_SPACE = '\u3000'

/** 把注释渲染成「引擎能完整保留」的形态(见上) */
function toComment(s) {
  const t = clean(s).replace(/ /g, FULLWIDTH_SPACE)
  return t ? `- ${t}` : '-'
}

/**
 * @param {Array<{name:string, rows:Array<[string,string,string]>}>} tables buildSymbolTablesFromPlan 输出
 * @param {object} [opts]
 *   vCeil?: number  V 区符号上限(字节)。★ 默认 **6143**:引擎以安装模板建工程
 *     (模板 CPU=ST40,V 区 6144B),符号表导入按模板 V 上限校验 ——
 *     超界符号 ⇒ 每个报 2 条"MAIN"错误并 rc=5(2026-10-21 实测:VD6400/VD6404 必炸、
 *     VD100/VW6400 无事;错误挂在 MAIN 名下是误导,与程序无关)。
 *     被过滤的地址**不会丢**:xlsx 符号表照旧全量、程序照旧可用,
 *     只是这些高地址内部量(选择链搬 V 区 / Modbus 区 / 编号页)在 .smart 内不命名。
 *   deny?: Array<[number, number]>  额外禁命名字节区间(闭区间,[a,b] 含端点)。
 *     ★ 2026-10-21 实测(重要):**ATT/FIFO 数据表区域不能密集命名** ——
 *     在表数据区([弹出字, 表基址+数据长度])内命名 10 个符号 ⇒ 引擎 save 成功,
 *     但随后 **export 恒返回 0 字节/rc=4**(.smart 文件还在,只是引擎自己读不回来);
 *     同 10 个符号放到任何其它空闲区完全正常;表区内命名 1–2 个也正常。
 *     ⇒ 调用方应把**整个表数据区**排除,只命名表基址这一个"锚点"符号
 *       (调试时够用:能看到队列表起点;队长度/条目数本就不建议长期盯符号)。
 * @returns {{text:string, count:number, dup:number, skipped:number, overCeil:number, denied:number}}
 */
export function renderSymbolTableText(tables, opts = {}) {
  const vCeil = Number.isFinite(opts.vCeil) ? opts.vCeil : 6143
  const deny = opts.deny || []
  const seenName = new Set()
  const seenAddr = new Set()
  const rows = []
  let dup = 0
  let skipped = 0
  let overCeil = 0
  let denied = 0
  for (const t of tables || []) {
    for (const [name, addr, comment] of t.rows || []) {
      const type = typeOf(addr)
      if (!name || !type) { skipped++; continue }
      // 超出模板 V 上限的 V 区符号不进 .smart 符号表(见函数头注释)
      // ⚠️ 解析必须用 /^V([BWD]?)(\d+)/ —— 别用 \w+ 吃掉前缀后又想吃数字
      //    (第一版 /^\w+/ 把 "VD6400" 整个替换掉 ⇒ byteNo=NaN ⇒ 过滤悄悄失效)
      const mv = /^V([BWD]?)(\d+)(?:\.\d+)?$/.exec(String(addr).trim())
      if (mv) {
        const byteNo = Number(mv[2])
        const width = mv[1] === 'D' ? 4 : mv[1] === 'W' ? 2 : 1
        if (byteNo + width - 1 > vCeil) { overCeil++; continue }
        if (deny.some(([a, b]) => byteNo <= b && byteNo + width - 1 >= a)) { denied++; continue }
      }
      if (seenName.has(name) || seenAddr.has(String(addr).trim())) { dup++; continue }
      seenName.add(name)
      seenAddr.add(String(addr).trim())
      // ★ 3 列(名/址/注释):绝不加类型列 —— 见文件头实证说明
      rows.push(`${clean(name)}\t${String(addr).trim()}\t${toComment(comment)}`)
    }
  }
  const text = rows.length
    ? `SYMBOL_TABLE\r\n${rows.join('\r\n')}\r\nEND_SYMBOL_TABLE\r\n`
    : ''
  return { text, count: rows.length, dup, skipped, overCeil, denied }
}
