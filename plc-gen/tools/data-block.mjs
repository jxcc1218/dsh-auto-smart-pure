// tools/data-block.mjs
// ============================================================================
// 把"数据块 JSON"生成 MicroWIN SMART 能导入的数据块 ASCII 文本(.txt/.awl)。
//
// 依据(权威):
//  - MicroWIN 数据块能与 ASCII 文本文件互相导入/导出(官方 Import 有 DB 项;Export 可导数据块文件夹)。
//  - 结构见主人导出样例 `samples/数据块测试.txt`:文件=多个数据页(tab),每页:
//        DATA_BLOCK_TAB <页面名>
//        //
//        BEGIN
//        // (固定帮助注释 + 可选用户注释)
//        <地址> <初值>
//        END_DATA_BLOCK_TAB
//  - 值规则(官方帮助):对 V/VB/字节、VW/字、VD/双字 赋常数(数字或字符串);分隔符可为 逗号/制表/空格;
//    二进制可用 1/0 或 true/false/on/off(任意大小写);字符常量单引号 'A'(VW≤2字符,VD≤4字符);
//    字符串双引号 "ABC"(仅 V/VB,含长度前缀字节);可选注释 //。编码 GB18030/GBK、CRLF。
//
// 输入 JSON:
//   { "title": "可选", "pages": [
//       { "name": "页面名", "comment": "可选用户注释", "values": [ ["VB0",12], ["VW10",20], ... ] }
//     ] }
//   values 每项可为 [地址, 值] 或 [地址, 值, 注释];值可为数字/字符串。
//
// 用法:
//   node tools/data-block.mjs <db.json> [-o out.txt|.awl] [--inspect]
// ============================================================================
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, basename, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { encodeGBK } from '../lib/gbk-encode.mjs'

const HEADER_COMMENT = [
  '//',
  '//数据页注释',
  '//',
  '//按 F1 获取帮助和示例数据页',
  '//',
]

function renderValue(v) {
  // v: 数字或字符串;MicroWIN 数据块可直接写数字/字符串,生成时原样(不加 +)。字符串按原样。
  return String(v)
}

function renderPage(p) {
  const out = []
  out.push(`DATA_BLOCK_TAB ${p.name}`)
  out.push('//')
  out.push('BEGIN')
  out.push('//')
  // 页内固定帮助注释(对齐主人导出样例 数据块测试.txt)
  out.push(...HEADER_COMMENT.slice(0, 2))   // '//', '//数据页注释'
  out.push(...HEADER_COMMENT.slice(2))      // '//', '//按F1...', '//'
  out.push('')
  if (p.comment) out.push(`//${p.comment}`)
  // ★ 值注释:注释跟在值后方,与值之间 **2 个空格**(主人 2026-09-12 定案)。
  //
  // 为什么不再对齐:主人实测 —— **间距由 MicroWIN 导入时自己重排**(固定 ~26 空格),
  //   文件里写几个空格都会被覆盖("我将某个数据块改成空2格,然后再导出导入,
  //   结果就变成了很多格。哪怕是直接从TXT文件复制粘贴进去也是这样")。
  //   ⇒ 文件侧的对齐**无实际意义**;取 2 空格,让**文本编辑器里最好读**
  //    (不拖着几十个空格横着跑),导入后由软件自行排版。
  // 形如:  VW112  10  //料斗1-1 吸料时间(秒):…
  for (const row of p.values || []) {
    if (!Array.isArray(row) || row.length === 0) continue
    const addr = String(row[0])
    const val = row.length > 1 ? row[1] : ''
    const head = `${addr}  ${renderValue(val)}`
    const cmt = row.length > 2 && row[2] ? `  //${row[2]}` : ''
    out.push(head + cmt)
  }
  out.push('')
  out.push('END_DATA_BLOCK_TAB')
  return out
}

export function renderDataBlock(spec) {
  const lines = []
  const pages = spec.pages || []
  if (!pages.length) throw new Error('data-block: spec.pages 为空')
  for (const p of pages) {
    lines.push(...renderPage(p))
  }
  return lines.join('\r\n') + '\r\n'
}

function main() {
  const argv = process.argv.slice(2)
  const src = argv[0]
  if (!src) {
    console.error('usage: node tools/data-block.mjs <db.json> [-o out] [--inspect]')
    process.exit(1)
  }
  const spec = JSON.parse(readFileSync(src, 'utf8'))
  const text = renderDataBlock(spec)
  if (argv.includes('--inspect')) { console.log(text); return }
  const outArg = argv.indexOf('-o')
  const out = outArg >= 0 ? argv[outArg + 1] : join(dirname(src), 'data_block.txt')
  writeFileSync(out, encodeGBK(text))
  console.log(`wrote ${out} (${Buffer.byteLength(encodeGBK(text))} bytes)`)
}

// ESM 入口守卫:仅当作为脚本直接运行(非被 import)时执行 main()
if (process.argv[1] && resolve(fileURLToPath(import.meta.url)) === resolve(process.argv[1])) {
  main()
}
