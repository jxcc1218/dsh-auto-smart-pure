// 引擎调用封装：子进程 + 超时 + JSON 解析
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, writeFile, rm, copyFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { spawnSync } from 'node:child_process';

/**
 * 探测一个可用的 Python 解释器。
 * 本机常见的坑：PATH 上的 `python` 可能是 Windows 应用商店的占位符（退出码 9009），
 * 所以不能只看 exists，必须真跑一次 --version。
 */
let cachedPython;
export function resolvePython(preferred) {
  const tried = [];
  const tryOne = (cmd, args) => {
    if (typeof cmd !== 'string' || cmd.length === 0) return undefined;
    tried.push(cmd);
    try {
      const r = spawnSync(cmd, [...args, '--version'], { encoding: 'utf8', timeout: 8000, windowsHide: true });
      if (r.status === 0 && /Python 3\./i.test((r.stdout || '') + (r.stderr || ''))) return { cmd, args };
    } catch { /* ignore */ }
    return undefined;
  };

  if (cachedPython !== undefined) return cachedPython;
  const cands = [];
  if (typeof preferred === 'string' && preferred.length > 0 && preferred !== 'python') cands.push([preferred, []]);
  cands.push(['python', []], ['py', ['-3']]);
  for (const p of [
    'C:\\Users\\Public\\python\\python.exe',
    process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, 'Python', 'bin', 'python.exe') : '',
    process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, 'Programs', 'Python', 'Python313', 'python.exe') : '',
    process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, 'Programs', 'Python', 'Python312', 'python.exe') : '',
    process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, 'Programs', 'Python', 'Python311', 'python.exe') : '',
    process.env.USERPROFILE ? join(process.env.USERPROFILE, '.dsh', 'dsh-runtimes', 'dsh-primary-runtime', 'dependencies', 'python', 'python.exe') : '',
  ]) cands.push([p, []]);

  for (const [cmd, args] of cands) {
    const hit = tryOne(cmd, args);
    if (hit !== undefined) { cachedPython = hit; return hit; }
  }
  cachedPython = null;
  const e = new Error('找不到可用的 Python 3（已尝试：' + tried.join(', ') + '）。plc_check 需要它；请在插件设置里指定 python 路径。');
  e.code = 'NO_PYTHON';
  throw e;
}

/** 默认安装目录（可用插件配置 installDir 覆盖） */
export const DEFAULT_INSTALL_DIR = 'D:\\smart200';

/** 引擎可执行文件路径 */
export function enginePath(dataDir) {
  return join(dataDir, 'engine', 'smart-engine.exe');
}

/**
 * 引擎运行前必须确认 MWSmart 已安装：executive.dll 是整套能力的基础。
 * 找不到就抛错，让调用者看到明确原因，而不是一个 127 退出码。
 */
export function checkInstall(installDir) {
  const dll = join(installDir, 'executive.dll');
  const tpl = join(installDir, 'template.smart');
  if (!existsSync(dll)) {
    throw new Error(`找不到 ${dll}。请安装 STEP 7-Micro/WIN SMART，或在插件设置里把 installDir 指向正确目录。`);
  }
  if (!existsSync(tpl)) {
    throw new Error(`找不到 ${tpl}（工程模板）。MWSmart 安装不完整，请重新安装。`);
  }
  return { installDir, dll, tpl };
}

/** 跑一次引擎子进程，返回 { code, stdout, stderr } */
function run(exe, args, timeoutMs, env) {
  return new Promise((resolve, reject) => {
    const child = spawn(exe, args, { windowsHide: true, env: env ?? process.env });
    let out = '';
    let err = '';
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`引擎超时（${timeoutMs}ms）：${args[0]}`));
    }, timeoutMs);
    child.stdout.on('data', (b) => { out += b.toString('utf8'); });
    child.stderr.on('data', (b) => { err += b.toString('utf8'); });
    child.on('error', (e) => { clearTimeout(timer); reject(e); });
    child.on('close', (code) => { clearTimeout(timer); resolve({ code, stdout: out, stderr: err }); });
  });
}

/**
 * .awl（STL 文本）→ .smart 工程文件。
 * 返回 { smart: Buffer, result: <引擎 JSON> }。
 */
export async function buildSmart({ dataDir, installDir, awl, timeoutMs = 120000 }) {
  const exe = enginePath(dataDir);
  if (!existsSync(exe)) throw new Error(`引擎缺失：${exe}`);
  checkInstall(installDir);
  const dir = await mkdtemp(join(tmpdir(), 'plcsmart-'));
  const inAwl = join(dir, 'in.awl');
  const outSmart = join(dir, 'out.smart');
  const outJson = join(dir, 'result.json');
  try {
    // 必须 UTF-8：引擎按 BOM→严格 UTF-8→GBK 的顺序探测输入，
    // 而 latin1 会把每个 >0xFF 的字符截成单字节，产生非法指令（exit=5）。
    await writeFile(inAwl, awl, 'utf8');
    const env = { ...process.env, PLC_SMART_INSTALL_DIR: installDir };
    const { code, stdout, stderr } = await run(exe, ['build', inAwl, outSmart, outJson], timeoutMs, env);
    let result;
    try {
      const { readFile } = await import('node:fs/promises');
      result = JSON.parse(await readFile(outJson, 'utf8'));
    } catch {
      result = { ok: false, rc: code, stage: 'engine-crashed', stderr: stderr.trim().slice(-4000) };
    }
    if (!existsSync(outSmart)) {
      return { smart: null, result, exitCode: code };
    }
    const { readFile } = await import('node:fs/promises');
    return { smart: await readFile(outSmart), result, exitCode: code };
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

/** .smart 工程文件 → .awl（STL 文本） */
export async function exportAwl({ dataDir, installDir, smart, timeoutMs = 120000 }) {
  const exe = enginePath(dataDir);
  if (!existsSync(exe)) throw new Error(`引擎缺失：${exe}`);
  checkInstall(installDir);
  const dir = await mkdtemp(join(tmpdir(), 'plcsmart-'));
  const inSmart = join(dir, 'in.smart');
  const outAwl = join(dir, 'out.awl');
  try {
    await writeFile(inSmart, smart);
    const env = { ...process.env, PLC_SMART_INSTALL_DIR: installDir };
    const { code, stderr } = await run(exe, ['export', inSmart, outAwl], timeoutMs, env);
    if (!existsSync(outAwl)) {
      return { awl: null, exitCode: code, stderr: stderr.trim().slice(-4000) };
    }
    const { readFile } = await import('node:fs/promises');
    // 引擎导出的是 UTF-8（无 BOM）
    return { awl: (await readFile(outAwl)).toString('utf8'), exitCode: code, stderr: '' };
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

/** 用纯 Python 校验器检查 .smart 里是否真的含有指定 POU / DB */
export async function verifySmart({ dataDir, smart, pous = [], dbs = [], python }) {
  const checker = join(dataDir, 'lib', 'smartcheck.py');
  if (!existsSync(checker)) throw new Error(`校验器缺失：${checker}`);
  const dir = await mkdtemp(join(tmpdir(), 'plcsmart-'));
  const file = join(dir, 'check.smart');
  try {
    await writeFile(file, smart);
    const args = [checker, 'check', file];
    for (const p of pous) args.push('--pou', p);
    for (const d of dbs) args.push('--db', d);
    const py = resolvePython(python);
    const { code, stdout, stderr } = await run(py.cmd, [...py.args, ...args], 60000);
    return { ok: code === 0, exitCode: code, output: (stdout + stderr).trim(), python: py.cmd };
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}