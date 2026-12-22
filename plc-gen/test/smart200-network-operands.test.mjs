import test from 'node:test'
import assert from 'node:assert/strict'
import { scanNetworkOperands, unpack } from '../lib/smart200-network-operands.mjs'

// 各样例在其"主块体网络"里应含的操作数(typeName, area, byteOffset)。用 region 下限把扫描
// 限定到网络体,避开文件头部库/usage 区的同名副本造成的歧义。
// base 网络体 ~2350 起;MOV_* 样例第二网络体 ~3400-3600 起。
const cases = [
  ['base',       2350, [['bit', 'I', 0, 0], ['bit', 'M', 0, 0], ['bit', 'Q', 0, 0]]],                       // I0.0 M0.0 Q0.0
  ['var_addr',   2350, [['bit', 'V', 100, 7], ['bit', 'M', 0, 0], ['bit', 'Q', 0, 0]]],                    // V100.7 M0.0 Q0.0
  ['var_byte',   3400, [['byte', 'V', 100], ['byte', 'V', 200]]],                                          // VB100 VB200
  ['var_word',   3400, [['word', 'V', 100], ['word', 'V', 200]]],                                          // VW100 VW200
  ['var_dword',  3400, [['dword', 'V', 100], ['dword', 'V', 200]]],                                        // VD100 VD200
]

for (const [file, regionStart, expected] of cases) {
  test(`net-operands ${file}: decodes ${expected.map((e) => e[0] + ' ' + e[1] + (e[0] === 'bit' ? e[2] + '.' + e[3] : e[2])).join(', ')}`, () => {
    const stream = unpack(`samples/${file}.smart`)
    const recs = scanNetworkOperands(stream).filter((r) => r.recStart >= regionStart)
    for (const [typeName, area, a, b] of expected) {
      let hit
      if (typeName === 'bit') {
        hit = recs.find((r) => r.typeName === 'bit' && r.area === area && r.byteOffset === a && r.bit === b)
      } else {
        hit = recs.find((r) => r.typeName === typeName && r.area === area && r.byteOffset === a)
      }
      const label = typeName === 'bit' ? `${area}${a}.${b}` : `${area}${typeName === 'byte' ? 'B' : typeName === 'word' ? 'W' : 'D'}${a}`
      assert.ok(hit, `expected ${typeName} ${label} not decoded; got: ${recs.slice(0, 20).map((r) => r.addr).join(', ') || '(none)'}`)
    }
  })
}
