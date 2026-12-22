import { inflateSync } from 'node:zlib'
import fs from 'node:fs'
function body(p){const b=fs.readFileSync(p);const t=b.subarray(0,4).toString('latin1')
  return inflateSync(b.subarray(t==='DEM\0'?0x44:0x70))}
// 这两份老工程的 schema 版本？
for (const [n,p] of [['骅国真机','C:/Users/shinidg/Desktop/自动化项目/骅国.smart'],
                     ['天水华天真机','C:/Users/shinidg/Desktop/天水华天科技/天水华天科技.smart'],
                     ['基础工艺真机','samples/中央供料/中央供料系统基础工艺/中央供料系统基础工艺程序.smart'],
                     ['示例','samples/_sbprobe/示例系统块.smart'],
                     ['template','D:/smart200/template.smart']]) {
  const B = body(p); const s = B.toString('latin1')
  const schemas = [...s.matchAll(/V\d\d\.\d\d\.\d\d_\d\d\.\d\d\.\d\d\.\d\d/g)].map(m=>m[0])
  const uniq = [...new Set(schemas)]
  console.log(n.padEnd(14), 'schema:', uniq.join(' ') || '(无)')
}
