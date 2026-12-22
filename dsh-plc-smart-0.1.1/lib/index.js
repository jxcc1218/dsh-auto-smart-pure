// dsh-plc-smart —— 让 DSH 里的 AI 直接生成 S7-200 SMART 工程文件（.smart）
//
// 插件做的事：
//   把「STL 文本」交给一个 32 位引擎子进程，由它调用西门子官方 DLL
//   （executive.dll / storeretrieveverify.dll / datamanagers.dll）完成
//   导入 → 建数据块 → 建符号表 → 编译 → 保存，产出可直接用 MWSmart 打开的 .smart。
//
// 为什么必须是 32 位、为什么不能纯 Python 写 .smart：
//   引擎 DLL 全是 x86 + MFC 共享库，且 .smart 内部是 MW_ID 对象图（非自描述）。
//   所以本插件不重写格式，只驱动官方引擎——正确性由西门子自己的代码保证。
//
// 依赖：
//   - 目标机器装有 STEP 7-Micro/WIN SMART（默认 D:\smart200，可配置）
//   - 一个 Python 解释器（仅用于只读校验器 smartcheck.py，可选）

import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { DEFAULT_INSTALL_DIR, buildSmart, exportAwl, verifySmart, checkInstall } from './engine.js';
import { registerPlcTools } from './tools.js';

export const name = 'dsh-plc-smart';
export const inject = ['tools'];

const pkgDir = dirname(fileURLToPath(new URL('../package.json', import.meta.url)));

/** 插件自身数据目录：用来放 engine/smart-engine.exe 与 lib/smartcheck.py */
function resolveDataDir(configured) {
  if (typeof configured === 'string' && configured.length > 0) return configured;
  return pkgDir;
}

function defaultInstallDir() {
  if (existsSync(join(DEFAULT_INSTALL_DIR, 'executive.dll'))) return DEFAULT_INSTALL_DIR;
  // 常见备选位置
  for (const p of ['C:\\Program Files (x86)\\Siemens\\STEP 7-MicroWIN SMART', 'C:\\Program Files\\Siemens\\STEP 7-MicroWIN SMART']) {
    if (existsSync(join(p, 'executive.dll'))) return p;
  }
  return DEFAULT_INSTALL_DIR;
}

function defaultPython() {
  const env = process.env.PLC_SMART_PYTHON;
  if (typeof env === 'string' && env.length > 0) return env;
  return 'python';
}

/**
 * 运行期快照。工具的 execute 只读它，配置改动在下次 apply 生效（DSH 重启或插件重载）。
 */
function createRuntime(entryConfig) {
  const cfg = {
    dataDir: resolveDataDir(entryConfig?.dataDir),
    installDir: (typeof entryConfig?.installDir === 'string' && entryConfig.installDir.length > 0)
      ? entryConfig.installDir
      : defaultInstallDir(),
    python: (typeof entryConfig?.python === 'string' && entryConfig.python.length > 0)
      ? entryConfig.python
      : defaultPython(),
  };
  return {
    config: () => cfg,
    engine: () => ({ buildSmart, exportAwl, verifySmart, checkInstall }),
  };
}

export async function apply(ctx, entryConfig) {
  const runtime = createRuntime(entryConfig);
  const cfg = runtime.config();

  // 启动时做一次自检，把问题写进日志而不是等用户第一次调用才发现。
  const problems = [];
  if (!existsSync(join(cfg.dataDir, 'engine', 'smart-engine.exe'))) {
    problems.push('engine/smart-engine.exe 缺失（插件包不完整）');
  }
  if (!existsSync(join(cfg.installDir, 'executive.dll'))) {
    problems.push(`未找到 MWSmart 安装：${cfg.installDir}`);
  }
  if (problems.length > 0) {
    ctx.logger?.warn?.('[dsh-plc-smart] ' + problems.join('；'));
  }

  const disposers = registerPlcTools(ctx, runtime);

  // 供脚本/其它插件直接调用（不经过模型工具层）
  ctx.plcSmart = {
    build: (awl, opts = {}) => buildSmart({
      dataDir: cfg.dataDir,
      installDir: cfg.installDir,
      awl,
      timeoutMs: opts.timeoutMs,
    }),
    export: (smart, opts = {}) => exportAwl({
      dataDir: cfg.dataDir,
      installDir: cfg.installDir,
      smart,
      timeoutMs: opts.timeoutMs,
    }),
    verify: (smart, opts = {}) => verifySmart({
      dataDir: cfg.dataDir,
      smart,
      pous: opts.pous,
      dbs: opts.dbs,
      python: cfg.python,
    }),
    config: () => ({ ...cfg }),
  };

  return () => {
    for (const d of disposers) {
      try { d?.(); } catch { /* ignore */ }
    }
    delete ctx.plcSmart;
  };
}
