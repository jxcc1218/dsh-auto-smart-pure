// lib/smart200-container.mjs
// .smart 容器读写。
//
// 结构(实测,见 docs/smart200-format-plan.md):
//   0x00 SH3 | 0x04 版本(R02.04.00.00) | ... | 0x6C uint32 LE = 解压(未压缩)总长度 |
//   0x70(112)起 zlib 流(78 9C ...)到文件尾。
// 多文件验证:0x6C 的 uint32 LE 恰好等于解包长度(T1b 0xbf84=49028=其 inflated 长)。
import { inflateSync, deflateSync } from 'node:zlib'

export const ZLIB_MARK = [0x78, 0x9c]
export const HEAD_LEN = 0x70 // 头部固定 112 字节(zlib 从 0x70 起)

/** 读 .smart:返回 { head, inflated }。head 为 0x00..0x6F 的 112 字节。 */
export function readSmart(bytes) {
  if (bytes[0] !== 0x53 || bytes[1] !== 0x48 || bytes[2] !== 0x33) throw new Error('not SH3 smart file')
  let z = -1
  // zlib 头 78 后第二字节可以是 9c(默认)/da(最快...实际 9=da 最大压缩)/5e/01 等
  for (let i = 0; i < bytes.length - 1; i++) {
    if (bytes[i] === 0x78) {
      const cmf = bytes[i + 1]
      if (cmf === 0x9c || cmf === 0xda || cmf === 0x01 || cmf === 0x5e) { z = i; break }
    }
  }
  if (z < 0) throw new Error('no zlib stream found')
  const head = bytes.slice(0, z)
  const inflated = inflateSync(bytes.slice(z))
  // 若头部声明长度字段存在且合理,校验
  if (z >= 0x70) {
    const declared = Buffer.from(bytes).readUInt32LE(0x6c)
    if (declared !== inflated.length) {
      throw new Error(`head 0x6C declares ${declared} but actual inflated is ${inflated.length}`)
    }
  }
  return { head: Buffer.from(head), inflated: Buffer.from(inflated) }
}

/**
 * 写 .smart:复用原头部(0x00..0x6F),改好 0x6C=新解压长度,zlib 重新压缩。
 * @param {Buffer} originalSmartBytes
 * @param {(inflated: Buffer) => Buffer} mutate  返回新解包流(Buffer)
 * @returns {Buffer} 新的 .smart
 */
export function writeSmart(originalSmartBytes, mutate) {
  const { head, inflated } = readSmart(originalSmartBytes)
  const newInflated = Buffer.from(mutate(inflated))
  const out = Buffer.alloc(HEAD_LEN)
  head.copy(out, 0, 0, HEAD_LEN)
  out.writeUInt32LE(newInflated.length, 0x6c)
  // level 6(默认)产生 zlib 头 78 9C,与 MicroWIN 源文件一致;level 9 会变 78 DA
  const compressed = deflateSync(newInflated)
  return Buffer.concat([out, compressed])
}

export default { readSmart, writeSmart, HEAD_LEN }
