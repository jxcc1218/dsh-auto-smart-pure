// tools/write-demo.mjs — 最小 writer 原型验证
// 1) identity: 读 T1b → 原样写回 → 再读,确认容器往返无损
// 2) edit-symbol: 把 T1b 的"符号1 V0.0"记录改写成"M符号 M3.5",写回 → 重读解析确认
import { readFileSync, writeFileSync } from 'node:fs'
import { readSmart, writeSmart } from '../lib/smart200-container.mjs'
import { scanSymbolRecords, AREA_CODE } from '../lib/parse-smart-symbols.mjs'

const src = readFileSync('samples/T1b.smart')

// --- 1) identity round trip ---
const idOut = writeSmart(src, (buf) => buf)
writeFileSync('samples/_id.smart', idOut)
const back = readSmart(idOut)
const idOk = Buffer.compare(back.inflated, readSmart(src).inflated) === 0
console.log('identity round-trip inflated identical:', idOk, `(recompressed .smart size ${idOut.length} vs src ${src.length})`)

// --- 2) edit symbol record ---
// 目标:把唯一符号(符号1 V0.0)改名为"M符号"(GBK: M 0x4d + 符号 0xb7fb 0xbabf?) 用简单 ASCII 名 "NEW" + M3.5
// 简化:用 ASCII 名 "S1" 区 M 偏移3 bit5
function gbk(s) { return Buffer.from(s, 'utf8') } // 仅 ASCII 演示;中文用 gb18030 需另编码

const editOut = writeSmart(src, (inflated) => {
  const recs = scanSymbolRecords(inflated)
  const rec = recs[0] // 唯一用户符号
  if (!rec) throw new Error('no symbol record found')
  const buf = Buffer.from(inflated)
  const newName = Buffer.from('S1', 'ascii')
  // 用与原名字等长或变长都需重排;这里演示"等长或变短用空格/变长需移动整段后内容"
  // 先做变长安全版:直接在名字区写,若变短需把后续字节前移——为演示,固定用 5 字节 ASCII 名
  const fixed = Buffer.from('S1   ', 'ascii') // 保持 5 字节与"符号1"等长,避免移位
  fixed.copy(buf, rec.nameStart, 0, 5)
  // 改区域 M(0x20)
  const afterName = rec.nameStart + rec.nameLen
  buf[afterName + 5] = 0x20 // area
  buf[afterName + 9] = 3 * 8 + 5 // bitaddr = 29 (M3.5)
  return buf
})
writeFileSync('samples/_edit.smart', editOut)

// 重读验证
const edited = readSmart(editOut)
const recs2 = scanSymbolRecords(edited.inflated)
console.log('\nedited .smart parsed records:')
for (const r of recs2) console.log(`  name=${JSON.stringify(r.name.trim())} area=${r.area} byteOffset=${r.byteOffset} bit=${r.bit} areaCode=${r.areaCode} rec@${r.recStart}`)
