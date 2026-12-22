// tools/dump-region.mjs — dump readable/hex context around markers in an inflated blob
import { readFileSync } from 'node:fs'
import zlib from 'node:zlib'
function loadBytes(path) {
  const b = readFileSync(path)
  if (b.length >= 3 && b[0] === 0x53 && b[1] === 0x48 && b[2] === 0x33) {
    let z = 0
    for (let i = 0; i < b.length - 1; i++) if (b[i] === 0x78 && b[i + 1] === 0x9c) { z = i; break }
    return zlib.inflateSync(b.slice(z))
  }
  return b
}
function hex(buf, s, e) { return Array.from(buf.slice(s, e + 1), (x) => x.toString(16).padStart(2, '0')).join(' ') }
function asc(buf, s, e) { return Array.from(buf.slice(s, e + 1), (x) => (x >= 32 && x < 127 ? String.fromCharCode(x) : '.')).join('') }
function dump(path, anchor, before = 96, after = 160) {
  const b = loadBytes(path)
  const a = Buffer.from(b).toString('latin1')
  let idx = -1, n = 0
  while ((idx = a.indexOf(anchor, idx + 1)) >= 0) {
    n++
    const s = Math.max(0, idx - before), e = Math.min(b.length - 1, idx + anchor.length - 1 + after)
    console.log(`\n----- ${path}  anchor="${anchor}" occ#${n} @${idx} -----`)
    console.log('HEX ' + hex(b, s, e))
    console.log('ASC ' + asc(b, s, e))
  }
}
const [file, anchor, before, after] = process.argv.slice(2)
dump(file, anchor, before ? parseInt(before, 10) : 96, after ? parseInt(after, 10) : 160)
