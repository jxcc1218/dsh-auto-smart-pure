// lib/xlsx-write.mjs
// ============================================================================
// 纯 Node 的最小 .xlsx(Office Open XML / ISO 29500)写入器,零第三方依赖。
//
// 用途:为主人交付"符号表表格文件"——从符号 JSON 生成真 Excel .xlsx,
//      主人用 Excel/表格软件打开后,复制单元格内容粘贴进 MicroWIN SMART 符号表。
//
// 说明:
//  - .xlsx 本质是一个 ZIP(可含多 sheet + 共享样式等)。
//  - 本实现只做"最小但合法"的子集:一个或多个 worksheet、字符串用 inline string、
//    最小 styles、最小 docProps;字符串用 UTF-8 XML(Excel 直接支持中文)。
//  - ZIP 采用 method 0(STORE,不压缩)+ zlib.crc32 计算 CRC;STORE 的 ZIP 符合规范,Excel 可开。
//  - 不含第三方依赖;仅在普通 node 进程里运行(tools 入口),不用于 DSH 插件 host half。
//
// 数据模型:
//   sheet = { name: <sheet名, 如第一个符号表名>, rows: [ [c1,c2,c3], ... ] }
//   每个单元格 c 可为 string|number|boolean|null/undefined(空)。
//   buildXlsx(sheets, { fileName }) -> Buffer(bytes of .xlsx)
// ============================================================================
import { crc32 } from 'node:zlib'

// ---- XML 转义 ----
function esc(v) {
  return String(v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

// 单元格类型判定
function cellType(v) {
  if (typeof v === 'number') return 'n'
  if (typeof v === 'boolean') return 'b'
  return 's' // string / 其它一律当字符串
}

// 命名样式表(2026-09-10 扩展:支持填充色/边框/居中/加粗)
// 索引与 stylesXml() 里的 cellXfs 顺序**必须一致**。
export const STYLE_INDEX = {
  default: 0,
  center: 1,
  hdr: 2,      // 表头:加粗 + 居中 + 灰底 + 细边框
  module: 3,   // 模块名格:淡黄底 + 细边框 + 居中
  cell: 4,     // 数据格:细边框
  cellC: 5,    // 数据格:细边框 + 居中
  title: 6,    // 大标题:加粗 + 居中
  groupTop: 7, // 分组首行(外框顶部)
  groupMid: 8, // 分组中间行
  groupBot: 9, // 分组末行(外框底部)
}

// 生成 worksheet XML(所有文本用 inlineStr,避免 sharedStrings 的额外复杂度)
// 行格式:
//   普通数组 [c1,c2,c3]
//   { cells:[...], merge:[fromCol,toCol], vmerge?:[[col,rowFrom,rowTo],...], center?:bool,
//     style?: 'hdr'|'module'|'cell'|'cellC'|'title' }   —— style 作用于该行所有非空单元格
//   { cols:[{min,max,width,style?}] } 作为**首个元素**传入时设置列宽(见 sheetXml 的 spec 形式)
function sheetXml(rows, cols) {
  const b = []
  b.push('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>')
  b.push('<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">')
  if (Array.isArray(cols) && cols.length) {
    b.push('<cols>')
    for (const c of cols) {
      b.push(`<col min="${c.min}" max="${c.max}" width="${c.width}"${c.style !== undefined ? ` style="${c.style}"` : ''} customWidth="1"/>`)
    }
    b.push('</cols>')
  }
  b.push('<sheetData>')
  const merges = []
  rows.forEach((row, ri) => {
    const isObj = row && typeof row === 'object' && !Array.isArray(row) && Array.isArray(row.cells)
    const cells = isObj ? row.cells : (Array.isArray(row) ? row : [])
    if (cells.length === 0) return
    // 样式:命名样式优先;否则兼容旧的 center:true;moduleCols 指定哪些列(1-based)改用 module 样式
    let styleIdx = null
    if (isObj && row.style && STYLE_INDEX[row.style] !== undefined) styleIdx = STYLE_INDEX[row.style]
    else if (isObj && row.center) styleIdx = STYLE_INDEX.center
    const modCols = new Set(Array.isArray(row && row.moduleCols) ? row.moduleCols : [])
    b.push(`<row r="${ri + 1}">`)
    cells.forEach((v, ci) => {
      const idx = modCols.has(ci + 1) ? STYLE_INDEX.module : styleIdx
      const styleAttr = idx === null ? '' : ` s="${idx}"`
      if (v === null || v === undefined || v === '') {
        // 空值但有样式要求时也要写出(否则边框/填充不显示)
        if (styleAttr) b.push(`<c r="${colName(ci)}${ri + 1}"${styleAttr}/>`)
        return
      }
      const ref = colName(ci) + (ri + 1)
      const t = cellType(v)
      if (t === 's') {
        b.push(`<c r="${ref}"${styleAttr} t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`)
      } else if (t === 'b') {
        b.push(`<c r="${ref}"${styleAttr} t="b"><v>${v ? '1' : '0'}</v></c>`)
      } else {
        b.push(`<c r="${ref}"${styleAttr}><v>${v}</v></c>`)
      }
    })
    b.push('</row>')
    // 同行合并
    if (isObj && row.merge) {
      const [from, to] = row.merge
      if (from && to && from <= to) {
        merges.push(`${colName(from - 1)}${ri + 1}:${colName(to - 1)}${ri + 1}`)
      }
    }
    // 跨行合并(纵向): vmerge 为 [[col, rowFrom, rowTo], ...], 行号 1-based
    if (isObj && Array.isArray(row.vmerge)) {
      for (const [col, rf, rt] of row.vmerge) {
        if (col && rf && rt && rf <= rt) merges.push(`${colName(col - 1)}${rf}:${colName(col - 1)}${rt}`)
      }
    }
  })
  b.push('</sheetData>')
  if (merges.length) {
    b.push(`<mergeCells count="${merges.length}">`)
    for (const m of merges) b.push(`<mergeCell ref="${m}"/>`)
    b.push('</mergeCells>')
  }
  b.push('</worksheet>')
  return b.join('')
}

// 0 -> A, 26 -> AA ...
function colName(i) {
  let n = i + 1
  let s = ''
  while (n > 0) {
    const rem = (n - 1) % 26
    s = String.fromCharCode(65 + rem) + s
    n = Math.floor((n - 1) / 26)
  }
  return s
}

function contentTypeXml(sheetCount) {
  const parts = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">',
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
    '<Default Extension="xml" ContentType="application/xml"/>',
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>',
  ]
  for (let i = 0; i < sheetCount; i++) {
    parts.push(`<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`)
  }
  parts.push('<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>')
  parts.push('<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>')
  parts.push('<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>')
  parts.push('</Types>')
  return parts.join('')
}

function rootRelsXml() {
  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>',
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>',
    '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>',
    '</Relationships>',
  ].join('')
}

function workbookXml(sheetNames) {
  const rels = sheetNames
    .map((nm, i) => `<sheet name="${esc(nm)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
    .join('')
  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ',
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">',
    '<sheets>',
    rels,
    '</sheets>',
    '</workbook>',
  ].join('')
}

function workbookRelsXml(sheetCount) {
  const rels = []
  for (let i = 0; i < sheetCount; i++) {
    rels.push(`<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`)
  }
  rels.push(`<Relationship Id="rId${sheetCount + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`)
  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
    ...rels,
    '</Relationships>',
  ].join('')
}

// 最小但合法的 styles(带默认字体,避免 Excel 报字体缺失)
function stylesXml() {
  // 索引顺序必须与 STYLE_INDEX 一致:
  //  0 default | 1 center | 2 hdr | 3 module | 4 cell | 5 cellC | 6 title | 7 groupTop | 8 groupMid | 9 groupBot
  const thin = '<left style="thin"><color rgb="FFB2B2B2"/></left><right style="thin"><color rgb="FFB2B2B2"/></right><top style="thin"><color rgb="FFB2B2B2"/></top><bottom style="thin"><color rgb="FFB2B2B2"/></bottom>'
  const boxTop = '<left style="thin"><color rgb="FF808080"/></left><right style="thin"><color rgb="FF808080"/></right><top style="medium"><color rgb="FF808080"/></top><bottom/>'
  const boxMid = '<left style="thin"><color rgb="FF808080"/></left><right style="thin"><color rgb="FF808080"/></right><top/><bottom/>'
  const boxBot = '<left style="thin"><color rgb="FF808080"/></left><right style="thin"><color rgb="FF808080"/></right><top/><bottom style="medium"><color rgb="FF808080"/></bottom>'
  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">',
    '<fonts count="3">',
    '<font><sz val="11"/><name val="Calibri"/></font>',
    '<font><b/><sz val="11"/><name val="Calibri"/></font>',
    '<font><b/><sz val="12"/><name val="Calibri"/></font>',
    '</fonts>',
    // fills: 0 none, 1 gray125(保留), 2 淡黄, 3 浅灰, 4 橙黄, 5 浅绿
    '<fills count="6">',
    '<fill><patternFill patternType="none"/></fill>',
    '<fill><patternFill patternType="gray125"/></fill>',
    '<fill><patternFill patternType="solid"><fgColor rgb="FFFFF2CC"/><bgColor indexed="64"/></patternFill></fill>',
    '<fill><patternFill patternType="solid"><fgColor rgb="FFF2F2F2"/><bgColor indexed="64"/></patternFill></fill>',
    '<fill><patternFill patternType="solid"><fgColor rgb="FFFFD9B3"/><bgColor indexed="64"/></patternFill></fill>',
    '<fill><patternFill patternType="solid"><fgColor rgb="FFE2EFDA"/><bgColor indexed="64"/></patternFill></fill>',
    '</fills>',
    // borders: 0 无, 1 细边框, 2/3/4 分组外框(顶/中/底)
    '<borders count="5">',
    '<border><left/><right/><top/><bottom/><diagonal/></border>',
    `<border>${thin}<diagonal/></border>`,
    `<border>${boxTop}<diagonal/></border>`,
    `<border>${boxMid}<diagonal/></border>`,
    `<border>${boxBot}<diagonal/></border>`,
    '</borders>',
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>',
    '<cellXfs count="10">',
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>',                                                                              // 0 default
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>',      // 1 center
    '<xf numFmtId="0" fontId="1" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>', // 2 hdr
    '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>', // 3 module
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"/>',                                                                 // 4 cell
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>', // 5 cellC
    '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>',   // 6 title
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="2" xfId="0" applyBorder="1"/>',                                                                 // 7 groupTop
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="3" xfId="0" applyBorder="1"/>',                                                                 // 8 groupMid
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="4" xfId="0" applyBorder="1"/>',                                                                 // 9 groupBot
    '</cellXfs>',
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>',
    '</styleSheet>',
  ].join('')
}

function coreXml(title) {
  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" ',
    'xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" ',
    'xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">',
    `<dc:title>${esc(title || 'plc-gen symbols')}</dc:title>`,
    '<dc:creator>plc-gen</dc:creator>',
    '</cp:coreProperties>',
  ].join('')
}

function appXml(sheetCount) {
  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" ',
    'xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">',
    `<Sheets>${sheetCount}</Sheets>`,
    '</Properties>',
  ].join('')
}

// ---- 极简 ZIP(STORE)打包 ----
const zipEocd = (centralDirStart, centralDirSize, entryCount) => {
  const b = Buffer.alloc(22)
  b.write('PK\x05\x06', 0) // EOCD sig
  b.writeUInt16LE(0, 4) // disk
  b.writeUInt16LE(0, 6) // cd start disk
  b.writeUInt16LE(entryCount, 8) // entries on disk
  b.writeUInt16LE(entryCount, 10) // total entries
  b.writeUInt32LE(centralDirSize, 12)
  b.writeUInt32LE(centralDirStart, 16)
  b.writeUInt16LE(0, 20) // comment len
  return b
}

// 把一个 {name, data:Buffer} 列表打包成 .zip Buffer(STORE 法)。
function zipStore(entries) {
  const chunks = [] // local headers + data
  const central = []
  let offset = 0
  const now = new Date()
  const dosTime = ((now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1)) & 0xffff
  const dosDate = (((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()) & 0xffff

  for (const e of entries) {
    const nameBuf = Buffer.from(e.name, 'utf8')
    const crc = crc32(e.data) >>> 0
    const comp = e.data // STORE
    // local header
    const lh = Buffer.alloc(30)
    lh.write('PK\x03\x04', 0)
    lh.writeUInt16LE(20, 4) // version needed
    lh.writeUInt16LE(0, 6) // flags
    lh.writeUInt16LE(0, 8) // method = store
    lh.writeUInt16LE(dosTime, 10)
    lh.writeUInt16LE(dosDate, 12)
    lh.writeUInt32LE(crc, 14)
    lh.writeUInt32LE(comp.length, 18) // comp size
    lh.writeUInt32LE(comp.length, 22) // uncomp size
    lh.writeUInt16LE(nameBuf.length, 26)
    lh.writeUInt16LE(0, 28) // extra len
    chunks.push(lh, nameBuf, comp)
    // central directory entry
    const ch = Buffer.alloc(46)
    ch.write('PK\x01\x02', 0)
    ch.writeUInt16LE(20, 4) // version made by
    ch.writeUInt16LE(20, 6) // version needed
    ch.writeUInt16LE(0, 8)
    ch.writeUInt16LE(0, 10)
    ch.writeUInt16LE(dosTime, 12)
    ch.writeUInt16LE(dosDate, 14)
    ch.writeUInt32LE(crc, 16)
    ch.writeUInt32LE(comp.length, 20)
    ch.writeUInt32LE(comp.length, 24)
    ch.writeUInt16LE(nameBuf.length, 28)
    ch.writeUInt16LE(0, 30) // extra
    ch.writeUInt16LE(0, 32) // comment
    ch.writeUInt16LE(0, 34) // disk start
    ch.writeUInt16LE(0, 36) // internal attr
    ch.writeUInt32LE(0, 38) // external attr
    ch.writeUInt32LE(offset, 42) // local offset
    central.push(ch, nameBuf)
    offset += lh.length + nameBuf.length + comp.length
  }
  const centralStart = chunks.reduce((s, b) => s + b.length, 0)
  const centralBuf = Buffer.concat(central)
  chunks.push(centralBuf)
  const eocd = zipEocd(centralStart, centralBuf.length, entries.length)
  return Buffer.concat([...chunks, eocd])
}

/**
 * 生成 .xlsx Buffer。
 * @param {Array<{name:string, rows:Array<Array<*>>, cols?:Array<{min:number,max:number,width:number,style?:number}>}>} sheets
 * @param {{title?:string}} opts
 * @returns {Buffer}
 */
export function buildXlsx(sheets, opts = {}) {
  if (!Array.isArray(sheets) || sheets.length === 0) throw new Error('buildXlsx: sheets 不能为空')
  const sheetNames = sheets.map((s) => s.name || `Sheet${sheets.indexOf(s) + 1}`)
  const parts = [
    { name: '[Content_Types].xml', data: Buffer.from(contentTypeXml(sheets.length), 'utf8') },
    { name: '_rels/.rels', data: Buffer.from(rootRelsXml(), 'utf8') },
    { name: 'xl/workbook.xml', data: Buffer.from(workbookXml(sheetNames), 'utf8') },
    { name: 'xl/_rels/workbook.xml.rels', data: Buffer.from(workbookRelsXml(sheets.length), 'utf8') },
  ]
  sheets.forEach((s, i) => {
    parts.push({ name: `xl/worksheets/sheet${i + 1}.xml`, data: Buffer.from(sheetXml(s.rows || [], s.cols), 'utf8') })
  })
  parts.push({ name: 'xl/styles.xml', data: Buffer.from(stylesXml(), 'utf8') })
  parts.push({ name: 'docProps/core.xml', data: Buffer.from(coreXml(opts.title), 'utf8') })
  parts.push({ name: 'docProps/app.xml', data: Buffer.from(appXml(sheets.length), 'utf8') })
  return zipStore(parts)
}
