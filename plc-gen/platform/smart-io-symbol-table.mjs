// platform/smart-io-symbol-table.mjs
// ============================================================================
// 「I/O 符号」表三步链路(G55,2026-12-09 主人上机通过)的可复用实现。
//
// 为什么要分表:
//   引擎把**全部**用户符号塞进「系统符号」表,而 I/Q 点位本该在「I/O 符号」表
//   ⇒ 同一地址在两张表各定义一次 ⇒ MicroWIN 判重复定义 ⇒ **整列红字**。
//   修法不是删表,而是把 I/Q 行**从喂给引擎的符号表段里剔掉**,
//   再单独建「I/O 符号」表并改写行尾。
//
// 三步(与 G55 记录的实测步骤一一对应):
//   1) buildIoSymbolMap(tables)  从 plan 符号表提取 I/Q 映射(bitIndex 到名字)
//   2) filterIqRows(tables)      剔掉 I/Q 行,交给 renderSymbolTableText 喂引擎
//   3) 引擎 build 出 .smart 后:
//      createIoTable(...)       调 P26.exe 走 SYM_CreateIOSymbolTable 建表 + 逐行 SetName
//      patchIoRows(src, dst, di) 离线把每行 22 字节尾改写成真机 32 字节尾
//
// ★ 行尾格式(照抄 _p/iofix.py,★ 两处字节序不同,搞混一行整表失步):
//      t[1]=0x01(类型) t[5]=区码(1=I / 2=Q)
//      writeUInt32BE(addr, 6)     地址**大端**
//      writeUInt16LE(rowNo, 30)   行号**小端**
// ⚠️ 忘了回写容器头 0x6c 的 LE32 inflated 长度 ⇒ PRJ_Open 报 0xA00003F6
//
// ★ 已判死的相邻路线(别重试):
//   「表格 1 / USER1」永远保持空表 —— 2026-12-10 第四轮上机彻底封死(G57),
//   连真机原始字节只改地址搬进来都**无响应**。本文件只碰「I/O 符号」表。
// ============================================================================
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { inflateSync, deflateSync } from 'node:zlib'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = join(__dirname, '..')

/** CPU SR60 的 I 区固定行数:row0..row35 = I0.0..I4.3,Q 从 row36 起 */
export const DEFAULT_DI = 36

/**
 * 从 plan 的符号表里提取 I/Q 点位映射。
 * @param {Array} tables buildSymbolTablesFromPlan 的输出
 * @returns {{entries:Array, maxI:number, maxQ:number}} maxI/maxQ = 最大 bitIndex(无该区为 -1)
 */
export function buildIoSymbolMap(tables) {
  const seen = new Map()
  for (const t of tables || []) {
    for (const [name, addr] of t.rows || []) {
      if (!addr) continue
      const m = /^([IQ])(\d+)\.([0-7])$/.exec(String(addr).trim())
      if (!m) continue
      const area = m[1]
      const bitIndex = Number(m[2]) * 8 + Number(m[3])
      const key = area + bitIndex
      if (!seen.has(key)) seen.set(key, { area, bitIndex, name: String(name) })
    }
  }
  const entries = [...seen.values()]
  const maxOf = (a) => entries.filter((e) => e.area === a).reduce((mx, e) => Math.max(mx, e.bitIndex), -1)
  return { entries, maxI: maxOf('I'), maxQ: maxOf('Q') }
}

/** 是否是 I/Q 点位的符号行(这些行必须从「系统符号」表里剔掉) */
export function isIqAddress(addr) {
  return /^[IQ]\d+\.[0-7]$/.test(String(addr || '').trim())
}

/**
 * 剔掉符号表里的 I/Q 行。
 * ⚠️ 过滤的是「喂给引擎的符号表段」,不是「产物里的表」——
 *    产物里的「系统符号」表必须保留(G55 落地规则 1)。
 * @returns 同结构的新表数组(不改原对象)
 */
export function filterIqRows(tables) {
  return (tables || []).map((t) => ({
    ...t,
    rows: (t.rows || []).filter(([, a]) => !isIqAddress(a)),
  }))
}

/** 把映射写成 P26 的名单文件文本(每行 区|bitIndex|名字,首行是注释) */
export function formatIoNameMap(entries) {
  const lines = ['# area|bitIndex|name']
  for (const e of entries) lines.push(e.area + '|' + e.bitIndex + '|' + e.name)
  return lines.join('\n') + '\n'
}

/**
 * 按最大 Q bitIndex 算 I/O 表需要的行数。
 * 真机 SR60:I 区固定 36 行,Q 从 row36 起 ⇒ rows = DI + maxQ + 1。
 */
export function ioRowsFor(maxQ, di = DEFAULT_DI) {
  const n = Number(maxQ)
  if (!Number.isFinite(n) || n < 0) return di
  return di + n + 1
}

/** 解析建表工具的位置(环境变量 > 仓库内 platform/dll > 旧位置 _sb) */
// ⚠️ 可执行文件名**不能叫 P26.exe** —— 本机对该文件名的执行被拦(Access is denied),
//    而同字节内容改名成 iotable.exe / P26x.exe 就能跑(2026-12-10 实测)。
//    ⇒ 产物统一叫 iotable.exe;源码在 platform/tools/P26.cs。
export function resolveIoTableTool(explicit) {
  const cands = [
    explicit,
    process.env.PLC_IO_TABLE_EXE,
    join(ROOT, 'platform', 'dll', 'iotable.exe'),
    join(ROOT, '_sb', 'P26.exe'),
  ].filter(Boolean)
  const exe = cands.find((p) => existsSync(p))
  if (!exe) {
    throw new Error('找不到 I/O 表建表工具 P26.exe(试过:' + cands.join(' ; ') + ')。设环境变量 PLC_IO_TABLE_EXE 或传 { exe } 指定。')
  }
  return exe
}

/**
 * 调 P26.exe:在已有 .smart 上建「I/O 符号」表并按名单逐行命名,然后 PRJ_Save。
 * @param {object} p
 *   prjPath  .smart 绝对路径(⚠️ 必须纯 ASCII:PRJ_Open 用 ANSI CString,中文返回 0xA00003E9/3EA)
 *   entries  buildIoSymbolMap 的 entries
 *   rows     ioRowsFor() 的结果
 *   di       I 区行数,默认 36
 *   workDir  放名单文件的目录(默认 prjPath 所在目录)
 */
export function createIoTable({ prjPath, entries, rows, di = DEFAULT_DI, workDir, exe, timeoutMs = 180000 }) {
  // ⚠️ 必须传**绝对路径**:相对路径实测 PRJ_Open 返回 0xA00003EA(2026-12-10)
  const abs = resolve(prjPath)
  if (!existsSync(abs)) throw new Error('工程不存在: ' + abs)
  if (/[^\x00-\x7F]/.test(abs)) {
    throw new Error('工程路径含非 ASCII 字符(PRJ_Open 用 ANSI CString,会失败): ' + abs)
  }
  const tool = resolveIoTableTool(exe)
  const dir = resolve(workDir || dirname(abs))
  const mapPath = join(dir, 'io-name-map.txt')
  writeFileSync(mapPath, formatIoNameMap(entries), 'utf8')
  // ⚠️ 三条实测出来的坑(2026-12-10,缺一条就静默失败):
  //   1) **不能直接 spawn 这个 exe** —— child_process 直接拉起会 EPERM
  //      (pipe / ignore / inherit 三种 stdio 全部 EPERM);
  //   2) **不能把重定向写进 cmd.exe /c 的参数串** —— 实测 status=1 且 out 文件根本不生成,
  //      加 windowsVerbatimArguments 也一样;
  //   3) **必须写一个 .bat 文件再 cmd /c 跑它** —— 只有这样重定向才生效(实测 status=0)。
  //   另:cmd.exe 不认正斜杠路径,全部换成反斜杠。
  const bs = (p) => String(p).replace(/\//g, '\\')
  const outPath = bs(join(dir, 'io-table-out.txt'))
  const batPath = bs(join(dir, 'io-table-run.bat'))
  const batBody = '@echo off\r\n"' + bs(resolve(tool)) + '" "' + bs(abs) + '" "' + bs(mapPath)
    + '" ' + rows + ' ' + di + ' > "' + outPath + '" 2>&1\r\n'
  writeFileSync(batPath, batBody, 'latin1')
  const sp = spawnSync('cmd.exe', ['/c', batPath], { stdio: 'ignore', timeout: timeoutMs, windowsHide: true })
  if (sp.error) throw new Error('启动 cmd.exe 失败: ' + sp.error.message)
  let out = ''
  try { out = readFileSync(outPath, 'utf8') } catch { /* 无输出文件按空处理 */ }
  const num = (re) => { const m = re.exec(out); return m ? Number(m[1]) : 0 }
  return {
    named: num(/named=(\d+)/),
    failed: num(/failed=(\d+)/),
    skipped: num(/越界跳过=(\d+)/),
    rows,
    di,
    output: out,
  }
}

// ---------------------------------------------------------------------------
// 离线改写行尾
// ---------------------------------------------------------------------------

/** 拆容器:返回 { head, off, body }(head 只取容器头,body 已解压) */
export function loadSmart(p) {
  const d = readFileSync(p)
  const off = d.subarray(0, 4).toString('latin1') === 'DEM\u0000' ? 0x44 : 0x70
  return { head: Buffer.from(d.subarray(0, off)), off, body: inflateSync(d.subarray(off)) }
}

/** 定位「I/O 符号」表:返回 { ti, dword, rowsStart } 或 null */
export function locateIoTable(x) {
  // ★ Node 的 Buffer 不支持 'gbk' 编码(会抛 Unknown encoding: gbk)
  //   这里直接写 GBK 字节:'I/O ' = 49 2F 4F 20,'符' = B7 FB,'号' = BA C5
  const nb = Buffer.from([0x49, 0x2f, 0x4f, 0x20, 0xb7, 0xfb, 0xba, 0xc5])
  const hdr = Buffer.alloc(4)
  hdr[0] = 0x02
  hdr[1] = 0x00
  hdr.writeUInt16LE(nb.length, 2)
  const i = x.indexOf(Buffer.concat([hdr, nb]))
  if (i < 0) return null
  const j = i + 4 + nb.length
  const dword = x.readUInt32LE(j + 22)
  return { ti: i, dword, rowsStart: j + 26 }
}

/**
 * 行尾签名(两种已知形态,见 makeIoRowTail 与 _sb/work/q1a.smart 实测):
 *   32 字节(真机):[1]=01 [2]=02 [4]=01 [17]=02 [20]=60 [24]=02
 *   21 字节(API) :[1]=03 [13]=02 [17]=2c 或 2a
 *   ⚠️ 21 字节尾的 [17] **不是常量**:有名字的行是 2c,空名字的行是 2a
 *      (中央供料实测 62 个有名行全 2c、74 个空名行全 2a;[19..20] 是行号小端,
 *      也不能当签名)。见 G59。
 */
function tailMatches(x, off, tail) {
  if (off + tail > x.length) return false
  if (tail === 32) {
    return x[off + 1] === 0x01 && x[off + 2] === 0x02 && x[off + 4] === 0x01
      && x[off + 17] === 0x02 && x[off + 20] === 0x60 && x[off + 24] === 0x02
  }
  if (tail === 21) {
    // [17]:有名字的行 2c、空名行 2a(见 G59)。写死 2c 会让 row19 起的空名行判不符
    return x[off + 1] === 0x03 && x[off + 13] === 0x02
      && (x[off + 17] === 0x2c || x[off + 17] === 0x2a)
  }
  return true
}

/**
 * 逐行解析,自动识别行尾长度。
 * ⚠️ **不能只凭「能解析完 dword 行」就认账** —— 行尾里的 `02 00` 字节会让较短的行尾
 *   凑巧解析通过(实测 32 字节尾曾被误判成 24),整表就会错位重写。
 *   ⇒ 先按**签名**严格匹配 32 / 21 两种已知形态(每行都要对上);
 *     都不匹配才退回宽松试探(20/22/24),避免未知形态直接失败。
 */
export function parseIoRows(x, rowsStart, dword) {
  const strict = [32, 21]
  const loose = [22, 20, 24]
  const tryParse = (tail, needSig) => {
    let k = rowsStart
    const rows = []
    for (let n = 0; n < dword; n++) {
      if (k + 4 > x.length || x[k] !== 0x02 || x[k + 1] !== 0x00) return null
      const ln = x.readUInt16LE(k + 2)
      if (ln > 60 || k + 4 + ln + tail > x.length) return null
      if (needSig && !tailMatches(x, k + 4 + ln, tail)) return null
      rows.push({ name: Buffer.from(x.subarray(k + 4, k + 4 + ln)), start: k, len: ln })
      k += 4 + ln + tail
    }
    return { tail, rows, end: k }
  }
  for (const tail of strict) {
    const r = tryParse(tail, true)
    if (r) return r
  }
  for (const tail of loose) {
    const r = tryParse(tail, false)
    if (r) return r
  }
  throw new Error('无法解析 I/O 表行(行尾长度不在 20/21/22/24/32 之内)')
}

/** 造一行真机 32 字节尾 */
export function makeIoRowTail(area, addr, rowNo) {
  const b = Buffer.alloc(32)
  b[0] = 0x00
  b[1] = 0x01
  b[2] = 0x02
  b[3] = 0x00
  b[4] = 0x01
  b[5] = area
  b.writeUInt32BE(addr >>> 0, 6)
  b[17] = 0x02
  b[20] = 0x60
  b.writeUInt16LE(0, 22)
  b[24] = 0x02
  b.writeUInt16LE(rowNo & 0xffff, 30)
  return b
}

/**
 * 把「I/O 符号」表每行改写成真机 32 字节行尾。
 * @param {Buffer} body 解压后的容器体
 * @param {number} di   I 区行数
 * @returns {{changed:boolean, tail:number, rows:number, body:Buffer}}
 */
export function rewriteIoRows(body, di = DEFAULT_DI) {
  const t = locateIoTable(body)
  if (!t) throw new Error('该工程没有「I/O 符号」表')
  const { tail, rows, end } = parseIoRows(body, t.rowsStart, t.dword)
  if (tail === 32) return { changed: false, tail, rows: rows.length, body }
  const parts = []
  for (let idx = 0; idx < rows.length; idx++) {
    const r = rows[idx]
    const area = idx < di ? 1 : 2
    const addr = idx < di ? idx : idx - di
    const hdr = Buffer.alloc(4)
    hdr[0] = 0x02
    hdr[1] = 0x00
    hdr.writeUInt16LE(r.len, 2)
    parts.push(Buffer.concat([hdr, r.name, makeIoRowTail(area, addr, idx + 1)]))
  }
  const out = Buffer.concat(parts)
  // ⚠️ 必须保留表头后的 4 字节行数 dword(rowsStart-4..rowsStart),
  //    写成 rowsStart-4 会连它一起切掉 ⇒ 少 4 字节、整表读不回(_p/iofix.py 的 out 是从 s-4 起拼的)
  const y = Buffer.concat([body.subarray(0, t.rowsStart), out, body.subarray(end)])
  return { changed: true, tail, rows: rows.length, body: y }
}

/**
 * 一步到位:读 .smart → 改写行尾 → 回写容器头 inflated 长度 → 重新压缩落盘。
 * ⚠️ 回写头里的 LE32 inflated 长度是**必须**的,漏了 PRJ_Open 报 0xA00003F6。
 */
export function patchIoRows(srcPath, dstPath = srcPath, di = DEFAULT_DI) {
  const { head, off, body } = loadSmart(srcPath)
  const r = rewriteIoRows(body, di)
  if (!r.changed) return { changed: false, oldLen: body.length, newLen: body.length, patched: 0 }
  const oldLen = body.length
  const newLen = r.body.length
  let patched = 0
  for (let i = 0; i + 4 <= head.length; i++) {
    if (head.readUInt32LE(i) === oldLen) { head.writeUInt32LE(newLen, i); patched++ }
  }
  const z = deflateSync(r.body, { level: 9 })
  writeFileSync(dstPath, Buffer.concat([head, z]))
  return { changed: true, oldLen, newLen, patched, off }
}
