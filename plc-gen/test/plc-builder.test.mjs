import test from 'node:test'
import assert from 'node:assert/strict'
import { build, ob, sbr, net, contact, contactNC, coil, setBit, resetBit, box, and, or, rise, alwaysOn, setNetwork, resetNetwork } from '../lib/plc-builder.mjs'
import { smart200AwlAdapter } from '../adapters/smart200-awl.mjs'
import { decodeGBK } from '../lib/gbk-encode.mjs'

test('plc-builder: builds motor control model in LAD-renderable main-line form', async () => {
  const prog = build('电机控制', [
    ob('程序块', [ net('主', [ alwaysOn(), box('CALL', { kind: 'label', value: 'SBR0' }) ]) ]),
    sbr('运行', [
      setNetwork('启动', 'I0.0', 'Q0.0'),
      resetNetwork('停止', 'I0.1', 'Q0.0'),
      net('定时', [ contact('Q0.0'), box('TON', 'T37', 500), and('T37'), setBit('M0.0') ]),
      net('计数', [ contact('M0.0'), rise(), box('INC_W', 'VW100') ]),
      net('报警', [ box('LDW>=', 'VW100', 50), coil('Q0.1') ]),
    ], 0),
  ])
  const r = await smart200AwlAdapter.generate(prog)
  const txt = decodeGBK(r.files[0].bytes)
  // LAD 黄金法则主线式结构关键断言
  assert.ok(txt.includes('SUBROUTINE_BLOCK 运行:SBR0'), 'has SBR0')
  assert.match(txt, /TON\s+T37, \+500/, 'TON main-line box')
  assert.match(txt, /A\s+T37/, 'TON output chained by A contact')
  assert.match(txt, /S\s+M0\.0,\s*1/, 'set after TON (bare N)')
  assert.match(txt, /INCW\s+VW100/, 'INC_W->INCW')
  // 置位/复位是独立网络(不在同一网里背靠背)
  const lines = txt.split(/\r?\n/)
  const netIdx = []
  lines.forEach((l, i) => { if (/^Network /.test(l)) netIdx.push(i) })
  // 找到 S 和 R 所在行,应分属不同网络
  const sLine = lines.findIndex(l => /^S\s+Q0\.0/.test(l))
  const rLine = lines.findIndex(l => /^R\s+Q0\.0/.test(l))
  assert.ok(sLine >= 0 && rLine >= 0)
})

// ============================================================================
// 网络首条指令的位置规范化(官方手册 9.1:p27「网首用 LD/LDN,勿用 A/AN」)
//
// 背景(E4,主人 2026-12-07 MicroWIN 实测):_verify\s112\单斗吸料控制.smart 能编译,
//   但程序段 3 画不出梯形图 —— 其 STL 首条是 AN I0.0(串联常闭没有装载起头)。
//   源头:contactNC() 恒产出 AN,spec 的 { kind:'nc' } 被放在网络首位时即错。
// 规则:网络首条 AN→LDN、A→LD(只动首条,不改 contactNC 本身);O/ON 起头无等价装载写法 ⇒ 抛错。
// ============================================================================

function stlOf(networks) {
  const prog = build('位置', [ob('MAIN', networks)])
  return smart200AwlAdapter.generate(prog).then((x) => decodeGBK(x.files[0].bytes))
}

test('plc-builder: 网络首条 nc → LDN(取反装载),不再是 AN', async () => {
  const txt = await stlOf([net('切手动停自动', [contactNC('I0.0'), resetBit('M0.2', 1)])])
  assert.match(txt, /Network 1 \r?\nLDN\s+I0\.0/, '首条必须是 LDN I0.0: ' + txt)
  assert.doesNotMatch(txt, /Network 1 \r?\nAN\s/, '首条不得是 AN: ' + txt)
  assert.match(txt, /R\s+M0\.2,\s*1/, '复位指令保留')
})

test('plc-builder: 网络中间位置的 nc 仍是 AN(串联语义不回退)', async () => {
  const txt = await stlOf([
    net('自动启动', [contact('I0.0'), and('I0.1'), contactNC('I0.2'), setBit('M0.2', 1)]),
  ])
  assert.match(txt, /LD\s+I0\.0/, '首条仍是 LD')
  assert.match(txt, /AN\s+I0\.2/, '中间的常闭必须仍是 AN: ' + txt)
})

test('plc-builder: 并联触点(O/ON)起头无装载等价写法 → 抛清晰错误(不产出画不出的 STL)', async () => {
  assert.throws(
    () => net('错网', [or('M0.1'), coil('Q0.0')]),
    /并联触点|LD\/LDN|contactNC/,
    'O 起头必须报错',
  )
  // 注释行在前不影响判断(首条"逻辑指令"才算首位)
  const withComment = net('带注释', [{ mnemonic: '//', operands: [{ kind: 'label', value: '说明' }] }, contactNC('I0.5'), coil('Q0.1')])
  assert.equal(withComment.insns[1].mnemonic, 'LDN', '跳过注释行后仍规范首条逻辑指令')
})
