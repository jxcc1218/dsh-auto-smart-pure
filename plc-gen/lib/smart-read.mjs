// lib/smart-read.mjs
// 从 .smart / .smartlib 内部流读程序结构：块表、指令序列、操作数、用户/系统符号表。
//
// ── 来源声明（MIT 要求保留）─────────────────────────────────────────────
// 本文件的解码算法改写自 dsh-plc-decode v0.3.2（index.js L435-L1039「SMART 内嵌增强版解码器」段）。
//   Copyright (c) 2026 dsh-plc-decode contributors
//   MIT License · https://github.com/taoziliyouchong/dsh-plc-decode
// 改动：去掉插件运行时依赖（ctx / 归档目录 / md5 校验 / writeSmartPack）、
//       只保留纯函数解码部分、导出面按 plc-gen 的需要收敛。
// ──────────────────────────────────────────────────────────────────────
//
// 本模块只读，纯 Node（仅 node:zlib），不依赖 DSH。
// 生成侧写文件用 lib/smart200-container.mjs；本文只负责"读"。
//
// 覆盖范围（实测）：
//   V02/SH3 手存工程：块表、指令、符号表均正常（m3.smart 出 312 条用户符号）
//   V01/DEM 旧格式：块与指令能出，符号表弱（旧格式无独立的 I/O 符号区）
import { inflateSync } from 'node:zlib'
import { readFileSync } from 'node:fs'

const globalDecoder = new TextDecoder('gb18030')
/** GB18030/GBK 解码（中文块名、中文符号名必需） */
function gbk(buf) {
  return globalDecoder.decode(buf)
}
/** 常见块名白名单：补足短名与拉丁字母开头的块名（0x0D 名记录扫描时放宽用，可自行增补）。 */
const KNOWN_BLOCKS = ['主程序', '初始化', '手动', '自动', '报警', '输出', 'S_ITR']
// 库块/用户库块名（0D00 记录但无标准指令盒头，需强行解码）
const LIB_BLOCKS = ['MBUS_CTRL', 'MBUS_MSG', 'MBUSM1', 'MBUSM2', 'INT_0']

/** 解容器：SH3（工程）或 DEM（库）→ zlib 流 → 内部文档 Buffer */
function decodeContainer(raw) {
  const magic = raw.subarray(0, 4).toString('ascii')
  if (magic === 'SH3\x00' || raw[0] === 0x53) {
    const want = raw.readUInt32LE(0x6C)
    const body = inflateSync(raw.subarray(0x70))
    return { kind: 'project', version: raw.subarray(4, 16).toString('ascii').replace(/\0/g, ''), want, data: body }
  }
  if (magic === 'DEM\x00' || raw[0] === 0x44) {
    const want = raw.readUInt32LE(0x40)
    const body = inflateSync(raw.subarray(0x44))
    return { kind: 'library', version: raw.subarray(4, 16).toString('ascii').replace(/\0/g, ''), want, data: body }
  }
  throw new Error(`不是可识别的 SMART 文件（magic: ${magic}），支持 .smart（SH3 头）/ .smartlib（DEM 头）`)
}

/** 提取所有可读串（GBK 中文 + ASCII） */
function extractTexts(data) {
  const out = []
  const len = data.length
  for (let i = 0; i < len - 1;) {
    const b = data[i]
    if (b >= 0x81 && b <= 0xFE && data[i + 1] >= 0x40 && data[i + 1] <= 0xFE) {
      let j = i
      while (j < len - 1) {
        const a = data[j]
        if (a >= 0x81 && a <= 0xFE && data[j + 1] >= 0x40 && data[j + 1] <= 0xFE) j += 2
        else if (a >= 0x20 && a < 0x7F) j += 1
        else break
      }
      if (j - i >= 3) out.push({ off: i, text: gbk(data.subarray(i, j)) })
      i = j + 1
    } else if (b >= 0x20 && b < 0x7F) {
      let j = i
      while (j < len && data[j] >= 0x20 && data[j] < 0x7F) j += 1
      if (j - i >= 3) out.push({ off: i, text: data.subarray(i, j).toString('ascii') })
      i = j
    } else {
      i += 1
    }
  }
  return out
}

/** 块名判据：中文名或 ASCII 标识符（MAIN / SBR_0 / CUR_0 / INPUT_TABLE / write_RTC …）。
 *  旧判据只认中文名与 KNOWN_BLOCKS / LIB_BLOCKS 白名单，真实工艺工程里 MAIN、INPUT_TABLE、
 *  AUTO_RUN、CUR_0、I_O、ALM、write_RTC、BCD_I、read_RTC 这些 ASCII 块名整批漏掉，
 *  块清单只剩「初始化」一条，所有记录归属也一并错成 (文件头)。
 *  389 个样本实测：放宽后 297 个文件块数增加，全库不同块名 37 个（MAIN 286 / INPUT_TABLE 140 /
 *  CUR_0..CUR_15 / 程序块 / MES / 排序 / 单斗控制 …），无一条是噪声，无重名文件。 */
function isBlockName(s) {
  return /^[A-Za-z_\u4e00-\u9fa5][A-Za-z0-9_\u4e00-\u9fa5]{0,39}$/.test(s)
}

/** POU 块清单（tag 0x0D 名记录）：项目树块 + 库块 + 任意中文名块 */
function findPous(data) {
  const marks = []
  for (let i = 0; i < data.length - 6;) {
    if (data[i] === 0x0D && data[i + 1] === 0x00) {
      const ln = data[i + 2] | (data[i + 3] << 8)
      if (ln > 0 && ln < 40 && i + 4 + ln <= data.length) {
        const nm = gbk(data.subarray(i + 4, i + 4 + ln)).trim()
        if (isBlockName(nm) || KNOWN_BLOCKS.includes(nm) || LIB_BLOCKS.includes(nm) || /^[\u4e00-\u9fa5][\u4e00-\u9fa5A-Za-z0-9_]{1,39}$/.test(nm)) {
          marks.push({ off: i, name: nm })
        }
        i += 4 + ln
        continue
      }
    }
    i += 1
  }
  return marks
}

const INST_RE = /^(MOV_W|MOV_B|MOV_DW|MUL_I|MUL_DI|INC_W|INC_DW|ADD_I|ADD_DI|SUB_I|SUB_DI|DIV_I|DIV_DI|WAND_DW|WOR_DW|WXOR_DW|SHL_DW|SHR_DW|BCD_I|I_BCD|S_ITR|INT_0|MBUS_CTRL|MBUS_MSG|READ_RTC|SET_RTC|HSC0_|HSC2_|B_I|I_B|NET_EXE|PID_EXE|TON|TOF|TONR|CTU|CTD|CTUD|ENI|DISI|HSC|BCD|LPS|LRD|LPP|SCRT|XMT|RCV|ATCH|DTCH|DIV|MOD|ABS|NEG|SWAP|FILL|ROTL|ROTR)$/

/** 指令盒头：01 01 00 00 00 <序号 00-0F ×1-2> 03 01
 *  全文件验证：序号字节不限于 02/05/06（旧版只认 02/05/06 03 01，漏掉约 85% 盒头，
 *  导致"一条记录带 30+ 操作数"的盒子流未切分）。
 *  注意：子记录/元数据块同样以 01 01 00 00 00 开头（如 01 03 01 01 02 00 00 00 01 03 01），
 *  必须校验"最小信号"——头后 48B 内出现引脚名 ASCII（IN/OUT/EN/指令名…）或操作数对，否则为元数据假头。 */
function findHeads(data) {
  const heads = []
  for (let i = 0; i < data.length - 12;) {
    if (data[i] === 0x01 && data[i + 1] === 0x01 && data[i + 2] === 0x00 && data[i + 3] === 0x00 && data[i + 4] === 0x00) {
      const b6 = data[i + 5]
      const tail = (b6 <= 0x0F && data[i + 6] === 0x03 && data[i + 7] === 0x01)
        || (b6 <= 0x0F && data[i + 6] <= 0x0F && data[i + 7] === 0x03 && data[i + 8] === 0x01)
      if (tail) {
        const body = data.subarray(i + 5, Math.min(i + 48, data.length))
        const hasAscii = /[\x20-\x7e]{2,}/.test(body.toString('binary'))
        let hasOp = false
        for (let j = 0; j + 4 <= body.length - 7; j++) {
          if (body[j] === 0x02 && body[j + 1] === 0x00 && [0x01, 0x02, 0x04, 0x08].includes(body[j + 2])) { hasOp = true; break }
        }
        // 网络行元数据盒：操作数计数以 "<count> 00 00 03/04" 编码（如 19 00 00 03、20 00 00 04），无 02 00 对
        const hasMeta = /.{2}[\x00-\x7f]?[\x00-\x7f]?[\x00-\x7f]?\x00\x00\x0?[34]/.test(body.toString('binary'))
        if (hasAscii || hasOp || hasMeta) { heads.push(i); i += 1; continue }
      }
    }
    i += 1
  }
  return heads
}

/**
 * 单条指令的槽头：`01 03 01 00 00 00 00 01 (07|0F) 00 00 00`（12 字节）。
 * 判据来源：天海合聚 .smart 的 MAIN 里 Network 4 逐字节 dump —— 该网络 20 个操作数被旧判据
 * 整段吞进一条记录，而每两个操作数之间都夹着这串 12 字节。以它切分后 MAIN 得 676 条记录，
 * 每条操作数分布 1个:596 / 2个:48 / 3个:32，无一超 3 个（旧判据下最长一条 20 个）。
 */
function isK7Head(data, i) {
  return data[i] === 0x01 && data[i + 1] === 0x03 && data[i + 2] === 0x01
    && data[i + 3] === 0x00 && data[i + 4] === 0x00 && data[i + 5] === 0x00 && data[i + 6] === 0x00
    && data[i + 7] === 0x01
    && data[i + 8] === 0x07
    && data[i + 9] === 0x00 && data[i + 10] === 0x00 && data[i + 11] === 0x00
}

/** 旧判据 `01 01 00 00 00 <xx> 03 01`（+ 尾部 ASCII/操作数/元数据三重校验），与 findHeads 同口径。
 *  它在 MAIN / CUR_* / I_O 上命中稀疏，却恰好是「初始化」「write_RTC」这类小块的唯一入口 ——
 *  实测两套判据互补：k7 在初始化只认出 36 条（120KB 区间里 1 条吞 1098 个操作数），旧判据给 130 条。 */
function isLegacyHead(data, i) {
  if (!(data[i] === 0x01 && data[i + 1] === 0x01 && data[i + 2] === 0x00 && data[i + 3] === 0x00 && data[i + 4] === 0x00)) return false
  const b6 = data[i + 5]
  const tail = (b6 <= 0x0F && data[i + 6] === 0x03 && data[i + 7] === 0x01)
    || (b6 <= 0x0F && data[i + 6] <= 0x0F && data[i + 7] === 0x03 && data[i + 8] === 0x01)
  if (!tail) return false
  const body = data.subarray(i + 5, Math.min(i + 48, data.length))
  const bb = body.toString('binary')
  if (/[\x20-\x7e]{2,}/.test(bb)) return true
  for (let j = 0; j + 4 <= body.length - 7; j++) {
    if (body[j] === 0x02 && body[j + 1] === 0x00 && [0x01, 0x02, 0x04, 0x08].includes(body[j + 2])) return true
  }
  return /.{2}[\x00-\x7f]?[\x00-\x7f]?[\x00-\x7f]?\x00\x00\x0?[34]/.test(bb)
}

/** 区间内合法操作数个数（与 extractOperands 同口径：AREA 白名单 + 地址空间校验）。 */
function countOpsIn(data, a, b) {
  let n = 0
  for (let s = a; s < b - 11;) {
    if (data[s] === 0x02 && data[s + 1] === 0x00 && [0x01, 0x02, 0x04, 0x08].includes(data[s + 2])) {
      const area = data.readUInt32LE(s + 3)
      if (AREA[area] !== undefined && data.readUInt32LE(s + 7) <= MAX_OP_VAL) { n++; s += 3; continue }
    }
    s += 1
  }
  return n
}

/**
 * 指令级切分（G67）：k7 锚点为主，遇到「一条记录里塞了 >6 个操作数」的区间再用旧判据细切。
 * 纯 k7 在 MAIN/CUR_x/I_O/INPUT_TABLE 上已足够（无吞并），但初始化/write_RTC 命中不足；
 * 两套判据直接取并集会过切（天海合聚 MAIN 1554 条里 846 条区间为空），所以按区间按需补切。
 */
function refineHeads(data, a, b) {
  const pts = new Set([a])
  for (let i = a; i < b - 12; i++) if (isK7Head(data, i)) pts.add(i)
  let legacy = null
  for (let guard = 0; guard < 12; guard++) {
    const arr = [...pts].sort((x, y) => x - y)
    let worst = -1
    let worstN = 6
    for (let t = 0; t < arr.length; t++) {
      const e = t + 1 < arr.length ? arr[t + 1] : b
      const n = countOpsIn(data, arr[t], e)
      if (n > worstN) { worstN = n; worst = t }
    }
    if (worst < 0) break
    const s0 = arr[worst]
    const e0 = worst + 1 < arr.length ? arr[worst + 1] : b
    if (!legacy) {
      legacy = []
      for (let i = a; i < b - 12; i++) if (isLegacyHead(data, i)) legacy.push(i)
    }
    let added = 0
    for (const q of legacy) if (q > s0 && q < e0 && !pts.has(q)) { pts.add(q); added++ }
    if (!added) break
  }
  return [...pts].sort((x, y) => x - y)
}

/** 非指令名（引脚/元数据名/噪声），findName 的 ASCII 泛匹配须排除，否则 IN1/OUT/EN/ENO 被当指令名 */
const NAME_BLACKLIST = new Set(['IN1', 'IN2', 'IN3', 'IN4', 'OUT', 'OUT1', 'OUT2', 'EN', 'ENO', 'IN', 'NOP', 'LD', 'END'])

function findName(data, off, nxt, blockNames) {
  const seg = data.subarray(off, Math.min(nxt, off + 160))
  // 子程序调用盒内嵌被调块名（`E9 03 <xx> 01 00 02 09 03 00 <GBK名>` 已按字节验证：常见中文块名均命中）
  const ci = seg.indexOf(0xE9)
  if (ci >= 0 && ci + 9 < seg.length && seg[ci + 1] === 0x03 && seg[ci + 3] === 0x01
    && seg[ci + 4] === 0x00 && seg[ci + 5] === 0x02 && seg[ci + 6] === 0x09 && seg[ci + 7] === 0x03 && seg[ci + 8] === 0x00) {
    let e = ci + 9
    let cnt = 0
    while (e < seg.length && seg[e] !== 0 && cnt < 30) { e++; cnt++ }
    const nm = gbk(seg.subarray(ci + 9, e)).trim()
    // 被调块名必须真的在块清单里（blockNames）—— 只按正则放行会把任意中文串当块名
    if (nm && (blockNames.has(nm) || KNOWN_BLOCKS.includes(nm) || LIB_BLOCKS.includes(nm))) return nm
  }
  const m = /([A-Z][A-Z0-9_]{2,20})\x00/.exec(seg.toString('binary'))
  if (m && INST_RE.test(m[1])) return m[1]
  // 兜底：文本段里的中文标识符（2–20 字），按出现顺序取第一个
  const cm = /[\u4e00-\u9fa5][\u4e00-\u9fa5A-Za-z0-9_]{1,19}/.exec(gbk(seg.subarray(0, 80)))
  // ⚠️ 必须校验它是**块名**，不能见中文就返回：盒头匹配也会在符号表/元数据区误命中，
  // 那里第一个中文串是符号名（选中1_1 / 缺料报警1_1 / 开机设定1_1 …）。
  // 实测骅国 151 / 天海合聚 181 / 考题6路 144 / 中央供料 67 条"中文指令名"**全部**是符号名，
  // 一条真块名都没有 —— 见中文就返回等于把符号名谎报成指令名。
  if (cm && blockNames.has(cm[0])) return cm[0]
  return '?'
}

// 区域码 0x80 = 计数器 C（编号存在 addr 字段）。旧注 '库内部' 是误读（判据见下条）：
// ① CTU 盒的"计数器号"槽里出现 0x80+编号（计数器只能落 C 区）；② 子程序 BOOL 输出参数可绑 0x80+编号 = 用户可选地址；
// ③ 库存储区引用验证在 V 区（.smartlib 内部变量也是 V/L 区）。
const AREA = {
  0x001: 'I', 0x002: 'Q', 0x010: 'V', 0x020: 'M', 0x040: 'T',
  0x200: 'SM', 0x2000: 'L', 0x080: 'C', 0x103: '未连接',
  // 0x400 = 常数（立即数）。判据：val 恒是小整数（0/1/2/3…），且总出现在指令盒的
  // **第二个操作数槽**（MOV_B VB1999, K0 / MOV_W VW1998, K0 形态）。实测四个真实工艺工程：
  // 中央供料 295 / 骅国 667 / 考题6路 627 / 天海合聚 3 条；计入后未知区占比 18.3% → 5.5–7.3%。
  // 旧表缺这一项时，每条带立即数的指令都少一个操作数（MOV_B 只剩 VB1999）。
  0x400: 'K',
}


function fmtOperand(type, area, val) {
  if (area === 0x103) return '未连接'
  if (area === 0x400) return `K${val}` // 常数：宽度由指令语义决定，编码里不带宽度
  const a = AREA[area] ?? `?0x${area.toString(16)}`
  if (type === 0x01) { // bit
    if (a === 'T') return `T${val}`
    if (a === 'V') return `V${val >> 3}.${val & 7}` // V 区位布尔
    if (['I', 'Q', 'M', 'SM'].includes(a)) return `${a}${val >> 3}.${val & 7}`
    if (a === 'L') return `L${val >> 3}.${val & 7}`
    if (a === 'C') return `C${val}`
    return `?(${a},${val})`
  }
  const suf = { 0x02: 'B', 0x04: 'W', 0x08: 'D' }[type] ?? '?'
  if (a === 'V') return `V${suf}${val}`
  if (a === 'SM') return `SM${suf}${val}`
  if (a === 'L') return `L${suf}${val}`
  if (a === 'C') return `C${suf}${val}`
  return `?t${type}(${a},${val})`
}

/** 指令实例操作数（02 00 type area addr 11B 对） */
function extractOperands(data, a, b) {
  const out = []
  for (let s = a; s < b - 12;) {
    const j = data.indexOf(0x02, s)
    if (j < 0 || j + 11 > b) break
    if (data[j + 1] !== 0x00) { s = j + 1; continue }
    const t = data[j + 2]
    if ([0x01, 0x02, 0x04, 0x08].includes(t) && j + 11 <= b) {
      const area = data.readUInt32LE(j + 3)
      const val = data.readUInt32LE(j + 7)
      if (AREA[area] !== undefined && val <= MAX_OP_VAL) {
        out.push(fmtOperand(t, area, val))
        s = j + 3
        continue
      }
    }
    s = j + 1
  }
  return out
}

/** 符号表（用户 + 系统）行：02 00 <len> <名> 00 01 02 00 01 <d1> <d2> */
function findSymbols(data, start, end, areaMap, smByteMode) {
  const rows = []
  for (let i = start; i < end - 8;) {
    if (data[i] === 0x02 && data[i + 1] === 0x00) {
      const ln = data[i + 2] | (data[i + 3] << 8)
      if (ln > 0 && ln < 60 && i + 4 + ln + 12 <= end) {
        const nb = data.subarray(i + 4, i + 4 + ln)
        if ([...nb].every(b => b === 0 || (b >= 0x20 && b < 0x7F) || b >= 0x81)) {
          const nm = gbk(nb)
          let j = i + 4 + ln
          if (data[j] === 0) j += 1
          if (data[j] === 0x01 && data[j + 1] === 0x02 && data[j + 2] === 0x00 && data[j + 3] === 0x01) {
            const d1 = data.readUInt32LE(j + 4)
            const d2 = data.readUInt32LE(j + 8)
            if (areaMap[d1] !== undefined) {
              const a = areaMap[d1]
              if (smByteMode) {
                rows.push({ name: nm, addr: d2 < 16 ? `SM0.${d2}` : `SMB${Math.floor(d2 / 8)}.${d2 % 8}` })
              } else {
                rows.push({ name: nm, addr: a === 'T' ? `T${d2}` : `${a}${d2 >> 3}.${d2 & 7}` })
              }
              i = j + 12
              continue
            }
          }
        }
      }
    }
    i += 1
  }
  return rows
}

/** V 区（用户变量）符号行：`02 00 <len:2> <名> 00 01 02 00 <type> <area:4> <addr:4>`
 *  二进制验证：type=1 bit(→Vx.y)/2 B/4 W/8 D；area=0x10 为 V 区。
 *  速比类变量（中文命名的 速比 / 实际速度 / 最高速度 等）只有这种行格式，findSymbols 的 M/I/Q 行不覆盖。 */
function findVSymbols(data, start, end) {
  const rows = []
  for (let i = start; i < end - 24;) {
    if (data[i] === 0x02 && data[i + 1] === 0x00) {
      const ln = data.readUInt16LE(i + 2)
      if (ln > 0 && ln < 40 && data[i + 4 + ln] === 0 && data[i + 5 + ln] === 0x01 && data[i + 6 + ln] === 0x02 && data[i + 7 + ln] === 0x00) {
        const t = data[i + 8 + ln]
        if ([1, 2, 4, 8].includes(t)) {
          const area = data.readUInt32LE(i + 9 + ln)
          const val = data.readUInt32LE(i + 13 + ln)
          if (area === 0x010) {
            const nm = gbk(data.subarray(i + 4, i + 4 + ln)).trim()
            rows.push({ name: nm, addr: t === 1 ? `V${val >> 3}.${val & 7}` : `V${({ 2: 'B', 4: 'W', 8: 'D' })[t]}${val}` })
            i = i + 17 + ln
            continue
          }
        }
      }
    }
    i += 1
  }
  return rows
}

/** 未接线变量扫描：有符号名、但程序区 0 次引用的变量。
 *  回答"XX 功能为什么没生效/屏上显示不变"类问题的第一嫌疑就是它——变量表里有名字，程序里根本没有操作数引用
 *  （典型形态：调好的系数/补偿值在符号表里有名，程序里 0 引用）。
 *  判定：字节级精确匹配操作数编码 `02 00 <type> <area:4LE> <addr:4LE>`，只在程序区（符号表区之前）计数。
 *  ⚠️ 符号表条目尾部本身就是同一段字节串（名字行 `... 00 01 02 00 08 10 00 00 00 <addr> ...`），
 *  必须排除符号表区，否则每个变量都会误报"已引用"。 */


/** 操作数类型码 → 宽度字母（X=位 B=字节 W=字 D=双字） */
const OPS_TYPES = { 0x01: 'X', 0x02: 'B', 0x04: 'W', 0x08: 'D' }

// 合法操作数的地址必然落在 PLC 地址空间内（S7-200 SMART 最大 V 区 10240 B、I/Q 各 1280 B，
// 折成 val 远小于 1 MiB）。超过这个上界就说明那 11 字节是巧合对齐出来的假操作数：
// 实测五个工程的残留全是 ?t2(I,1114112) / ?t2(I,1441792)（= 0x110000 / 0x160000），
// 来自符号表/索引区尾部被块区间覆盖后撞上 02 00 02 01 00 00 .. 的字节形态。
// 这是补上「合法地址必须落在地址空间内」这条本来就该有的校验，不是按值过滤噪声。
const MAX_OP_VAL = 0xFFFFF

function extractOpsStream(data, a, b) {
  const out = []
  for (let s = a; s < b - 11;) {
    if (data[s] === 0x02 && data[s + 1] === 0x00 && OPS_TYPES[data[s + 2]]) {
      const area = data.readUInt32LE(s + 3)
      const val = data.readUInt32LE(s + 7)
      // ⚠️ 必须按 AREA 白名单过滤（与 extractOperands 同口径）：盒元数据/参数表里也有
      // 02 00 <type> <4B> <4B> 形态（实测 area=0x20000 / 0xb06 / 0x1000 等），不过滤会让
      // 每个块多出 5–7% 的"未知区操作数"（中央供料 201/2706、骅国 203/4062）。
      // 对照：records 走 extractOperands 且有白名单，垃圾恒 0 —— 差异就在这里。
      if (AREA[area] === undefined) { s += 1; continue }
      // 地址越界 = 假操作数（见 MAX_OP_VAL 处）；与 extractOperands 同口径。
      if (val > MAX_OP_VAL) { s += 1; continue }
      const f = fmtOperand(data[s + 2], area, val)
      if (f && f !== '未连接') { out.push(f); s += 3; continue }
    }
    s += 1
  }
  return out
}

/** 库块/用户库块接口变量名：模式 02 00 <len u8> <名> */
function findInterface(data, a, b) {
  const rows = []
  for (let s = a; s < b - 20;) {
    if (data[s] === 0x02 && data[s + 1] === 0x00) {
      const ln = data[s + 2]
      if (ln > 0 && ln <= 24 && s + 3 + ln <= b) {
        const nm = gbk(data.subarray(s + 3, s + 3 + ln))
        if (/^[\u4e00-\u9fa5A-Za-z_][\u4e00-\u9fa5A-Za-z0-9_]{0,23}$/.test(nm)) {
          rows.push({ off: s, name: nm })
          s += 3 + ln
          continue
        }
      }
    }
    s += 1
  }
  return rows
}

/** 符号表区起始（旧版工程 hardcode 约定），新版工程用动态探测兜底 */
const SYMS_START = 0x64600
const SYS_SYMS_START = 0x65E1E
const SYMS_END = 0x6AA50

/** 符号表行允许的 area（I/Q/V/M/T/SM），其余（库接口 0x7D0 等）不是符号表 */
const SYM_AREAS = new Set([0x01, 0x02, 0x10, 0x20, 0x40, 0x200])

/** 符号表区动态探测：V2.4+ 保存的 .smart 符号表偏移不再固定 0x64600，
 *  hardcode 越界/落空会让用户表与系统表全解空（验证偏移可达 0x49A85）。
 *  返回 {start, sysStart, end}；解不出（<2 行）返回 null 由调用方回退 hardcode。 */
function findSymRange(data) {
  const rows = []
  for (let i = 0; i < data.length - 8; i++) {
    if (data[i] === 0x02 && data[i + 1] === 0x00) {
      const ln = data[i + 2] | (data[i + 3] << 8)
      if (ln > 0 && ln < 60 && i + 4 + ln + 12 <= data.length) {
        let j = i + 4 + ln
        if (data[j] === 0) j += 1
        // type 段不限于位（0x01）：V 区字/双字符号（VW/VD）该字节为 0x04/0x08，结构同为
        // `01 02 00 <type> <area:4> <addr:4>`。原判据只认 0x01，会把符号表开头几条 V 区符号
        // 排除在探测之外 —— 起点被定到第一条「位」符号，前面的 VW/VD 符号（验证：画面跳转=VW2000）整条丢失。
        if (data[j] === 0x01 && data[j + 1] === 0x02 && data[j + 2] === 0x00 && [0x01, 0x02, 0x04, 0x08].includes(data[j + 3])) {
          const d1 = data.readUInt32LE(j + 4)
          if (SYM_AREAS.has(d1)) {
            rows.push({ off: i, d1 })
            i = j + 11
          }
        }
      }
    }
  }
  if (rows.length < 2) return null
  const sysRow = rows.find(r => r.d1 === 0x200)
  return { start: rows[0].off, sysStart: (sysRow ?? rows[rows.length - 1]).off, end: rows[rows.length - 1].off + 0x400 }
}



// ───────────────────────── 数据块（DB）读取 ─────────────────────────

/** DB 值条目里 type 字节的宽度字母（与程序区 OPS_TYPES 同码） */
const DB_TYPES = { 0x01: 'X', 0x02: 'B', 0x04: 'W', 0x08: 'D' }
/** DB 值条目只落 V 区（area 恒 0x10） */
const DB_AREA = 0x10

/** 数据页名记录：`05 00 <len:u16LE> <名 GBK>` 后跟 ≥8 个 0 字节。
 *  页名是**数据页的唯一分界**：每页的值表区间 = 本页名起点 → 下一页名起点（末页到文件尾）。
 *  早期实现硬编码 0x74000 当数据块起点，换工程/换版本即失效；页名分段不需要任何魔数。
 *  实测四样本（q1 / 中央供料 / 骅国 / 天海合聚 / 考题6路）恒为 2 页：参数设定 + 编号。 */
function findDataPages(data) {
  const pages = []
  for (let i = 0; i + 6 < data.length; i++) {
    if (data[i] !== 0x05 || data[i + 1] !== 0x00) continue
    const nl = data.readUInt16LE(i + 2)
    if (nl < 1 || nl > 40 || i + 4 + nl > data.length) continue
    const nm = gbk(data.subarray(i + 4, i + 4 + nl))
    if (!/^[\u4e00-\u9fa5A-Za-z0-9_]+$/.test(nm)) continue
    let z = 0
    for (let j = i + 4 + nl; j < Math.min(i + 4 + nl + 20, data.length); j++) {
      if (data[j] === 0) z += 1
      else break
    }
    if (z < 8) continue
    pages.push({ off: i, name: nm })
  }
  return pages
}

/** 注释路 A —— 文本表：`<id:u16LE> 02 02 <u32> 00 <len:u16LE> <text GBK>`。
 *  ⚠️ len 在 i+9、正文从 i+11 起（早先误用 i+8/i+10 直接得到 0 条）。
 *  返回 Map<id, text>；值条目的注释 id = `readUInt16LE(vj+7) - 1`（**必须减一**，
 *  否则整表错位一条：VW112 会取到 VW114 的注释）。 */
function extractDbTextTable(data, a, b) {
  const m = new Map()
  for (let i = a; i + 12 < b; i++) {
    if (data[i + 2] !== 0x02 || data[i + 3] !== 0x02 || data[i + 8] !== 0x00) continue
    const id = data.readUInt16LE(i)
    const len = data.readUInt16LE(i + 9)
    if (len < 2 || len > 400 || i + 11 + len > b) continue
    const t = gbk(data.subarray(i + 11, i + 11 + len))
    // 字符集：中文/字母数字/常用标点，**必须含 `~` `=` `'`** ——
    // "原料选择(0=不选任何截料阀;1~N=选本风机侧第 N 个截料阀)" 这类注释含 `~` 与 `=`，
    // 收紧时整条被丢弃，下游只能退回被截断的定义行（VW118 从完整注释变成 "料斗1-1　原料选择(1~16)…"）。
    // 但**不能**宽到 /[^\u0000-\u001f]/：那样页内的乱码串会先占住同一个 id（先到先得），
    // 反而把正确注释挤掉（实测占比从 103 掉到 95、VW112 退回截断版）。
    if (!/^[\u4e00-\u9fa5A-Za-z0-9#()（），,:：;；.。/~=+'\-\s]+$/.test(t)) continue
    if (!m.has(id)) m.set(id, t)
  }
  return m
}

/** 注释路 B —— 变量定义行：
 *  `02 00 <nameLen:u16LE> <名 GBK> 00 01 02 00 <type> <area:u32LE> <addr:u32LE> … 00 <cmtLen:u16LE> <注释 GBK>`。
 *  返回 Map<"type:area:addr", {name, comment}>。两路**互补**（实测 q1：文本表 75 / 定义行 88 /
 *  双无 17，那 17 条在 MicroWIN 里本来也没有注释）。 */
function extractDbDefRows(data) {
  const m = new Map()
  for (let i = 0; i + 20 < data.length; i++) {
    if (data[i] !== 0x02 || data[i + 1] !== 0x00) continue
    const nl = data.readUInt16LE(i + 2)
    if (nl < 1 || nl > 40) continue
    const p = i + 4 + nl
    if (p + 24 > data.length) continue
    if (data[p] !== 0 || data[p + 1] !== 1 || data[p + 2] !== 2 || data[p + 3] !== 0) continue
    const t = data[p + 4]
    if (![0x01, 0x02, 0x04, 0x08].includes(t)) continue
    const area = data.readUInt32LE(p + 5)
    const addr = data.readUInt32LE(p + 9)
    const q = p + 21
    if (q + 3 > data.length || data[q] !== 0) continue
    const cl = data.readUInt16LE(q + 1)
    if (cl > 300 || q + 3 + cl > data.length) continue
    const name = gbk(data.subarray(i + 4, i + 4 + nl))
    if (!/^[\u4e00-\u9fa5A-Za-z_]/.test(name) || /[\u0000-\u001f]/.test(name)) continue
    const key = `${t}:${area}:${addr}`
    if (!m.has(key)) m.set(key, { name, comment: gbk(data.subarray(q + 3, q + 3 + cl)) })
  }
  return m
}

/** 读数据块：返回每页的名字、值条目（地址/类型/初值/注释）。
 *  值条目 = `02 00 <type> 10 00 00 00 <addr:u32LE>` + **向后搜最近的 `02 01`**（窗口 50 字节）。
 *  ⚠️ 不要假设固定头长：17 字节头 → 0 条；16 字节头 + 严格首字节 → 59 条且 11 条值错；
 *  首字节 == 0x01 → 152 条但 76 条读成 0。只有「逐条向后搜 02 01」在 q1 上与 MicroWIN 导出的
 *  108 行**逐条一致（0 不符 0 缺）**。
 *  ⚠️ 字节页（type=0x02，如「编号」VB4000='1'）的值不在 02 01 里：形态是
 *  `01 <ASCII 字符> <len:u16LE>` 紧贴在 02 01 之前（vj-4 = 0x01、vj-3 = 字符）。
 * @returns {Array<{name:string, values:Array<{addr:string,type:string,value:number|string,comment:string,name:string}>}>}
 */
export function readSmartDataBlocks(input) {
  const raw = Buffer.isBuffer(input) ? input : readFileSync(input)
  const { data } = decodeContainer(raw)
  const pages = findDataPages(data)
  const defs = extractDbDefRows(data)
  const out = []
  for (let k = 0; k < pages.length; k++) {
    const a = pages[k].off
    const b = k + 1 < pages.length ? pages[k + 1].off : data.length
    // ⚠️ 文本表必须**按页分段**扫描：两页的注释 id 各自从 7 起独立编号
    // （q1：参数设定 id=7「料斗1-1 吸料时间…」/ 编号 id=7「料斗1-1 编号…」）。
    // 全文只建一张表会让后一页整页取到前一页的注释。
    const texts = extractDbTextTable(data, a, b)
    const values = []
    for (let i = a; i + 36 < b; i++) {
      if (data[i] !== 0x02 || data[i + 1] !== 0x00) continue
      const t = data[i + 2]
      if (DB_TYPES[t] === undefined) continue
      if (data.readUInt32LE(i + 3) !== DB_AREA) continue
      const addrNum = data.readUInt32LE(i + 7)
      let vj = -1
      for (let j = i + 11; j < Math.min(i + 50, b - 5); j++) {
        if (data[j] === 0x02 && data[j + 1] === 0x01) { vj = j; break }
      }
      if (vj < 0) continue
      // 注释 id 的**位置随值是否为零而变**（值非零时 `02 01` 标记靠后 9 字节）：
      //   · 值非零：`02 01 <val:u32> 00 <id+1:u16> 02 01 …`  ⇒ id+1 在 vj+7
      //   · 值为零：`01 01 <id+1:u16> … 02 01 <0:u32>`    ⇒ id+1 在 vj-2
      // 两个候选都算一遍，**取文本表里真实存在的那个**（自校验，不靠猜）。
      // ⚠️ 只看 vj+7 会让 VW112/VW114 靠巧合对上、VW116 起的整批注释全丢（33 条）；
      // 只看 vj-2 则反过来丢掉非零值那一半。都**必须减一**：id 是 1-based、文本表 0-based。
      // 字节页（type=0x02，「编号」页的 VB）的值不是 u32，而是
      // `<len:1> <chars…> [00] <id+1:u16>` 紧贴在 02 01 之前。
      // len 固定在 `i + 33`（11 字节值条目头 + 22 字节固定头，五样本 100% 吻合）。
      // ⚠️ 早先按 `data[vj-4] === 0x01` 判单字符，只认得出 len=1 的值；两位数的
      // 最后一条（q1 "16" / 骅国 "40" / 天海 "24" / 考题 "30"）被当成 u32 读成垃圾，
      // id 又落在 vj-2 的 0 上 ⇒ 每个样本恒定漏掉最后一条注释。
      let value = data.readUInt32LE(vj + 2)
      let charVal = null
      const base = i + 33
      if (t === 0x02 && base + 1 <= b && base + 1 + data[base] <= vj) {
        const slen = data[base]
        const cs = data.subarray(base + 1, base + 1 + slen)
        if (slen >= 1 && slen <= 4 && cs.length === slen && [...cs].every((c) => c >= 0x20 && c <= 0x7e)) {
          charVal = cs.toString('latin1')
          value = charVal
        }
      }
      // 注释 id 的位置分两种，由「值是否落在 02 01 之后」决定：
      //   · 字符值（`01 <字符> <id+1>` 在 02 01 之前）或数值 0（`… <id+1> <0:u32> 02 01`）
      //     ⇒ id+1 在 **vj-2**
      //   · 非零数值（`02 01 <val:u32> 00 [00] <id+1:u16>`）⇒ id+1 在 **vj+7 或 vj+8**
      //     （VW112=10 → vj+7 得 8；VW3960=10 → 中间多一个 0 字节，vj+8 才得 0x73=115）
      // ⇒ 非零数值在 vj+6…vj+9 里按顺序取第一个**在文本表里真实存在**的 id（自校验，容忍变长）。
      // ⚠️ 窗口不能放宽到 vj-3 起：那样会先撞上相邻变量的 id（VW112 会错取到 id=9 的补风时间），
      // 实测把 10 条注释搞错。
      let cmtId = -1
      if (charVal !== null) {
        // 字符值：id+1 紧跟 chars 之后；两位数的最后一条还夹一个 00 终止符，
        // k=0/k=1 各试一次，取第一个**在文本表里真实存在**的 id（自校验，不靠猜）。
        for (let k = 0; k <= 1; k++) {
          const cand = data.readUInt16LE(base + 1 + charVal.length + k) - 1
          if (texts.has(cand)) { cmtId = cand; break }
        }
      } else if (value === 0) {
        cmtId = data.readUInt16LE(vj - 2) - 1
      } else {
        for (let off = 6; off <= 9; off++) {
          const cand = data.readUInt16LE(vj + off) - 1
          if (texts.has(cand)) { cmtId = cand; break }
        }
      }
      const def = defs.get(`${t}:${DB_AREA}:${addrNum}`)
      // 文本表优先：它与 MicroWIN 导出逐字一致；定义行常被截断（骅国 VW112 定义行只有
      // "吸料时间(秒)"，缺了 "料斗1-1 " 前缀）。两路都缺则留空串。
      const comment = texts.get(cmtId) ?? (def && def.comment) ?? ''
      values.push({
        addr: `V${DB_TYPES[t]}${addrNum}`,
        type: DB_TYPES[t],
        value,
        comment,
        name: def ? def.name : '',
      })
    }
    out.push({ name: pages[k].name, values })
  }
  return out
}

// ───────────────────────── 对外 API ─────────────────────────

/**
 * 读一个 .smart / .smartlib，返回程序结构（不落盘）。
 * @param {Buffer|string} input  .smart 文件字节，或文件路径
 * @returns {{projName:string, innerVer:string, container:{kind:string,version:string,innerBytes:number},
 *            pous:Array<{name:string,off:number}>, records:Array, blockStreams:Array,
 *            userSyms:Array, sysSyms:Array, textMap:Array}}
 */
export function readSmartProgram(input) {
  const raw = Buffer.isBuffer(input) ? input : readFileSync(input)
  const { kind, version, want, data } = decodeContainer(raw)
  const projName = gbk(data.subarray(0x30, 0x36)).replace(/\0/g, '')
  const innerVer = gbk(data.subarray(0x15, 0x2d)).split('\0')[0]
  const pous = findPous(data)
  const blockNames = new Set(pous.map((p) => p.name))

  // 指令序列（与插件 parseSmartOnce 一致）
  const heads = findHeads(data)
  const records = []
  for (let k = 0; k < heads.length; k++) {
    const off = heads[k]
    let nxt = heads[k + 1] ?? off + 0x1000
    for (const { off: poff } of pous) { if (poff > off) { nxt = Math.min(nxt, poff); break } }
    const instr = findName(data, off, nxt, blockNames)
    const operands = extractOperands(data, off, nxt)
    let pou = '(文件头)'
    for (const { off: poff, name: pnm } of pous) { if (poff <= off) pou = pnm; else break }
    records.push({ off: `0x${off.toString(16).toUpperCase().padStart(6, '0')}`, pou, instr, operands })
  }

  // 符号表区：先试硬编码（旧版工程），落空则动态探测（V2.4+ 保存的文件偏移会变）
  let sym = { start: SYMS_START, sysStart: SYS_SYMS_START, end: SYMS_END }
  const hardStart = Math.min(SYMS_START, data.length)
  const hardEnd = Math.min(SYMS_END, data.length)
  const PROBE_AREAS = { 0x01: 'I', 0x02: 'Q', 0x20: 'M', 0x40: 'T', 0x200: 'SM' }
  if (hardStart >= data.length || findSymbols(data, hardStart, hardEnd, PROBE_AREAS, false).length === 0) {
    const dyn = findSymRange(data)
    if (dyn) sym = dyn
  }

  // G67 重切指令记录：必须在 sym 区间探测之后 —— 尾块（初始化等）的右边界不用 sym.start
  // 截断时，会把符号表/数据区的字节当成操作数（实测天海合聚初始化一块吃进 1098 个假操作数，
  // 真值 132 个）。切分判据也不再只用 findHeads（见 refineHeads 注释）。
  // 单条记录的操作数上限：S7-200 指令最多 5 个操作数，超过 24 个只可能是块尾把
  // 后续表区当成了程序（实测中央供料初始化块末尾一条吞进 675 个连续 I0.x）。
  const MAX_OPS_PER_REC = 24
  records.length = 0
  const pushRec = (off, nxt, pouName) => {
    const all = extractOperands(data, off, nxt)
    records.push({
      off: `0x${off.toString(16).toUpperCase().padStart(6, '0')}`,
      pou: pouName,
      instr: findName(data, off, nxt, blockNames),
      operands: all.length > MAX_OPS_PER_REC ? all.slice(0, MAX_OPS_PER_REC) : all,
      ...(all.length > MAX_OPS_PER_REC ? { truncatedOps: all.length } : {}),
    })
  }
  const firstPou = pous.length ? pous[0].off : data.length
  {
    const hs = findHeads(data).filter((x) => x < firstPou)
    for (let k = 0; k < hs.length; k++) pushRec(hs[k], hs[k + 1] ?? firstPou, '(文件头)')
  }
  for (let k = 0; k < pous.length; k++) {
    const a = pous[k].off
    const next = k + 1 < pous.length ? pous[k + 1].off : data.length
    const edge = sym.start > a ? Math.min(next, sym.start) : next
    const hs = refineHeads(data, a, edge)
    for (let t = 0; t < hs.length; t++) pushRec(hs[t], t + 1 < hs.length ? hs[t + 1] : edge, pous[k].name)
  }

  const blockStreams = []
  for (let k = 0; k < pous.length; k++) {
    const a = pous[k].off
    const next = k + 1 < pous.length ? pous[k + 1].off : data.length
    // 符号表起点只在它确实位于本块之后时才作为右边界；硬编码 SYMS_START=0x64600 会落在
    // 真实工程中间（中央供料：BCD_I 段 0x654D2..0x663DE 整个跨过 0x64600），
    // 直接 Math.min 会把最后几个块截成空区间 —— 实测 BCD_I / read_RTC / 初始化 三块 ops 全 0。
    const b = sym.start > a ? Math.min(next, sym.start) : next
    blockStreams.push({ name: pous[k].name, ops: extractOpsStream(data, a, b) })
  }

  const userSyms = findSymbols(data, sym.start, sym.end, PROBE_AREAS, false)
  for (const s of findVSymbols(data, sym.start, sym.end)) {
    if (!userSyms.some((u) => u.addr === s.addr && u.name === s.name)) userSyms.push(s)
  }
  const sysSyms = findSymbols(data, sym.sysStart, sym.end, { 0x200: 'SM' }, true)

  return {
    projName,
    innerVer,
    container: { kind, version, innerBytes: want ?? data.length },
    pous,
    records,
    blockStreams,
    userSyms,
    sysSyms,
    textMap: extractTexts(data),
  }
}

/**
 * 只取符号表（名字 ↔ 地址）。最常用的一条。
 * @returns {Array<{name:string, addr:string}>}
 */
export function readSmartSymbols(input) {
  const { userSyms, sysSyms } = readSmartProgram(input)
  return { userSyms, sysSyms }
}

/**
 * 块清单：块名 + 该块的指令操作数字符串序列。
 * @returns {Array<{name:string, ops:string[], instrCount:number}>}
 */
export function readSmartBlocks(input) {
  const { blockStreams, records } = readSmartProgram(input)
  return blockStreams.map((b) => ({
    name: b.name,
    ops: b.ops,
    instrCount: records.filter((r) => r.pou === b.name).length,
  }))
}

export default { readSmartProgram, readSmartSymbols, readSmartBlocks, readSmartDataBlocks }


