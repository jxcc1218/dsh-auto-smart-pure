import test from 'node:test'
import assert from 'node:assert/strict'
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { encodeGBK } from '../lib/gbk-encode.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const RULECHECK = join(HERE, '..', 'tools', 'rulecheck.py')

function sandbox(t) {
  const root = mkdtempSync(join(tmpdir(), 'plc-r10-'))
  const plc = join(root, 'plc-gen')
  mkdirSync(join(plc, 'tools'), { recursive: true })
  copyFileSync(RULECHECK, join(plc, 'tools', 'rulecheck.py'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  return plc
}

function runR10(plc) {
  return spawnSync('python', ['tools/rulecheck.py', '--only', 'R10'], {
    cwd: plc, encoding: 'utf8', timeout: 60000,
  })
}

test('R10: 仅出现现行交付名时通过', (t) => {
  const plc = sandbox(t)
  writeFileSync(join(plc, 'README.md'), '交付物: prog_符号表.xlsx 与 prog_README.md\n')
  const r = runR10(plc)
  assert.equal(r.status, 0, (r.stdout || '') + (r.stderr || ''))
  assert.match(r.stdout, /全部通过/)
})

test('R10: 旧交付说明文件名会失败', (t) => {
  const plc = sandbox(t)
  writeFileSync(join(plc, 'prog_DELIVERY.md'), '旧说明\n') // rulecheck:allow R10 反例夹具
  const r = runR10(plc)
  assert.equal(r.status, 1, (r.stdout || '') + (r.stderr || ''))
  assert.match(r.stdout, /文件名残留旧交付名/)
  assert.match(r.stdout, /prog_DELIVERY\.md/)
})

test('R10: GBK 文本中的旧交付名也会被扫出', (t) => {
  const plc = sandbox(t)
  writeFileSync(join(plc, 'note.txt'), encodeGBK('旧交付说明 _DELIVERY.md\r\n')) // rulecheck:allow R10 反例夹具
  const r = runR10(plc)
  assert.equal(r.status, 1, (r.stdout || '') + (r.stderr || ''))
  assert.match(r.stdout, /note\.txt:1: 旧交付名/)
})

test('R10: 旧符号表文件名会失败', (t) => {
  const plc = sandbox(t)
  writeFileSync(join(plc, 'pump_rotation.xlsx'), 'placeholder') // rulecheck:allow R10 反例夹具
  const r = runR10(plc)
  assert.equal(r.status, 1, (r.stdout || '') + (r.stderr || ''))
  assert.match(r.stdout, /文件名残留旧交付名/)
  assert.match(r.stdout, /pump_rotation\.xlsx/)
})

test('R10: rulecheck:allow R10 标注行放行', (t) => {
  const plc = sandbox(t)
  writeFileSync(join(plc, 'README.md'), '旧名 `_DELIVERY.md` <!-- rulecheck:allow R10 规则说明 -->\n')
  const r = runR10(plc)
  assert.equal(r.status, 0, (r.stdout || '') + (r.stderr || ''))
  assert.match(r.stdout, /全部通过/)
})

