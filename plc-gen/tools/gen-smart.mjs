#!/usr/bin/env node
// tools/gen-smart.mjs
// ============================================================================
// 通用声明式 spec → .smart 一键生成（本体内置，不依赖任何工艺插件）。
//
// 流程：
//   1. 用 lib/declarative-program.mjs + adapters/smart200-awl.mjs 生成程序
//   2. 把 OB1 名规范成 MAIN（引擎只认 ORGANIZATION_BLOCK MAIN:OB1）
//   3. 拼入可选数据块与符号表；I/Q 符号默认走独立「I/O 符号」表
//   4. 调 platform/smart-engine.mjs 的官方引擎 buildSmart
//   5. 可选改 CPU 型号（等长型号），复制到目标 .smart 路径
//
// 用法：
//   node tools/gen-smart.mjs <spec.json> [选项]
//   node tools/gen-smart.mjs <spec.json> -o out.smart
//   node tools/gen-smart.mjs <spec.json> --prepare-only --awl-out engine-input.awl
// ============================================================================
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { smart200AwlAdapter } from '../adapters/smart200-awl.mjs'
import { buildFromSpec } from '../lib/declarative-program.mjs'
import { renderDataBlock } from './data-block.mjs'
import { decodeGBK } from '../lib/gbk-encode.mjs'
import { renderSymbolTableText } from '../lib/symbol-table-text.mjs'
import { buildSmart, summarizeResult } from '../platform/smart-engine.mjs'
import { readCpu, patchCpu } from '../platform/smart-cpu-patch.mjs'
import { buildIoSymbolMap, filterIqRows, ioRowsFor, createIoTable, patchIoRows, DEFAULT_DI } from '../platform/smart-io-symbol-table.mjs'

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)
const ROOT = join(__dirname, '..')

const USAGE = [
  '用法: node tools/gen-smart.mjs <spec.json> [选项]',
  '',
  '选项:',
  '  -o, --out <file.smart>    输出路径(缺省: spec 同目录 <标题>.smart)',
  '  --awl-out <file>          另存引擎输入 STL(含数据块与符号表，UTF-8 BOM/CRLF)',
  '  --prepare-only            只准备引擎输入，不调用引擎(可与 --awl-out 配合)',
  '  --cpu <型号>              覆盖 CPU 型号(例如 SR60；须与模板 ST40 等长)',
  '  --no-io-symbol-table      跳过 I/O 符号表，I/Q 符号留在系统符号表',
  '  --io-di <n>               I 区固定行数(默认 36)',
  '  --v-ceil <n>              V 区符号上限字节(默认 6143)',
  '  --exe <smart-engine.exe>  覆盖引擎路径',
  '  --install-dir <dir>       覆盖 MicroWIN 安装目录',
  '  --work-dir <dir>          引擎临时目录的父级',
  '  --keep-work               保留临时目录(调试用)',
  '  -h, --help                显示本帮助',
].join('\n')

/** 符号表渲染只认 engine 的 3 列表格；这里把 spec.symbols.tables 规范成 {name, rows}。 */
export function specSymbolTables(spec) {
  const tables = spec && spec.symbols && spec.symbols.tables
  if (!Array.isArray(tables)) return []
  return tables.map((t) => ({
    name: (t && t.name) || '',
    rows: Array.isArray(t && t.rows) ? t.rows.map((r) => (Array.isArray(r) ? [...r] : r)) : [],
  }))
}

/** 引擎只认 ORGANIZATION_BLOCK MAIN:OB1；spec 显式写的中文主块名在送引擎前归一。 */
export function normalizeMainBlockHeader(awlText) {
  return String(awlText).replace(/^ORGANIZATION_BLOCK[ \t]+[^\r\n:]+:OB1\b/m, 'ORGANIZATION_BLOCK MAIN:OB1')
}

/** 引擎启动失败若为权限拒绝，给出可直接照做的重试方式（DSH 沙箱实测会对发布目录 exe 报 EPERM）。 */
export function spawnFailureHint(reason) {
  const s = String(reason || '')
  if (!/EPERM|EACCES|access is denied|拒绝访问/i.test(s)) return null
  return [
    '  提示: 当前环境拒绝执行该引擎（EPERM/EACCES）。可改用可执行副本并指定可写工作目录重试:',
    '    node tools/gen-smart.mjs <spec.json> -o out.smart --exe <可执行的smart-engine.exe> --work-dir <可写目录>',
  ].join('\n')
}

/** 生成 .smart 后同步同前缀 README 的主工程状态（若存在 <base>_README.md）。 */
export function updateProjectReadmeSmart(smartPath) {
  const base = String(smartPath).replace(/\.smart$/i, '')
  const readme = base + '_README.md'
  if (!existsSync(readme)) return false
  const smartName = basename(smartPath)
  const readyRow = `| \`${smartName}\` | 完整工程（主交付件） | MicroWIN SMART 可直接打开；程序块、符号表与按 spec 生成的数据块随工程带入；系统块其余项按核对单人工设置。 |`
  const original = readFileSync(readme, 'utf8').split(/\r?\n/)
  const lines = [...original]
  const idx = lines.findIndex((l) => l.startsWith(`| \`${smartName}\` | 完整工程（主交付件，待生成） |`))
  if (idx >= 0) lines[idx] = readyRow
  const next = lines.join('\n').replace(/（若尚未生成，先执行上面的 gen-smart 命令）/g, '')
  if (next === original.join('\n')) return false
  writeFileSync(readme, next, 'utf8')
  return true
}

/** 生成引擎输入：OB1 归一 + 可选数据块 + 符号表（I/Q 可剔除）。 */
export async function prepareSmartBuild(spec, opts = {}) {
  if (!spec || typeof spec !== 'object') throw new Error('规格必须是 JSON 对象')
  if (!Array.isArray(spec.blocks) || !spec.blocks.length) throw new Error('规格缺少 blocks(至少一个 OB)')
  const prog = buildFromSpec(spec)
  const generated = await smart200AwlAdapter.generate(prog, { outName: spec.title })
  const awlText = normalizeMainBlockHeader(decodeGBK(generated.files[0].bytes))
  const dbText = spec.dataBlock && Array.isArray(spec.dataBlock.pages) && spec.dataBlock.pages.length
    ? renderDataBlock(spec.dataBlock).trimEnd()
    : ''
  const tables = specSymbolTables(spec)
  const ioMap = buildIoSymbolMap(tables)
  const includeIq = opts.includeIq !== false
  const feedTables = includeIq ? tables : filterIqRows(tables)
  const sym = renderSymbolTableText(feedTables, Number.isFinite(opts.vCeil) ? { vCeil: opts.vCeil } : {})
  const combo = [awlText.trimEnd(), dbText, sym.text.trimEnd()].filter(Boolean).join('\r\n\r\n') + '\r\n'
  return {
    awlText: awlText.trimEnd(),
    dbText,
    symbolText: sym.text,
    combo,
    symInfo: { count: sym.count, dup: sym.dup, skipped: sym.skipped, overCeil: sym.overCeil, denied: sym.denied },
    ioMap,
    notes: generated.notes || [],
  }
}

function parseArgs(argv) {
  const o = { positional: [] }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    const next = (name) => {
      if (i + 1 >= argv.length) throw new Error(`${name} 缺少参数`)
      return argv[++i]
    }
    if (a === '-h' || a === '--help') o.help = true
    else if (a === '-o' || a === '--out') o.out = next(a)
    else if (a === '--awl-out') o.awlOut = next(a)
    else if (a === '--prepare-only') o.prepareOnly = true
    else if (a === '--cpu') o.cpu = next(a)
    else if (a === '--no-io-symbol-table') o.noIoSymbolTable = true
    else if (a === '--io-di') o.ioDi = Number(next(a))
    else if (a === '--v-ceil') o.vCeil = Number(next(a))
    else if (a === '--exe') o.exe = next(a)
    else if (a === '--install-dir') o.installDir = next(a)
    else if (a === '--work-dir') o.workDir = next(a)
    else if (a === '--keep-work') o.keepWork = true
    else if (a.startsWith('-')) throw new Error(`未知选项: ${a}`)
    else o.positional.push(a)
  }
  if (o.ioDi !== undefined && (!Number.isInteger(o.ioDi) || o.ioDi <= 0)) throw new Error('--io-di 必须是正整数')
  if (o.vCeil !== undefined && (!Number.isFinite(o.vCeil) || o.vCeil < 0)) throw new Error('--v-ceil 必须是非负数')
  return o
}

function defaultEngineExe() {
  const cand = join(ROOT, '..', 'dsh-plc-smart-0.1.1', 'engine', 'smart-engine.exe')
  return existsSync(cand) ? cand : undefined
}

async function main() {
  const opts = parseArgs(process.argv.slice(2))
  if (opts.help) { console.log(USAGE); return }
  if (!opts.positional.length) {
    console.error(USAGE)
    throw new Error('缺少 spec.json')
  }
  if (opts.positional.length > 1) throw new Error(`只能指定一个 spec，收到: ${opts.positional.join(' ')}`)
  const specPath = resolve(opts.positional[0])
  const spec = JSON.parse(readFileSync(specPath, 'utf8').replace(/^\uFEFF/, ''))
  const title = spec.title || basename(specPath).replace(/\.json$/i, '')
  const out = resolve(opts.out || join(dirname(specPath), title.replace(/[^\w\u4e00-\u9fa5-]+/g, '_') + '.smart'))
  const useIoSymbolTable = !opts.noIoSymbolTable && buildIoSymbolMap(specSymbolTables(spec)).entries.length > 0
  const includeIq = !useIoSymbolTable
  const prepareOpts = { includeIq, vCeil: opts.vCeil }
  const prepared = await prepareSmartBuild(spec, prepareOpts)

  // ★ 官方引擎在受限环境里对系统 Temp 的写权限可能被拒(实测 rc=9
  //   UnauthorizedAccessException)；默认把引擎工作区放在项目内可写目录。
  let baseWork = opts.workDir ? resolve(opts.workDir) : (opts.prepareOnly ? tmpdir() : join(ROOT, 'samples'))
  mkdirSync(baseWork, { recursive: true })
  const work = mkdtempSync(join(baseWork, 'plcgen-gen-smart-'))
  try {
    console.log(`准备: OB1=MAIN，数据块=${prepared.dbText ? '有' : '无'}，符号=${prepared.symInfo.count} 条，I/Q 点位=${prepared.ioMap.entries.length} 个${useIoSymbolTable ? '（走 I/O 符号表）' : ''}`)
    for (const n of prepared.notes) console.log('[note] ' + n)

    if (opts.awlOut) {
      const awlOut = resolve(opts.awlOut)
      mkdirSync(dirname(awlOut), { recursive: true })
      writeFileSync(awlOut, '\uFEFF' + prepared.combo.replace(/\r?\n/g, '\r\n'), 'utf8')
      console.log(`wrote ${awlOut} (engine-ready STL)` )
    }
    if (opts.prepareOnly) {
      console.log('--prepare-only: 未调用引擎，未生成 .smart')
      return
    }

    const exe = opts.exe ? resolve(opts.exe) : defaultEngineExe()
    const buildOnce = async (combo) => buildSmart({
      awl: combo, outPath: join(work, 'out.smart'), workDir: work, exe, installDir: opts.installDir,
    })
    let built = await buildOnce(prepared.combo)
    console.log(summarizeResult(built.result))
    if (!built.smart || !built.result.ok || (built.result.errorCount || 0) > 0) {
      console.error('✗ 引擎编译未通过，未写出 .smart')
      if (built.result.reason) console.error('  原因: ' + built.result.reason)
      const hint = spawnFailureHint(built.result.reason)
      if (hint) console.error(hint)
      process.exitCode = 1
      return
    }
    const tmpSmart = join(work, 'out.smart')

    if (useIoSymbolTable) {
      const di = opts.ioDi ?? DEFAULT_DI
      try {
        const rows = ioRowsFor(prepared.ioMap.maxQ, di)
        const r = createIoTable({ prjPath: tmpSmart, entries: prepared.ioMap.entries, rows, di, workDir: work })
        if (r.named <= 0) throw new Error('I/O 表没有命名任何行: ' + r.output.trim().slice(-200))
        const fx = patchIoRows(tmpSmart, tmpSmart, di)
        console.log(`I/O 符号表: ${r.named}/${rows} 行已命名(失败 ${r.failed}、越界跳过 ${r.skipped})；行尾 ${fx.changed ? '22B→32B' : '已就绪'}`)
      } catch (e) {
        console.warn('⚠ I/O 符号表生成失败: ' + e.message)
        console.warn('  回退: 把 I/Q 符号并入用户符号表重建（符号不丢失）')
        console.warn('  提示: 受限环境若不需 I/O 分表，可用 --no-io-symbol-table 跳过该步骤')
        const fallback = await prepareSmartBuild(spec, { includeIq: true, vCeil: opts.vCeil })
        built = await buildOnce(fallback.combo)
        console.log(summarizeResult(built.result))
        if (!built.smart || !built.result.ok || (built.result.errorCount || 0) > 0) {
          console.error('✗ 回退重建也失败，未写出 .smart')
          if (built.result.reason) console.error('  原因: ' + built.result.reason)
          const hint = spawnFailureHint(built.result.reason)
          if (hint) console.error(hint)
          process.exitCode = 1
          return
        }
        console.log(`回退完成: 用户符号 ${fallback.symInfo.count} 条（含 I/Q），符号未丢失；I/O 表步骤已跳过`)
      }
    }

    const cpuTarget = opts.cpu || (spec.hardware && spec.hardware.cpu && spec.hardware.cpu.model)
    if (cpuTarget) {
      const before = readCpu(tmpSmart)
      const r = patchCpu(tmpSmart, cpuTarget)
      const after = readCpu(tmpSmart)
      console.log(`CPU 型号: ${before} → ${after ?? cpuTarget} (${r.hits} 处，${r.bytes} 字节)`)
      if (!after) throw new Error(`CPU 改写后读不到型号(目标 ${cpuTarget})`)
    }

    mkdirSync(dirname(out), { recursive: true })
    copyFileSync(tmpSmart, out)
    console.log(`✓ 已写出 ${out} (${statSync(out).size} 字节)`)
    if (updateProjectReadmeSmart(out)) console.log('已更新项目 README 中的 .smart 状态')
  } finally {
    if (!opts.keepWork) rmSync(work, { recursive: true, force: true })
    else console.log(`[keep-work] 临时目录: ${work}`)
  }
}

const isMain = process.argv[1] && resolve(fileURLToPath(import.meta.url)) === resolve(process.argv[1])
if (isMain) {
  main().catch((e) => { console.error('✗ ' + e.message); process.exitCode = 1 })
}
