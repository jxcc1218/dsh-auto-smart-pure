// tools/net-pair.mjs — 并排打印两份 .smart 的网络元素描述符区, 便于定位地址/bit 字节
// 用法: node tools/net-pair.mjs <A> <B> <aStartAbs> <bStartAbs> <len>
import { readFileSync } from 'node:fs'
const [ , , fA, fB, aS, bS, lenS] = process.argv
const a = readFileSync(fA), b = readFileSync(fB)
const a0 = parseInt(aS, 10), b0 = parseInt(bS, 10), len = parseInt(lenS, 10)
const hex = (buf, o) => buf[o].toString(16).padStart(2, '0')
for (let i = 0; i < len; i += 16) {
  const aH = [], bH = []
  for (let k = 0; k < 16; k++) { const p = a0 + i + k; aH.push(p < a.length ? hex(a, p) : '  '); const q = b0 + i + k; bH.push(q < b.length ? hex(b, q) : '  ') }
  const markA = [], markB = []
  for (let k = 0; k < 16; k++) { const pa = a0 + i + k, pb = b0 + i + k; markA.push(pa < a.length && pb < b.length && a[pa] !== b[pb] ? '^' : ' '); markB.push(markA[k]) }
  const lineA = String(a0 + i).padStart(5) + ' A ' + aH.join(' ')
  const lineB = String(b0 + i).padStart(5) + ' B ' + bH.join(' ')
  const carr = '     ' + '   ' + markA.join('  ')
  console.log(lineA)
  console.log(lineB)
  console.log(carr)
  console.log('')
}
