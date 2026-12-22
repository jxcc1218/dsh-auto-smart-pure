// platform/smart-engine.mjs
// ============================================================================
// dsh-plc-smart 引擎(smart-engine.exe)封装:STL(.awl 文本)→ .smart
//
// 为什么不直接 import 插件的 lib/engine.js:
//   它把中间文件放 os.tmpdir()。在受限环境(如 DSH 沙箱)里,子进程对系统
//   Temp 的写权限可能被拒(UnauthorizedAccessException) —— 实测引擎 rc=9。
//   引擎自身也在 %TEMP% 落 se_*.awl 工作文件 ⇒ 必须同时重定向 TMP/TEMP
//   到工作区内目录(实测 rc=0 全绿)。本封装 = 同一引擎,工作目录可控。
//
// 用法:
//   import { buildSmart, resolveEngine } from './smart-engine.mjs'
//   const { smart, result } = await buildSmart({ awl, outPath, workDir })
//
// 引擎/安装目录解析顺序:显式参数 > 环境变量 > 常见位置。
// ============================================================================
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { mkdtemp, writeFile, readFile, rm, copyFile } from 'node:fs/promises'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'

const __dirname = dirname(fileURLToPath(import.meta.url))

/** 解析 smart-engine.exe 与 MWSmart 安装目录;找不到抛带指引的错 */
export function resolveEngine(opts = {}) {
  const cands = [
    opts.exe,
    process.env.PLC_SMART_EXE,
    // 插件与本仓库同级(当前实测位置)
    join(process.cwd(), '..', 'dsh-plc-smart-0.1.1', 'engine', 'smart-engine.exe'),
    join(process.cwd(), '..', 'dsh-plc-smart', 'engine', 'smart-engine.exe'),
    // 不依赖调用者 cwd: 从本模块所在 plc-gen/platform 向上找包根
    join(__dirname, '..', '..', 'dsh-plc-smart-0.1.1', 'engine', 'smart-engine.exe'),
    join(__dirname, '..', '..', 'dsh-plc-smart', 'engine', 'smart-engine.exe'),
  ].filter(Boolean)
  const exe = cands.find((p) => existsSync(p))
  if (!exe) {
    throw new Error('找不到 smart-engine.exe(试过:' + cands.join(' ; ')
      + ')。设环境变量 PLC_SMART_EXE 或传 { exe } 指定。')
  }
  const installs = [opts.installDir, process.env.PLC_SMART_INSTALL_DIR, 'D:\\smart200',
    'C:\\Program Files (x86)\\Siemens\\STEP 7-MicroWIN SMART'].filter(Boolean)
  const installDir = installs.find((d) => existsSync(join(d, 'executive.dll'))
    && existsSync(join(d, 'template.smart')))
  if (!installDir) {
    throw new Error(`找不到 STEP 7-Micro/WIN SMART(需含 executive.dll + template.smart;试过:${installs.join(' ; ')})`)
  }
  return { exe, installDir }
}

/**
 * STL 文本 → .smart。
 * @param {object} p
 *   awl: string           完整 STL 文本(ORGANIZATION_BLOCK/SUBROUTINE_BLOCK/DATA_BLOCK_TAB/SYMBOL_TABLE)
 *   outPath: string       .smart 落盘路径(目录须存在)
 *   workDir?: string      引擎临时目录的父级(默认 os.tmpdir;受限环境传工作区内目录)
 *   exe?, installDir?     resolveEngine 覆盖项
 *   timeoutMs?
 * @returns {Promise<{smart: Buffer|null, result: object, exitCode: number}>}
 *   result = 引擎 JSON:{ok, errorCount, errors:[{code,text}], dbCount, symbolCount, pous, ...}
 */
export async function buildSmart({ awl, outPath, workDir, exe, installDir, timeoutMs = 240000 }) {
  const eng = resolveEngine({ exe, installDir })
  const base = workDir || tmpdir()
  mkdirSync(base, { recursive: true })
  const dir = await mkdtemp(join(base, 'plcgen-smart-'))
  const inAwl = join(dir, 'in.awl')
  const outSmart = join(dir, 'out.smart')
  const outJson = join(dir, 'result.json')
  try {
    // BOM + UTF-8:引擎按 BOM→严格 UTF-8→GBK 探测;BOM 最稳(engine.js 注释同款教训)
    await writeFile(inAwl, Buffer.from('\uFEFF' + awl.replace(/\r?\n/g, '\r\n'), 'utf8'))
    const { spawnSync } = await import('node:child_process')
    const r = spawnSync(eng.exe, ['build', inAwl, outSmart, outJson], {
      timeout: timeoutMs,
      env: { ...process.env, PLC_SMART_INSTALL_DIR: eng.installDir, TMP: dir, TEMP: dir },
      windowsHide: true,
    })
    let result
    try {
      result = JSON.parse((await readFile(outJson, 'utf8')).replace(/^\uFEFF/, ''))
    } catch {
      result = {
        ok: false, stage: 'engine-crashed', rc: r.status,
        ...(r.error ? { reason: r.error.message } : {}),
        ...(r.signal ? { signal: r.signal } : {}),
        stderr: (r.stderr || '').toString('utf8').slice(-2000),
      }
    }
    let smart = null
    if (existsSync(outSmart)) smart = await readFile(outSmart)
    if (smart && outPath) {
      mkdirSync(dirname(outPath), { recursive: true })
      await copyFile(outSmart, outPath)
    }
    return { smart, result, exitCode: r.status }
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {})
  }
}

/** .smart → STL 文本(往返核对用);导出恒 UTF-8 无 BOM */
export async function exportSmart({ smartPath, exe, installDir, workDir, timeoutMs = 240000 }) {
  const eng = resolveEngine({ exe, installDir })
  const base = workDir || tmpdir()
  const dir = await mkdtemp(join(base, 'plcgen-smartx-'))
  const outAwl = join(dir, 'out.awl')
  try {
    const { spawnSync } = await import('node:child_process')
    const r = spawnSync(eng.exe, ['export', smartPath, outAwl], {
      timeout: timeoutMs,
      env: { ...process.env, PLC_SMART_INSTALL_DIR: eng.installDir, TMP: dir, TEMP: dir },
      windowsHide: true,
    })
    if (!existsSync(outAwl)) return { awl: null, exitCode: r.status, stderr: (r.stderr || '').toString('utf8').slice(-2000) }
    return { awl: (await readFile(outAwl)).toString('utf8').replace(/^\uFEFF/, ''), exitCode: r.status, stderr: '' }
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {})
  }
}

/** 引擎结果的中文错误行摘要(交付/测试用) */
export function summarizeResult(result) {
  const errs = (result.errors || []).slice(0, 8)
    .map((e) => `    ${e.text || e.code}`)
    .join('\n')
  return [
    `ok=${result.ok} errorCount=${result.errorCount ?? '?'} warnCount=${result.warnCount ?? '?'}`,
    `POU=${(result.pous || []).length} 网络=${result.networkCount ?? '?'} DB页=${result.dbCount ?? 0}(行${result.dbRows ?? 0}) 符号=${result.symbolCount ?? 0}`,
    result.reason && `原因: ${result.reason}`,
    errs && `编译错误(前8条):\n${errs}`,
  ].filter(Boolean).join('\n')
}
