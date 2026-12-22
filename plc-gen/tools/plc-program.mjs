// tools/plc-program.mjs
// ============================================================================
// 高层入口:把"声明式程序规格(JSON)"生成 MicroWIN SMART 的 .awl(可导入成梯形图)。
//
// 设计目标:可维护、可移植、可扩展。规格是厂商无关的声明式 JSON(贴近梯形图直觉),
// 由 lib/plc-builder.mjs 组装成 PlcProgram,再由 adapters/smart200-awl.mjs 渲染成 .awl。
// 若要支持其它 PLC(TIA 等),加一个 adapter 即可,规格层不变。
//
// 用法:
//   node tools/plc-program.mjs <spec.json> [-o out.awl]
//   node tools/plc-program.mjs <spec.json> --inspect      # 仅打印生成的 .awl 文本
//
// 可选交付物(对齐 docs/deliverables-definition.md):
//   spec.symbols      → <名称>_符号表.xlsx(符号表,Excel 剪贴板粘贴)
//   spec.dataBlock    → 同名 .txt(数据块 ASCII,MicroWIN 文件导入 DB;条件性,无则不生成)
//   spec.systemBlock  → 同名 .md(系统块配置核对单,参考性,人工 MicroWIN GUI 填)
//   产物清单汇总 → <名称>_README.md(实际文件、.smart、缺项理由、JSON 生成源定位与使用步骤)
//
// 规格(spec.json)结构 —— 见 tools/spec-examples/*.json 与 test:
// {
//   "title": "电机控制",
//   "description": "...",
//   "blocks": [
//     { "type": "OB", "name": "程序块", "number": "1", "networks": [ { "comment":"...", "rungs": [
//         { "kind":"contact", "addr":"I0.0" },              // 常开触点
//         { "kind":"coil",    "addr":"Q0.0" },              // 输出线圈
//         { "kind":"set",     "addr":"Q0.0", "n":1 },       // 置位(放独立网/链尾)
//         { "kind":"reset",   "addr":"Q0.0" },
//         { "kind":"box",     "mnemonic":"TON", "operands":["T37", 500] },   // 盒(定时/计数/MOV…)
//         { "kind":"and",     "addr":"T37" },               // 串联触点(A)
//         { "kind":"nc",      "addr":"I0.1" },              // 常闭触点
//         { "kind":"rise" },                                // 上升沿
//         { "kind":"alwaysOn" }                             // SM0.0 常ON
//     ] } ]
//     }
//   ]
// }
// ============================================================================
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, basename, join } from 'node:path'
import { smart200AwlAdapter } from '../adapters/smart200-awl.mjs'
import { decodeGBK, encodeGBK } from '../lib/gbk-encode.mjs'
import { renderSymbolsXlsx } from '../lib/symbols-xlsx.mjs'
import { renderDataBlock } from './data-block.mjs'
import { renderSystemBlockChecklist, validateSystemBlock } from '../lib/system-block-checklist.mjs'
import { buildFromSpec } from '../lib/declarative-program.mjs'

// 项目 README(<名称>_README.md),模板见 docs/deliverables-definition.md §8
function buildProjectReadme(spec, specPath, delivered, dataBlockReason, smartPath) {
  const title = spec.title || 'program'
  const specName = basename(specPath || 'spec.json')
  const smartName = basename(smartPath)
  const smartReady = existsSync(smartPath)
  const L = []
  L.push(`# ${title} — 项目 README`)
  L.push('')
  L.push('本文件说明本套 PLC 程序交付物中每个文件的定位与用法。')
  L.push('')
  if (spec.description) {
    L.push('## 项目说明')
    L.push('')
    L.push(String(spec.description).trim())
    L.push('')
  }
  L.push('## 文件清单')
  L.push('')
  L.push('| 文件 | 定位 | 用途 / 使用方式 |')
  L.push('|---|---|---|')
  if (smartReady) {
    L.push(`| \`${smartName}\` | 完整工程（主交付件） | MicroWIN SMART 可直接打开；程序块、符号表与按 spec 生成的数据块随工程带入；系统块其余项按核对单人工设置。 |`)
  } else {
    L.push(`| \`${smartName}\` | 完整工程（主交付件，待生成） | 用 \`node tools/gen-smart.mjs <spec.json> -o ${smartName}\` 生成后，用 MicroWIN SMART 打开；交付时必须包含。 |`)
  }
  const roles = {
    awl: ['程序本体（MicroWIN 导入件）', '在 MicroWIN 中“文件 → 导入 → POU”；导入并编译后查看梯形图。'],
    symbols: ['符号表（Excel 表，不是程序文件）', '不能作为文件导入；用 Excel 打开后复制粘贴到 MicroWIN 符号表。'],
    dataBlock: ['数据块（MicroWIN 导入件）', '在 MicroWIN 中“文件 → 导入 → DB”；采用 .awl 路线时必须与 .awl 一并导入。'],
    systemBlock: ['系统块核对单（参考件）', '无 MicroWIN 导入通道；在 MicroWIN“系统块”对话框逐项照填并下载。'],
  }
  for (const d of delivered) {
    const name = d.path.split(/[\\/]/).pop()
    const [role, use] = roles[d.kind] || [d.desc || '交付件', d.desc || '']
    L.push(`| \`${name}\` | ${role} | ${use} |`)
  }
  L.push(`| \`${specName}\` | 生成源（spec JSON，不是 MicroWIN 导入件） | 定义程序逻辑、符号、数据块初值与系统块配置；修改后重新生成；请与交付物一并保留。 |`)
  L.push('')
  const missing = []
  if (dataBlockReason) missing.push(`- 数据块：${dataBlockReason}。`)
  if (!delivered.some((d) => d.kind === 'systemBlock')) missing.push('- 系统块核对单：本次未提供（spec 未声明 systemBlock）。')
  if (missing.length) {
    L.push('## 未生成项及理由')
    L.push('')
    L.push(...missing)
    L.push('')
  }
  L.push('## 生成源（JSON）定位')
  L.push('')
  L.push(`- \`${specName}\` 是声明式生成源（spec JSON），**不是 MicroWIN 可导入的交付件**；不要把 JSON 当程序导入。`)
  L.push('- 它记录程序块/网络、符号、数据块初值、系统块配置等。需要修改逻辑或参数时改这份 JSON，再重新生成。')
  L.push('- 重新生成：`node tools/plc-program.mjs <spec.json> -o <名称>.awl`（生成 .awl、_符号表.xlsx、_db.txt、_system_block.md 与本 README）；完整工程：`node tools/gen-smart.mjs <spec.json> -o <名称>.smart`。')
  L.push('')
  L.push('## 使用步骤')
  L.push('')
  if (smartReady) L.push(`1. 首选：用 MicroWIN SMART 打开 \`${smartName}\`。`)
  else L.push(`1. 首选：先执行上面的 gen-smart 命令生成 \`${smartName}\`，再用 MicroWIN SMART 打开。`)
  L.push('2. 如采用分立导入：导入 .awl（POU）；有 _db.txt 时一并导入（DB）；符号表按 _符号表.xlsx 复制粘贴；系统块按 _system_block.md 核对填写。')
  L.push('3. 编译后逐块查看梯形图，确认没有“无效程序段”，再把程序与系统块下载到 CPU。')
  L.push('4. 注意：.awl 不带数据块时 V 区初值全为 0；有 _db.txt 时必须一并导入。')
  L.push('')
  return L.join('\n')
}

async function main() {
  const argv = process.argv.slice(2)
  const specPath = argv[0]
  if (!specPath) {
    console.error('usage: node tools/plc-program.mjs <spec.json> [-o out.awl] [--inspect]')
    process.exit(1)
  }
  const spec = JSON.parse(readFileSync(specPath, 'utf8'))
  const prog = buildFromSpec(spec)
  const r = await smart200AwlAdapter.generate(prog, { outName: spec.title })
  const bytes = r.files[0].bytes
  if (argv.includes('--inspect')) {
    console.log(decodeGBK(bytes))
    return
  }
  const outArg = argv.indexOf('-o')
  const out = outArg >= 0 ? argv[outArg + 1] : join(dirname(specPath), (spec.title || 'program').replace(/[^\w\u4e00-\u9fa5-]+/g, '_') + '.awl')
  const base = join(dirname(out), basename(out, '.awl')) // 同名各产物共用前缀
  writeFileSync(out, bytes)
  console.log(`wrote ${out} (${bytes.length} bytes)`)
  const delivered = [{ kind: 'awl', path: out, bytes, desc: '梯形图程序(必有;MicroWIN 文件→导入→POU,导入后渲染成梯形图)' }]

  // 符号表 .xlsx(有 symbols 时)
  if (spec.symbols && Array.isArray(spec.symbols.tables) && spec.symbols.tables.length) {
    const symSpec = { title: spec.symbols.title || spec.title, tables: spec.symbols.tables }
    const xlsxPath = base + '_符号表.xlsx'
    const xb = renderSymbolsXlsx(symSpec)
    writeFileSync(xlsxPath, xb)
    delivered.push({ kind: 'symbols', path: xlsxPath, bytes: xb.length, desc: '符号表(有符号时;不能作文件导入,Excel 打开复制粘贴进 MicroWIN 符号表)' })
    console.log(`wrote ${xlsxPath} (${xb.length} bytes) [symbols]`)
  }

  // 数据块 .txt(条件性 spec.dataBlock;无则给理由)
  let dataBlockReason = null
  if (spec.dataBlock && Array.isArray(spec.dataBlock.pages) && spec.dataBlock.pages.length) {
    const dbText = renderDataBlock({ title: spec.dataBlock.title || spec.title, pages: spec.dataBlock.pages })
    const dbPath = base + '_db.txt'
    const dbBytes = encodeGBK(dbText)
    writeFileSync(dbPath, dbBytes)
    delivered.push({ kind: 'dataBlock', path: dbPath, bytes: dbBytes.length, desc: '数据块(MicroWIN 文件→导入→DB)' })
    console.log(`wrote ${dbPath} [dataBlock]`)
  } else {
    // 判定"为何不生成数据块"(按 docs/deliverables-definition.md §4)
    const usesV = JSON.stringify(spec.blocks || []).toUpperCase().includes('V')
    dataBlockReason = !spec.dataBlock
      ? '本 spec 未声明 dataBlock(未需预置初值的工作存储区 V)'
      : (spec.dataBlock && spec.dataBlock.pages && !spec.dataBlock.pages.length ? 'dataBlock.pages 为空' : null)
    if (!dataBlockReason && usesV) {
      dataBlockReason = '程序用到 V 区,但未声明需下载初值;如要预置请在 MicroWIN 数据块手填'
    }
    if (!dataBlockReason) dataBlockReason = '本程序未使用需预置初值的工作存储区(V),故不生成数据块'
    console.log(`[note] 未生成数据块: ${dataBlockReason}`)
  }

  // 系统块配置核对单 .md(参考性 spec.systemBlock)
  if (spec.systemBlock && typeof spec.systemBlock === 'object') {
    const probs = validateSystemBlock(spec.systemBlock)
    for (const p of probs) console.warn(`[warn] systemBlock: ${p}`)
    const md = renderSystemBlockChecklist(spec.systemBlock)
    const mdPath = base + '_system_block.md'
    writeFileSync(mdPath, md)
    delivered.push({ kind: 'systemBlock', path: mdPath, bytes: md.length, desc: '系统块配置核对单(参考性;无 MicroWIN 导入通道,人工在 系统块 对话框照填后下载到 CPU)' })
    console.log(`wrote ${mdPath} [systemBlock]`)
  }

  // 项目 README(汇总;明确 .smart 与 JSON 生成源定位)
  const readmePath = base + '_README.md'
  writeFileSync(readmePath, buildProjectReadme(spec, specPath, delivered, dataBlockReason, base + '.smart'))
  console.log(`wrote ${readmePath} [README]`)

  for (const n of r.notes) console.log(`[note] ${n}`)
}

main().catch((e) => { console.error('error:', e.message); process.exit(1) })
