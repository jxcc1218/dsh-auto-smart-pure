// platform/smartcheck.mjs 的解析逻辑测试。
//
// 为什么有这个模块:引擎 export 走 PRJ_Open,在 **SH3** 容器上永久挂起,而我们自己的
// 产物默认就是 SH3 ⇒ 引擎反导那条路验不了自己的产物(2026-12-07 实测:中央供料产物
// 45 s 超时、awl=null)。改走 smartcheck.py(纯 Python 只读解析)。
// 本文件钉的是**解析口径**,不依赖引擎;需要 python 的那条用例在找不到 python 时跳过。

import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  parseSmartcheckInfo, extractDeclaredPous, extractDeclaredDbs, containerMagic,
} from '../platform/smartcheck.mjs'

// 实测输出样本(2026-12-07,_verify/s152/中央供料.smart,SH3/CPU SR60)
const SAMPLE = [
  "file        : C:\\x\\中央供料.smart",
  "size        : 34970 bytes on disk",
  "magic       : SH3  (header 'R02.04.00.00')",
  "zlib @      : 0x0070   inflated 507966 bytes   declared 507966",
  "app version : 4.0.0.46",
  "project     : out",
  "cpu         : CPU SR60        V",
  "guid        : <none>",
  "schema      : V01.00.00_00.00.00.00, V02.08.02_00.00.00.00",
  "POU table   : 12 declared, 12 parsed",
  "  SBR  INPUT_TABLE    @0x07332c",
  "  SBR  AUTO_RUN       @0x07336b",
  "  SBR  初始化          @0x0734ee",
  "  MAIN MAIN           @0x07351e",
  "data objs   : 2 declared, 2 parsed  (section @0x073780, family marker 0x08)",
  "  page 参数设定           @0x0737a6  evidence=-",
  "ascii strs  : 1373 runs (len >= 4)",
].join('\r\n')

test('parseSmartcheckInfo: 取到 POU/DB 声明数、块名表、CPU、魔数', () => {
  const i = parseSmartcheckInfo(SAMPLE)
  assert.equal(i.pouDeclared, 12)
  assert.equal(i.pouParsed, 12)
  assert.equal(i.dbDeclared, 2)
  assert.equal(i.dbParsed, 2)
  assert.equal(i.magic, 'SH3')
  assert.equal(i.cpu, 'CPU SR60        V')
  assert.equal(i.pous.length, 4)
  // MAIN 行是「SBR/MAIN 类别 + 块名」两列都写 MAIN 的形态,不能被读成名字为空
  assert.ok(i.pous.some((p) => p.kind === 'MAIN' && p.name === 'MAIN'))
  assert.ok(i.pous.some((p) => p.name === '初始化'))
})

test('parseSmartcheckInfo: 文本不含 POU 表时不得臆造(全 null + 空数组)', () => {
  const i = parseSmartcheckInfo('magic : DEM  (header x)\r\n')
  assert.equal(i.pouDeclared, null)
  assert.equal(i.pouParsed, null)
  assert.equal(i.dbDeclared, null)
  assert.deepEqual(i.pous, [])
})

test('extractDeclaredPous: 声明头取名字,并去掉 :OB1 / :SBR2 后缀', () => {
  const awl = [
    'ORGANIZATION_BLOCK MAIN:OB1',
    'TITLE=主程序',
    'SUBROUTINE_BLOCK CUR_0:SBR2',
    'SUBROUTINE_BLOCK 初始化:SBR10',
    'INTERRUPT_BLOCK INT_0:INT0',
  ].join('\r\n')
  assert.deepEqual(extractDeclaredPous(awl), ['MAIN', 'CUR_0', '初始化', 'INT_0'])
})

test('extractDeclaredDbs: DATA_BLOCK_TAB 与 DATA_BLOCK 两种写法都取', () => {
  assert.deepEqual(extractDeclaredDbs('DATA_BLOCK_TAB 参数设定\r\nDATA_BLOCK DB1\r\n'), ['参数设定', 'DB1'])
  assert.deepEqual(extractDeclaredDbs('// 没有数据块\r\n'), [])
})

test('containerMagic: 区分 SH3 / DEM / 其它,并容忍尾部填充', () => {
  const mk = (s) => Buffer.concat([Buffer.from(s, 'latin1'), Buffer.alloc(8)])
  assert.equal(containerMagic(mk('SH3\0')), 'SH3')
  assert.equal(containerMagic(mk('DEM\0')), 'DEM')
  assert.equal(containerMagic(mk('ZZZ\0')), 'ZZZ')
  assert.equal(containerMagic(Buffer.alloc(2)), null)
  assert.equal(containerMagic(null), null)
})
