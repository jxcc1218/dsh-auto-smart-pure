// platform/smart-cpu-patch.mjs
// ============================================================================
// 把 `.smart` 工程模板的 CPU 型号改成指定型号(L2 的**可用实现**)
//
// 背景(2026-10-21 实测):
//   引擎 `smart-engine.exe` 建工程时固定吃 `installDir\template.smart`,其 CPU 是
//   **CPU ST40**。而我们四个工程都是 SR60 + 扩展模块 ⇒ 产物打开后要手工改 CPU。
//
// 走过的两条路:
//   ① **DLL 系统块 API**(`SDBData::Factory` + `PRJ_Get/SetSystemBlockData`):
//      读/写/校验/保存**全部打通**(hr=0),`GetNumModules`=6、`ValidateConfiguration`=1
//      都取到真实数据;但 `SetPLCDefault(name,ver)` 调完 CPU 仍是 ST40
//      (它设的是"默认特征",不改实际 CPU 类型),且 `SDBCPU` **没有 SetType**。
//   ② **直接改容器里的 CPU 字符串**(本文件):实测**有效**且引擎完全接受 ——
//      改完 `OpenPrj`/`Import`/`SaveAs` 全 hr=0,产物 `smartcheck info` 显示 `CPU SR60`。
//
// 容器里 CPU 型号出现在两处(以 template.smart 实测):
//   0x0088d1  `CPU ST40\0`                 ← 类型名,NUL 结尾
//   0x0088f3  `CPU ST40        R`          ← 16 字节定长(空格填充)+ 'R'
// 两处都必须改,且**新名不得比原名长**(ST40/SR60 同为 6 + 4 = 等长,安全)。
// ⚠️ 改名后容器总长度会变(zlib 重压缩),头部声明的 inflated 长度不变 —— 校验器认。
// ============================================================================
import { inflateSync, deflateSync } from 'node:zlib'
import { readFileSync, writeFileSync } from 'node:fs'

/** 容器识别:DEM(头 0x44) 或 SH3(头 0x70) */
function zlibOffset(buf) {
  const tag = buf.subarray(0, 4).toString('latin1')
  if (tag === 'DEM\0') return 0x44
  if (buf.readUInt32BE(0) === 0x53483300) return 0x70   // "SH3\0"
  throw new Error('不认识的 .smart 容器头: ' + JSON.stringify(tag))
}

/**
 * 已知可用的 CPU 型号名(取自 MicroWIN 支持列表)。
 * 改名前必须确认目标名**不比原名长**,否则 16 字节定长槽会溢出。
 */
export const CPU_NAMES = {
  SR20: 'CPU SR20', SR30: 'CPU SR30', SR40: 'CPU SR40', SR60: 'CPU SR60',
  ST20: 'CPU ST20', ST30: 'CPU ST30', ST40: 'CPU ST40', ST60: 'CPU ST60',
  CR40s: 'CPU CR40s', CR60s: 'CPU CR60s',
}

/** 从容器里读出当前 CPU 型号(与 smartcheck.py 同口径)
 *  ⚠️ 正则必须锚定"型号"边界:`CPU ST40        R` 里的填充空格与 'R' 不属于型号名,
 *     否则会得到 17 字节的脏值,导致等长校验永远失败。
 *  型号格式:`CPU ` + 字母数字(SR60/ST40/CR40s…),遇空格或非型号字符即止。 */
export function readCpu(smartPath) {
  const buf = readFileSync(smartPath)
  const inf = inflateSync(buf.subarray(zlibOffset(buf)))
  const s = inf.toString('latin1')
  const m = /CPU[ \t]+[A-Z]{1,3}\d{2}[a-z]?/.exec(s)
  return m ? m[0].replace(/[ \t]+/g, ' ').trim() : null
}

/**
 * 把 .smart 的 CPU 型号改成 cpuName(SR20/SR60/... 或完整 'CPU SR60')。
 * @param {string} smartPath 输入 .smart
 * @param {string} cpuName   目标型号
 * @param {string} [outPath] 输出路径;省略则原地改写
 * @returns {{ok:boolean, from:string|null, to:string, outPath:string, bytes:number}}
 */
export function patchCpu(smartPath, cpuName, outPath) {
  let target = String(cpuName).trim()
  if (!/^CPU /i.test(target)) target = 'CPU ' + target

  const buf = readFileSync(smartPath)
  const zoff = zlibOffset(buf)
  const inf = inflateSync(buf.subarray(zoff))
  const s = inf.toString('latin1')

  // 原 CPU 名(取第一处型号,不含填充空格/'R')
  const m = /CPU[ \t]+[A-Z]{1,3}\d{2}[a-z]?/.exec(s)
  if (!m) throw new Error('容器里找不到 CPU 型号字符串,拒绝改写')
  const from = m[0].replace(/[ \t]+/g, ' ').trim()
  const oldName = from
  if (oldName.length !== target.length) {
    throw new Error(`CPU 名长度必须相同才能原地替换(原 "${oldName}" ${oldName.length} 字节,`
      + `目标 "${target}" ${target.length} 字节)。若确需改变长度,须同步调整容器结构。`)
  }

  const out = Buffer.from(inf)
  let hits = 0
  // 1) 所有 "旧名\0"(类型名槽)
  for (let p = 0; ;) {
    const i = out.indexOf(Buffer.from(oldName + '\0', 'latin1'), p)
    if (i < 0) break
    out.write(target, i, 'latin1')
    hits++
    p = i + oldName.length
  }
  // 2) 定长 16 字节槽(旧名 + 空格填充 + 1 字节标记)
  //    ★ 2026-10-22 修正:标记不止 'R'。
  //      · 引擎产出的 template.smart 是 `R`(未初始化)
  //      · MicroWIN 真机存出来的是 `V`(已初始化,如主人给的 示例系统块.smart)
  //    此前只认 'R',导致 `V` 那份的第二处槽改不到 ⇒ CPU 改了半截(名字变了、槽没变)。
  for (const marker of ['R', 'V']) {
    const fixedTag = oldName.padEnd(16, ' ') + marker
    for (let p = 0; ;) {
      const i = out.indexOf(Buffer.from(fixedTag, 'latin1'), p)
      if (i < 0) break
      out.write(target.padEnd(16, ' ') + marker, i, 'latin1')
      hits++
      p = i + fixedTag.length
    }
  }
  if (!hits) throw new Error('未在容器内定位到 CPU 字符串,拒绝改写')

  const rebuilt = Buffer.concat([buf.subarray(0, zoff), deflateSync(out, { level: 9 })])
  const dest = outPath || smartPath
  writeFileSync(dest, rebuilt)
  return { ok: true, from: oldName, to: target, outPath: dest, bytes: rebuilt.length, hits }
}
