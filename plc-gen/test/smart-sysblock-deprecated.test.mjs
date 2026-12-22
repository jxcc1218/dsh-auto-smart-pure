import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

// 系统块移植的「判失败」护栏(2026-12-08 主人上机实测)
// 通用守卫:platform/smart-sysblock.mjs 必须保留判失败横幅。
// 与具体工艺规格有关的检查在工艺插件自己的 test/ 里。
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')

test('★ 系统块移植已判失败:源码必须带横幅(2026-12-08 上机证据)', () => {
  const src = readFileSync(join(ROOT, 'platform', 'smart-sysblock.mjs'), 'utf8')
  assert.match(src, /2026-12-08/, '必须标注判失败日期')
  assert.match(src, /判失败/, '必须明确写"判失败"')
  assert.match(src, /无响应/, '必须写明失败现象(打开无响应)')
  assert.match(src, /E4|E3/, '必须引用对照样本编号,便于回溯')
})