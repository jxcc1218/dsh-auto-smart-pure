// lib/symbols-xlsx.mjs
// ============================================================================
// 从"符号表容器"生成 MicroWIN SMART 配套 .xlsx(Buffer)的共享逻辑。
// 被 tools/symbols-xlsx.mjs(独立符号 JSON)与 tools/plc-program.mjs(spec.symbols)共用。
//
// 交付格式(权威,见 docs/symbols-xlsx-format.md):单张 worksheet 上下堆叠多张命名符号表;
//   每张表 = 合并表名行(文字直接为符号表名,如"输入输出符号") + 表头(符号名/地址/注释) + 数据;表间空 3 行。
//   主人用 Excel 打开 → 复制表名行文字给 MicroWIN 新符号表重命名 → 复制数据列粘贴进符号表。
//
// 输入符号容器(两种等价):
//   { title?, tables: [{ name, rows: [["符号","地址","注释"], ...] }, ...] }   (独立输入)
//   或作为主规格字段  spec.symbols = { title?, tables: [...] }                 (随 .awl 同产)
// 中文可作符号名(勿以数字开头)。
// ============================================================================
import { buildXlsx } from './xlsx-write.mjs'

export function symbolsToSheets(symbols) {
  const tables = (symbols && symbols.tables) || []
  if (!tables.length) throw new Error('symbols-xlsx: 没有可用的符号表(tables 为空)')
  const rows = []
  tables.forEach((t, idx) => {
    if (idx > 0) {
      rows.push([], [], []) // 表与表之间空 3 行
    }
    // 表名行:A 起合并三列,文字直接就是符号表名(如"输入输出符号"),主人复制这格文字给 MicroWIN 新符号表改名;水平居中。
    rows.push({ cells: [String(t.name)], merge: [1, 3], center: true })
    rows.push(['符号名', '地址', '注释'])
    for (const r of t.rows || []) {
      if (!Array.isArray(r)) continue
      rows.push([r[0] ?? '', r[1] ?? '', r[2] ?? ''])
    }
  })
  const sheetName = (symbols && symbols.title) || (tables[0] && tables[0].name) || '符号表'
  return [{ name: sheetName, rows }]
}

/**
 * 由符号容器生成 .xlsx Buffer。
 * @param {{title?:string, tables:Array}} symbols
 * @returns {Buffer}
 */
export function renderSymbolsXlsx(symbols) {
  const sheets = symbolsToSheets(symbols)
  return buildXlsx(sheets, { title: (symbols && symbols.title) || (sheets[0] && sheets[0].name) || 'plc-gen symbols' })
}
