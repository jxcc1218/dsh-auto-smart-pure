// lib/instructions.mjs
// ============================================================================
// 指令模块表 —— **一条梯形图指令 = 一条定义**(不是把几条指令绑在一起)。
//
// 为什么集中到这里(2026-12-16 主人建议 + 合并三处散表):
//   同一条指令原来有三份说法,各自独立、迟早打架:
//     1) lib/lad-svg.mjs 的 BOX_PINS   —— 画图要用的引脚名
//     2) lib/stl2lad.mjs 的 STL_TO_LAD / ARITH_FROM_STL / CALL_PIN_NAMES / timerMs —— 反推(STL→LAD)用
//     3) lib/lad2stl.mjs 的 LAD2STL     —— 正向生成(LAD 名→STL 名)用
//   现在三处都从这一张表派生:改一个指令只改这里一处。
//
// 字段:
//   lad    MicroWin 盒上显示的名字(如 I_DI / MUL_R / MOV_R)
//   stl    .awl 里的 STL 助记符;可以是数组(别名,如 MOV_DW: ['MOVDW','MOVD'])
//          null = 没有固定 STL 名(库块:靠 CALL SBRxx 调,见 LIBRARY_BLOCKS)
//   pins   { in:[...], out:[...] } —— 盒的引脚名(左进右出)。缺省时渲染器按操作数个数回退。
//   arith  true = STL 是累加器式两操作数(IN1, OUT),LAD 盒却是三引脚(IN1,IN2,OUT)
//   timer  true = 定时器盒:第一个操作数是**盒编号**(TON T160, 15 的 T160),画在盒正上方
//   kind   'bit' 位逻辑 / 'box' 盒 / 'call' 库块 / 'ctl' 程序控制
//
// ⚠️ 操作数顺序(手册 9.8,别写反):
//   LAD  ADD_I = IN1 + IN2 = OUT ;  STL  +I IN1, OUT = OUT + IN1(OUT 既是第二源也是结果)
//   LAD  SUB_I = IN1 - IN2 = OUT ;  STL  -I IN1, OUT = OUT - IN1  ⚠️ 反向
//   LAD  MUL_I = IN1 * IN2 = OUT ;  STL  *I IN1, OUT = OUT * IN1
//   LAD  DIV_I = IN1 / IN2 = OUT ;  STL  /I IN1, OUT = OUT / IN1  ⚠️ 反向
// ============================================================================

const ARITH3 = { in: ['EN', 'IN1', 'IN2'], out: ['ENO', 'OUT'] }
const MOVE2 = { in: ['EN', 'IN'], out: ['ENO', 'OUT'] }
const CONV2 = { in: ['EN', 'IN'], out: ['ENO', 'OUT'] }
const TIMER = { in: ['IN', 'PT'], out: [] }
const COUNTER = { in: ['CU', 'R', 'PV'], out: [] }

// slots = 「数据框」要填的槽位,顺序**必须**与渲染器(valsOf)的 operands 约定一致:
//   算术族/转换/传送:MUL_R 的 operands 是 [IN1,IN2,OUT](渲染器会补 EN 空槽)
//   库块(MBUS_*):operands 含 EN/First 空槽 —— 因为渲染器按 pins.in 的索引取输出值
//   null = 由能流/条件树填,数据框不填
const ARITH_SLOTS = ['IN1', 'IN2', 'OUT']
const MOVE_SLOTS = ['IN', 'OUT']

const B = (stl, pins, slots) => ({ stl, pins, kind: 'box', slots })
const A = (stl) => ({ stl, pins: ARITH3, kind: 'box', arith: true, slots: ARITH_SLOTS })
const T = (stl, pins) => ({ stl, pins, kind: 'box', timer: true, slots: ['PT'] })
const C = (stl, pins) => ({ stl, pins, kind: 'box', counter: true, slots: ['PV'] })

export const INSTRUCTIONS = {
  // ---- 位逻辑(不是盒,没有引脚) ----
  LD: { stl: 'LD', kind: 'bit' }, LDN: { stl: 'LDN', kind: 'bit' },
  A: { stl: 'A', kind: 'bit' }, AN: { stl: 'AN', kind: 'bit' },
  O: { stl: 'O', kind: 'bit' }, ON: { stl: 'ON', kind: 'bit' },
  ALD: { stl: 'ALD', kind: 'bit' }, OLD: { stl: 'OLD', kind: 'bit' },
  LPS: { stl: 'LPS', kind: 'bit' }, LRD: { stl: 'LRD', kind: 'bit' }, LPP: { stl: 'LPP', kind: 'bit' },
  EU: { stl: 'EU', kind: 'bit' }, ED: { stl: 'ED', kind: 'bit' },
  '=': { stl: '=', kind: 'bit' }, '=I': { stl: '=I', kind: 'bit' },
  S: { stl: 'S', kind: 'bit' }, R: { stl: 'R', kind: 'bit' },

  // ---- 定时器(编号画在盒顶,时基由编号决定) ----
  TON: T('TON', TIMER),
  TOF: T('TOF', TIMER),
  TONR: T('TONR', TIMER),

  // ---- 计数器 ----
  // 编号(Cxxx)走 topLabel,PV 是唯一数据操作数(STL `CTU Cxxx, PV`;CU/R 由栈给)
  CTU: C('CTU', COUNTER),
  CTD: C('CTD', { in: ['CD', 'LD', 'PV'], out: [] }),
  CTUD: C('CTUD', { in: ['CU', 'CD', 'R', 'PV'], out: [] }),

  // ---- 传送 ----
  MOV_B: B('MOVB', MOVE2, MOVE_SLOTS),
  MOV_W: B('MOVW', MOVE2, MOVE_SLOTS),
  MOV_DW: B('MOVDW', MOVE2, MOVE_SLOTS),          // 实测导出名 MOVDW;别名见 stlAliases
  MOV_R: B('MOVR', MOVE2, MOVE_SLOTS),
  // 块传送/填充的 STL 参数顺序是 IN, OUT, N(与 LAD 显示顺序可能不同;slots 按 STL 顺序)
  BLKMOV_B: B('BMB', undefined, ['IN', 'OUT', 'N']),
  BLKMOV_W: B('BMW', undefined, ['IN', 'OUT', 'N']),
  BLKMOV_D: B('BMD', undefined, ['IN', 'OUT', 'N']),
  FILL_B: B('FILL', undefined, ['IN', 'OUT', 'N']),

  // ---- 数学(累加器式两操作数 ⇒ LAD 三引脚) ----
  ADD_I: A('+I'), SUB_I: A('-I'), MUL_I: A('*I'), DIV_I: A('/I'),
  ADD_DI: A('+D'), SUB_DI: A('-D'), MUL_DI: A('*D'), DIV_DI: A('/D'),
  ADD_R: A('+R'), SUB_R: A('-R'), MUL_R: A('*R'), DIV_R: A('/R'),

  // ---- 转换 ----
  B_I: B('BTI', CONV2, MOVE_SLOTS),
  I_B: B('ITB', CONV2, MOVE_SLOTS),
  I_DI: B('ITD', CONV2, MOVE_SLOTS),
  DI_I: B('DTI', CONV2, MOVE_SLOTS),
  DI_R: B('DTR', CONV2, MOVE_SLOTS),
  ROUND: B('ROUND'),
  TRUNC: B('TRUNC'),
  SEG: B('SEG'),
  // 就地转换:STL 只写一个操作数 `BCDI OUT`/`IBCD OUT`,LAD 数据框的 IN 必须与 OUT 同址
  BCD_I: { stl: 'BCDI', kind: 'box', slots: ['IN', 'OUT'], inPlace: true },
  I_BCD: { stl: 'IBCD', kind: 'box', slots: ['IN', 'OUT'], inPlace: true },

  // ---- 表 / 时钟 ----
  ATT: B('ATT', undefined, ['DATA', 'TBL']),
  FIFO: B('FIFO', undefined, ['TBL', 'DATA']),
  LIFO: B('LIFO', undefined, ['TBL', 'DATA']),
  READ_RTC: B('TODR', undefined, ['T']),
  SET_RTC: B('TODW', undefined, ['T']),

  // ---- 移位 / 循环移位 ----
  SHL_B: B('SLB'), SHR_B: B('SRB'),
  SHL_W: B('SLW'), SHR_W: B('SRW'),
  SHL_DW: B('SLD'), SHR_DW: B('SRD'),
  ROL_B: B('RLB'), ROR_B: B('RRB'),
  ROL_W: B('RLW'), ROR_W: B('RRW'),
  ROL_DW: B('RLD'), ROR_DW: B('RRD'),

  // ---- 递增递减 ----
  INC_B: B('INCB'), DEC_B: B('DECB'),
  INC_W: B('INCW'), DEC_W: B('DECW'),
  INC_DW: B('INCD'), DEC_DW: B('DECD'),

  // ---- 字逻辑 ----
  // 与数学族同为累加器式两操作数 STL(IN2, OUT ⇒ OUT=OUT op IN2),LAD 是三引脚盒
  WAND_B: A('ANDB'), WOR_B: A('ORB'), WXOR_B: A('XORB'),
  WAND_W: A('ANDW'), WOR_W: A('ORW'), WXOR_W: A('XORW'),
  WAND_DW: A('ANDD'), WOR_DW: A('ORD'), WXOR_DW: A('XORD'),

  // ---- 取反 ----
  INV_B: B('INVB'), INV_W: B('INVW'), INV_DW: B('INVD'),

  // ---- 程序控制 ----
  CALL: { stl: 'CALL', pins: { in: ['EN'], out: [] }, kind: 'call' },
  END: { stl: 'END', kind: 'ctl' },
}

// STL 助记符的别名(同一个 LAD 名有多个 STL 写法时列在这里)
export const STL_ALIASES = {
  MOV_DW: ['MOVDW', 'MOVD'],   // 手册写 MOVD;MicroWIN 导出 MOVDW
}

// 库块(受保护,块体不导出):LAD 名 -> 它用哪个 CALL 目标 / 引脚名。
// 这些没有固定 STL 助记符 —— .awl 里看到的是 CALL SBRxx,靠调用方给的 callMap 对上名字。
export const LIBRARY_BLOCKS = {
  MBUS_CTRL: {
    pins: { in: ['EN', 'Mode', 'Baud', 'Parity', 'Port', 'Timeout'], out: ['Done', 'Error'] },
    // 索引 0(EN)由能流填;Mode 也可接条件(这里留作数据框槽位)
    slots: [null, 'Mode', 'Baud', 'Parity', 'Port', 'Timeout', 'Done', 'Error'],
  },
  MBUS_MSG: {
    pins: { in: ['EN', 'First', 'Slave', 'RW', 'Addr', 'Count', 'DataPtr'], out: ['Done', 'Error'] },
    // EN 与 First 都由能流/条件树填 ⇒ 前两个槽位留空
    slots: [null, null, 'Slave', 'RW', 'Addr', 'Count', 'DataPtr', 'Done', 'Error'],
  },
}

// ── 派生视图 ──────────────────────────────────────────────

/** 每个 STL 别名 → LAD 显示名(含库块无别名) */
export const STL_TO_LAD = (() => {
  const m = {}
  for (const [lad, def] of Object.entries(INSTRUCTIONS)) {
    const list = [].concat(def.stl || [], STL_ALIASES[lad] || [])
    for (const s of list) if (s) m[s] = lad
  }
  return m
})()

/** 累加器式两操作数 STL 名 → LAD 名(如 '*R' -> 'MUL_R') */
export const ARITH_FROM_STL = (() => {
  const m = {}
  for (const [lad, def] of Object.entries(INSTRUCTIONS)) {
    if (!def.arith) continue
    for (const s of [].concat(def.stl || [])) m[s] = lad
  }
  return m
})()

/** LAD 名 → STL 名(正向生成用;不在表里的原样返回) */
export const LAD2STL = (() => {
  const m = {}
  for (const [lad, def] of Object.entries(INSTRUCTIONS)) {
    const s = Array.isArray(def.stl) ? def.stl[0] : def.stl
    if (s) m[lad] = s
  }
  return m
})()

/** 定时器盒的 LAD 名集合 */
export const TIMER_BOX_NAMES = Object.entries(INSTRUCTIONS).filter(([, d]) => d.timer).map(([k]) => k)

/** 按助记符(LAD 名或 STL 名都行)查引脚;查不到返回 null(渲染器再按操作数个数回退) */
export function pinsOfMnemonic(mn) {
  if (!mn) return null
  const lad = INSTRUCTIONS[mn] ? mn : STL_TO_LAD[mn]
  if (lad) {
    if (INSTRUCTIONS[lad] && INSTRUCTIONS[lad].pins) return INSTRUCTIONS[lad].pins
    if (LIBRARY_BLOCKS[lad]) return LIBRARY_BLOCKS[lad].pins
  }
  if (LIBRARY_BLOCKS[mn]) return LIBRARY_BLOCKS[mn].pins
  return null
}

/** 库块的完整引脚名序列(EN 在前):CALL 参数表按这个位置对上引脚名 */
export function callPinNames(libName) {
  const b = LIBRARY_BLOCKS[libName]
  if (!b) return null
  return [].concat(b.pins.in, b.pins.out)
}

/** 定时器时基由编号决定(TON/TOF 与 TONR 分组不同) —— 依据 c038 卡 p437-438 */
export function timerMs(mn, t) {
  const n = Number(String(t || '').replace(/^T/i, ''))
  if (!Number.isFinite(n)) return ''
  if (mn === 'TONR') {
    if (n === 0 || n === 64) return '1 ms'
    if ((n >= 1 && n <= 4) || (n >= 65 && n <= 68)) return '10 ms'
    if ((n >= 5 && n <= 31) || (n >= 69 && n <= 95)) return '100 ms'
    return ''
  }
  if (n === 32 || n === 96) return '1 ms'
  if ((n >= 33 && n <= 36) || (n >= 97 && n <= 100)) return '10 ms'
  if ((n >= 37 && n <= 63) || (n >= 101 && n <= 255)) return '100 ms'
  return ''
}

// ── 「数据框」:按引脚名填值,自动排成 STL 操作数顺序 ──────────────
//
// 用途:生成程序时不用记引脚顺序,直接写
//   box('MUL_R', { IN1: 'VD7424', IN2: '0.1', OUT: 'VD7424' })
// ⇒ { mnemonic: 'MUL_R', operands: ['VD7424', '0.1', 'VD7424'] }   (EN/ENO 是能流,不填)
//
// 规则:
//   - 只认该指令 pins.in / pins.out 里列出的名字;拼错/多余的名字直接抛错(不静默丢弃)
//   - EN / ENO 是能流引脚,不写进 operands(渲染时由触点链决定)
//   - 定时器盒的「编号」用 topLabel 传:box('TON', { topLabel: 'T160', IN: ..., PT: 15 })
//   - 缺失的引脚留空串 ''(渲染时就是空槽),但会把缺的引脚名放进 missing 供调用方检查
export function boxOf(name, fields = {}) {
  const def = INSTRUCTIONS[name] || null
  const lib = LIBRARY_BLOCKS[name] || null
  // 没显式声明 slots 的盒(移位/字逻辑/块传送…):按引脚表推导 —— 去掉 EN/ENO,
  // 顺序沿用渲染器的 operands 约定(输入在前、输出在后)
  const slots = (def && def.slots) || (lib && lib.slots) || (() => {
    const pins = (def && def.pins) || (lib && lib.pins)
    if (!pins) return null
    return [].concat(pins.in.filter((x) => x !== 'EN'), pins.out.filter((x) => x !== 'ENO'))
  })()
  if (!slots) throw new Error('instructions: 未知指令 ' + name)
  // 槽位里出现的是「数据框」能填的引脚;不在槽位里的引脚(EN/ENO 以及库块的条件型引脚如 First)
  // 只能留空 —— 它们由触点链/条件树填,给非空值就是错用。
  const dataPins = new Set(slots.filter(Boolean))
  const pins = (def && def.pins) || (lib && lib.pins) || { in: [], out: [] }
  const condPins = new Set([].concat(pins.in, pins.out).filter((x) => !dataPins.has(x)))
  for (const k of Object.keys(fields)) {
    if (k === 'topLabel' || k === 'footLabel') continue
    if (dataPins.has(k)) continue
    if (condPins.has(k)) {
      const v = fields[k]
      if (v != null && v !== '') throw new Error('instructions: ' + name + ' 的 ' + k + ' 是条件型引脚,不能用数据框填值(传空串即可)')
      continue
    }
    throw new Error('instructions: ' + name + ' 没有引脚 ' + k)
  }
  const operands = slots.map((pin) => {
    if (!pin) return ''
    const v = fields[pin]
    return v == null ? '' : v
  })
  const box = { kind: 'box', mnemonic: name, operands }
  if (def && def.timer && fields.topLabel) {
    box.topLabel = fields.topLabel
    const ms = timerMs(name, fields.topLabel)
    if (ms) box.footLabel = ms
  } else if (fields.topLabel) {
    box.topLabel = fields.topLabel
  }
  if (fields.footLabel) box.footLabel = fields.footLabel
  return box
}

export default { INSTRUCTIONS, STL_TO_LAD, ARITH_FROM_STL, LAD2STL, LIBRARY_BLOCKS, pinsOfMnemonic, callPinNames, timerMs, boxOf }
