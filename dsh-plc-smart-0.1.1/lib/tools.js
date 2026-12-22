// 面向模型的两个工具：plc_build / plc_check
//
// 设计要点：
// - .smart 是二进制，工具结果里塞 base64 会很吵，所以默认写盘并返回路径；
//   需要内联时传 inline: true 才给 base64。
// - 编译错误必须原样回传中文文本，模型靠它自纠，不要吞成「失败」。

const STL_HELP = `STL（S7-200 SMART 方言）写法要点：
1. 块头块尾必须完整：ORGANIZATION_BLOCK MAIN:OB1 ... END_ORGANIZATION_BLOCK
2. 每个 Network 以 "Network N" 起行，注释用 "//"
3. 助记符用紧凑写法：+I -I *I /I +D +R，不是 ADD_I/ADD_DI
4. S / R 必须带计数：S Q0.0, 1（不写计数会崩编译器）
5. 数据块用 DATA_BLOCK DB1 / TITLE= / BEGIN / 正文 / END_DATA_BLOCK
6. POU 里引用 DB 必须写 DB1.DBW0 / DB1.DBB0 / DB1.DBD0，且宽度要匹配
7. 符号表用 SYMBOL_TABLE ... END_SYMBOL_TABLE，每行 名字 TAB 地址 TAB 类型 [TAB 注释]
8. 详细指令表见插件 docs/STL_SUPPORTED.md`;

const buildDefinition = (runtime) => ({
  name: 'plc_build',
  description: [
    '把 S7-200 SMART 的 STL（.awl / SIMATIC AWL）文本编译成可直接用 STEP 7-Micro/WIN SMART 打开的 .smart 工程文件。',
    '生成的工程同时含 STL 视图与 LAD 梯形图（引擎在导入 STL 时自动建好网格），并支持数据块 DB 与符号表。',
    '成功时返回工程文件路径与编译统计；失败时返回逐条编译错误（中文，含「程序段 N，行 M，错误 K：…」），据此修改后重试。',
    '输出默认写到 out_path；不给则写临时文件并返回路径。inline=true 时额外返回 base64（体积大，仅用于小工程）。',
    STL_HELP,
  ].join('\n\n'),
  parameters: {
    type: 'object',
    properties: {
      awl: { type: 'string', description: '完整 STL 文本（含 ORGANIZATION_BLOCK / DATA_BLOCK / SYMBOL_TABLE 等块）' },
      out_path: { type: 'string', description: '输出 .smart 的绝对路径。省略则写入临时目录。' },
      inline: { type: 'boolean', description: '为 true 时在结果中额外返回 base64 编码的 .smart（大工程会很慢，慎用）。' },
    },
    required: ['awl'],
  },
  async execute(args) {
    const cfg = runtime.config();
    const { writeFile } = await import('node:fs/promises');
    const { mkdtemp } = await import('node:fs/promises');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const { buildSmart } = runtime.engine();

    const { smart, result, exitCode } = await buildSmart({
      dataDir: cfg.dataDir,
      installDir: cfg.installDir,
      awl: args.awl,
    });

    if (smart === null) {
      return {
        ok: false,
        exitCode,
        stage: result.stage,
        errors: result.errors || [],
        dbErrors: result.dbErrors || [],
        detail: result,
      };
    }

    let path = args.out_path;
    if (typeof path !== 'string' || path.length === 0) {
      const dir = await mkdtemp(join(tmpdir(), 'plcsmart-out-'));
      path = join(dir, (result.project || 'project') + '.smart');
    }
    await writeFile(path, smart);

    const out = {
      ok: result.ok === true,
      path,
      bytes: smart.length,
      errorCount: result.errorCount ?? 0,
      warnCount: result.warnCount ?? 0,
      networkCount: result.networkCount ?? 0,
      dbCount: result.dbCount ?? 0,
      dbRows: result.dbRows ?? 0,
      symbolCount: result.symbolCount ?? 0,
      pous: result.pous || [],
      dbs: result.dbs || [],
      errors: result.errors || [],
      dbErrors: result.dbErrors || [],
    };
    if (args.inline === true) out.base64 = smart.toString('base64');
    return out;
  },
});

const checkDefinition = (runtime) => ({
  name: 'plc_check',
  description: [
    '用纯 Python 只读校验器检查一个 .smart 工程文件：不解压 MWSmart、不依赖引擎，直接读容器里的 POU 目录表与数据对象区。',
    '用于验证「生成的工程里是否真的包含某个程序块 / 数据块」——注意 S7-200 SMART 的编译器**不校验 DB 是否存在**，所以这条是必要补丁。',
    '也可以单独对一个已有 .smart 做结构清点（info）。',
  ].join('\n\n'),
  parameters: {
    type: 'object',
    properties: {
      path: { type: 'string', description: '.smart 文件绝对路径（与 base64 二选一）' },
      base64: { type: 'string', description: '.smart 的 base64 内容（与 path 二选一，避免落盘）' },
      pous: { type: 'array', items: { type: 'string' }, description: '要求必须存在的 POU 名，如 ["MAIN","SBR_0"]' },
      dbs: { type: 'array', items: { type: 'string' }, description: '要求必须存在的 DB 名，如 ["DB1"]' },
      mode: { type: 'string', enum: ['check', 'info'], default: 'check', description: 'check 做存在性断言；info 打印容器结构摘要' },
    },
    required: [],
  },
  async execute(args) {
    const cfg = runtime.config();
    const { readFile, writeFile, mkdtemp, rm } = await import('node:fs/promises');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const { spawn } = await import('node:child_process');
    const { existsSync } = await import('node:fs');

    const checker = join(cfg.dataDir, 'lib', 'smartcheck.py');
    if (!existsSync(checker)) throw new Error('校验器缺失：' + checker);

    let file = args.path;
    let tmpDir = null;
    if (typeof file !== 'string' || file.length === 0) {
      if (typeof args.base64 !== 'string' || args.base64.length === 0) {
        throw new Error('plc_check: 需要 path 或 base64 之一');
      }
      tmpDir = await mkdtemp(join(tmpdir(), 'plcsmart-chk-'));
      file = join(tmpDir, 'in.smart');
      await writeFile(file, Buffer.from(args.base64, 'base64'));
    }

    const mode = args.mode === 'info' ? 'info' : 'check';
    const argv = [checker, mode, file];
    if (mode === 'check') {
      for (const p of args.pous || []) argv.push('--pou', String(p));
      for (const d of args.dbs || []) argv.push('--db', String(d));
    }

    const runOnce = () => new Promise((resolve, reject) => {
      const child = spawn(cfg.python, argv, { windowsHide: true });
      let out = '';
      let err = '';
      child.stdout.on('data', (b) => { out += b.toString('utf8'); });
      child.stderr.on('data', (b) => { err += b.toString('utf8'); });
      child.on('error', reject);
      child.on('close', (code) => resolve({ code, output: (out + err).trim() }));
    });

    try {
      const r = await runOnce();
      return { ok: r.code === 0, exitCode: r.code, mode, path: file, output: r.output };
    } finally {
      if (tmpDir !== null) await rm(tmpDir, { recursive: true, force: true }).catch(() => {});
    }
  },
});

const exportDefinition = (runtime) => ({
  name: 'plc_export',
  description: [
    '把已有的 .smart 工程文件反编译回 STL 文本（.awl），用于「改已有工程」的闭环：先导出 → 读 → 改 → 用 plc_build 重建。',
    '导出内容包含工程里全部 POU（MAIN / SBR_n / INT_n）以及全部数据块 DB 的正文与注释，可直接作为 plc_build 的输入再喂回去。',
    '返回的 awl 是 UTF-8 文本；也可以同时写到 out_path。',
  ].join('\n\n'),
  parameters: {
    type: 'object',
    properties: {
      path: { type: 'string', description: '.smart 文件绝对路径（与 base64 二选一）' },
      base64: { type: 'string', description: '.smart 的 base64 内容（与 path 二选一）' },
      out_path: { type: 'string', description: '可选：把导出的 STL 文本另存到这个绝对路径' },
      inline: { type: 'boolean', default: true, description: '是否在结果里返回完整 STL 文本（默认 true）' },
    },
    required: [],
  },
  async execute(args) {
    const cfg = runtime.config();
    const { readFile, writeFile, mkdtemp, rm } = await import('node:fs/promises');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const { existsSync } = await import('node:fs');

    let data = null;
    if (typeof args.base64 === 'string' && args.base64.length > 0) {
      data = Buffer.from(args.base64, 'base64');
    } else if (typeof args.path === 'string' && args.path.length > 0) {
      if (!existsSync(args.path)) throw new Error('plc_export: 文件不存在 ' + args.path);
      data = await readFile(args.path);
    } else {
      throw new Error('plc_export: 需要 path 或 base64 之一');
    }

    const r = await runtime.engine().exportAwl({
      dataDir: cfg.dataDir,
      installDir: cfg.installDir,
      smart: data,
    });
    const ok = r.exitCode === 0 && typeof r.awl === 'string';
    if (ok && typeof args.out_path === 'string' && args.out_path.length > 0) {
      await writeFile(args.out_path, r.awl, 'utf8');
    }
    const out = {
      ok,
      exitCode: r.exitCode,
      bytes: data.length,
      length: ok ? r.awl.length : 0,
      outPath: typeof args.out_path === 'string' && args.out_path.length > 0 ? args.out_path : null,
    };
    if (!ok && r.stderr) out.stderr = r.stderr;
    if (ok && args.inline !== false) out.awl = r.awl;
    return out;
  },
});

export function registerPlcTools(ctx, runtime) {
  const disposers = [];
  disposers.push(ctx.tools.register(buildDefinition(runtime)));
  disposers.push(ctx.tools.register(checkDefinition(runtime)));
  disposers.push(ctx.tools.register(exportDefinition(runtime)));
  return disposers;
}
