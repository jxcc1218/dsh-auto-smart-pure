// tools/edit-smart.mjs — 命令行编辑 .smart(符号表 + 网络操作数地址 / 批量重映射)。
//
// 用法:
//   node tools/edit-smart.mjs <src.smart> <edit.json> [-o <out.smart>]
//   node tools/edit-smart.mjs <src.smart> --list-net     # 列出网络操作数(便于写 edit.json)
//   node tools/edit-smart.mjs <src.smart> --list-sym     # 列出符号记录
//
// edit.json 结构(字段含义见 adapters/smart200.js 的 changes):
//   {
//     "symbols": [ {"index":0, "name":"S1", "area":"M", "byteOffset":3, "bit":5} ],
//     "networkOperands": [ {"from":"I0.0","to":"I0.1","regionStart":2350,"regionEnd":3120} ],
//     "remaps": [ {"mappings":[{"from":"VW100","to":"VW300"},{"from":"VW200","to":"VW400"}],
//                  "regionStart":3100,"regionEnd":4000} ]
//   }
//   regionStart/regionEnd 缺省即网络体默认(base 用 [2350,3120));若源不是 base 家族,先用 --list-net 看实际 offset。
// 产物: 默认写到 src 同目录 <src名>_edited.smart;可用 -o 指定。
//
// 说明: 产物均基于已验证的写回规则;改网络操作数地址经 MicroWIN 实测可开(无需重算块校验)。
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, basename, join } from 'node:path'
import { readSmart } from '../lib/smart200-container.mjs'
import { scanSymbolRecords } from '../lib/parse-smart-symbols.mjs'
import { scanNetworkOperands } from '../lib/smart200-network-operands.mjs'
import { getAdapter } from '../adapters/index.js'

function usage() {
  console.error('usage:')
  console.error('  node tools/edit-smart.mjs <src.smart> <edit.json> [-o <out.smart>]')
  console.error('  node tools/edit-smart.mjs <src.smart> --list-net   # 列出网络操作数')
  console.error('  node tools/edit-smart.mjs <src.smart> --list-sym   # 列出符号记录')
  process.exit(1)
}

async function main() {
  const argv = process.argv.slice(2)
  const src = argv[0]
  if (!src) return usage()
  const smart = readFileSync(src)
  const { inflated } = readSmart(smart)

  // --list 模式
  if (argv.includes('--list-net')) {
    const recs = scanNetworkOperands(inflated)
    console.log(`network operands = ${recs.length}`)
    for (const r of recs) {
      console.log(`@${String(r.recStart).padStart(6)}  ${r.addr.padEnd(10)} type=${r.typeName.padEnd(5)} area=${r.area} rec=${r.recStart}`)
    }
    return
  }
  if (argv.includes('--list-sym')) {
    const recs = scanSymbolRecords(inflated)
    console.log(`symbol records = ${recs.length}`)
    const seen = new Set()
    for (const r of recs) {
      const k = r.recStart + '|' + r.nameHex
      if (seen.has(k)) continue
      seen.add(k)
      console.log(`@${String(r.recStart).padStart(6)}  "${r.name.trimEnd()}" ${r.area}${r.byteOffset}.${r.bit} (idx in scan order)`)
    }
    return
  }

  // 编辑模式
  const editPath = argv[1]
  if (!editPath) return usage()
  const outArg = argv.indexOf('-o')
  const out = outArg >= 0 ? argv[outArg + 1] : join(dirname(src), basename(src, '.smart') + '_edited.smart')

  const changes = JSON.parse(readFileSync(editPath, 'utf8'))
  const adapter = getAdapter('smart200')
  const result = await adapter.edit({ source: smart, outName: basename(out, '.smart'), changes })
  const bytes = result.files[0].bytes
  writeFileSync(out, bytes)
  console.log(`wrote ${out} (${bytes.length} bytes, src ${smart.length})`)
  for (const n of result.notes) console.log(`[note] ${n}`)
}

main().catch((e) => { console.error('error:', e.message); process.exit(1) })
