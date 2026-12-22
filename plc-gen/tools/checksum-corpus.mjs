// tools/checksum-corpus.mjs — 抽取多份 .smart 里 MAIN 块头后的 4 字节校验, 组成 (文件名, checksum) 表
// 便于判断是否为 CRC16/摘要。打印每个文件里 MAIN 名后紧跟的身份/校验字节。
import { readFileSync } from 'node:fs'
import zlib from 'node:zlib'
function load(path) {
  const b = readFileSync(path)
  if (b[0] === 0x53 && b[1] === 0x48 && b[2] === 0x33) {
    let z = 0
    for (let i = 0; i < b.length - 1; i++) if (b[i] === 0x78 && b[i + 1] === 0x9c) { z = i; break }
    return zlib.inflateSync(b.slice(z))
  }
  return b
}
const hex = (buf, s, e) => Array.from(buf.slice(s, e + 1), (x) => x.toString(16).padStart(2, '0')).join('')
const files = process.argv.slice(2)
for (const f of files) {
  try {
    const b = load(f)
    const lat = Buffer.from(b).toString('latin1')
    // MAIN name occurrence in block directory (~ first) ; find '0d 00 04 00 4d 41 49 4e' then skip 24+ name pad to checksum
    // Pattern: ... 0d 00 04 00 MAIN (many 00) ... then UUID-ish then 4-byte
    // We'll anchor on the run right after MAIN name: scan for '4d 41 49 4e' that is preceded by 04 00 (len 4)
    let idx = -1
    while ((idx = lat.indexOf('MAIN', idx + 1)) >= 0) {
      // check preceding bytes are len-prefix 04 00 and a marker 0d 00
      if (b[idx - 2] === 0x04 && b[idx - 3] === 0x00) break
    }
    // after 'MAIN', the block name pad, then identity. We found from p1 that checksum 4 bytes sit at a stable spot:
    // p1a: ... MAIN ... 55 5f 02 00 <26 f5 ed a4>. p1b <f5 6b 64 b5>. base: 55 5f 02 00 17 24 d6 f8
    const s55 = lat.indexOf('U_', 0) // 55 5f
    // more robust: find '55 5f 02 00' then next 4 bytes
    const m = Buffer.from([0x55, 0x5f, 0x02, 0x00])
    let csumIdx = -1
    const str = m.toString('latin1')
    let i = -1
    while ((i = lat.indexOf(str, i + 1)) >= 0) {
      // checksum 4 bytes come right after 55 5f 02 00? from base: '55 5f 02 00 17 24 d6 f8'
      csumIdx = i + 4
      break
    }
    const csum = csumIdx >= 0 && csumIdx + 3 < b.length ? hex(b, csumIdx, csumIdx + 3) : '??'
    const nm = pathBase(f)
    console.log(`${nm.padEnd(18)} len=${String(b.length).padStart(6)} checksum4=${csum}  @${csumIdx}`)
  } catch (e) { console.log(f, 'ERR', e.message) }
}
function pathBase(p) { return p.split(/[\\/]/).pop() }
