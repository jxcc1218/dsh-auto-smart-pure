import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, readFileSync, existsSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { renderSystemBlockChecklist, validateSystemBlock } from '../lib/system-block-checklist.mjs'
import { renderDataBlock } from '../tools/data-block.mjs'
import { decodeGBK } from '../lib/gbk-encode.mjs'

// ============================================================================
// 交付物合同相关测试(docs/deliverables-definition.md):
//   · spec.dataBlock → 同名 .txt(MicroWIN 可导入 DB)
//   · spec.systemBlock → 同名 _system_block.md(参考性核对单)
//   · plc-program.mjs 主入口:含 dataBlock/systemBlock/symbols 时一套产出 + `_README.md`
//     (plc-program.mjs 底部直接跑 main,故用子进程调用,不能 import)
// ============================================================================

const REPO = fileURLToPath(new URL('..', import.meta.url)).replace(/[\\/]$/, '')

function runPlcProgram(specJson, outName) {
  const dir = mkdtempSync(join(tmpdir(), 'plcg-deliver-'))
  const specPath = join(dir, 'spec.json')
  writeFileSync(specPath, JSON.stringify(specJson))
  const outPath = join(dir, outName + '.awl')
  const r = spawnSync(process.execPath, [join(REPO, 'tools', 'plc-program.mjs'), specPath, '-o', outPath], {
    encoding: 'utf8', cwd: REPO,
  })
  return { dir, specPath, outPath, stdout: r.stdout, stderr: r.stderr, status: r.status }
}

function simpleBlocks() {
  return [{ type: 'OB', name: '程序块', number: '1', networks: [{ comment: '启保停', rungs: [{ kind: 'contact', addr: 'I0.0' }, { kind: 'and', addr: 'I0.1' }, { kind: 'coil', addr: 'Q0.0' }] }] }]
}

test('system-block-checklist: renders core nodes with official fields (CPU 保持容量映射)', () => {
  const sb = {
    cpu: { model: 'CPU SR40', firmware: 'V2.8' },
    digitalInputs: { filters: [{ point: 'I0.0', value: '0.4 ms' }], pulseCatch: ['I0.0'] },
    digitalOutputs: { freezeOnStop: false, substituteValues: ['Q0.0'] },
    retentive: { v: [{ start: 'VB0', end: 'VB1023' }], m: ['MB0-MB13'] },
    security: { passwordLevel: 1, commWriteLimit: { enabled: true, vbStart: 'VB0', vbEnd: 'VB100' } },
  }
  const md = renderSystemBlockChecklist(sb)
  // 明确标注参考性、无 MicroWIN 导入通道
  assert.match(md, /参考性|不能.*自动导入|MicroWIN 系统块/)
  assert.match(md, /CPU SR40.*12 KB/)        // 保持容量随型号
  assert.match(md, /VB0-VB1023/)               // 保持范围
  assert.match(md, /I0\.0 → 0\.4 ms/)          // 数字输入滤波
  assert.match(md, /限制 V 存储器通信写入.*VB0 - VB100/)
  assert.doesNotMatch(md, /[Pp]assword:\s*\S{3,}/)  // 绝不渲染真实密码
})

test('system-block-checklist: range accepts 3 写法(string/object/array) & 校验拦非法', () => {
  const sb = { retentive: { v: ['VB0-VB31', { start: 'VB100', end: 'VB199' }, ['VB200', 'VB299']] } }
  const md = renderSystemBlockChecklist({ cpu: { model: 'CPU SR40' }, retentive: sb.retentive })
  assert.match(md, /VB0-VB31、VB100-VB199、VB200-VB299/)
  assert.ok(validateSystemBlock({ cpu: { model: 'CPU 不存在' } }).length)
  assert.ok(validateSystemBlock({ security: { passwordLevel: 9 } }).length)
  assert.ok(validateSystemBlock({ security: { password: 'secret' } }).length)
  assert.equal(validateSystemBlock({ cpu: { model: 'CPU SR40' } }).length, 0)
})

test('renderDataBlock (tools/data-block.mjs) 供 plc-program 复用,结构含 DATA_BLOCK_TAB/BEGIN/END', () => {
  const txt = renderDataBlock({ title: 't', pages: [{ name: '页面_1', comment: 'c', values: [['VB0', 12], ['VW10', 20]] }] })
  assert.match(txt, /DATA_BLOCK_TAB 页面_1/)
  assert.match(txt, /BEGIN/)
  assert.match(txt, /END_DATA_BLOCK_TAB/)
  assert.match(txt, /VB0\s+12/)
})

test('plc-program: spec 含 dataBlock+systemBlock+symbols → 一套产出(.awl/_符号表.xlsx/_db.txt/_system_block.md/_README.md)', () => {
  const { dir, status, stderr } = runPlcProgram({
    title: '一体', description: '启保停示例', blocks: simpleBlocks(),
    symbols: { tables: [{ name: '符号', rows: [['启动', 'I0.0', '按钮']] }] },
    dataBlock: { pages: [{ name: '页面_1', comment: '初', values: [['VB0', 12]] }] },
    systemBlock: { cpu: { model: 'CPU SR40' } },
  }, 'progA')
  assert.equal(status, 0, stderr)
  assert.ok(existsSync(join(dir, 'progA.awl')))
  assert.ok(existsSync(join(dir, 'progA_符号表.xlsx')))
  assert.ok(!existsSync(join(dir, 'progA.xlsx')), 'xlsx 文件名必须明示“符号表”')
  assert.ok(existsSync(join(dir, 'progA_db.txt')))
  assert.ok(existsSync(join(dir, 'progA_system_block.md')))
  assert.ok(existsSync(join(dir, 'progA_README.md')))
  assert.ok(!existsSync(join(dir, 'progA_DELIVERY.md')), '旧交付说明命名必须停用') // rulecheck:allow R10 测试旧名不再生成
  // README 汇总实际产物,并说清 .smart 与 JSON 生成源定位
  const del = readFileSync(join(dir, 'progA_README.md'), 'utf8')
  assert.match(del, /# 一体 — 项目 README/)
  assert.match(del, /启保停示例/)
  assert.match(del, /progA\.awl/)
  assert.match(del, /progA_符号表\.xlsx/)
  assert.match(del, /progA_db\.txt/)
  assert.match(del, /progA_system_block\.md/)
  assert.match(del, /progA\.smart/)
  assert.match(del, /待生成|gen-smart/)
  assert.match(del, /生成源（JSON）定位/)
  assert.match(del, /spec\.json/)
  assert.match(del, /不是 MicroWIN 可导入的交付件/)
  // 系统块核对单头部必须诚实标注不可导入
  const sbmd = readFileSync(join(dir, 'progA_system_block.md'), 'utf8')
  assert.match(sbmd, /MicroWIN 系统块对话框/)
})

test('plc-program: 无 dataBlock → 不产 _db.txt,stderr 给"为何不生成"理由', () => {
  const { dir, status, stdout } = runPlcProgram({ title: '纯逻辑', blocks: simpleBlocks() }, 'progB')
  assert.equal(status, 0)
  assert.ok(existsSync(join(dir, 'progB.awl')))
  assert.ok(!existsSync(join(dir, 'progB_db.txt')))
  assert.match(stdout, /未生成数据块/)
  // 纯 M/位 逻辑理由
  assert.match(stdout, /无需|未.*工作存储区|不生成数据块/)
})

test('plc-program: 用到 V 但无 dataBlock → 理由指向需手填预置', () => {
  const blocks = [{ type: 'OB', name: '程序块', number: '1', networks: [{ comment: '置V', rungs: [{ kind: 'box', mnemonic: 'MOVW', operands: ['VW100', 5] }] }] }]
  const { stdout } = runPlcProgram({ title: '用V', blocks }, 'progC')
  assert.match(stdout, /未生成数据块/)
})

// ============================================================================
// OB 默认名:spec 未给 blocks[].name 时必须是 MAIN
//   smart-engine 只认 ORGANIZATION_BLOCK MAIN:OB1;其它名字返回 ok=true/errorCount=0,
//   但 result.pous 为空、networkCount=0 —— 整个程序被静默丢弃(E2,captain 2026-12-07)。
// ============================================================================

test('plc-program: spec 未给 blocks[].name → .awl 首块为 ORGANIZATION_BLOCK MAIN:OB1', () => {
  const blocks = [{ type: 'OB', number: '1', networks: [{ comment: '启保停', rungs: [{ kind: 'contact', addr: 'I0.0' }, { kind: 'coil', addr: 'Q0.0' }] }] }]
  const { outPath, status, stderr } = runPlcProgram({ title: '未命名', blocks }, 'progDef')
  assert.equal(status, 0, stderr)
  const txt = decodeGBK(readFileSync(outPath))
  assert.equal(txt.split(/\r?\n/)[0], 'ORGANIZATION_BLOCK MAIN:OB1', '首块必须是 MAIN:OB1')
})

test('plc-program: spec 显式给 blocks[].name=\'程序块\' → 仍输出中文块名(能力不回退)', () => {
  const { outPath, status, stderr } = runPlcProgram({ title: '显式', blocks: simpleBlocks() }, 'progCn')
  assert.equal(status, 0, stderr)
  const txt = decodeGBK(readFileSync(outPath))
  assert.equal(txt.split(/\r?\n/)[0], 'ORGANIZATION_BLOCK 程序块:OB1', '显式中文块名必须保留')
})

// ============================================================================
// 网络首条常闭触点:spec 里 { kind:'nc' } 起头 → 必须渲染成 LDN(取反装载)
//   E4:主人 2026-12-07 实测 _verify\s112\单斗吸料控制.smart 能编译,但程序段 3
//       (AN I0.0 / R M0.2,1)画不出梯形图 —— 首条 AN 无装载起头。
//   规范化在 lib/plc-builder.mjs 的 net() 里做(位置判断),contactNC() 本身不变。
// ============================================================================

test('plc-program: spec 网络首条 kind=\'nc\' → .awl 该网络首条是 LDN,中间仍是 AN', () => {
  const blocks = [{
    type: 'OB', name: 'MAIN', number: '1', networks: [
      { comment: '切手动停自动', rungs: [{ kind: 'nc', addr: 'I0.0' }, { kind: 'reset', addr: 'M0.2', n: 1 }] },
      { comment: '自动启动', rungs: [{ kind: 'contact', addr: 'I0.0' }, { kind: 'nc', addr: 'I0.2' }, { kind: 'set', addr: 'M0.2', n: 1 }] },
    ],
  }]
  const { outPath, status, stderr } = runPlcProgram({ title: '首条常闭', blocks }, 'progNC')
  assert.equal(status, 0, stderr)
  const txt = decodeGBK(readFileSync(outPath))
  assert.match(txt, /Network 1 \r?\nLDN\s+I0\.0/, '首条 nc 必须是 LDN: ' + txt)
  assert.doesNotMatch(txt, /Network 1 \r?\nAN\s/, '首条不得是 AN')
  assert.match(txt, /Network 2 \r?\nLD\s+I0\.0/, '第二网首条仍是 LD')
  assert.match(txt, /AN\s+I0\.2/, '第二网中间的 nc 仍是 AN')
})

test('plc-program: spec 网络首条 kind=\'or\' → 明确报错退出(不产出画不出的程序)', () => {
  const blocks = [{
    type: 'OB', name: 'MAIN', number: '1',
    networks: [{ comment: '错网', rungs: [{ kind: 'or', addr: 'M0.1' }, { kind: 'coil', addr: 'Q0.0' }] }],
  }]
  const { status, stderr } = runPlcProgram({ title: '并联起头', blocks }, 'progOR')
  assert.notEqual(status, 0, '必须非零退出')
  assert.match(stderr, /并联触点|LD\/LDN/, '错误信息要指出原因: ' + stderr)
})

// ============================================================================
// 扩展模块(2026-12-07):清单与 I/Q 起址**不能凭空造**,但必须如实交代
//   背景:扩展模块清单不在系统块那 212 字节载荷里(0 模块与 5 模块载荷逐字节相同),
//   引擎/DLL 层也写不进去 ⇒ 只能由主人在 MicroWIN「系统块 → 扩展模块」里手工加一次。
//   核对单的职责:说清"加什么型号、按什么顺序加",并明确标注**这一项没法写进 .smart**。
// ============================================================================

test('system-block-checklist: signalModules 有 slots → 渲染 ### 扩展模块 + 逐槽型号 + 手工提示', () => {
  const md = renderSystemBlockChecklist({
    cpu: { model: 'CPU SR60' },
    signalModules: {
      slots: [
        { slot: 0, model: 'DR32', inCount: 16, outCount: 16, inStart: 8, outStart: 8 },
        { slot: 1, model: 'QR16', inCount: 0, outCount: 16, inStart: null, outStart: 12 },
      ],
      note: '槽位由地址规划器按官方每槽前进 4 个地址号算出',
    },
  })
  assert.match(md, /### 扩展模块\(Signal Modules \/ EM\)/)
  assert.match(md, /\| EM0 \| DR32 \|/)          // 逐槽一行(型号)
  assert.match(md, /\| EM1 \| QR16 \|/)          // 第二个槽也在
  assert.match(md, /I8\.0 起 16 点/)               // 输入地址按字节号 + 点数给
  assert.match(md, /Q12\.0 起 16 点/)              // 输出地址
  assert.match(md, /手工/)                          // 必须点明"要手工加"
  assert.match(md, /无法写进 \.smart/)                // 必须点明"写不进去"
  assert.match(md, /顺序/)                          // 必须点明"顺序 = 槽位顺序"
  assert.match(md, /槽位由地址规划器/)              // cfg.note 渲染成引用行
  // inCount=0 的槽,输入列必须是 —
  assert.match(md, /\| EM1 \| QR16 \| — \| — \|/)
})

test('system-block-checklist: 未传 signalModules → 不出现扩展模块小节(不臆造)', () => {
  const md = renderSystemBlockChecklist({ cpu: { model: 'CPU SR60' } })
  assert.doesNotMatch(md, /### 扩展模块/)
  assert.doesNotMatch(md, /Signal Modules/)
  const md2 = renderSystemBlockChecklist({ cpu: { model: 'CPU SR60' }, signalModules: { slots: [] } })
  assert.doesNotMatch(md2, /### 扩展模块/)
})

test('validateSystemBlock: signalModules.slots 槽号重复/非整数必须被拒', () => {
  const ok = validateSystemBlock({
    cpu: { model: 'CPU SR60' },
    signalModules: { slots: [{ slot: 0, model: 'DR32' }, { slot: 1, model: 'QR16' }] },
  })
  assert.equal(ok.length, 0, '合法槽位不该报错: ' + ok.join(' / '))

  const dup = validateSystemBlock({
    signalModules: { slots: [{ slot: 0, model: 'DR32' }, { slot: 0, model: 'QR16' }] },
  })
  assert.ok(dup.length, '槽号重复必须被拒')
  assert.match(dup.join(' '), /重复/)

  const bad = validateSystemBlock({ signalModules: { slots: [{ slot: 'x', model: 'DR32' }] } })
  assert.ok(bad.length, '非整数槽号必须被拒')

  const neg = validateSystemBlock({ signalModules: { slots: [{ slot: -1, model: 'DR32' }] } })
  assert.ok(neg.length, '负槽号必须被拒')

  const notArr = validateSystemBlock({ signalModules: { slots: 'EM0' } })
  assert.ok(notArr.length, 'slots 非数组必须被拒')
})
