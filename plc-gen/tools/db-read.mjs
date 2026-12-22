// tools/db-read.mjs
// ============================================================================
// 从 .smart 工程里**读回数据块**（页名 / 地址 / 初值 / 注释），可导出成
// MicroWIN SMART 能直接导入的数据块 ASCII，用于核对生成结果或从旧工程回灌。
//
// 数据来源：lib/smart-read.mjs 的 readSmartDataBlocks()（纯 Node 解析 .smart 字节，
// 不依赖 MicroWIN DLL）。判据与已验证基准：
//   · 页名记录 \u0005\u0000 <len:u16> <名 GBK>；每页值表 = 本页名起点 → 下一页名起点
//   · 值条目 \u0002\u0000 <type> \u0010\u0000\u0000\u0000 <addr:u32>，值在最近一个 \u0002\u0001 之后
//   · 注释两路并集：文本表 <id:u16> \u0002\u0002 … （按页分段编号）+ 定义行
//   与 MicroWIN DLL（P73 DB_GetLine）导出逐条比对：值 0 不符、注释 0 不符。
//
// 用法:
//   node tools/db-read.mjs <file.smart>                 # 打印摘要 + 前若干条
//   node tools/db-read.mjs <file.smart> --all           # 打印全部条目
//   node tools/db-read.mjs <file.smart> --txt out.txt   # 导出成可导入 ASCII（GBK/CRLF）
//   node tools/db-read.mjs <file.smart> --json          # 输出 JSON（机器可读）
// ============================================================================
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readSmartDataBlocks } from '../lib/smart-read.mjs'
import { renderDataBlock } from './data-block.mjs'
import { encodeGBK } from '../lib/gbk-encode.mjs'

function main() {
  const argv = process.argv.slice(2)
  const src = argv.find((a) => !a.startsWith('-'))
  if (!src) {
    console.error('usage: node tools/db-read.mjs <file.smart> [--all] [--txt out.txt] [--json]')
    process.exit(1)
  }

  const pages = readSmartDataBlocks(src)
  if (!pages.length) {
    console.error('未读到数据块（可能工程没有数据块页）')
    process.exit(2)
  }

  if (argv.includes('--json')) {
    console.log(JSON.stringify(pages, null, 2))
    return
  }

  const txtArg = argv.indexOf('--txt')
  if (txtArg >= 0) {
    const out = argv[txtArg + 1]
    if (!out) {
      console.error('--txt 后面要跟输出路径')
      process.exit(1)
    }
    // 复用生成侧的渲染器，保证「读回 → 再导出」与生成侧格式完全一致（可往返比对）
    const spec = {
      pages: pages.map((p) => ({
        name: p.name,
        values: p.values.map((v) => (v.comment ? [v.addr, v.value, v.comment] : [v.addr, v.value])),
      })),
    }
    // ⚠️ 必须 GBK：MicroWIN 导入数据块按 GB18030/GBK 解码，UTF-8 会乱码
    const buf = encodeGBK(renderDataBlock(spec))
    writeFileSync(out, buf)
    console.log(`bytes: ${buf.length}`)
    const total = pages.reduce((n, p) => n + p.values.length, 0)
    console.log(`wrote ${out}（${pages.length} 页 / ${total} 条）`)
    return
  }

  const all = argv.includes('--all')
  console.log(`file : ${resolve(src)}`)
  console.log(`pages: ${pages.map((p) => `${p.name}(${p.values.length})`).join(' / ')}`)
  for (const p of pages) {
    console.log(`\n=== ${p.name} ===`)
    const rows = all ? p.values : p.values.slice(0, 10)
    // 地址定宽 7，值定宽 6，注释原样——与 MicroWIN 导出观感接近但不必对齐（导入时会重排）
    for (const v of rows) {
      const val = typeof v.value === 'string' ? `'${v.value}'` : String(v.value)
      console.log(`${v.addr.padEnd(7)}${val.padEnd(6)}${v.comment ? '//' + v.comment : ''}`.trimEnd())
    }
    if (!all && p.values.length > 10) console.log(`…（另有 ${p.values.length - 10} 条，加 --all 看全部）`)
  }
}

if (process.argv[1] && resolve(fileURLToPath(import.meta.url)) === resolve(process.argv[1])) main()
