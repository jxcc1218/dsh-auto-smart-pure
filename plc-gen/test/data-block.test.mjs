import test from 'node:test'
import assert from 'node:assert/strict'
import { renderDataBlock } from '../tools/data-block.mjs'

// 数据块 ASCII 渲染:对齐主人导出的 数据块测试.txt 结构(官方帮助 + 样例)。
// MicroWIN 数据块可与 ASCII 导入/导出;每页 = DATA_BLOCK_TAB <名> / BEGIN / 注释 / 数据 / END_DATA_BLOCK_TAB。

test('data-block: renders single page with values and page comment', () => {
  const txt = renderDataBlock({ pages: [{ name: '页面_1', comment: '测试数据块', values: [['VB0', 12], ['VW10', 20], ['VD40', 555]] }] })
  assert.ok(txt.includes('DATA_BLOCK_TAB 页面_1'), 'page header')
  assert.ok(txt.includes('BEGIN'), 'BEGIN')
  assert.ok(txt.includes('//测试数据块'), 'page comment inside body')
  assert.ok(/VB0\s+12/.test(txt), 'byte value')
  assert.ok(/VW10\s+20/.test(txt), 'word value')
  assert.ok(/VD40\s+555/.test(txt), 'dword value')
  assert.ok(txt.includes('END_DATA_BLOCK_TAB'), 'page end')
  // 值不加 '+' 前缀(数据块初值是直接常数)
  assert.ok(!txt.includes('+12') && !txt.includes('+20') && !txt.includes('+555'), 'no + prefix on values')
  // 顺序: BEGIN 在页头后、数据在注释后、END 在最后
  assert.ok(txt.indexOf('DATA_BLOCK_TAB') < txt.indexOf('BEGIN'), 'header before BEGIN')
  assert.ok(txt.search(/VB0\s+12/) < txt.indexOf('END_DATA_BLOCK_TAB'), 'data before END')
})

test('data-block: renders multiple pages back to back', () => {
  const txt = renderDataBlock({
    pages: [
      { name: '页面_1', values: [['VB0', 1]] },
      { name: '页面_2', comment: '页面2', values: [['VB1020', 10]] },
    ],
  })
  const n1 = txt.indexOf('DATA_BLOCK_TAB 页面_1')
  const e1 = txt.indexOf('END_DATA_BLOCK_TAB')
  const n2 = txt.indexOf('DATA_BLOCK_TAB 页面_2')
  assert.ok(n1 < e1 && e1 < n2, 'page1 closes before page2 opens')
})

test('data-block: 值注释跟在值后方,与值间隔 2 空格(主人定案)', () => {
  // 主人 2026-09-12 定案:地址与值间 2 空格,值与注释间 2 空格。
  //   形如:  VW0  100  //转速
  // 为什么不做列对齐:主人实测**间距由 MicroWIN 导入时自己重排**(固定 ~26 空格),
  //   文件里写几个空格都会被覆盖(改成 2 空格 → 导出导入又变很多格;粘贴也一样)
  //   ⇒ 文件侧对齐无意义,取 2 空格让文本编辑器里最好读。
  const txt = renderDataBlock({
    pages: [{ name: 'P', values: [['VW0', 100, '转速'], ['VB1000', "'9'", '编号']] }],
  })
  const rows = txt.split('\r\n')
  const l1 = rows.find((l) => l.startsWith('VW0'))
  const l2 = rows.find((l) => l.startsWith('VB1000'))
  assert.ok(l1, '应有 VW0 行')
  assert.ok(l2, '应有 VB1000 行')
  assert.ok(l1.includes('VW0  100  //转速'), '地址+2空格+值+2空格+注释: ' + JSON.stringify(l1))
  assert.ok(l2.includes("VB1000  '9'  //编号"), '同上: ' + JSON.stringify(l2))
  assert.ok(!txt.includes('\t'), '不应含 Tab')
})
