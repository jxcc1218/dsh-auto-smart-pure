import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

// ============================================================================
// V01 扩展模块配方「判失败」护栏(2026-12-07)
//
//   为什么要有这组测试:platform/smart-modules-v01.mjs 的配方在真机上**全部失败** ——
//     · _verify/Z0_B0加3空槽_0模块.smart → D:\\smart200\\MWSmart.exe 运行库闪退
//     · _verify/Z1_B0加8空槽_0模块.smart → 报错
//     · _verify/gen5/骅国.smart(V01 骨架 + 5 模块) → 报错
//   而当时本地自检全绿(ok=true err=0 warn=1113)⇒ 自检不能当"产物能打开"的证据(G43)。
//   根因:真机手存全是 V02 谱系、引擎只产 V01 谱系,V01 里从未出现过带模块的真机实例。
//   ⇒ 已定案 B 方案:扩展模块由主人按核对单在 MicroWIN 手工加一次。
//
// 通用守卫:文件头的「判失败」横幅不许被悄悄删掉。
// 与具体工艺规格有关的检查在工艺插件自己的 test/ 里。
// ============================================================================

const REPO = fileURLToPath(new URL('..', import.meta.url)).replace(/[\\/]$/, '')
const V01 = join(REPO, 'platform', 'smart-modules-v01.mjs')

test('smart-modules-v01: ★ 文件头必须保留「判失败」横幅(真机 2026-12-07 三次上机全败)', () => {
  const src = readFileSync(V01, 'utf8')
  assert.match(src, /2026-12-07/, '文件头必须写明判失败的日期')
  assert.match(src, /判失败|已判失败/, '文件头必须出现「判失败」结论')
  assert.match(src, /不要使用|不要在其上继续开发/, '必须明确劝阻继续使用')
  // 三条真机失败证据都要在,避免横幅被缩成一句无信息的话
  assert.match(src, /Z0_B0加3空槽/, '必须记 Z0 闪退那条证据')
  assert.match(src, /Z1_B0加8空槽/, '必须记 Z1 报错那条证据')
  assert.match(src, /gen5/, '必须记 gen5 报错那条证据')
  // 谱系错配的根因也要留着,否则后来者会以为"再调调偏移就行"
  assert.match(src, /V02/, '必须写明真机件是 V02 谱系')
  assert.match(src, /V01/, '必须写明引擎产物是 V01 谱系')
})
