// lib/system-block-checklist.mjs
// ============================================================================
// S7-200 SMART「系统块」配置 → 人读 .md 核对单(参考性交付物)。
//
// 背景(权威,勿臆测):MicroWIN SMART 的「系统块」只能在其 GUI 对话框配置、随 .smart
// 工程保存、并经通信「下载/上传到 CPU」——**没有可被 MicroWIN 导入的 ASCII 文本文件**,
// 也不能像符号表那样剪贴板粘贴(见 docs/deliverables-definition.md §5、官方帮助「系统块」页)。
// 因此本模块产出的**不是**可导入 MicroWIN 的文件,而是给主人照着 MicroWIN「系统块」对话框
// 逐项填写的一份**人读核对单**。调用方/文档必须如实标注「参考性 / 需人工在 MicroWIN GUI 填」。
//
// 字段来源(均已在官方帮助解包 _chm_out2 逐页核实):
//   系统块总览 ..................... 32193619979.htm(cpu 型号/固件)
//   组态数字量输入(滤波+脉冲捕捉) .. 31964389259.htm
//   组态数字量输出(冻结/替换) ...... 31964379019.htm
//   组态保持范围(V/M/T/C, 容量随型号) 31964348299.htm
//   组态系统安全(密码级 1-4/写限制) . 31964376459.htm
//   —— 只有本文列出的这些"核心组"是可配置项;系统块选项随所选 CPU 型号而不同,
//      spec 里没填的节点,核对单就不渲染对应小节,不臆造默认。
// ============================================================================

// 允许的安全密码级别(官方:1 完全 / 2 读取 / 3 最低 / 4 不允许上传)
const PASSWORD_LEVELS = { 1: '完全权限', 2: '读取权限', 3: '最低权限', 4: '不允许上传' }

// CPU 型号 → 保持性存储器容量上限(官方 31964348299.htm)
const RETAIN_CAPACITY = {
  // CR 经济型(不支持扩展模块/信号板)
  'CPU CR20s': '2 KB', 'CPU CR30s': '2 KB', 'CPU CR40s': '2 KB', 'CPU CR60s': '2 KB',
  // SR/ST 标准型(带继电器/晶体管输出,支持扩展)
  'CPU SR20': '12 KB', 'CPU ST20': '12 KB', 'CPU SR30': '12 KB', 'CPU ST30': '12 KB',
  'CPU SR40': '12 KB', 'CPU ST40': '12 KB', 'CPU SR60': '12 KB', 'CPU ST60': '12 KB',
}

// 官方数字量输入滤波:前 14 点(I0.0-I0.7,I1.0-I1.5)支持扩展档;其余只支持限定档(6.4/12.8/不过滤)
const INPUT_FILTER_LIMITED = ['6.4 ms', '12.8 ms', '不过滤']
const INPUT_FILTER_EXTENDED = [
  '0.2 μs', '0.4 μs', '0.8 μs', '1.6 μs', '3.2 μs', '6.4 μs', '12.8 μs',
  '0.2 ms', '0.4 ms', '0.8 ms', '1.6 ms', '3.2 ms', '6.4 ms', '12.8 ms',
]
const INPUT_FILTER_DEFAULT = '6.4 ms' // 官方默认

function fmtRange(r) {
  // 支持三种写法 → 统一成字符串:
  //   "VB0" | "VB0-VB1023" | { start:'VB0', end:'VB1023' } | ["VB0","VB1023"]
  if (r == null) return ''
  if (Array.isArray(r)) return r.length >= 2 ? `${r[0]}-${r[1]}` : String(r[0] || '')
  if (typeof r === 'string') return r
  if (typeof r === 'object') return r.start && r.end ? `${r.start}-${r.end}` : (r.start || r.end || '')
  return ''
}

function fmtRanges(list) {
  if (!list || !list.length) return '—'
  return list.map(fmtRange).filter(Boolean).join('、') || '—'
}

// 渲染数字量输入小节(官方字段:滤波时间每点 + 脉冲捕捉位)
function renderDigitalInputs(cfg) {
  const lines = []
  lines.push('### 数字量输入(Digital Inputs)')
  lines.push('> 官方:输入滤波消除噪声;脉冲捕捉可捕获极短高/低脉冲。前 14 点(I0.0-I0.7,I1.0-I1.5)支持扩展滤波档,其余仅 6.4/12.8 ms 或不过滤;默认滤波 6.4 ms。')
  lines.push('')
  const per = (cfg.filters && cfg.filters.length) ? cfg.filters : []
  if (per.length) {
    lines.push('- **滤波时间(逐点)**(默认 6.4 ms;换档后需断电重启才立即生效):')
    for (const f of per) {
      if (f && f.point && f.value) lines.push(`  - ${f.point} → ${f.value}`)
    }
  } else {
    lines.push(`- **滤波时间**:默认 ${INPUT_FILTER_DEFAULT}(未另设;如需改在 MicroWIN 逐点下拉选)`)
  }
  const catchPts = Array.isArray(cfg.pulseCatch) ? cfg.pulseCatch : []
  if (catchPts.length) {
    lines.push(`- **脉冲捕捉位**:${catchPts.join('、')}(启用后状态锁定至下一输入循环;注意滤波时间别把脉冲滤掉)`)
  }
  lines.push('')
  return lines
}

// 渲染数字量输出小节(官方字段:STOP 冻结 / 替换值)
function renderDigitalOutputs(cfg) {
  const lines = []
  lines.push('### 数字量输出(Digital Outputs)')
  lines.push('> 官方:CPU 在 STOP 模式时可把输出冻结在最后状态,或设替换值;默认替换为 OFF(0)。')
  lines.push('')
  if (cfg.freezeOnStop) {
    lines.push('- **STOP 时冻结输出在最后状态**:是(RUN→STOP 时冻结,所有输出保持)')
  } else {
    const subs = Array.isArray(cfg.substituteValues) ? cfg.substituteValues : []
    lines.push(`- **STOP 时冻结输出在最后状态**:否`)
    lines.push(`- **替换值**(未冻结时;默认全 OFF):${subs.length ? subs.join('、') + ' 置 ON(1),其余 OFF' : '全部 OFF(0)'}`)
  }
  lines.push('')
  return lines
}

// 渲染保持范围小节(官方:V/M/T/C;容量随 CPU 型号)
// 支持两种写法:
//   ① cfg.ranges = [{area:'VB', offset:0, count:8000}, …] —— **按 MicroWIN 对话框逐行**列出
//      (主人 2026-10-14 指定:天海合聚照抄"标准中央供料"的原表,故按行渲染最贴照填)
//   ② cfg.v / cfg.m / cfg.t / cfg.c —— 兼容旧的按区归并写法
function renderRetentive(cfg, cpuModel) {
  const lines = []
  lines.push('### 保持范围(Retentive Ranges)')
  const cap = (cpuModel && RETAIN_CAPACITY[cpuModel]) || '取决于所选 CPU 型号'
  lines.push(`> 官方:上电时**先清零 V → 再从数据块灌初值 → 最后覆盖保持值**;保持性存储总量上限 = ${cap}。`
    + '定时器**仅 TONR** 可保持当前值;定时器/计数器**位**每次上电清零。')
  lines.push('')
  if (!cfg) { lines.push('- *(未组态保持范围;默认 CPU 无保持区)*'); lines.push(''); return lines }
  if (Array.isArray(cfg.ranges) && cfg.ranges.length) {
    lines.push('在 MicroWIN「系统块 → 保持范围」里按下表逐行填(数据区 / 偏移量 / 元素数目):')
    lines.push('')
    lines.push('| 范围 | 数据区 | 偏移量 | 元素数目 |')
    lines.push('|---|---|---|---|')
    cfg.ranges.forEach((r, i) => {
      lines.push(`| 范围 ${i} | ${r.area || ''} | ${r.offset ?? 0} | ${r.count ?? 0} |`)
    })
    lines.push('')
    if (cfg.note) lines.push(`> ${cfg.note}`)
    if (cfg.caution) lines.push(`> ⚠️ ${cfg.caution}`)
    lines.push('')
    return lines
  }
  const v = fmtRanges(cfg.v); const m = fmtRanges(cfg.m); const t = fmtRanges(cfg.t); const c = fmtRanges(cfg.c)
  lines.push('- **V 数据存储器**: ' + (v !== '—' ? v : '(默认无)'))
  lines.push('- **M 标志位**: ' + (m !== '—' ? m : '(默认无)'))
  lines.push('- **T 定时器**(仅 TONR 当前值): ' + (t !== '—' ? t : '(默认无)'))
  lines.push('- **C 计数器**(仅当前值): ' + (c !== '—' ? c : '(默认无)'))
  lines.push('')
  return lines
}

// 渲染系统安全小节(官方:密码级 1-4 + 通信写限制 + 串口模式/TOD)
function renderSecurity(cfg) {
  const lines = []
  lines.push('### 安全(Security)')
  lines.push('> 官方:CPU 提供 4 级密码保护(1 完全 / 2 读取 / 3 最低 / 4 不允许上传);默认 1 级完全访问。密码须 10-63 字符,含大小写字母+数字+特殊字符。')
  lines.push('')
  const lvl = cfg && cfg.passwordLevel !== undefined ? cfg.passwordLevel : 1
  lines.push(`- **密码保护级别**:${lvl}(= ${PASSWORD_LEVELS[lvl] || '未知'})`)
  if (cfg && cfg.passwordLevel && cfg.passwordLevel !== 1 && cfg.passwordLevel !== undefined) {
    lines.push('  - ⚠️ 请在 MicroWIN 系统块「安全」节点手动设密码(本核对单**不写真实密码**,避免明文落盘/入档)')
  }
  if (cfg && cfg.commWriteLimit && cfg.commWriteLimit.enabled) {
    const { vbStart, vbEnd } = cfg.commWriteLimit
    lines.push(`- **限制 V 存储器通信写入**:是(${vbStart || 'VB0'} - ${vbEnd || ''};仅限通信写入,不限制用户程序写入)`)
  } else {
    lines.push('- **限制 V 存储器通信写入**:否(可写全部 I/Q/M/V/AQ 区)')
  }
  if (cfg && cfg.allowSerialModeTOD) {
    lines.push('- **允许串口模式更改 + 日时钟(TOD)写入(免密,兼容旧 HMI)**:是')
  }
  lines.push('')
  return lines
}

// 渲染 CPU / 启动小节(核心)
function renderCpuStartup(cfg) {
  const lines = []
  lines.push('### CPU 型号与固件 / 启动')
  const model = cfg.model || ''
  lines.push(`- **CPU 型号**:${model || '(MicroWIN 系统块顶部下拉选)'}${model && RETAIN_CAPACITY[model] ? `(保持容量 ${RETAIN_CAPACITY[model]})` : ''}`)
  lines.push(`- **固件版本**:${cfg.firmware || 'V1 或 V2(按实际 CPU)'}`)
  if (cfg.startup) {
    const s = cfg.startup
    const stm = typeof s === 'string' ? s : (s.mode || '')
    lines.push(`- **启动/运行**:${stm || '(在 MicroWIN 填)'}`)
  }
  lines.push('')
  return lines
}

// 渲染"通信 / 通信端口 / 库存储器"小节(2026-10-14 新增)
// 为什么需要:用到 Modbus RTU 时,**必须**在「文件→库→存储器」给库变量分配 V 区
//   (官方 §11.3.1.2:主站库变量需 286 字节),且端口一旦给 Modbus 就不能再给 HMI。
function renderCommunication(cfg) {
  if (!cfg || !Object.keys(cfg).length) return []
  const lines = []
  lines.push('### 通信 / 通信端口 / 库存储器')
  if (cfg.modbus) {
    const m = cfg.modbus
    lines.push(`- **Modbus RTU 主站**:从站号 ${m.slave}、波特率 ${m.baud}、${m.parity === 0 ? '无' : m.parity === 1 ? '奇' : '偶'}校验、端口 ${m.port}(0 = CPU 集成 RS-485)`)
    lines.push(`- **超时**:${m.timeout} ms`)
    lines.push(`- **请求① 实时参量**:功能码 ${m.funcCode};Addr = ${m.addr};一次读 ${m.words} 个字`
      + `(0x2000H 起连续 36 字 = 18 个参量 × 2 字/单精度浮点)`)
    lines.push(`- **请求② 正向有功总电量 ImpEp**:Addr = ${m.energyAddr ?? '(未配)'}`
      + `;读 ${m.energyWords ?? 2} 个字(与请求① **不连续** ⇒ 必须第二次 MBUS_MSG)`)
    if (m.ratioAddr) {
      lines.push(`- **请求③ CT/PT 变比**:Addr = ${m.ratioAddr};读 ${m.ratioWords ?? 2} 个字`
        + `(16 位有符号;CT 在 \`${m.ratioCt}\`、PT 在 \`${m.ratioPt}\`)`
        + ' —— 用于**在 PLC 内换算**(电量/电压/电流/功率都带变比)')
    }
    lines.push(`- **★ 库存储器**(项目树 → 程序块 → 库 → 右键「库存储器」,或 文件 → 库 → 存储器):`
      + `把 Modbus 库变量分配到 **${m.libBase}** 起 ${m.libBytes} 字节(${m.libBase}–VB${m.libBaseNum + m.libBytes - 1})`)
    lines.push(`- **电表读数区**:${m.dataBase} 起 ${m.dataWords ?? m.words} 个字`
      + `(线/相电压、三相电流、有功/无功、功率因数)`)
    if (m.energyBase) lines.push(`- **电量区**:${m.energyBase} 起 ${m.energyWords ?? 2} 个字`)
    lines.push('- ⚠️ **端口占用后果**:该端口分配给 Modbus 后**不能再作他用(含与 HMI 通信)**;'
      + '要改回 PPI 供 HMI 用,须把 `MBUS_CTRL` 的 Mode 参数置 0')
    lines.push('- ⚠️ **MBUS_CTRL 必须每次扫描都执行**(含首次扫描),否则 Modbus 主站协议不工作')
    lines.push('- ⚠️ **同一时间只能有一条 MBUS_MSG 处于激活状态**(多条会中止并报错误码 6)'
      + ' ⇒ 本项目三个请求必须**轮流发起**(如用 SM0.5 常开/常闭交替,或按 Done 串链),不能同时触发')
  }
  if (cfg.freeport) lines.push(`- **自由口**:${cfg.freeport}`)
  if (Array.isArray(cfg.ports)) {
    for (const p of cfg.ports) lines.push(`- **端口 ${p.port}**:${p.desc || ''}`)
  }
  if (cfg.note) lines.push(`- ${cfg.note}`)
  lines.push('')
  return lines
}

// 渲染「扩展模块」小节(2026-12-07 新增)
// ★ 为什么必须手工加:扩展模块清单**不在系统块那 212 字节载荷里**
//   (骅国 4 模块 / 基础工艺 2 模块 / 天水华天 5 模块 / template 0 模块的载荷逐字节相同),
//   引擎层与 DLL 层也写不进去(PRJ_SetDeviceIDs 恒 0x80010105;AddSignalModule 等导出不存在)。
//   实测记录见 docs/kb/project/sysblock-module-deadend-2026-10-23.md。
//   ⇒ 本小节只**如实交代**清单与地址,让主人在 MicroWIN 里照表逐个添加,不试图写字节。
// 地址来源 = 地址规划器(官方手册 V2.8 §5.2.5 表 5-18:数字量每槽固定前进 4 个地址号),
//   已与主人真机样本逐项对照一致(E2)。槽位未组态时返回 [] —— **不臆造**。
function renderSignalModules(cfg) {
  const slots = cfg && Array.isArray(cfg.slots) ? cfg.slots : []
  if (!slots.length) return []
  const lines = []
  lines.push('### 扩展模块(Signal Modules / EM)')
  lines.push('')
  lines.push('在 MicroWIN「系统块 → 扩展模块」里按下表**槽位顺序**逐个选用型号:')
  lines.push('')
  lines.push('| 槽位 | 型号 | 输入点数 | 输入地址 | 输出点数 | 输出地址 |')
  lines.push('|---|---|---|---|---|---|')
  for (const s of slots) {
    const ic = Number.isFinite(s.inCount) ? s.inCount : 0
    const oc = Number.isFinite(s.outCount) ? s.outCount : 0
    const iAddr = ic > 0 && Number.isFinite(s.inStart) ? `I${s.inStart}.0 起 ${ic} 点` : '—'
    const oAddr = oc > 0 && Number.isFinite(s.outStart) ? `Q${s.outStart}.0 起 ${oc} 点` : '—'
    lines.push(`| EM${s.slot} | ${s.model || ''} | ${ic > 0 ? ic : '—'} | ${iAddr} | ${oc > 0 ? oc : '—'} | ${oAddr} |`)
  }
  lines.push('')
  if (cfg.note) { lines.push(`> ${cfg.note}`); lines.push('') }
  lines.push('> ⚠️ **本项无法写进 .smart**:扩展模块清单不在系统块的那 212 字节载荷里 ——'
    + '字节层(0 模块 vs 5 模块的载荷逐字节相同)、引擎层、DLL 层**三条路都不通**'
    + '(见 `docs/kb/project/sysblock-module-deadend-2026-10-23.md`)。')
  lines.push('> ⇒ **必须在 MicroWIN「系统块 → 扩展模块」里手工逐个添加**;本核对单只能告诉你加什么、按什么顺序加。')
  lines.push('> ⚠️ **添加顺序 = 槽位顺序**。数字量每槽固定前进 4 个地址号(手册 V2.8 §5.2.5 表 5-18,技能卡 `c024`'
    + '"扩展模块地址错位"),顺序加错 I/Q 地址会**整体错位** ⇒ 程序里的点位全部对不上现场。')
  lines.push('')
  lines.push('**照做步骤**:')
  lines.push('')
  lines.push('1. 用 MicroWIN SMART 打开本工程;')
  lines.push('2. 左侧导航栏双击 **系统块**;')
  lines.push('3. 切到 **扩展模块** 节点;')
  lines.push('4. **按上表槽位顺序**逐个「选用」对应型号(EM0 先加,再加 EM1…),不要跳号、不要换顺序;')
  lines.push('5. 点 **确定** 关闭系统块对话框;')
  lines.push('6. **保存**工程;')
  lines.push('7. 打开 **符号表** 或「PLC → 信息」,核对 I/Q 地址与上表**逐项一致**(不一致 = 顺序加错了,删掉重加)。')
  lines.push('')
  return lines
}

// 主入口:把 spec.systemBlock 渲染成 .md 字符串(无真实密码;参考性核对单)
export function renderSystemBlockChecklist(sb) {
  if (!sb || typeof sb !== 'object') throw new Error('system-block-checklist: 需要 systemBlock 对象')
  const L = []
  L.push('# 系统块配置核对单(参考性 · 需人工在 MicroWIN 系统块对话框填写)')
  L.push('')
  L.push('> ⚠️ **本文件不能被 MicroWIN 自动导入**。MicroWIN 的导入/导出只支持 POU(程序/中断/子程序)和数据块;')
  L.push('> 系统块只能在 **MicroWIN 导航栏 → 系统块** 对话框配置、保存进工程,并经通信**下载到 CPU** 后生效。')
  L.push('> 请打开 MicroWIN 系统块对话框,按下列小节逐项照填;本文件不含真实密码。')
  L.push('')
  L.push('---')
  L.push('')
  renderCpuStartup(sb.cpu || {}).forEach((x) => L.push(x))
  // 扩展模块(顺序与 MicroWIN 系统块对话框导航一致:CPU/启动 → 扩展模块 → 数字量输入 → …)
  renderSignalModules(sb.signalModules || {}).forEach((x) => L.push(x))
  renderDigitalInputs(sb.digitalInputs || {}).forEach((x) => L.push(x))
  renderDigitalOutputs(sb.digitalOutputs || {}).forEach((x) => L.push(x))
  renderRetentive(sb.retentive, sb.cpu && sb.cpu.model).forEach((x) => L.push(x))
  renderCommunication(sb.communication || {}).forEach((x) => L.push(x))
  renderSecurity(sb.security || {}).forEach((x) => L.push(x))
  L.push('---')
  L.push('')
  L.push('> 系统块实际生效:保存进工程后,在 MicroWIN 与 CPU 建立通信,把程序块+数据块+系统块**一并下载到 CPU**。')
  L.push('> 若所选 CPU 型号/固件与真实 CPU 不符,下载会警告并可能出错(官方 32193619979.htm)。')
  L.push('')
  return L.join('\n') + '\n'
}

// 校验 systemBlock(可选,供调用方在生成前快速拦错误字段;宽松,只报明显问题)
export function validateSystemBlock(sb) {
  const problems = []
  if (!sb || typeof sb !== 'object') { problems.push('systemBlock 不是对象'); return problems }
  if (sb.cpu && sb.cpu.model && !RETAIN_CAPACITY[sb.cpu.model]) {
    problems.push(`CPU 型号 "${sb.cpu.model}" 不在已知列表(${Object.keys(RETAIN_CAPACITY).join('/')});请核对`)
  }
  if (sb.security && sb.security.passwordLevel !== undefined && !(sb.security.passwordLevel in PASSWORD_LEVELS)) {
    problems.push(`passwordLevel=${sb.security.passwordLevel} 非法(应为 1-4)`)
  }
  if (sb.security && sb.security.password !== undefined) {
    problems.push('systemBlock.security.password 不应填真实密码(避免明文落盘);本核对单不会渲染它')
  }
  // 扩展模块清单(2026-12-07):槽位必须是有序的非负整数,且互不重复 ——
  //   地址由"槽位顺序"决定,重复/非法槽号会让核对单里的 I/Q 地址自相矛盾。
  if (sb.signalModules !== undefined) {
    const sm = sb.signalModules
    if (!sm || typeof sm !== 'object' || !Array.isArray(sm.slots)) {
      problems.push('systemBlock.signalModules.slots 必须是数组(未组态扩展模块请整体省略 signalModules)')
    } else {
      const seen = new Set()
      sm.slots.forEach((s, i) => {
        const slot = s && s.slot
        if (!Number.isInteger(slot) || slot < 0) {
          problems.push(`signalModules.slots[${i}].slot=${JSON.stringify(slot)} 非法(必须是非负整数)`)
        } else if (seen.has(slot)) {
          problems.push(`signalModules.slots[${i}].slot=${slot} 重复(槽号必须互不相同)`)
        } else {
          seen.add(slot)
        }
      })
    }
  }
  return problems
}
