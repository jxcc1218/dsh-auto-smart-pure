// tools/inspect-smart.mjs — 打印 .smart 的容器头信息 + 解包, 并把它解码成可读摘要
// 用法: node tools/inspect-smart.mjs <file.smart>
import { readFileSync } from 'node:fs'
import zlib from 'node:zlib'

function load(path) {
  const b = readFileSync(path)
  const magic = Buffer.from(b.slice(0, 4)).toString('latin1')
  const ver = Buffer.from(b.slice(4, 0x5f)).toString('latin1').replace(/\0/g, '')
  const lenRaw = b.length >= 0x70 ? b.readUInt32LE(0x6c) : 0
  let z = -1
  for (let i = 0; i < Math.min(b.length, 0x200) - 1; i++) if (b[i] === 0x78 && b[i + 1] === 0x9c) { z = i; break }
  const zlibAt = z
  const inflated = zlibAt >= 0 ? zlib.inflateSync(b.slice(zlibAt)) : null
  console.log(`file      : ${path}`)
  console.log(`size      : ${b.length}`)
  console.log(`magic     : "${magic}"`)
  console.log(`version   : "${ver}"`)
  console.log(`len@0x6c  : 0x${lenRaw.toString(16)} (inflated=${inflated ? inflated.length : 'n/a'})`)
  console.log(`zlib@     : 0x${zlibAt >= 0 ? zlibAt.toString(16) : 'n/a'}`)
  if (inflated) {
    // internal project name near offset 40-52
    const lat = Buffer.from(inflated).toString('latin1')
    const m = lat.slice(36, 90).match(/[\x20-\x7e]{1,20}/)
    console.log(`inflated  : ${inflated.length} B`)
    const nm = inflated[40] === 0x03 && inflated[41] === 0x00 ? Buffer.from(inflated.slice(42, 46)).toString('latin1') : '(?)'
    console.log(`projname@~40: "${nm}"`)
  }
  return { b, inflated }
}
const path = process.argv[2]
load(path)
