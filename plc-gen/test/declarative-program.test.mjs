import test from 'node:test'
import assert from 'node:assert/strict'
import { buildFromSpec, validateSpecRungs } from '../lib/declarative-program.mjs'
import { prepareSmartBuild } from '../tools/gen-smart.mjs'

function specWith(rungs) {
  return { title: 'rung 校验', blocks: [{ type: 'OB', name: '主程序', number: '1', networks: [{ comment: '测试网络', rungs }] }] }
}

test('declarative-program: 首位 contact + and/or/nc 串联写法合法', () => {
  const spec = specWith([
    { kind: 'contact', addr: 'I0.0' },
    { kind: 'or', addr: 'Q0.0' },
    { kind: 'nc', addr: 'I0.1' },
    { kind: 'and', addr: 'I0.2' },
    { kind: 'coil', addr: 'Q0.0' },
  ])
  assert.doesNotThrow(() => validateSpecRungs(spec))
  assert.ok(buildFromSpec(spec))
})

test('declarative-program: 拒绝 rung 内第二个 contact，并给出块/网络/rung 与改法', () => {
  const spec = specWith([
    { kind: 'contact', addr: 'I0.1' },
    { kind: 'or', addr: 'Q0.0' },
    { kind: 'contact', addr: 'I0.3' },
    { kind: 'coil', addr: 'Q0.0' },
  ])
  assert.throws(() => buildFromSpec(spec), (e) => {
    assert.match(e.message, /块「主程序」网络 1 的第 3 条 rung/)
    assert.match(e.message, /contact\(I0\.3\)/)
    assert.match(e.message, /LD 链/)
    assert.match(e.message, /kind.*and/)
    assert.match(e.message, /kind.*or/)
    return true
  })
})

test('declarative-program: alwaysOn/firstScan 也不得出现在 rung 非首位', () => {
  for (const kind of ['alwaysOn', 'firstScan']) {
    const spec = specWith([ { kind: 'contact', addr: 'I0.0' }, { kind }, { kind: 'coil', addr: 'Q0.0' } ])
    assert.throws(() => buildFromSpec(spec), new RegExp(`第 2 条 rung 使用了 ${kind}`))
  }
})

test('declarative-program: .smart 共用构建入口同样拦截第二个 contact', async () => {
  const spec = specWith([
    { kind: 'contact', addr: 'I0.0' },
    { kind: 'contact', addr: 'I0.1' },
    { kind: 'coil', addr: 'Q0.0' },
  ])
  await assert.rejects(() => prepareSmartBuild(spec, { includeIq: false }), /第二个加载型元件|LD 链/)
})
