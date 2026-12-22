#!/usr/bin/env node
// tools/sysblock.mjs
// ============================================================================
// 系统块编辑器(命令行) —— 纯 Node，DEM / SH3 都能处理，不依赖 DLL
//
// 用法:
//   node tools/sysblock.mjs show   <in.smart>                     # 读出全部可读字段
//   node tools/sysblock.mjs set    <in.smart> --out <out.smart> \
//        [--retentive "VB0–VB4561"] [--retentive-slot 0] [--retentive-offset 0] \
//        [--cpu SR60]
//   node tools/sysblock.mjs check  <file.smart>                   # 只做结构自检
//
// 当前已打通(实测):
//   · 保持范围(Retentive Ranges):6 个槽，读/写都验证过，引擎认字节；
//   · CPU 型号:改容器字符串(platform/smart-cpu-patch.mjs)；
// 仍未打通:
//   · 扩展模块清单(见 docs/kb/project/sysblock-editable-2026-10-22.md §5)。
// ============================================================================
import { existsSync, copyFileSync } from 'node:fs'
import { join, dirname, basename } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readRetentive, writeRetentive, parseRetentiveSpec, SLOT_COUNT } from '../platform/smart-retentive.mjs'
import { describeSystemBlock } from '../platform/smart-sysblock.mjs'
import { readCpu, patchCpu, CPU_NAMES } from '../platform/smart-cpu-patch.mjs'
import { readCommStartup, writeCommStartup, parseFieldValue, BAUD_RATES, MEDIA_TYPES, CPU_MODES } from '../platform/smart-comm-startup.mjs'
import { readModules } from '../platform/smart-modules.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')

function arg(name, def) {
  const i = process.argv.indexOf(name)
  return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : def
}
function has(name) { return process.argv.includes(name) }

function die(msg) { console.error('✗ ' + msg); process.exit(1) }

/** 打印一份 .smart 的系统块摘要 */
function show(p) {
  if (!existsSync(p)) die('文件不存在: ' + p)
  const sb = describeSystemBlock(p)
  const rt = readRetentive(p)

  console.log('文件      : ' + p)
  console.log('容器      : ' + rt.container + (rt.container === 'SH3' ? '  (⚠ DLL 打不开,本工具可以)' : ''))
  console.log('CPU 槽    : ' + sb.cpu)
  console.log('固件版本  : ' + (sb.firmware || '(未初始化)'))
  console.log('系统块载荷: ' + sb.payloadLen + ' B')
  console.log('保持范围表: @0x' + rt.tableBase.toString(16) + '  (' + SLOT_COUNT + ' 个槽)')
  console.log('')
  console.log('  槽 | 起始偏移 | 元素个数 | 范围               | 内存区 | 宽度')
  console.log('  ---+----------+----------+--------------------+--------+-----')
  for (const s of rt.slots) {
    console.log('   ' + String(s.index).padStart(2) + ' | ' +
      String(s.offset).padStart(8) + ' | ' +
      String(s.count).padStart(8) + ' | ' +
      (s.range || '(空)').padEnd(18) + ' | ' +
      String(s.memArea).padStart(6) + ' | ' +
      String(s.width).padStart(4))
  }
  console.log('')
  const active = rt.slots.filter((s) => s.count > 0)
  if (active.length) {
    console.log('当前生效的保持范围: ' + active.map((s) => s.range).join('  ,  '))
  } else {
    console.log('当前生效的保持范围: (无 —— 全部默认)')
  }

  // ---- 通信口 + 启动模式（相对保持范围表定位）----
  const cs = readCommStartup(p)
  const nm = (arr, i) => (arr[i] !== undefined ? arr[i] : '?' + i)
  console.log('')
  console.log('通信口  Addr = ' + cs.addr.relValue + (cs.addr.consistent ? '' : '  ⚠ 两副本不一致(rel=' + cs.addr.relValue + ' abs=' + cs.addr.absValue + ')'))
  console.log('        Baud = ' + cs.baud[0].value + ' (' + nm(BAUD_RATES, cs.baud[0].value) + ')')
  console.log('        Port = ' + cs.port[0].value)
  console.log('        Media= ' + cs.media[0].value + ' (' + nm(MEDIA_TYPES, cs.media[0].value) + ')')
  console.log('启动    CPUMode = ' + cs.cpumode[0].value + ' (' + nm(CPU_MODES, cs.cpumode[0].value) + ')')

  // ---- 扩展模块清单（只读；格式靠主人 4 份渐进样本 + 系统块截图反推）----
  const md = readModules(p)
  console.log('')
  if (md.count === 0) {
    console.log('扩展模块: (无)')
  } else {
    console.log('扩展模块: ' + md.count + ' 个')
    console.log('  槽 | 型号 | 输入起点 | 输出起点 | 订货号')
    console.log('  ---+------+----------+----------+--------------------------')
    // ⚠️ 起点字段对"无输入/无输出"的模块也会写同一个值（如 DR08 的 in=24 但输入点数=0），
    //    所以显示要看**点数**，不能只看起点是否存在。
    const fmtI = (m) => (m.in > 0 && m.inStart ? 'I' + m.inStart + '.0' : '-')
    const fmtQ = (m) => (m.out > 0 && m.outStart ? 'Q' + m.outStart + '.0' : '-')
    for (const m of md.modules) {
      const known = m.in !== undefined
      console.log('   ' + String(m.slot).padStart(2) + ' | ' +
        String(m.model || ('?' + (m.ident ? m.ident.toString(16) : 'null'))).padEnd(4) + ' | ' +
        (known ? fmtI(m) : '-').padStart(8) + ' | ' +
        (known ? fmtQ(m) : '-').padStart(8) + ' | ' +
        (m.order || '(未知型号)'))
    }
  }
}

/** 自检：能被读出才算结构认识 */
function check(p) {
  if (!existsSync(p)) die('文件不存在: ' + p)
  try {
    const rt = readRetentive(p)
    const sb = describeSystemBlock(p)
    console.log('✓ 结构自检通过')
    console.log('  容器 ' + rt.container + ' / CPU ' + sb.cpu + ' / 保持范围表 @0x' + rt.tableBase.toString(16)
      + ' / ' + rt.slots.length + ' 槽')
    return true
  } catch (e) {
    console.error('✗ ' + e.message)
    return false
  }
}

/** 改系统块：先把输入复制到输出，之后所有修改只作用于输出（绝不碰输入） */
function set(p) {
  if (!existsSync(p)) die('文件不存在: ' + p)
  const out = arg('--out') || p.replace(/\.smart$/i, '_edited.smart')
  if (out === p) die('--out 不能与输入相同(本工具不原地改，避免误伤原件)')
  copyFileSync(p, out)                       // ★ 输入 → 输出，此后只动 out
  const log = []

  // ---- 1) 保持范围 ----
  const retSpec = arg('--retentive')
  if (retSpec !== undefined) {
    const slot = Number(arg('--retentive-slot', '0'))
    const { offset, count } = parseRetentiveSpec(retSpec)
    const ofsOverride = arg('--retentive-offset')
    const ch = { index: slot, count }
    if (offset !== undefined) ch.offset = offset
    if (ofsOverride !== undefined) ch.offset = Number(ofsOverride)
    const r = writeRetentive(out, [ch], out)
    const s = r.after.slots[slot]
    log.push(`保持范围 槽${slot}: ${r.before.slots[slot].range || '(空)'} → ${s.range || '(空)'}  `
      + `[offset=${s.offset} count=${s.count}]`)
  }

  // ---- 2) CPU 型号 ----
  const cpuSpec = arg('--cpu')
  if (cpuSpec !== undefined) {
    const from = readCpu(out)
    patchCpu(out, cpuSpec, out)
    log.push(`CPU 型号: ${from} → ${readCpu(out)}`)
  }

  // ---- 3) 通信口 + 启动模式 ----
  const csChanges = {}
  for (const k of ['baud', 'port', 'media']) {
    const raw = arg('--' + k)
    if (raw !== undefined) csChanges[k] = parseFieldValue(k, raw)
  }
  if (Object.keys(csChanges).length) {
    const r = writeCommStartup(out, csChanges, out)
    const nm = (arr, i) => (arr[i] !== undefined ? arr[i] : '?' + i)
    for (const k of Object.keys(csChanges)) {
      const b = r.before[k][0].value
      const a = r.after[k][0].value
      const label = k === 'baud' ? `${b}(${nm(BAUD_RATES,b)}) → ${a}(${nm(BAUD_RATES,a)})`
        : k === 'media' ? `${b}(${nm(MEDIA_TYPES,b)}) → ${a}(${nm(MEDIA_TYPES,a)})`
        : k === 'cpumode' ? `${b}(${nm(CPU_MODES,b)}) → ${a}(${nm(CPU_MODES,a)})`
        : `${b} → ${a}`
      log.push(`通信口/启动 ${k}: ${label}`)
    }
  }

  if (!log.length) console.log('(没有指定任何要改的项，仅复制)')
  console.log('输出: ' + out)
  for (const l of log) console.log('  ✓ ' + l)
  console.log('')
  check(out)
}

// ---------------- main ----------------
const cmd = process.argv[2]
const target = process.argv[3]

if (!cmd || has('--help') || has('-h')) {
  console.log(`系统块编辑器(纯 Node，DEM/SH3 都支持)

  node tools/sysblock.mjs show  <in.smart>
  node tools/sysblock.mjs check <in.smart>
  node tools/sysblock.mjs set   <in.smart> --out <out.smart>
        --retentive "VB0-VB4561"   # 设保持范围(可加 --retentive-slot 1)
        --cpu SR60                 # 改 CPU 型号
        --baud 9.6k                # 通信口波特率(或数字 0-255)
        --port 1                   # 通信口端口号
        --media rs232              # 通信介质 rs485/rs232
  
  ⚠ 启动模式(cpumode)只能读不能写：它的落点依赖引擎 Open 时重建的结构，盲写会被丢弃。

支持 CPU 型号: ${Object.keys(CPU_NAMES).join(' / ')}
波特率: ${BAUD_RATES.join(' / ')}
介质  : ${MEDIA_TYPES.join(' / ')}
启动  : ${CPU_MODES.join(' / ')}（只读，改启动模式请在 MicroWIN 里做）
说明: 保持范围共 ${SLOT_COUNT} 个槽(slot 0–5)，默认改 slot 0。
⚠ 扩展模块清单仍未打通，见 docs/kb/project/sysblock-editable-2026-10-22.md`)
  process.exit(cmd ? 0 : 1)
}

if (!target) die('缺少目标文件。用 --help 看用法')

if (cmd === 'show') show(target)
else if (cmd === 'check') { if (!check(target)) process.exit(1) }
else if (cmd === 'set') set(target)
else die('未知命令: ' + cmd + '(可用: show / check / set)')
