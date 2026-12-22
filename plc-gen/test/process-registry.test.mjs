import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { discoverProcesses, listProcesses, getProcess, hasProcess } from '../processes/registry.mjs'

// 工艺插件宿主（通用本体）测试：
//   · 宿主自动发现 processes/<插件>/index.mjs，不硬编码任何具体工艺
//   · 纯净包（无插件）时 listProcesses() 为空且不报错
//   · 插件契约：meta / listBlocks / generateBlock，id 唯一，坏插件给出明确错误

function writePlugin(dir, name, body) {
  const p = join(dir, name)
  mkdirSync(p, { recursive: true })
  writeFileSync(join(p, 'index.mjs'), body)
}

const VALID = `export const meta = { id: '夹具工艺', name: '夹具工艺', version: '0.0.1', summary: '测试夹具', blocks: [{ id: 'B', type: 'OB', desc: '块' }] }
export function listBlocks() { return meta.blocks }
export function generateBlock() { return ['ORGANIZATION_BLOCK X:OB1'] }`

test('registry: 当前安装列表结构合法（干净本体允许为空）', () => {
  const list = listProcesses()
  assert.ok(Array.isArray(list))
  for (const p of list) {
    assert.ok(p.id && p.name && p.version, `工艺项应含 id/name/version: ${JSON.stringify(p)}`)
    assert.ok(p.blocks >= 1, '每个工艺至少 1 个块')
  }
  const m = list.find((x) => x.id === '中央供料')
  if (m) {
    assert.ok(hasProcess('中央供料'))
    const proc = getProcess('中央供料')
    assert.ok(proc.meta.blocks.length >= 7, '中央供料插件应有 ≥7 个块')
    assert.equal(typeof proc.listBlocks, 'function')
    assert.equal(typeof proc.generateBlock, 'function')
  }
})

test('registry: 未知工艺报错，并说明可用插件或未安装状态', () => {
  assert.throws(() => getProcess('不存在的工艺'), /未知工艺/)
  try {
    getProcess('不存在的工艺')
  } catch (e) {
    assert.match(e.message, /已安装|未安装任何工艺插件/)
  }
})

test('registry: 自动发现临时目录里的插件（新增工艺不改宿主）', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'plc-proc-'))
  try {
    writePlugin(dir, 'fixture', VALID)
    const map = await discoverProcesses(dir)
    assert.equal(map.size, 1)
    const mod = map.get('夹具工艺')
    assert.ok(mod, '应注册夹具工艺')
    assert.equal(mod.listBlocks().length, 1)
    assert.ok(mod.generateBlock({}, 'B').length > 0)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('registry: 空目录发现结果为空（纯净包基础）', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'plc-proc-empty-'))
  try {
    const map = await discoverProcesses(dir)
    assert.equal(map.size, 0)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('registry: 坏插件（缺 meta.id / 缺导出）与重复 id 都明确报错', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'plc-proc-bad-'))
  try {
    writePlugin(dir, 'bad', "export const meta = { name: 'x' }\nexport function listBlocks() { return [] }\nexport function generateBlock() { return [] }")
    await assert.rejects(() => discoverProcesses(dir), /缺少 meta\.id/)
    rmSync(join(dir, 'bad'), { recursive: true, force: true })

    writePlugin(dir, 'nofn', "export const meta = { id: '无函数', name: 'x', version: '1', blocks: [] }")
    await assert.rejects(() => discoverProcesses(dir), /缺少导出函数 listBlocks/)
    rmSync(join(dir, 'nofn'), { recursive: true, force: true })

    writePlugin(dir, 'one', VALID)
    writePlugin(dir, 'two', VALID)
    await assert.rejects(() => discoverProcesses(dir), /id 重复/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('registry: 有示例工艺插件时能独立生成占位块', () => {
  if (!hasProcess('示例工艺')) return
  const m = getProcess('示例工艺')
  const lines = m.generateBlock({}, 'DEMO', {})
  assert.ok(Array.isArray(lines) && lines.length > 0, '应返回行数组')
  assert.ok(lines.some((l) => l.includes('ORGANIZATION_BLOCK')), '应含块头')
})