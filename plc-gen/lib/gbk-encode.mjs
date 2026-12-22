// lib/gbk-encode.mjs
// ============================================================================
// 纯 Node 的 GB18030/GBK 编码器(utf8 字符串 -> GBK 字节)。
// Node 无内置 utf8->gbk 编码器(只有 TextDecoder);本模块用一张生成的 GBK 码表
// (lib/data/gbk_table.txt,23940 个 GBK 双字节字符)做查表编码,零第三方依赖。
//
// 用途:MicroWIN .awl 是 GBK/GB18030 编码,要写中文块名/注释/符号名必须有此编码器。
// 说明:仅覆盖 GBK(两字节)区。扩展 GB18030 的 4 字节区(生僻 CJK)未覆盖;常见中文在 GBK 内。
// 码表来源:Windows .NET codepage 936 枚举生成(见生成记录)。
// ============================================================================
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
let _gbkToCp = null // Map<unicode cp, gbk code(int = lead<<8|trail)>
let _cpToGbk = null // Map<gbk code, unicode cp>

function loadTable() {
  if (_gbkToCp) return
  const raw = readFileSync(join(__dirname, 'data', 'gbk_table.txt'), 'utf8')
  const bar = raw.indexOf('|')
  const body = raw.slice(bar + 1)
  const g = new Map()
  const u = new Map()
  for (const part of body.split(',')) {
    if (!part) continue
    const colon = part.indexOf(':')
    const code = parseInt(part.slice(0, colon), 10) // gbk lead<<8|trail
    const cp = parseInt(part.slice(colon + 1), 10)
    if (!Number.isFinite(code) || !Number.isFinite(cp)) continue
    g.set(cp, code)
    u.set(code, cp)
  }
  _gbkToCp = g
  _cpToGbk = u
}

/**
 * 把 utf8 字符串编码为 GBK 字节 Buffer。
 * ASCII 直接过;双字节查表;查不到的字符(如拉丁扩展/emoji/4字节生僻字)抛错或替换。
 * @param {string} text
 * @param {{onUnknown?:(ch:string)=>string}} [opts]
 * @returns {Buffer} GBK 编码字节
 */
export function encodeGBK(text, opts = {}) {
  loadTable()
  const out = []
  for (const ch of String(text)) {
    const cp = ch.codePointAt(0)
    if (cp < 0x80) { out.push(cp); continue } // ASCII
    const code = _gbkToCp.get(cp)
    if (code !== undefined) {
      out.push(code >> 8, code & 0xff)
    } else {
      // 未覆盖字符:默认替换为 '?' 或抛错
      if (opts.onUnknown) { const rep = opts.onUnknown(ch); for (const r of rep) { const rc = r.codePointAt(0); if (rc < 0x80) out.push(rc); else { const c2 = _gbkToCp.get(rc); if (c2 !== undefined) out.push(c2 >> 8, c2 & 0xff); else out.push(0x3f) } } }
      else throw new Error(`gbk-encode: 无法编码字符 U+${cp.toString(16)} '${ch}' (超出 GBK 表,含扩展区/emoji 等)`)
    }
  }
  return Buffer.from(out)
}

/** GBK 字节 -> utf8 字符串(用 Node TextDecoder,辅助验证)。 */
export function decodeGBK(buf) {
  return new TextDecoder('gb18030').decode(buf)
}

export const gbk = { encodeGBK, decodeGBK }
export default gbk
