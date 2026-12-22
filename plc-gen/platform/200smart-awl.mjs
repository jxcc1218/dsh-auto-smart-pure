// platform/200smart-awl.mjs
// ============================================================================
// 适配层 · 200 SMART / MicroWIN SMART(.awl 文本)
//
// 职责(架构重构 阶段6):把**中立的块行数组**变成**这台平台认的交付物**。
//   · 编码:GB18030/GBK + CRLF(见 docs/generation-norms.md §1)
//   · 文件形态:.awl 程序 + 配套数据块 .txt
//   · 交付纪律:G15 —— .awl 不带数据块 → 参数全 0 → 程序没反应,必须成对给
//
// ★ 这是"平台相关"的部分:换成博途时,新增 platform/tia-portal.mjs 实现同名接口,
//   内核(core/)与工艺(processes/)**不用改**。
//
// 接口(供引擎调用):
//   writeProgram(outPath, lines)          → { path, bytes, lineCount }
//   writeDataBlock(outPath, plan, opts)   → { path, bytes, pages, entries }
// ============================================================================
import { writeFileSync } from 'node:fs'
import { encodeGBK } from '../lib/gbk-encode.mjs'
import { renderDataBlock } from '../tools/data-block.mjs'

/** 平台标识(引擎/日志用) */
export const platform = {
  id: '200smart-awl',
  name: 'STEP 7-MicroWIN SMART(.awl 文本导入)',
  programExt: '.awl',
  dataBlockExt: '_数据块.txt',
}

/**
 * 写出程序文件。
 * @param {string} outPath  目标路径(.awl)
 * @param {string[]} lines  块行数组(由工艺层生成 + 内核自检通过)
 * @returns {{path:string, bytes:number, lineCount:number}}
 */
export function writeProgram(outPath, lines) {
  // .awl 规范:GBK/GB18030 编码 + CRLF
  const text = lines.join('\r\n') + '\r\n'
  const buf = encodeGBK(text)
  writeFileSync(outPath, buf)
  return { path: outPath, bytes: buf.length, lineCount: lines.length }
}

/**
 * 写出配套数据块(G15 的必需品)。
 * 只负责平台侧编码与落盘；数据块内容由调用方(工艺层)先用 buildDataBlockFromPlan
 * 等职责明确的构造器生成 dbSpec，再交给本函数。
 * @param {string} outPath  目标路径(_数据块.txt)
 * @param {object} dbSpec   数据块视图(含 pages/values 等，供 renderDataBlock 渲染)
 * @returns {{path:string, bytes:number, pages:number, entries:number}}
 */
export function writeDataBlock(outPath, dbSpec) {
  const dbText = renderDataBlock(dbSpec)
  const dbBuf = encodeGBK(dbText)
  writeFileSync(outPath, dbBuf)
  return {
    path: outPath,
    bytes: dbBuf.length,
    pages: dbSpec.pages.length,
    entries: dbSpec.pages.reduce((s, p) => s + p.values.length, 0),
  }
}

/** 由程序输出路径推导默认的数据块输出路径(与程序同名 + `_数据块.txt`) */
export function defaultDataBlockPath(programPath) {
  return programPath.replace(/\.awl$/i, '') + platform.dataBlockExt
}
