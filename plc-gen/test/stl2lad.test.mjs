import test from 'node:test'
import assert from 'node:assert/strict'
import { parseAwl } from '../lib/stl2lad.mjs'
import { renderNetworkSvg } from '../lib/lad-svg.mjs'

// STL→LAD 反推的四条语义 + 渲染契约。
// 依据:主人 MicroWIN 截图 + _verify/电表.awl 双向核对(KB: project/stl2lad-lad-svg.md)。
// 全部用内联 .awl 文本,不依赖仓库外的 _verify。

function awl(lines) {
  return ['SUBROUTINE_BLOCK T:SBR1', 'TITLE=t', 'BEGIN', 'Network 1 ', ...lines, 'END_SUBROUTINE_BLOCK'].join('\r\n')
}
function oneNet(lines, opts) {
  return parseAwl(awl(lines), opts)[0].networks[0]
}
const flat = (n) => {
  if (!n) return null
  if (n.kind === 'box') return { m: n.mnemonic, ops: n.operands }
  return n.kind
}

test('stl2lad: 共享 EN 的连续盒(无 AENO)= 并联支路', () => {
  const net = oneNet([
    'LD SM0.0',
    'ITD VW7392, VD7420',
    'DTR VD7420, VD7420',
    'ITD VW7394, VD7424',
    'DTR VD7424, VD7424',
  ])
  assert.equal(net.rungs.length, 1)
  const out = net.rungs[0].output
  assert.equal(out.kind, 'parallel')
  assert.equal(out.items.length, 4)
  assert.deepEqual(out.items.map((x) => x.mnemonic), ['I_DI', 'DI_R', 'I_DI', 'DI_R'])
  assert.deepEqual(net.rungs[0].branches, { kind: 'contact', neg: false, addr: 'SM0.0', cmp: '' })
})

test('stl2lad: AENO 才是串联(下一盒挂在前一盒 ENO 上)', () => {
  const net = oneNet([
    'LD SM0.0',
    'MOVR VD7424, VD7440',
    'AENO',
    '*R VD7420, VD7440',
    'AENO',
    'MOVR VD7440, VD7436',
    '*R 0.1, VD7436',
  ])
  const out = net.rungs[0].output
  assert.equal(out.kind, 'series')
  assert.equal(out.items.length, 2)
  assert.deepEqual(flat(out.items[0]), { m: 'MUL_R', ops: ['VD7424', 'VD7420', 'VD7440'] })
  assert.deepEqual(flat(out.items[1]), { m: 'MUL_R', ops: ['VD7440', '0.1', 'VD7436'] })
})

test('stl2lad: MUL_R = MOVR + *R 合回一个三引脚盒(按条件,不是一律合并)', () => {
  // 标准:先搬后乘、目标同址 ⇒ MUL_R
  const mul = oneNet(['LD SM0.0', 'MOVR VD7300, VD7500', '*R VD7428, VD7500'])
  assert.deepEqual(flat(mul.rungs[0].output), { m: 'MUL_R', ops: ['VD7300', 'VD7428', 'VD7500'] })
  // 只有 MOVR ⇒ MOV_R(不误合并)
  const mv = oneNet(['LD SM0.0', 'MOVR VD100, VD200'])
  assert.deepEqual(flat(mv.rungs[0].output), { m: 'MOV_R', ops: ['VD100', 'VD200'] })
  // MOVR + /R ⇒ DIV_R(不是 MUL_R)
  const div = oneNet(['LD SM0.0', 'MOVR VD100, VD200', '/R 2.0, VD200'])
  assert.deepEqual(flat(div.rungs[0].output), { m: 'DIV_R', ops: ['VD100', '2.0', 'VD200'] })
  // 单独 +R ⇒ ADD_R(IN2 = OUT 自己)
  const add = oneNet(['LD SM0.0', '+R VD300, VD200'])
  assert.deepEqual(flat(add.rungs[0].output), { m: 'ADD_R', ops: ['VD300', 'VD200', 'VD200'] })
})

test('stl2lad: EN 缓存位 L60/L63 不出 rung;CALL 参数里的缓存位变成引脚条件树', () => {
  const net = oneNet([
    'LD SM0.0',
    '= L60.0',
    'LD SM0.0',
    '= L63.7',
    'LD L60.0',
    'CALL SBR26, L63.7, 9600, 0, 0, 1000, V7372.0, VB7373',
  ], { callMap: { SBR26: 'MBUS_CTRL' } })
  assert.equal(net.rungs.length, 1)
  const r = net.rungs[0]
  assert.equal(r.output.mnemonic, 'MBUS_CTRL')
  assert.equal(r.output.operands[0], '')
  // operands = ['', '', '9600', '0', '0', '1000', 'V7372.0', 'VB7373']:
  // 前两个空槽 = EN(能流)与 Mode(被 L63.7 的条件树占用)
  assert.deepEqual(r.output.operands, ['', '', '9600', '0', '0', '1000', 'V7372.0', 'VB7373'])
  // EN 与 Mode 是两个独立 SM0.0 触点(不做 pinSame 合并)
  assert.equal(r.branches.kind, 'contact')
  // 引脚条件树挂在盒上(output.pinTrees),不是 rung 顶层
  assert.equal(r.output.pinTrees.Mode.kind, 'contact')
  assert.equal(r.output.pinTrees.Mode.addr, 'SM0.0')
  assert.equal(r.output.pinSame, undefined)
})

test('stl2lad: 比较触点的 LAD 显示带宽度后缀(>=I / <I)', () => {
  const net = oneNet(['LDW>= T160, 0', 'AW< T160, 5', '= V0.0'])
  const r = net.rungs[0]
  assert.equal(r.branches.kind, 'series')
  assert.equal(r.branches.items[0].cmp, '>=I')
  assert.equal(r.branches.items[1].cmp, '<I')
})

test('stl2lad: 定时器盒 —— 编号提到 topLabel,时基由编号决定(脚注)', () => {
  const net = oneNet(['LD SM0.0', 'AN T160', 'TON T160, 15'])
  const b = net.rungs[0].output
  assert.equal(b.mnemonic, 'TON')
  assert.equal(b.topLabel, 'T160')
  assert.equal(b.footLabel, '100 ms')
  assert.deepEqual(b.operands, ['15'])
  // T33 属 10 ms 段
  const net2 = oneNet(['LD SM0.0', 'TON T33, 100'])
  assert.equal(net2.rungs[0].output.footLabel, '10 ms')
})

test('stl2lad/lad-svg: 渲染契约 —— 盒尾箭头只给带 ENO 的盒;串联中间变量两侧都显示', () => {
  const svgMul = renderNetworkSvg(oneNet(['LD SM0.0', 'MOVR VD100, VD200', '*R 0.5, VD200']))
  assert.ok(svgMul.includes('class="box"'))
  assert.ok(svgMul.includes('>MUL_R<'))
  assert.ok(!/undefined|NaN/.test(svgMul))
  // 带 ENO 的盒 ⇒ 有箭头(两条 9×6 斜线 + 末端短竖线;坐标无关的判据)
  const hasArrow = (svg) => /x2="([0-9.]+)" y2="([0-9.]+)" class="w"/.test(svg) &&
    [...svg.matchAll(/<line x1="([0-9.]+)" y1="([0-9.]+)" x2="([0-9.]+)" y2="([0-9.]+)"/g)]
      .some((m) => Math.abs(+m[3] - +m[1]) === 9 && Math.abs(+m[4] - +m[2]) === 6)
  assert.ok(hasArrow(svgMul), '带 ENO 的盒后面应有箭头')
  // 没有 ENO 的盒(TON)⇒ 不画箭头
  const svgTon = renderNetworkSvg(oneNet(['LD SM0.0', 'TON T160, 15']))
  assert.ok(svgTon.includes('>TON<'))
  assert.ok(svgTon.includes('>100 ms<'), 'TON 应带时基脚注')
  assert.ok(!hasArrow(svgTon), 'TON 没有 ENO,不应画箭头')
  // 串联中间变量(VD7440)两侧都显示
  const svgSeries = renderNetworkSvg(oneNet([
    'LD SM0.0',
    'MOVR VD7424, VD7440',
    'AENO',
    '*R VD7420, VD7440',
    'AENO',
    'MOVR VD7440, VD7436',
    '*R 0.1, VD7436',
  ]))
  // 第一个 MUL_R 的 OUT 显示一次 + 第二个 MUL_R 的 IN1 显示一次 = 2 处(两侧各一次)
  const hits = (svgSeries.match(/>VD7440</g) || []).length
  assert.equal(hits, 2, '中间变量两侧各显示一次(实际 ' + hits + ' 处)')
})

test('stl2lad/lad-svg: 引脚条件树(First)从母线接出,不被裁切', () => {
  const net = oneNet([
    'LD SM0.0',
    '= L60.0',
    'LDW>= T160, 0',
    'AW< T160, 5',
    'EU',
    '= L63.7',
    'LD L60.0',
    'CALL SBR27, L63.7, 1, 0, 48193, 36, &VB7300, V7372.1, VB7400',
  ], { callMap: { SBR27: 'MBUS_MSG' } })
  const svg = renderNetworkSvg(net)
  assert.ok(svg.includes('>MBUS_MSG<'))
  assert.ok(svg.includes('&gt;=I'))
  // 母线横线要有 First 那一行(EN 与 First 各一条从母线接出的线)
  const busLinks = (svg.match(/<line x1="6" y1="[0-9.]+" x2="32"/g) || []).length
  assert.ok(busLinks >= 2, 'EN 与 First 两条母线接线(实际 ' + busLinks + ')')
})
