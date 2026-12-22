// tools/find-bitchange.mjs — 找两份仅差"某位 bit0->bit1"的文件里, 所有 A=0x00 B=0x01 或 A=0x01 B=0x00 的单字节差异
// 用法: node tools/find-bitchange.mjs <A> <B> <aStartAbs> <bStartAbs> <scanLen>
import { readFileSync } from 'node:fs'
const [ , , fA, fB, aS, bS, lenS] = process.argv
const a = readFileSync(fA), b = readFileSync(fB)
const a0 = parseInt(aS, 10), b0 = parseInt(bS, 10), len = parseInt(lenS, 10)
const hex2 = (x) => x.toString(16).padStart(2, '0')
// scan, print every byte position where A and B differ AND the pair is a low-bit toggle (xor==1) with same high bits
console.log('=== 单字节差异 (xor==1 或任意) where high nibble equal (疑似 bit 翻转) ===')
for (let i = 0; i < len; i++) {
  const pa = a0 + i, pb = b0 + i
  if (pa >= a.length || pb >= b.length) break
  const va = a[pa], vb = b[pb]
  if (va !== vb) {
    const lowbit = (va ^ vb) === 1 || ((va ^ vb) & 0xfe) === 0 // differs only in low bit
    const tag = lowbit ? ' <<LOW-BIT-TOGGLE' : ''
    console.log(`abs A@${pa} = 0x${hex2(va)}   B@${pb} = 0x${hex2(vb)}${tag}`)
  }
}
