// lib/comments.mjs
// ============================================================================
// 注释规则引擎 —— 把注释文本(JSON)按规则应用到生成的 .awl 上。
//
// 设计(主人 2026-09-10 要求"留下接口,方便以后随时新增/修改/删除注释规则"):
//   · 注释文本在规则文件里（默认 lib/comments-rules.json；工艺插件可自带规则，用 --rules 指定）;
//   · 匹配逻辑 在本文件 —— 改"怎么匹配"才动这里;
//   · 二者分离,互不干扰。
//
// .awl 里三种注释载体(官方帮助 34768415755 / 3199113995,主人实测确认):
//   ① POU 标题   : `TITLE=xxx`                     → 块标题栏
//   ② POU 注释   : `BEGIN` 之前的 `//` 行           → 梯形图块顶端、程序段1之前
//   ③ 程序段注释 : `Network N ` 的【下一行】`//`     → 梯形图网络旁(主人实测:此位置才被当作程序段注释)
//   ④ 行注释     : 网内其它 `//`                    → 仅 STL 可见(LAD 不显示)
// ============================================================================
import { readFileSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const RULES_PATH = join(__dirname, 'comments-rules.json')

let _cache = null
let _cachePath = null
export function loadRules(path = RULES_PATH) {
  if (!existsSync(path)) {
    throw new Error(`注释规则文件不存在: ${path}。请用 --rules 指定规则文件（例如工艺插件自带的 comments-rules.json）`)
  }
  if (_cache && _cachePath === path) return _cache
  const rules = JSON.parse(readFileSync(path, 'utf8'))
  _cache = rules
  _cachePath = path
  return rules
}
export function clearRulesCache() { _cache = null; _cachePath = null }

// 块名归一:输入可能是 "CUR_0" / "SBR2" / "MAIN" / "OB1",统一成规则表用的键
export function normBlockKey(nameOrId, rules = loadRules()) {
  if (!nameOrId) return null
  const s = String(nameOrId).trim()
  if (rules.pouNotes[s] !== undefined) return s
  // 按 SBR 编号反查块名
  for (const k of Object.keys(rules.pouNotes)) {
    if (s.toUpperCase() === k.toUpperCase()) return k
  }
  return s
}

// 取块的 POU 注释(没有则返回 null)
export function pouNote(blockName, rules = loadRules()) {
  const k = normBlockKey(blockName, rules)
  return (k && rules.pouNotes[k]) || null
}

// 取网络的程序段注释(按 块名 + 网络号)
export function netNote(blockName, netNo, rules = loadRules()) {
  const k = normBlockKey(blockName, rules)
  if (!k) return null
  const t = rules.netNotes[k]
  if (!t) return null
  const v = t[String(netNo)]
  return v === undefined ? null : v
}

// ---------------------------------------------------------------------------
// 把注释应用到已渲染好的 .awl 文本上(后处理式,不改 adapter 主逻辑)
//   输入:.awl 文本(GBK 已解码的字符串)+ 块名映射(可选)
//   输出:注入注释后的文本
// 规则:
//   · POU 注释:插在 `BEGIN` 之前;若该行前后已有 `//` 块注释则替换,避免重复
//   · 程序段注释:插在 `Network N ` 的下一行;已有注释则跳过(不覆盖主人原文)
// ---------------------------------------------------------------------------
export function applyComments(awlText, opts = {}) {
  const rules = loadRules(opts.rulesPath)
  const replacePou = !!opts.replacePou   // 默认:已存在的 POU 注释保留(尊重原文),不叠加
  const eol = awlText.includes('\r\n') ? '\r\n' : '\n'
  const lines = awlText.split(/\r?\n/)
  const out = []

  let curBlock = null
  let curNet = null
  let blockHasPouNote = false   // 本块 BEGIN 前是否已有 // 注释
  const stats = { pou: 0, net: 0, skipped: 0, pouSkipped: 0 }

  for (let i = 0; i < lines.length; i++) {
    const L = lines[i]
    const mb = /^(ORGANIZATION_BLOCK|SUBROUTINE_BLOCK)\s+(.+?):(OB\d+|SBR\d+)\s*$/.exec(L)
    if (mb) { curBlock = mb[2]; curNet = null; blockHasPouNote = false; out.push(L); continue }
    if (/^END_(ORGANIZATION|SUBROUTINE)_BLOCK/.test(L)) { curBlock = null; curNet = null; blockHasPouNote = false; out.push(L); continue }

    const mn = /^Network\s+(\d+)\s*$/.exec(L)
    if (mn) {
      curNet = parseInt(mn[1], 10)
      out.push(L)
      const note = netNote(curBlock, curNet, rules)
      const nextIsComment = i + 1 < lines.length && lines[i + 1].trim().startsWith('//')
      if (note && !nextIsComment) {
        for (const nl of String(note).split('\n')) out.push(`// ${nl}`)
        stats.net++
      } else if (note && nextIsComment) {
        stats.skipped++
      }
      continue
    }

    // 记录块内 BEGIN 之前是否已有 // 注释(含 TITLE= 之后的注释行)
    if (curBlock && !blockHasPouNote && L.trim().startsWith('//')) blockHasPouNote = true

    if (/^BEGIN\s*$/.test(L)) {
      const note = pouNote(curBlock, rules)
      if (note && (!blockHasPouNote || replacePou)) {
        if (replacePou && blockHasPouNote) {
          // 替换模式:回溯删掉本块 BEGIN 前的连续 // 注释
          let k = out.length - 1
          while (k >= 0 && out[k].trim().startsWith('//')) { out.splice(k, 1); k-- }
        }
        for (const nl of String(note).split('\n')) out.push(`// ${nl}`)
        stats.pou++
      } else if (note) {
        stats.pouSkipped++
      }
      out.push(L)
      continue
    }

    out.push(L)
  }

  return { text: out.join(eol), stats }
}
