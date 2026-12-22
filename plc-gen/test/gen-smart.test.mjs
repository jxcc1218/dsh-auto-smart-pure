import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, readFileSync, existsSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { normalizeMainBlockHeader, prepareSmartBuild, specSymbolTables, spawnFailureHint, updateProjectReadmeSmart } from '../tools/gen-smart.mjs'
import { buildSmart } from '../platform/smart-engine.mjs'

const REPO = fileURLToPath(new URL('..', import.meta.url)).replace(/[\\/]$/, '')

function demoSpec() {
  return {
    title: '通用 smart 测试',
    blocks: [{
      type: 'OB', name: '主程序', number: '1',
      networks: [{ comment: '启保停', rungs: [
        { kind: 'contact', addr: 'I0.0' },
        { kind: 'nc', addr: 'I0.1' },
        { kind: 'coil', addr: 'Q0.0' },
      ] }],
    }],
    symbols: { title: '符号', tables: [{ name: 'IO 与中间位', rows: [
      ['启动按钮', 'I0.0', 'SB1 启动'],
      ['停止按钮', 'I0.1', 'SB2 停止'],
      ['运行线圈', 'Q0.0', 'KM1 运行'],
      ['中间位', 'M0.0', '内部标志'],
    ] }] },
    dataBlock: { title: '参数', pages: [{ name: '参数页', values: [['VW0', 5]] }] },
  }
}

function runCli(args) {
  return spawnSync(process.execPath, [join(REPO, 'tools', 'gen-smart.mjs'), ...args], {
    encoding: 'utf8', cwd: REPO,
  })
}

test('gen-smart: OB1 中文主块名在送引擎前归一为 MAIN，SBR 不受影响', () => {
  const awl = 'ORGANIZATION_BLOCK 主程序:OB1\nBEGIN\nEND_ORGANIZATION_BLOCK\nSUBROUTINE_BLOCK 电机:OB0\n'
  const out = normalizeMainBlockHeader(awl)
  assert.match(out.split(/\r?\n/)[0], /^ORGANIZATION_BLOCK MAIN:OB1$/)
  assert.match(out, /SUBROUTINE_BLOCK 电机:OB0/)
})

test('gen-smart: prepareSmartBuild 拼出 MAIN + 数据块 + 符号表，并支持 I/Q 剔除', async () => {
  const spec = demoSpec()
  assert.equal(specSymbolTables(spec).length, 1)
  const filtered = await prepareSmartBuild(spec, { includeIq: false })
  assert.match(filtered.combo, /ORGANIZATION_BLOCK MAIN:OB1/)
  assert.match(filtered.combo, /DATA_BLOCK_TAB 参数页/)
  assert.match(filtered.symbolText, /中间位/)
  assert.doesNotMatch(filtered.symbolText, /I0\.0|Q0\.0|启动按钮|运行线圈/)
  assert.equal(filtered.symInfo.count, 1)
  assert.equal(filtered.ioMap.entries.length, 3)
  const iA = filtered.combo.indexOf('ORGANIZATION_BLOCK MAIN:OB1')
  const iD = filtered.combo.indexOf('DATA_BLOCK_TAB')
  const iS = filtered.combo.indexOf('SYMBOL_TABLE')
  assert.ok(iA >= 0 && iD > iA && iS > iD, '输入应为程序→数据块→符号表')

  const kept = await prepareSmartBuild(spec, { includeIq: true })
  assert.match(kept.symbolText, /启动按钮/)
  assert.match(kept.symbolText, /运行线圈/)
  assert.match(kept.symbolText, /中间位/)
  assert.equal(kept.symInfo.count, 4)
})

test('gen-smart CLI: --prepare-only 只写引擎输入，不调用引擎', () => {
  const dir = mkdtempSync(join(tmpdir(), 'plcg-gensmart-'))
  const specPath = join(dir, 'spec.json')
  const awlPath = join(dir, 'engine.awl')
  writeFileSync(specPath, JSON.stringify(demoSpec()))
  const r = runCli([specPath, '--prepare-only', '--awl-out', awlPath])
  assert.equal(r.status, 0, r.stderr || r.stdout)
  assert.ok(existsSync(awlPath), '应写出引擎输入')
  const txt = readFileSync(awlPath, 'utf8')
  assert.equal(txt.charCodeAt(0), 0xFEFF, '引擎输入应带 UTF-8 BOM')
  assert.match(txt, /ORGANIZATION_BLOCK MAIN:OB1/)
  assert.match(txt, /DATA_BLOCK_TAB 参数页/)
  assert.match(txt, /SYMBOL_TABLE/)
  assert.match(r.stdout, /--prepare-only: 未调用引擎/)
  assert.ok(!existsSync(join(dir, '通用 smart 测试.smart')))
})

test('gen-smart CLI: --no-io-symbol-table 时 I/Q 符号保留在系统符号表', () => {
  const dir = mkdtempSync(join(tmpdir(), 'plcg-gensmart-noio-'))
  const specPath = join(dir, 'spec.json')
  const awlPath = join(dir, 'engine.awl')
  writeFileSync(specPath, JSON.stringify(demoSpec()))
  const r = runCli([specPath, '--prepare-only', '--no-io-symbol-table', '--awl-out', awlPath])
  assert.equal(r.status, 0, r.stderr || r.stdout)
  const txt = readFileSync(awlPath, 'utf8')
  assert.match(txt, /启动按钮/)
  assert.match(txt, /运行线圈/)
})

test('gen-smart CLI: 缺 spec 或未知选项时非零退出并说明', () => {
  const r1 = runCli([])
  assert.notEqual(r1.status, 0)
  assert.match(r1.stderr, /缺少 spec\.json|用法:/)
  const r2 = runCli(['--wat'])
  assert.notEqual(r2.status, 0)
  assert.match(r2.stderr, /未知选项/)
})

test('smart-engine: 引擎无法启动时 result 带 reason，summary 能显示原因', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'plcg-engine-diag-'))
  const installDir = join(dir, 'fake-install')
  mkdirSync(installDir, { recursive: true })
  writeFileSync(join(installDir, 'executive.dll'), '')
  writeFileSync(join(installDir, 'template.smart'), '')
  const { result } = await buildSmart({
    awl: 'ORGANIZATION_BLOCK MAIN:OB1\nTITLE= x\nBEGIN\nNetwork 1 \nLD I0.0\n= Q0.0\nEND_ORGANIZATION_BLOCK\n',
    outPath: join(dir, 'x.smart'), workDir: dir,
    exe: join(REPO, 'README.md'), installDir,
  })
  return import('../platform/smart-engine.mjs').then(({ summarizeResult }) => {
    assert.equal(result.ok, false)
    assert.equal(result.stage, 'engine-crashed')
    assert.ok(result.reason, '启动失败必须带 reason')
    assert.match(summarizeResult(result), /原因:/)
  })
})

test('gen-smart: EPERM/EACCES 启动失败给出 --exe/--work-dir 重试提示', () => {
  const h = spawnFailureHint('spawnSync C:\\x\\smart-engine.exe EPERM')
  assert.ok(h, 'EPERM 应有提示')
  assert.match(h, /--exe/)
  assert.match(h, /--work-dir/)
  assert.match(h, /smart-engine\.exe/)
  assert.match(spawnFailureHint('spawnSync ... EACCES'), /--exe/)
  assert.equal(spawnFailureHint('spawnSync ... ENOENT'), null)
})

test('gen-smart: 生成 .smart 后同步 README 的待生成状态与使用步骤', () => {
  const dir = mkdtempSync(join(tmpdir(), 'plcg-readme-smart-'))
  const smartPath = join(dir, 'demo.smart')
  const readmePath = join(dir, 'demo_README.md')
  writeFileSync(readmePath, [
    '# demo — 项目 README',
    '| `demo.smart` | 完整工程（主交付件，待生成） | 用 gen-smart 生成。 |',
    '1. 首选：用 MicroWIN SMART 打开 `demo.smart`（若尚未生成，先执行上面的 gen-smart 命令）。',
  ].join('\n'))
  assert.equal(updateProjectReadmeSmart(smartPath), true)
  const txt = readFileSync(readmePath, 'utf8')
  assert.match(txt, /\| `demo\.smart` \| 完整工程（主交付件） \| MicroWIN SMART 可直接打开/)
  assert.doesNotMatch(txt, /待生成|若尚未生成/)
  assert.equal(updateProjectReadmeSmart(smartPath), false, '重复调用不应再改写')
})
