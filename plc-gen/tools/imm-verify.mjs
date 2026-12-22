// tools/imm-verify.mjs — 验证 var_imm 立即数操作数记录的确切字节(对照 var_word 地址源)
// 关键: 两文件都是 MOV_W,目的同为 VW200;源 var_word=地址VW100, var_imm=立即数。
// 找出两文件源操作数记录的差异区, 打印确切字段。
import { readFileSync } from 'node:fs'
const w = readFileSync('samples/var_word.inflated.bin')
const im = readFileSync('samples/var_imm.inflated.bin')
const hex = (b, s, e) => Array.from(b.slice(s, e + 1), (x) => x.toString(16).padStart(2, '0')).join(' ')
// find the source operand record (the one containing 64 00=VW100 in word, or f4 01=500 in imm)
// Each operand record in the block ends with 'ff ff' after its payload. Locate the block.
// var_word source VW100 record begins with '02 00 04 10 00 00 00 64 00'
const wSrc = Buffer.from(w).indexOf(Buffer.from([0x02, 0x00, 0x04, 0x10, 0x00, 0x00, 0x00, 0x64, 0x00]))
// var_imm: locate the 'f4 01' source in the MAIN block body (near MOV_W text ~3617, i.e. > 3650)
const movIdx = Buffer.from(im).indexOf(Buffer.from('MOV_W', 'ascii'))
const imm500 = Buffer.from(im).indexOf(Buffer.from([0xf4, 0x01]), movIdx)
console.log('var_word source(VW100) @', wSrc, hex(w, wSrc - 6, wSrc + 12))
console.log('var_imm  immediate(500) @', imm500, hex(im, imm500 - 14, imm500 + 8))
console.log('')
// print both source records in context of their operand block (from ~10 before to 10 after)
console.log('var_word block:', hex(w, wSrc - 14, wSrc + 16))
console.log('var_imm  block:', hex(im, imm500 - 18, imm500 + 10))
