// tools/symbols-xlsx.mjs
// ============================================================================
// 把"符号表 JSON"生成一个真 Excel .xlsx(供主人打开后复制粘贴进 MicroWIN SMART 符号表)。
//
// 背景(MicroWIN SMART 实测):符号表不能单独导出为文件、只能随 .smart 保存;
//   但符号表内容可通过 Windows 剪贴板"复制表格→粘贴进符号表"(制表符分隔,含中文)。
//   主人用法:新建/打开符号表 → 重命名 → 把 Excel 里那几列内容粘进去。
//
// 输入 JSON 结构(等价于主规格的 spec.symbols,见 docs/symbols-xlsx-format.md):
// {
//   "title": "可选的文档/工作表标签",
//   "tables": [                              // 一个工程可有多张符号表(单 sheet 上下堆叠)
//     {
//       "name": "我的符号表",                 // 该符号表名(主人新建时重命名用)
//       "rows": [ ["启泵1", "Q0.0", "1#泵启动"], ... ]
//     }
//   ]
// }
// 每行三列:[符号名, 地址, 注释]。中文可作符号名(勿以数字开头);符号名/地址不可重复。
//
// 用法:
//   node tools/symbols-xlsx.mjs <symbols.json> [-o out.xlsx]
//   node tools/symbols-xlsx.mjs <symbols.json> --inspect    # 打印结构摘要
// ============================================================================
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { symbolsToSheets, renderSymbolsXlsx } from '../lib/symbols-xlsx.mjs'

async function main() {
  const argv = process.argv.slice(2)
  const src = argv[0]
  if (!src) {
    console.error('usage: node tools/symbols-xlsx.mjs <symbols.json> [-o out.xlsx] [--inspect]')
    process.exit(1)
  }
  const spec = JSON.parse(readFileSync(src, 'utf8'))
  if (argv.includes('--inspect')) {
    for (const s of symbolsToSheets(spec)) {
      console.log(`# sheet: ${s.name}`)
      for (const r of s.rows) console.log('  ' + r.map((c) => (c ?? '')).join('\t'))
    }
    return
  }
  const buf = renderSymbolsXlsx(spec)
  const outArg = argv.indexOf('-o')
  const out = outArg >= 0 ? argv[outArg + 1] : join(dirname(src), 'symbols.xlsx')
  writeFileSync(out, buf)
  console.log(`wrote ${out} (${buf.length} bytes)`)
}

main().catch((e) => { console.error('error:', e.message); process.exit(1) })
