// platform/smart-comm-startup.mjs
// ============================================================================
// 读/写 `.smart` 的「通信口」「站地址」「启动模式」—— 纯 Node，零依赖
//
// ★★ 结论（2026-12-07 用主人 4 份真机 A/B 样本重定；推翻 2026-10-22 的"只读"结论）★★
//   通信口（baud / port / media）: **可读可写**
//   站地址（addr）:              **可读写**，两处副本必须同改（0x0a 与 tableBase-9）
//   启动模式（cpumode）:          **可读写**，落点 tableBase + 0xa5
//
//   为什么 2026-10-22 当年判 cpumode 只读（记清楚，别再犯）:
//     · 那次受控实验的 `tableBase` 取自**引擎 Open+Save 之后**的结构（0x5c3）；
//     · 却拿**原始 template**（tableBase=0x5a8）按同一个 delta 去写；
//     · 两个 tableBase 差 0x1b，落点其实是两个不同的地方 ⇒ 写进去引擎不认。
//     ⇒ 错因是「拿 A 结构的表头套 B 结构」，**不是 delta 错**。
//
//   2026-12-07 的正面证据（主人 MicroWIN 存出来的成对样本，每次只改一项）:
//     · `_verify/启动模式从stop改run.smart` vs `_verify/空程序为基准.smart`
//       ⇒ 归一化工程名后逐字节差分只剩 1 处: tableBase + 0xa5  00 → 01
//     · `_verify/rs485通讯地址从2改3.smart` vs 同一基线
//       ⇒ 只剩 2 处: 0x0a  02 → 03 ; tableBase - 9  02 → 03（两个副本同改）
//     · 上面两份的**工程名同长（19 字节）**，二者 A/B 差分恰好 3 处:
//       0x0a / tableBase-9 / tableBase+0xa5 —— 与前述互相佐证。
//   200 份样本普查（plc-gen/samples + _verify 全部可解）:
//     cpumode 值 0×188 / 1×6 / 2×6；真机族（tableBase = nameLen + 1469，101 个）里
//     0 与 1 都真实存在 ⇒ CPU_MODES 三分支不是臆造。
//     addr 双副本一致 193/200；7 个不一致的全是非真机派生物（nameLen 为 0 或 12618）。
//
//   ⚠️ 仍加三重防线：写前查表、写后复校表位置未变、越界即拒。
//   ⚠️ 引擎（PRJ_Open）在 SH3 容器上会挂起 ⇒ **无法用引擎回读复核**，
//      验收只能靠主人在 MicroWIN 打开后看「系统块 / 通信」界面。
//
// 受控实验方法（2026-10-22 前两次失败过，值得记）:
//   · 失败1：diff 被工程名长度污染（`templat` vs `templaX`，头部位移 6380 B）；
//   · 失败2：多字段一起改，无法归因。
//   · 成功做法：**A/B 两个文件工程名等长**，一次只改一个字段，再做差分。
// ============================================================================
import { inflateSync, deflateSync } from 'node:zlib'
import { readFileSync, writeFileSync } from 'node:fs'
import { zlibOffset, locateRetentiveTable } from './smart-retentive.mjs'

/**
 * 可写字段。每处落点二选一:
 *   `delta` = 相对保持范围表 rec0 起点（u8）
 *   `abs`   = 容器体内的绝对偏移
 * ⚠️ addr 有两处副本，**必须同时写**，否则 MicroWIN 与引擎各读一处会打架。
 */
export const WRITABLE_FIELDS = {
  baud: [{ delta: -5, label: 'Baud' }],
  port: [{ delta: -1, label: 'Port' }],
  media: [{ delta: 3, label: 'Media' }],
  addr: [
    { delta: -9, label: 'Addr(表内副本)' },
    { abs: 0x0a, label: 'Addr(头部副本)' },
  ],
  cpumode: [{ delta: 0xa5, label: 'CPUMode' }],
}

/**
 * 只读字段 —— 2026-12-07 起**已清空**。
 * 保留这个导出是为了让旧的调用方（`writeCommStartup` 的拒绝路径、测试）不炸；
 * 里面不再有任何条目，别再往这里加东西 —— 要判只读，先给 A/B 真机样本。
 */
export const READONLY_FIELDS = {}

/** addr 的两处落点（读的时候单独汇总，兼容旧返回形状） */
const ADDR_REL_DELTA = -9
const ADDR_ABS_OFFSET = 0x0a

// ⚠️ 索引 0 是"未设置/无效"，实测 1 = 9.6 Kbps。
// 依据：主人 2026-10-22 提供的 MicroWIN 系统块截图 —— 该工程 `示例系统块.smart`
// 界面显示 "波特率 9.6 Kbps"，而容器里读出的字节就是 1；同时 SKILL 卡 c005a 载明
// 出厂默认 = 地址 2 / 9.6 Kbps，与该截图一致。
// （此前把 1 写成 19.2k 是错的 —— 纯属按常规顺序猜，没有实测依据。）
export const BAUD_RATES = [
  '(未设置)',      // 0
  '9.6k',          // 1  ← 实测确认（截图 + 出厂默认）
  '19.2k',         // 2
  '187.5k',        // 3
  '500k',          // 4
  '1M',            // 5
  '1.5M',          // 6
  '3M',            // 7
  '6M',            // 8
  '12M',           // 9
]
export const MEDIA_TYPES = ['RS485', 'RS232']
// 三个值在真机族里都实测出现过（0×98 / 1×3 / 2×6，见文件头）
export const CPU_MODES = ['STOP', 'RUN', 'RUN-retentive']

/** 把一处落点解析成容器体内的绝对偏移 */
function resolveAt(tableBase, part) {
  return part.abs !== undefined ? part.abs : tableBase + part.delta
}

/** 读出通信口 / 站地址 / 启动模式 */
export function readCommStartup(smartPath) {
  const buf = readFileSync(smartPath)
  const zoff = zlibOffset(buf)
  const body = inflateSync(buf.subarray(zoff))
  const tableBase = locateRetentiveTable(body)
  const out = {
    container: buf.subarray(0, 4).toString('latin1').replace(/\0/g, ''),
    tableBase,
  }
  const pick = (parts) => parts.map((p) => {
    const at = resolveAt(tableBase, p)
    return { ...p, at, value: at >= 0 && at < body.length ? body[at] : null }
  })
  out.baud = pick(WRITABLE_FIELDS.baud)
  out.port = pick(WRITABLE_FIELDS.port)
  out.media = pick(WRITABLE_FIELDS.media)
  out.cpumode = pick(WRITABLE_FIELDS.cpumode)
  // cpumode 的枚举名（越界或读不到时为 null）
  out.cpumode[0].name = out.cpumode[0].value !== null && out.cpumode[0].value < CPU_MODES.length
    ? CPU_MODES[out.cpumode[0].value] : null

  // addr：两副本单独汇总（保留旧的 addr 对象形状）
  const aRel = tableBase + ADDR_REL_DELTA
  const relValue = aRel >= 0 && aRel < body.length ? body[aRel] : null
  out.addr = {
    relAt: aRel, relValue,
    absAt: ADDR_ABS_OFFSET, absValue: body[ADDR_ABS_OFFSET],
    consistent: relValue === body[ADDR_ABS_OFFSET],
    value: body[ADDR_ABS_OFFSET],
  }
  return out
}

/**
 * 写通信口 / 站地址 / 启动模式。
 * @param {string} smartPath 输入
 * @param {object} changes { baud?, port?, media?, addr?, cpumode? }
 * @param {string} [outPath] 输出；省略则原地写
 */
export function writeCommStartup(smartPath, changes, outPath) {
  const keys = Object.keys(changes)
  const bad = keys.filter((k) => !(k in WRITABLE_FIELDS))
  if (bad.length) {
    throw new Error('不支持的字段: ' + bad.join(', ')
      + '　可写: ' + Object.keys(WRITABLE_FIELDS).join(', '))
  }

  const buf = readFileSync(smartPath)
  const zoff = zlibOffset(buf)
  const body = Buffer.from(inflateSync(buf.subarray(zoff)))
  const tableBase = locateRetentiveTable(body)

  for (const [name, val] of Object.entries(changes)) {
    if (!Number.isInteger(val) || val < 0 || val > 255) {
      throw new Error(`${name} 必须是 0–255 的整数（收到 ${val}）`)
    }
    if (name === 'cpumode' && val >= CPU_MODES.length) {
      throw new Error(`cpumode 只接受 0–${CPU_MODES.length - 1}（${CPU_MODES.join(' / ')}），收到 ${val}`)
    }
    for (const p of WRITABLE_FIELDS[name]) {
      const at = resolveAt(tableBase, p)
      if (at < 0 || at >= body.length) {
        throw new Error(`拒绝：${name} 落点 0x${at.toString(16)} 越界（表基址 0x${tableBase.toString(16)}）`)
      }
    }
  }

  const before = readCommStartup(smartPath)
  for (const [name, val] of Object.entries(changes)) {
    for (const p of WRITABLE_FIELDS[name]) body[resolveAt(tableBase, p)] = val
  }

  const afterBase = locateRetentiveTable(body)
  if (afterBase !== tableBase) {
    throw new Error(`写后保持范围表位置变了(0x${tableBase.toString(16)} → 0x${afterBase.toString(16)})，拒绝落盘`)
  }

  const rebuilt = Buffer.concat([Buffer.from(buf.subarray(0, zoff)), deflateSync(body, { level: 9 })])
  const dest = outPath || smartPath
  writeFileSync(dest, rebuilt)
  return { ok: true, outPath: dest, tableBase, before, after: readCommStartup(dest), bytes: rebuilt.length }
}

/** 解析命令行值：数字或枚举名 */
export function parseFieldValue(name, raw) {
  const s = String(raw).trim()
  if (/^\d+$/.test(s)) {
    const n = Number(s)
    if (n > 255) throw new Error(`${name} 超出 u8 范围: ${n}`)
    return n
  }
  const low = s.toLowerCase()
  const pick = (arr) => { const i = arr.findIndex((x) => x.toLowerCase() === low); return i >= 0 ? i : null }
  let i = null
  if (name === 'baud') i = pick(BAUD_RATES)
  else if (name === 'media') i = pick(MEDIA_TYPES)
  else if (name === 'cpumode') i = pick(CPU_MODES)
  if (i !== null) return i
  throw new Error(`无法解析 ${name} 的值: ${JSON.stringify(raw)}`)
}
