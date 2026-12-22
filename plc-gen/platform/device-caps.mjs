// platform/device-caps.mjs
// ============================================================================
// CPU 设备能力查询(DEV_ 41 个)—— 把 devicecaps.exe 的结果包成 Promise
//
// 为什么要有它:
//   项目里 6143 这个 V 区上限被硬编码在 7 处(代码/文档/测试),彼此可能漂移。
//   DEV_GetVMemBytes 给出**可执行出处**:24576 B ÷ 4 = 6144 ⇒ 末字节编号 6143。
//   以后上限变了,只需重跑 devicecaps.exe,不用满仓库改数字。
//
// ★ 实测口径(2026-12-10,P59/P60 探针,详见 docs/kb/project/dll-capabilities.md):
//   · DEV_ 返回值**与工程无关、与 CPU 型号无关** ——
//     DEM 模板(ST40)、SH3 真程序(SR60)、改成 SR20 的模板、乃至 PRJ_Open 失败的进程,
//     四组逐项完全相同 ⇒ 这是 MicroWIN 内置的设备能力基线,不是"按型号查表"。
//   · 所以本模块**不打开任何工程**,结果可全局缓存,不会因换规格而变。
//   · 但 DEV_ 在"从未调用过 PRJ_Open"的进程里会直接崩 ⇒ devicecaps.exe 内部先调
//     一次 PRJ_Open(传不存在的临时路径,只为初始化)。
//
// 用法:
//   import { getDeviceCaps, vCeilFromCaps } from '../platform/device-caps.mjs'
//   const caps = await getDeviceCaps()
//   const vCeil = vCeilFromCaps(caps)   // 6143;拿不到时回退常量
//
// 也可直接跑:`node platform/device-caps.mjs` 打印完整 JSON。
// ============================================================================
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const DEFAULT_EXE = join(HERE, 'dll', 'devicecaps.exe')

/**
 * 兜底基线 —— devicecaps.exe 不可用时用它。
 * ⚠️ 这些值来自 2026-12-10 实测(见 docs/kb/project/dll-capabilities.md),
 *    **不是**手册抄来的;改它们之前先重跑一次探针。
 */
export const FALLBACK_CAPS = Object.freeze({
  ok: false,
  fallback: true,
  ints: Object.freeze({
    GetVMemBytes: 24576,
    GetMMemBytes: 32,
    GetIMemBytes: 1280,
    GetQMemBytes: 1280,
    GetAIMemBytes: 112,
    GetAQMemBytes: 112,
    GetOnBoardAIMemBytes: 0,
    GetOnBoardAQMemBytes: 0,
    GetNumRetentiveMemBytes: 12288,
    GetLadMemWords: 30720,
    GetMaxSubroutines: 128,
    GetMaxInterruptRoutines: 128,
    GetNumHSCs: 6,
    GetNumPorts: 2,
    GetNumRecipes: 0,
    GetLinearPTOClockSpeed: 200,
    NumDataLogs: 4,
    MaxDataLogRecordSize: 203,
    NumHSCModes: 16,
  }),
  bools: Object.freeze({}),
})

let _cache = null
let _pending = null

/**
 * 取设备能力。成功结果在进程内缓存(DEV_ 不随工程变,重复调用没意义)。
 * @param {object} [opts]
 *   exe?: string       devicecaps.exe 路径(缺省 platform/dll/devicecaps.exe)
 *   timeoutMs?: number 缺省 30000
 *   force?: boolean    忽略缓存重跑
 * @returns {Promise<{ok:boolean, ints:object, bools:object, errors:string[], fallback?:boolean}>}
 */
export async function getDeviceCaps(opts = {}) {
  if (opts.force) { _cache = null }
  if (_cache) return _cache
  if (_pending) return _pending
  _pending = runOnce(opts)
    .catch((e) => ({ ...FALLBACK_CAPS, errors: ['devicecaps 异常: ' + (e && e.message ? e.message : String(e))] }))
    .finally(() => { _pending = null })
  _cache = await _pending
  return _cache
}

/** V 区符号上限(末字节编号)。DEV_GetVMemBytes=24576 ⇒ 6143 */
export function vCeilFromCaps(caps) {
  const v = caps && caps.ints && caps.ints.GetVMemBytes
  if (!Number.isFinite(v) || v <= 0) return 6143
  return Math.floor(v / 4) - 1
}

/** 各区字节上限,供地址审计用(键 = 区名) */
export function memoryLimits(caps) {
  const i = (caps && caps.ints) || FALLBACK_CAPS.ints
  return {
    V: i.GetVMemBytes,
    M: i.GetMMemBytes,
    I: i.GetIMemBytes,
    Q: i.GetQMemBytes,
    AI: i.GetAIMemBytes,
    AQ: i.GetAQMemBytes,
    retentive: i.GetNumRetentiveMemBytes,
    ladWords: i.GetLadMemWords,
  }
}

function runOnce(opts) {
  return new Promise(async (resolve) => {
    const exe = opts.exe || process.env.PLC_DEVCAPS_EXE || DEFAULT_EXE
    if (!existsSync(exe)) {
      resolve({ ...FALLBACK_CAPS, errors: ['找不到 devicecaps.exe: ' + exe] })
      return
    }
    // ★ 结果走 stdout,不落临时文件 —— 2026-12-10 实测:devicecaps 加载完
    //   MicroWIN 的 DLL 之后,写 %TEMP% 或 D:\smart200 会抛未捕获异常
    //   (连自己的日志都写不出来,stderr 只剩"无法打印异常字符串")。
    //   stdout 管道不受这个限制,三个目录实测都能拿到完整 JSON。
    let child
    try {
      child = spawn(exe, [], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
    } catch (e) {
      resolve({ ...FALLBACK_CAPS, errors: ['启动失败: ' + e.message] })
      return
    }
    let done = false
    const timer = setTimeout(() => {
      if (done) return
      done = true
      try { child.kill() } catch { /* ignore */ }
      resolve({ ...FALLBACK_CAPS, errors: [`超时 ${opts.timeoutMs || 30000}ms 未返回`] })
    }, opts.timeoutMs || 30000)
    child.on('error', (e) => {
      if (done) return
      done = true
      clearTimeout(timer)
      resolve({ ...FALLBACK_CAPS, errors: ['进程错误: ' + e.message] })
    })
    let out = ''
    let errOut = ''
    child.stdout.on('data', (d) => { out += d.toString('utf8') })
    child.stderr.on('data', (d) => { errOut += d.toString('utf8') })
    child.on('close', (code) => {
      if (done) return
      done = true
      clearTimeout(timer)
      try {
        const parsed = JSON.parse(out)
        if (!parsed || typeof parsed !== 'object') throw new Error('JSON 结构异常')
        resolve({
          ok: parsed.ok === true,
          ints: parsed.ints || {},
          bools: parsed.bools || {},
          errors: Array.isArray(parsed.errors) ? parsed.errors : [],
          fatal: parsed.fatal,
        })
      } catch (e) {
        // stderr 在这里常常是乱码(GBK 代码页),只留前 120 字供排查
        const tail = errOut.trim().slice(0, 120).replace(/\s+/g, ' ')
        resolve({
          ...FALLBACK_CAPS,
          errors: [`exit=${code} 解析失败: ${e.message}` + (tail ? ` | stderr: ${tail}` : '')],
        })
      }
    })
  })
}

// 直接运行时打印完整能力表
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const caps = await getDeviceCaps({ force: true })
  console.log(JSON.stringify(caps, null, 2))
  console.log('---')
  console.log('V 区符号上限(vCeil) =', vCeilFromCaps(caps))
  console.log('内存上限 =', JSON.stringify(memoryLimits(caps)))
}
