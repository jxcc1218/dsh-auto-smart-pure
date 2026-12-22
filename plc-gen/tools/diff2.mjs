// tools/diff2.mjs — 干净的两解包流差异比较器
// 不做全局平移;改为: 找到公共后缀起点后, 打印差异集中在头部的哪些区间 (逐字节, 容忍小位移)。
// 设计: 网络差异是"头部插入/改写 + 尾部公共后缀", 公共前缀短(工程名不同)。
// 用法: node tools/diff2.mjs <A.inflated> <B.inflated> [--start N] [--len N]
import { readFileSync } from 'node:fs'
const a = readFileSync(process.argv[2])
const b = readFileSync(process.argv[3])
const hex = (buf, s, e) => Array.from(buf.slice(s, Math.min(e, buf.length) + 1), (x) => x.toString(16).padStart(2, '0')).join(' ')
// longest common suffix
let suf = 0
while (suf < Math.min(a.length, b.length) && a[a.length - 1 - suf] === b[b.length - 1 - suf]) suf++
console.log(`A len=${a.length}  B len=${b.length}  delta=${b.length - a.length}`)
console.log(`common suffix=${suf}  => A identical from ${a.length - suf}, B identical from ${b.length - suf}`)
console.log(`=> analysis window: A [0..${a.length - suf}), B [0..${b.length - suf})`)
// within window find runs where they equal (to skip project-name-only noise) by scanning a window
const wA = a.length - suf, wB = b.length - suf
const n = Math.max(wA, wB)
// print regions where they differ, chunked, but first let's show where the project name differs (head)
console.log('\n=== first 120 bytes A ==='); console.log(hex(a, 0, 119))
console.log('=== first 120 bytes B ==='); console.log(hex(b, 0, 119))
