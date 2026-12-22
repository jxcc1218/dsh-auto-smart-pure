// tools/unpack-smart.mjs
// 把 STEP 7-MicroWIN SMART 的 .smart 容器解包为内部字节流，并做字符串图。
// 用法:
//   node tools/unpack-smart.mjs <file.smart> [--out <dir>]
// 产出（默认写到源文件同目录或 --out 指定目录）:
//   <name>.inflated.bin   解包后的原始字节流
//   <name>.strings.map.txt  ASCII 字符串图 (offset \t text)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, basename, join } from 'node:path'
import zlib from 'node:zlib'

export function unpackSmart(bytes) {
  if (bytes.length < 8) throw new Error('file too small')
  if (bytes[0] !== 0x53 || bytes[1] !== 0x48 || bytes[2] !== 0x33) throw new Error('magic "SH3" not found')
  let z = 0
  for (let i = 0; i < bytes.length - 1; i++) {
    if (bytes[i] === 0x78 && bytes[i + 1] === 0x9c) { z = i; break }
  }
  if (!z) throw new Error('no zlib stream (78 9C) found')
  const versionEnd = bytes.indexOf(0, 4)
  const version = bytes.slice(4, versionEnd >= 0 ? versionEnd : 16).toString('latin1')
  const inflated = zlib.inflateSync(bytes.slice(z))
  return { version, zlibOffset: z, inflated }
}

export function stringMap(buf) {
  const runs = []
  const n = buf.length
  for (let i = 0; i < n; i++) {
    let c = buf[i]
    if (c >= 32 && c < 127) {
      let s = ''
      while (i < n && c >= 32 && c < 127) { s += String.fromCharCode(c); i++; c = i < n ? buf[i] : -1 }
      if (s.length >= 4) runs.push({ off: i - s.length, s })
    }
  }
  return runs
}

function main() {
  const file = process.argv[2]
  let outDir = process.argv[process.argv.indexOf('--out') + 1]
  if (!file) { console.error('usage: node tools/unpack-smart.mjs <file.smart> [--out <dir>]'); process.exit(1) }
  const raw = readFileSync(file)
  const { version, zlibOffset, inflated } = unpackSmart(raw)
  outDir = outDir || dirname(file)
  mkdirSync(outDir, { recursive: true })
  const base = basename(file, '.smart')
  const binOut = join(outDir, base + '.inflated.bin')
  const mapOut = join(outDir, base + '.strings.map.txt')
  writeFileSync(binOut, inflated)
  const runs = stringMap(inflated)
  writeFileSync(mapOut, runs.map((r) => r.off + '\t' + r.s).join('\n'))
  console.log(`version=${version} zlibOffset=${zlibOffset} source=${raw.length}B`)
  console.log(`inflated=${inflated.length}B (ratio ${(inflated.length / raw.length).toFixed(1)}x)`)
  console.log(`wrote ${binOut}`)
  console.log(`wrote ${mapOut} (${runs.length} ascii runs >=4)`)
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split(/[\\/]/).pop())) main()
export default unpackSmart
