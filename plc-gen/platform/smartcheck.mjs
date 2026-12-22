// .smart 的**只读语义校验**走 smartcheck.py(纯 Python,不依赖引擎)。
//
// 为什么需要它:引擎的 `PRJ_Open` 在 SH3 容器上**永久挂起**(见 smart-retentive.mjs 头部与
// docs/kb/project/gotchas.md),而 `exportSmart()` 走的就是 PRJ_Open ⇒ 我们自己产出的
// .smart 大多是 SH3,**根本没法用引擎反导做往返核对**(实测 45 s 超时、awl=null)。
// 2026-12-07 实测:gen-deliverables 生成中央供料时输出「✗ 反导失败」并 exit 1,
// 但那其实是引擎对 SH3 的固有行为,不是产物有问题。
//
// 本模块只做两件事:找到 smartcheck.py、跑它并解析其 `info` 文本。
// ⚠️ 只读,不改任何字节 —— 所以不触发 rulecheck R8(那条守的是二进制改写)。

import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'

/** 找 smartcheck.py(插件与仓库同级的实测位置);找不到返回 null(调用方按"跳过"处理) */
export function resolveSmartcheck(opts = {}) {
  const cands = [
    opts.py,
    process.env.PLC_SMARTCHECK_PY,
    join(process.cwd(), '..', 'dsh-plc-smart-0.1.1', 'lib', 'smartcheck.py'),
    join(process.cwd(), '..', 'dsh-plc-smart', 'lib', 'smartcheck.py'),
  ].filter(Boolean)
  return cands.find((p) => existsSync(p)) || null
}

/**
 * 跑 `smartcheck.py info <file>`,返回原始文本(失败返回 { error })。
 * ⚠️ **必须强制 PYTHONIOENCODING=utf-8**:块名在容器里是 GBK,默认 stdout 编码下
 *    Python 打出来是乱码(`初始化` → `��ʼ��`),比对会全部 MISS。
 */
export function runSmartcheckInfo(smartPath, opts = {}) {
  const py = resolveSmartcheck(opts)
  if (!py) return { error: '找不到 smartcheck.py(设 PLC_SMARTCHECK_PY 或放在 ../dsh-plc-smart-0.1.1/lib/)' }
  const exe = opts.python || process.env.PLC_PYTHON || 'python'
  const r = spawnSync(exe, [py, 'info', smartPath], {
    encoding: 'utf8',
    timeout: opts.timeoutMs || 120000,
    env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' },
    windowsHide: true,
  })
  if (r.status !== 0) {
    return { error: `smartcheck 退出码 ${r.status}:${(r.stderr || '').toString().slice(-500)}` }
  }
  return { text: (r.stdout || '').toString() }
}

/**
 * 解析 `smartcheck.py info` 文本。
 * 实测样本(2026-12-07,中央供料 SH3):
 *   `POU table   : 12 declared, 12 parsed`
 *   `  SBR  INPUT_TABLE    @0x07332c`  /  `  MAIN MAIN           @0x07351e`
 *   `data objs   : 2 declared, 2 parsed  (section @0x073780, family marker 0x08)`
 */
export function parseSmartcheckInfo(text) {
  const out = { pous: [], pouDeclared: null, pouParsed: null, dbDeclared: null, dbParsed: null, cpu: null, magic: null }
  const t = String(text || '')
  const m = t.match(/POU table\s*:\s*(\d+) declared,\s*(\d+) parsed/)
  if (m) { out.pouDeclared = Number(m[1]); out.pouParsed = Number(m[2]) }
  // POU 行:两空格 + (SBR|MAIN|INT) + 名字 + @0x 偏移
  for (const line of t.split(/\r?\n/)) {
    const p = line.match(/^\s+(SBR|MAIN|INT)\s+(\S+)\s+@0x([0-9a-fA-F]+)\s*$/)
    if (p) out.pous.push({ kind: p[1], name: p[2], at: '0x' + p[3] })
  }
  const d = t.match(/data objs\s*:\s*(\d+) declared,\s*(\d+) parsed/)
  if (d) { out.dbDeclared = Number(d[1]); out.dbParsed = Number(d[2]) }
  const c = t.match(/cpu\s*:\s*(.+?)\s*$\r?$/m) || t.match(/^cpu\s*:\s*(.+)$/m)
  if (c) out.cpu = c[1].trim()
  const g = t.match(/magic\s*:\s*(\S+)/)
  if (g) out.magic = g[1]
  return out
}

/** 从 .awl 文本取声明的块名(去 `:OB1`/`:SBR2` 后缀);用于和 smartcheck 的 POU 表比对 */
export function extractDeclaredPous(awlText) {
  const out = []
  const re = /^(?:ORGANIZATION_BLOCK|SUBROUTINE_BLOCK|INTERRUPT_BLOCK)\s+([^\s:]+)/gm
  let m
  while ((m = re.exec(String(awlText || ''))) !== null) out.push(m[1])
  return out
}

/** 从数据块文本取 `DATA_BLOCK_TAB <名>` 的页面名 */
export function extractDeclaredDbs(dbText) {
  const out = []
  const re = /^DATA_BLOCK(?:_TAB)?\s+([^\s:]+)/gm
  let m
  while ((m = re.exec(String(dbText || ''))) !== null) out.push(m[1])
  return out
}

/** 容器魔数:SH3(自产/"另存为"谱系) vs DEM(引擎模板谱系) */
export function containerMagic(buf) {
  if (!buf || buf.length < 4) return null
  const tag = buf.subarray(0, 4).toString('latin1')
  return tag === 'SH3\0' ? 'SH3' : (tag === 'DEM\0' ? 'DEM' : tag.replace(/\0+$/, ''))
}
