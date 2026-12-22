import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { inflateSync, deflateSync } from 'node:zlib'
import { readFileSync, writeFileSync } from 'node:fs'
import { patchCpu, readCpu } from '../platform/smart-cpu-patch.mjs'

// CPU 型号改写(2026-10-21,L2 可用实现)
//
// ★ 背景:引擎建工程固定吃 template.smart(CPU **ST40**),而我们都是 SR60。
//   DLL 层 `SetPLCDefault` 改不动(`SDBCPU` 没有 SetType),但**直接改容器里的
//   CPU 字符串**实测有效且引擎完全接受(OpenPrj/Import/SaveAs 全 hr=0)。
//   这一组守住的正是"改写必须真的生效且不破坏容器"。

/** 造一个最小 .smart(仅用于测 patch 逻辑,不是真工程)
 *  必须用真实容器头:**DEM\0**(头 0x44)或 SH3\0(头 0x70),否则 zlibOffset 拒绝。 */
function makeFakeSmart(cpuName) {
  const head = Buffer.alloc(0x44, 0)
  head.write('DEM\0', 0, 'latin1')
  head.write('R01.00.00.00', 4, 'latin1')
  const body = Buffer.alloc(4096, 0)
  body.write(cpuName + '\0', 0x100, 'latin1')                 // 类型名槽
  body.write(cpuName.padEnd(16, ' ') + 'R', 0x200, 'latin1')  // 定长槽
  body.write('SOMEOTHER', 0x300, 'latin1')
  return Buffer.concat([head, deflateSync(body)])
}

const tmp = mkdtempSync(join(tmpdir(), 'cputest-'))

test('CPU 改写: 两处槽位都被替换,且读回一致', () => {
  const f = join(tmp, 'a.smart')
  writeFileSync(f, makeFakeSmart('CPU ST40'))
  assert.equal(readCpu(f), 'CPU ST40')

  const r = patchCpu(f, 'CPU SR60')
  assert.equal(r.from, 'CPU ST40')
  assert.equal(r.to, 'CPU SR60')
  assert.equal(r.hits, 2, '类型名槽 + 定长槽,共两处')
  assert.equal(readCpu(f), 'CPU SR60')

  // 容器内不应有 ST40 残留
  const inf = inflateSync(readFileSync(f).subarray(0x44))
  assert.equal(inf.toString('latin1').includes('ST40'), false, '旧型号不得残留')
  assert.equal(inf.toString('latin1').includes('CPU SR60'), true)
})

test('CPU 改写: 型号长度不等必须拒绝(原地替换会破坏 16 字节定长槽)', () => {
  const f = join(tmp, 'b.smart')
  writeFileSync(f, makeFakeSmart('CPU ST40'))
  assert.throws(() => patchCpu(f, 'CPU CR60s'), /长度必须相同/,
    'CR60s 比 ST40 长,必须拒绝而不是写出坏文件')
})

test('CPU 改写: 同长度系列可互换(SR60/ST60/ST40)', () => {
  for (const target of ['CPU SR60', 'CPU ST60', 'CPU ST40']) {
    const f = join(tmp, 'c_' + target.replace(/\s/g, '_') + '.smart')
    writeFileSync(f, makeFakeSmart('CPU ST40'))
    patchCpu(f, target)
    assert.equal(readCpu(f), target)
  }
})

test('CPU 改写: 容器里没有 CPU 字符串时拒绝改写(不静默成功)', () => {
  const bare = Buffer.alloc(1024, 0)
  bare.write('NOCPUHERE', 0x100, 'latin1')
  const head = Buffer.alloc(0x44, 0)
  head.write('DEM\0', 0, 'latin1')
  const f = join(tmp, 'd.smart')
  writeFileSync(f, Buffer.concat([head, deflateSync(bare)]))
  assert.throws(() => patchCpu(f, 'CPU SR60'), /找不到 CPU 型号|未在容器内定位/,
    '找不到就必须报错,不能假装改成功')
})

test('CPU 改写: outPath 可指定输出,原文件不动', () => {
  const src = join(tmp, 'e_src.smart')
  const dst = join(tmp, 'e_dst.smart')
  writeFileSync(src, makeFakeSmart('CPU ST40'))
  patchCpu(src, 'CPU SR60', dst)
  assert.equal(readCpu(src), 'CPU ST40', '原文件应保持 ST40')
  assert.equal(readCpu(dst), 'CPU SR60', '输出文件应为 SR60')
  assert.ok(existsSync(dst))
})

test('CPU 改写: 不带 CPU 前缀也接受(SR60 自动补 CPU )', () => {
  const f = join(tmp, 'f.smart')
  writeFileSync(f, makeFakeSmart('CPU ST40'))
  const r = patchCpu(f, 'SR60')
  assert.equal(r.to, 'CPU SR60')
  assert.equal(readCpu(f), 'CPU SR60')
})

test.after(() => { rmSync(tmp, { recursive: true, force: true }) })
