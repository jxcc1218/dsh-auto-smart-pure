// tools/apply-comments.mjs
// ============================================================================
// 给已有 .awl 注入注释(POU 注释 + 程序段注释),生成"注释齐全版"。
//
// 用途:已有 .awl 缺注释 → 用指定的规则 JSON 补齐（规则文件由使用者/工艺插件提供）,
//       产出可直接导入 MicroWIN、且梯形图里能看到注释的 .awl。
//
// 用法:
//   node tools/apply-comments.mjs <输入.awl> --rules <规则.json> [-o 输出.awl] [--inspect]
//   规则路径缺省为 lib/comments-rules.json（若不存在，请显式传 --rules <规则.json>，例如工艺插件自带的规则）
//   --inspect  只打印统计与差异摘要,不写文件
//
// 编码:输入 GBK/GB18030(decode) → 输出 GBK/GB18030 + CRLF(与 .awl 规范一致)
// ============================================================================
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { encodeGBK, decodeGBK } from '../lib/gbk-encode.mjs'
import { applyComments, loadRules } from '../lib/comments.mjs'

function main() {
  const argv = process.argv.slice(2)
  const src = argv[0]
  if (!src) {
    console.error('用法: node tools/apply-comments.mjs <输入.awl> [--rules 规则.json] [-o 输出.awl] [--inspect]')
    process.exit(1)
  }
  const raw = readFileSync(src)
  const text = decodeGBK(raw)
  const ri = argv.indexOf('--rules')
  const rulesPath = ri >= 0 ? argv[ri + 1] : undefined
  if (ri >= 0 && !rulesPath) {
    console.error('✗ --rules 需要一个规则 JSON 路径')
    process.exit(1)
  }
  let rules
  try {
    rules = loadRules(rulesPath)
  } catch (e) {
    console.error(`✗ ${e.message}`)
    process.exit(1)
  }
  const replacePou = argv.includes('--replace')
  const { text: outText, stats } = applyComments(text, { replacePou, rulesPath })

  const before = text.split(/\r?\n/).length
  const after = outText.split(/\r?\n/).length
  console.log(`输入: ${src}`)
  console.log(`  POU 注释注入: ${stats.pou} 处${stats.pouSkipped ? ` (跳过已有 ${stats.pouSkipped} 处——原块自带 POU 注释,加 --replace 可强制替换)` : ''}`)
  console.log(`  程序段注释注入: ${stats.net} 处`)
  console.log(`  程序段注释跳过(该网已有注释): ${stats.skipped} 处`)
  console.log(`  行数: ${before} → ${after}`)
  console.log(`  规则来源: ${rulesPath || 'lib/comments-rules.json (默认路径)'} (POU ${Object.keys(rules.pouNotes).length} 块 / 网络 ${Object.keys(rules.netNotes).length} 块)`
  if (argv.includes('--inspect')) return

  const oi = argv.indexOf('-o')
  const out = oi >= 0 ? argv[oi + 1] : src.replace(/\.awl$/i, '_注释版.awl')
  writeFileSync(out, encodeGBK(outText))
  console.log(`已写出: ${resolve(out)} (${Buffer.byteLength(encodeGBK(outText))} 字节)`)
}

main()
