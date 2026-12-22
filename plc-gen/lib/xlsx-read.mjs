// lib/xlsx-read.mjs
// ============================================================================
// 纯 Node 的最小 .xlsx 读取器,零第三方依赖。
//
// 用途:把主人用 Excel 编辑过的"IO 分配表 / 符号表"读回来 → 喂生成器(表驱动)。
//       与 lib/xlsx-write.mjs 对称:写用 STORE + inlineStr,读则**两者都支持**
//       (自家写的是 inlineStr,Excel 另存的是 sharedStrings + DEFLATE)。
//
// 支持:
//  - ZIP:method 0(STORE)与 method 8(DEFLATE,含 zlib 与 raw 两种流)
//  - 单元格文本:inlineStr(`<is><t>`)与 sharedStrings(`t="s"` + 共享表索引)
//  - 数字/布尔/公式缓存值;`<mergeCells>`;工作表名(workbook.xml)
//
// 不支持的(本项目不需要):加密、宏(.xlsm 的 vbaProject)、样式语义、
//   日期序列号还原(保持原始数字,调用方自行解释)。
// ============================================================================
import { inflateRawSync, inflateSync } from 'node:zlib'

// ---------------------------------------------------------------- ZIP 读取
/** 定位 ZIP 末尾的 EOCD(End Of Central Directory)记录 */
function findEocd(buf) {
  // EOCD 签名 0x06054b50;注释最长 65535,故最多回扫 65557 字节
  const min = Math.max(0, buf.length - 65557)
  for (let i = buf.length - 22; i >= min; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) return i
  }
  throw new Error('不是合法的 .xlsx(未找到 ZIP EOCD 记录)')
}

/**
 * 解开 .xlsx(ZIP)为 { 文件名: Buffer }。
 * @param {Buffer|Uint8Array} bytes
 */
export function unzip(bytes) {
  const buf = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes)
  const eocd = findEocd(buf)
  const count = buf.readUInt16LE(eocd + 10)
  let off = buf.readUInt32LE(eocd + 16)   // 中央目录起始偏移
  const files = {}
  for (let i = 0; i < count; i++) {
    if (buf.readUInt32LE(off) !== 0x02014b50) throw new Error(`中央目录第 ${i} 项签名错误`)
    const method = buf.readUInt16LE(off + 10)
    const compSize = buf.readUInt32LE(off + 20)
    const nameLen = buf.readUInt16LE(off + 28)
    const extraLen = buf.readUInt16LE(off + 30)
    const commentLen = buf.readUInt16LE(off + 32)
    const localOff = buf.readUInt32LE(off + 42)
    const name = buf.toString('utf8', off + 46, off + 46 + nameLen)
    // 本地头:长度字段可能为 0(用了数据描述符),以中央目录为准
    const lNameLen = buf.readUInt16LE(localOff + 26)
    const lExtraLen = buf.readUInt16LE(localOff + 28)
    const dataStart = localOff + 30 + lNameLen + lExtraLen
    const raw = buf.subarray(dataStart, dataStart + compSize)
    if (method === 0) files[name] = Buffer.from(raw)
    else if (method === 8) files[name] = inflateAny(raw)
    else throw new Error(`不支持的 ZIP 压缩方式 ${method}(${name})`)
    off += 46 + nameLen + extraLen + commentLen
  }
  return files
}

/** DEFLATE 可能是 zlib 包装(78 xx)或裸流,两种都试 */
function inflateAny(raw) {
  const isZlib = raw.length > 2 && (raw[0] & 0x0f) === 8 && ((raw[0] << 8) | raw[1]) % 31 === 0
  try {
    return isZlib ? inflateSync(raw) : inflateRawSync(raw)
  } catch {
    return isZlib ? inflateRawSync(raw) : inflateSync(raw)
  }
}

// ---------------------------------------------------------------- XML 助手
const XML_ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
/** XML 文本反转义 + 去数字实体(&#x4E2D; / &#20013;) */
export function unescapeXml(s) {
  return String(s).replace(/&(#x?[0-9a-fA-F]+|[a-z]+);/g, (m, g) => {
    if (g[0] === '#') {
      const cp = g[1] === 'x' || g[1] === 'X' ? parseInt(g.slice(2), 16) : parseInt(g.slice(1), 10)
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : m
    }
    return XML_ENT[g] !== undefined ? XML_ENT[g] : m
  })
}

/** 取第一个 <tag ...>...</tag> 的内容(不解析嵌套) */
function firstTag(xml, tag) {
  const m = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`).exec(xml)
  return m ? m[1] : null
}

// ---------------------------------------------------------------- 列号换算
/** 'A'→1, 'B'→2, … 'AA'→27(1-based,与 xlsx-write 的 merge 列号一致) */
export function colToNum(letters) {
  let n = 0
  for (const ch of letters.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64)
  return n
}

/** 解析 'B12' → { col:2, row:12 } */
export function parseRef(ref) {
  const m = /^([A-Za-z]+)(\d+)$/.exec(ref)
  if (!m) throw new Error(`非法单元格引用: ${ref}`)
  return { col: colToNum(m[1]), row: parseInt(m[2], 10) }
}

// ---------------------------------------------------------------- 读工作表
/**
 * 读取 .xlsx 的第一个(或指定)工作表。
 * @param {Buffer|Uint8Array} bytes
 * @param {object} [opts] { sheet: 1-based 序号或 sheet 名 }
 * @returns {{
 *   sheetNames: string[],
 *   name: string,
 *   rows: string[][],          // rows[r-1][c-1],缺失为 ''
 *   merges: Array<{c1,r1,c2,r2,ref:string}>,
 *   cellStyle: Function,       // (row,col) => 该单元格原样保留的 style 索引字符串(诊断用)
 *   maxRow: number, maxCol: number,
 * }}
 */
export function readXlsx(bytes, opts = {}) {
  const files = unzip(bytes)
  const sheetNames = readSheetNames(files)
  const idx = resolveSheetIndex(sheetNames, opts.sheet)
  const path = sheetPath(files, idx)
  const shared = readSharedStrings(files)
  const xml = files[path].toString('utf8')

  // 样式索引(诊断/校验用,保持原样字符串)
  const styleAt = new Map()

  const rows = []
  let maxRow = 0, maxCol = 0
  const rowRe = /<row\b([^>]*)>([\s\S]*?)<\/row>/g
  let rm
  while ((rm = rowRe.exec(xml)) !== null) {
    const rAttr = /\br="(\d+)"/.exec(rm[1])
    const cells = rm[2]
    // 行号缺省时按"上一行 +1";本项目自家写的一定带 r
    const r = rAttr ? parseInt(rAttr[1], 10) : (maxRow + 1)
    const arr = rows[r - 1] || (rows[r - 1] = [])
    const cRe = /<c\b([^>]*?)(\/>|>([\s\S]*?)<\/c>)/g
    let cm, autoCol = 0
    while ((cm = cRe.exec(cells)) !== null) {
      const attrs = cm[1]
      const body = cm[3] || ''
      const refM = /\br="([A-Za-z]+\d+)"/.exec(attrs)
      const col = refM ? parseRef(refM[1]).col : ++autoCol
      if (!refM) autoCol = col
      const tM = /\bt="([^"]+)"/.exec(attrs)
      const type = tM ? tM[1] : 'n'
      const sM = /\bs="(\d+)"/.exec(attrs)
      if (sM) styleAt.set(`${r},${col}`, sM[1])

      let v = ''
      if (type === 'inlineStr') {
        v = inlineText(body)
      } else if (type === 's') {
        const vm = /<v>([\s\S]*?)<\/v>/.exec(body)
        const si = vm ? parseInt(vm[1], 10) : NaN
        v = Number.isFinite(si) && shared[si] !== undefined ? shared[si] : ''
      } else if (type === 'str') {
        const vm = /<v>([\s\S]*?)<\/v>/.exec(body)
        v = vm ? unescapeXml(vm[1]) : ''
      } else {
        // n / b / 公式缓存值
        const vm = /<v>([\s\S]*?)<\/v>/.exec(body)
        v = vm ? unescapeXml(vm[1]) : ''
      }
      arr[col - 1] = v
      if (col > maxCol) maxCol = col
    }
    if (r > maxRow) maxRow = r
  }

  // 补齐为矩形(缺失单元格 = '')
  const rect = []
  for (let r = 1; r <= maxRow; r++) {
    const src = rows[r - 1] || []
    const line = []
    for (let c = 1; c <= maxCol; c++) line.push(src[c - 1] === undefined ? '' : String(src[c - 1]))
    rect.push(line)
  }

  return {
    sheetNames,
    name: sheetNames[idx] || '',
    rows: rect,
    merges: readMerges(xml),
    cellStyle: (r, c) => styleAt.get(`${r},${c}`) ?? null,
    maxRow,
    maxCol,
  }
}

/** <is> 里的全部 <t> 拼接(inlineStr 可能被拆成多个 rich-text run) */
function inlineText(body) {
  const is = firstTag(body, 'is')
  const scope = is !== null ? is : body
  let out = ''
  const tRe = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g
  let m
  while ((m = tRe.exec(scope)) !== null) out += unescapeXml(m[1])
  return out
}

/** 从 xl/sharedStrings.xml 读共享字符串表(Excel 另存的文件用这个) */
function readSharedStrings(files) {
  const raw = files['xl/sharedStrings.xml']
  if (!raw) return []
  const xml = raw.toString('utf8')
  const out = []
  const siRe = /<si>([\s\S]*?)<\/si>/g
  let m
  while ((m = siRe.exec(xml)) !== null) {
    let txt = ''
    const tRe = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g
    let tm
    while ((tm = tRe.exec(m[1])) !== null) txt += unescapeXml(tm[1])
    out.push(txt)
  }
  return out
}

/** 工作表顺序(取 workbook.xml 里 <sheet> 的 r:id 对应关系;失败则退化为文件名排序) */
function readSheetNames(files) {
  const wb = files['xl/workbook.xml']
  if (!wb) return []
  const xml = wb.toString('utf8')
  const rels = files['xl/_rels/workbook.xml.rels']
  const relMap = {}
  if (rels) {
    const rxml = rels.toString('utf8')
    const rRe = /<Relationship\b([^>]*)\/>/g
    let m
    while ((m = rRe.exec(rxml)) !== null) {
      const id = /\bId="([^"]+)"/.exec(m[1])
      const tgt = /\bTarget="([^"]+)"/.exec(m[1])
      if (id && tgt) relMap[id[1]] = tgt[1]
    }
  }
  const out = []
  const sRe = /<sheet\b([^>]*)\/>/g
  let m
  while ((m = sRe.exec(xml)) !== null) {
    const nm = /\bname="([^"]*)"/.exec(m[1])
    const rid = /\br:id="([^"]+)"/.exec(m[1])
    out.push({ name: nm ? unescapeXml(nm[1]) : '', target: rid ? relMap[rid[1]] : null })
  }
  if (!out.length) return []
  return out.map((s) => s.name)
}

/** 按序号/名字定位 sheet1.xml 之类 */
function sheetPath(files, idx) {
  const candidates = Object.keys(files)
    .filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n))
    .sort((a, b) => sheetNum(a) - sheetNum(b))
  if (!candidates.length) throw new Error('.xlsx 内未找到工作表(xl/worksheets/sheet*.xml)')
  return candidates[Math.min(idx, candidates.length - 1)]
}

function sheetNum(p) {
  const m = /sheet(\d+)\.xml$/.exec(p)
  return m ? parseInt(m[1], 10) : 0
}

function resolveSheetIndex(names, want) {
  if (want === undefined || want === null) return 0
  if (typeof want === 'number') return Math.max(0, want - 1)
  const i = names.indexOf(want)
  if (i < 0) throw new Error(`找不到工作表 "${want}"(现有:${names.join('、')})`)
  return i
}

/** <mergeCells><mergeCell ref="B1:H1"/>… */
function readMerges(xml) {
  const body = firstTag(xml, 'mergeCells')
  if (body === null) return []
  const out = []
  const re = /<mergeCell\b[^>]*\bref="([^"]+)"/g
  let m
  while ((m = re.exec(body)) !== null) {
    const parts = m[1].split(':')
    const a = parseRef(parts[0])
    const b = parts.length > 1 ? parseRef(parts[1]) : a
    out.push({ c1: a.col, r1: a.row, c2: b.col, r2: b.row, ref: m[1] })
  }
  return out
}
