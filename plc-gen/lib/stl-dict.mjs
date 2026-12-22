// lib/stl-dict.mjs
// ============================================================================
// S7-200 SMART STL 指令字典(LAD↔STL 渲染所需的操作数/分类元数据)。
// 每个条目:某 STL 助记符应如何被 .awl 生成器渲染为 MicroWIN 认的指令行。
// 来源:MicroWIN 帮助手册(_chm_out2/,每个指令的 LAD 图 + STL)+ 真实导出 refbase.awl + MicroWIN 实测。
//
// 渲染规则要点(S7-200 STL):
//   - 触点族(LD/A/O/LDN/AN/ON… + 比较 LDB=/AW>=…):1 个操作数地址;RLO 触点语义。
//   - 线圈族(=):1 操作数地址。
//   - 盒指令(TON/TOF/TONR/CTU/CTD/CTUD/MOV_*/ADD/SUB…):EN 使能来自当前 RLO,参数以 ", " 分隔。
//     - 定时器/计数器盒:`<MNE> T<号>, PT` / `CTU C<号>, PV`(STL 栈见下)。
//   - 计数器 STL 栈(官方帮助):CTU=LD CU/LD R/CTU;CTD=LD CD/LD LD装载/CTD;CTUD=LD CU/LD CD/LD R/CTUD。
//
// 字段:
//   stl        STL 助记符
//   kind       'contact'|'coil'|'box'|'special'
//   cat        指令族
//   arity      'single'|'multi'  single=操作数空格分隔(1个); multi=操作数以 ", " 分隔
//   constPref  该指令的立即数是否需 '+' 前缀: 'plus'=要(默认); 'none'=裸数字(移位/递增/递减等)
// ============================================================================

export const STL_DICT = [
  // ---- 位逻辑: 触点族(single, 1 地址) ----
  { stl: 'LD',  kind: 'contact', cat: '位逻辑', arity: 'single', note: '装载(常开触点起点)' },
  { stl: 'LDN', kind: 'contact', cat: '位逻辑', arity: 'single', note: '取反装载(常闭触点起点)' },
  { stl: 'A',   kind: 'contact', cat: '位逻辑', arity: 'single', note: '与(常开触点串联)' },
  { stl: 'AN',  kind: 'contact', cat: '位逻辑', arity: 'single', note: '与非(常闭触点串联)' },
  { stl: 'O',   kind: 'contact', cat: '位逻辑', arity: 'single', note: '或(常开触点并联)' },
  { stl: 'ON',  kind: 'contact', cat: '位逻辑', arity: 'single', note: '或非(常闭触点并联)' },
  { stl: 'ALD', kind: 'special', cat: '位逻辑', arity: 'single', note: '与装载(并联块串联)' },
  { stl: 'OLD', kind: 'special', cat: '位逻辑', arity: 'single', note: '或装载(串联块并联)' },
  { stl: 'LPS', kind: 'special', cat: '位逻辑', arity: 'single', note: '逻辑推入栈(分支起点)' },
  { stl: 'LRD', kind: 'special', cat: '位逻辑', arity: 'single', note: '逻辑读栈(分支中)' },
  { stl: 'LPP', kind: 'special', cat: '位逻辑', arity: 'single', note: '逻辑弹出栈(分支终点)' },
  { stl: 'EU',  kind: 'special', cat: '位逻辑', arity: 'single', note: '上升沿脉冲' },
  { stl: 'ED',  kind: 'special', cat: '位逻辑', arity: 'single', note: '下降沿脉冲' },
  { stl: 'S',   kind: 'special', cat: '位逻辑', arity: 'multi', constPref: 'none', note: '置位 S bit, N(N 裸数字不加+;MicroWIN实测)' },
  { stl: 'R',   kind: 'special', cat: '位逻辑', arity: 'multi', constPref: 'none', note: '复位 R bit, N(N 裸数字;可复位定时器/计数器位)' },
  { stl: 'SI',  kind: 'special', cat: '位逻辑', arity: 'multi', constPref: 'none', note: '立即置位' },
  { stl: 'RI',  kind: 'special', cat: '位逻辑', arity: 'multi', constPref: 'none', note: '立即复位' },
  // ---- 线圈 ----
  { stl: '=',   kind: 'coil', cat: '位逻辑', arity: 'single', note: '输出线圈' },
  { stl: '=I',  kind: 'coil', cat: '位逻辑', arity: 'single', note: '立即输出' },

  // ---- 定时器(盒, multi: T号, PT) ----
  { stl: 'TON',  kind: 'box', cat: '定时器', arity: 'multi', note: '接通延时 Txxx, PT' },
  { stl: 'TONR', kind: 'box', cat: '定时器', arity: 'multi', note: '保持型接通延时 Txxx, PT' },
  { stl: 'TOF',  kind: 'box', cat: '定时器', arity: 'multi', note: '断开延时 Txxx, PT' },
  // ---- 计数器(盒, multi: C号, PV) ----
  { stl: 'CTU',  kind: 'box', cat: '计数器', arity: 'multi', note: '向上计数(栈: LD CU/LD R/CTU)' },
  { stl: 'CTD',  kind: 'box', cat: '计数器', arity: 'multi', note: '向下计数(栈: LD CD/LD LD/CTD)' },
  { stl: 'CTUD', kind: 'box', cat: '计数器', arity: 'multi', note: '加减计数(栈: LD CU/LD CD/LD R/CTUD)' },

  // ---- 传送(盒, multi: 源, 目标) ----
  { stl: 'MOVB',  kind: 'box', cat: '传送', arity: 'multi', note: '字节传送' },
  { stl: 'MOVW',  kind: 'box', cat: '传送', arity: 'multi', note: '字传送' },
  { stl: 'MOVDW', kind: 'box', cat: '传送', arity: 'multi', note: '双字传送' },
  { stl: 'MOVR',  kind: 'box', cat: '传送', arity: 'multi', note: '实数传送(官方 9.12.1 写作 MOVR,无下划线;2026-10-15 修正)' },
  { stl: 'SWAP',  kind: 'box', cat: '传送', arity: 'single', note: '交换字节(单操作数)' },

  // ---- 表(盒, multi: 参数以 ", " 分隔) ----
  // 手册 9.16:表格结构 TBL+0=TL(最大长度) / TBL+2=EC(条目计数) / TBL+4 起为数据
  { stl: 'ATT',   kind: 'box', cat: '表', arity: 'multi', note: '添表:ATT DATA, TBL(把字值加到表尾,EC+1;满则 SM1.4)' },
  { stl: 'FIFO',  kind: 'box', cat: '表', arity: 'multi', note: '先进先出:FIFO TBL, DATA(取首个条目,其余上移,EC-1;空则 SM1.5)' },
  { stl: 'LIFO',  kind: 'box', cat: '表', arity: 'multi', note: '后进先出:LIFO TBL, DATA(取末个条目,EC-1;空则 SM1.5)' },
  { stl: 'FILL',  kind: 'box', cat: '表', arity: 'multi', note: '存储器填充:FILL IN, OUT, N(用 IN 填充 OUT 起 N 个连续字,N=1~255)' },
  { stl: 'FND=',  kind: 'box', cat: '表', arity: 'multi', note: '查表-等于:FND= TBL, PTN, INDX(条目编号存入 INDX;未找到置 EC)' },
  { stl: 'FND<>', kind: 'box', cat: '表', arity: 'multi', note: '查表-不等于' },
  { stl: 'FND<',  kind: 'box', cat: '表', arity: 'multi', note: '查表-小于' },
  { stl: 'FND>',  kind: 'box', cat: '表', arity: 'multi', note: '查表-大于' },

  // ---- 比较(触点族, 但带两操作数: N1, N2) ----
  { stl: 'LDW=',  kind: 'contact', cat: '比较', arity: 'multi', note: '装载字等于' },
  { stl: 'LDW<>', kind: 'contact', cat: '比较', arity: 'multi', note: '装载字不等于' },
  { stl: 'LDW<',  kind: 'contact', cat: '比较', arity: 'multi', note: '装载字小于' },
  { stl: 'LDW<=', kind: 'contact', cat: '比较', arity: 'multi', note: '装载字小于等于' },
  { stl: 'LDW>',  kind: 'contact', cat: '比较', arity: 'multi', note: '装载字大于' },
  { stl: 'LDW>=', kind: 'contact', cat: '比较', arity: 'multi', note: '装载字大于等于' },
  // 字节/双字/实数比较的装载触点
  { stl: 'LDB=',  kind: 'contact', cat: '比较', arity: 'multi' },
  { stl: 'LDB<>', kind: 'contact', cat: '比较', arity: 'multi' },
  { stl: 'LDB<',  kind: 'contact', cat: '比较', arity: 'multi' },
  { stl: 'LDB<=', kind: 'contact', cat: '比较', arity: 'multi' },
  { stl: 'LDB>',  kind: 'contact', cat: '比较', arity: 'multi' },
  { stl: 'LDB>=', kind: 'contact', cat: '比较', arity: 'multi' },
  { stl: 'LDD=',  kind: 'contact', cat: '比较', arity: 'multi' },
  { stl: 'LDD<>', kind: 'contact', cat: '比较', arity: 'multi' },
  { stl: 'LDD<',  kind: 'contact', cat: '比较', arity: 'multi' },
  { stl: 'LDD<=', kind: 'contact', cat: '比较', arity: 'multi' },
  { stl: 'LDD>',  kind: 'contact', cat: '比较', arity: 'multi' },
  { stl: 'LDD>=', kind: 'contact', cat: '比较', arity: 'multi' },
  { stl: 'LDR=',  kind: 'contact', cat: '比较', arity: 'multi' },
  { stl: 'LDR<>', kind: 'contact', cat: '比较', arity: 'multi' },
  { stl: 'LDR<',  kind: 'contact', cat: '比较', arity: 'multi' },
  { stl: 'LDR<=', kind: 'contact', cat: '比较', arity: 'multi' },
  { stl: 'LDR>',  kind: 'contact', cat: '比较', arity: 'multi' },
  { stl: 'LDR>=', kind: 'contact', cat: '比较', arity: 'multi' },
  // A(与)系比较触点(与运算比较,可串联)
  { stl: 'AW=',  kind: 'contact', cat: '比较', arity: 'multi' },
  { stl: 'AW<>', kind: 'contact', cat: '比较', arity: 'multi' },
  { stl: 'AW>=', kind: 'contact', cat: '比较', arity: 'multi' },
  { stl: 'AB=',  kind: 'contact', cat: '比较', arity: 'multi' },
  { stl: 'AD=',  kind: 'contact', cat: '比较', arity: 'multi' },

  // ---- 数学运算(★ STL 用 +I/-I/*I//I,非 LAD 的 ADD_I;STL 语义 = IN1 op OUT -> OUT) ----
  { stl: '+I', kind: 'box', cat: '数学', arity: 'multi', note: '整数加 IN1, OUT (OUT=IN1+OUT)' },
  { stl: '-I', kind: 'box', cat: '数学', arity: 'multi', note: '整数减 IN1, OUT (OUT=OUT-IN1)' },
  { stl: '*I', kind: 'box', cat: '数学', arity: 'multi', note: '整数乘 IN1, OUT' },
  { stl: '/I', kind: 'box', cat: '数学', arity: 'multi', note: '整数除 IN1, OUT' },
  { stl: '+D', kind: 'box', cat: '数学', arity: 'multi' },
  { stl: '-D', kind: 'box', cat: '数学', arity: 'multi' },
  { stl: '*D', kind: 'box', cat: '数学', arity: 'multi' },
  { stl: '/D', kind: 'box', cat: '数学', arity: 'multi' },
  { stl: '+R', kind: 'box', cat: '数学', arity: 'multi' },
  { stl: '-R', kind: 'box', cat: '数学', arity: 'multi' },
  { stl: '*R', kind: 'box', cat: '数学', arity: 'multi' },
  { stl: '/R', kind: 'box', cat: '数学', arity: 'multi' },

  // ---- 转换(STL 助记符 IN, OUT;转换 IN->OUT) ----
  { stl: 'BTI',   kind: 'box', cat: '转换', arity: 'multi', note: '字节转整数 IN, OUT' },
  { stl: 'ITB',   kind: 'box', cat: '转换', arity: 'multi', note: '整数转字节 IN, OUT' },
  { stl: 'ITD',   kind: 'box', cat: '转换', arity: 'multi', note: '整数转双整数 IN, OUT' },
  { stl: 'DTI',   kind: 'box', cat: '转换', arity: 'multi', note: '双整数转整数 IN, OUT' },
  { stl: 'DTR',   kind: 'box', cat: '转换', arity: 'multi', note: '双整数转实数 IN, OUT' },
  { stl: 'ROUND', kind: 'box', cat: '转换', arity: 'multi', note: '实数取整转双整数 IN, OUT' },
  { stl: 'TRUNC', kind: 'box', cat: '转换', arity: 'multi', note: '实数截断转双整数 IN, OUT' },
  { stl: 'SEG',   kind: 'box', cat: '转换', arity: 'multi', note: '七段编码 IN, OUT' },

  // ---- 移位/循环移位(STL: OUT, N —— N 不用 '+' 前缀,裸数字) ----
  { stl: 'SLB', kind: 'box', cat: '移位', arity: 'multi', constPref: 'none', note: '左移字节 OUT, N' },
  { stl: 'SRB', kind: 'box', cat: '移位', arity: 'multi', constPref: 'none', note: '右移字节 OUT, N' },
  { stl: 'SLW', kind: 'box', cat: '移位', arity: 'multi', constPref: 'none', note: '左移字 OUT, N' },
  { stl: 'SRW', kind: 'box', cat: '移位', arity: 'multi', constPref: 'none', note: '右移字 OUT, N' },
  { stl: 'SLD', kind: 'box', cat: '移位', arity: 'multi', constPref: 'none', note: '左移双字 OUT, N' },
  { stl: 'SRD', kind: 'box', cat: '移位', arity: 'multi', constPref: 'none', note: '右移双字 OUT, N' },
  { stl: 'RLB', kind: 'box', cat: '移位', arity: 'multi', constPref: 'none', note: '循环左移字节 OUT, N' },
  { stl: 'RRB', kind: 'box', cat: '移位', arity: 'multi', constPref: 'none', note: '循环右移字节 OUT, N' },
  { stl: 'RLW', kind: 'box', cat: '移位', arity: 'multi', constPref: 'none' },
  { stl: 'RRW', kind: 'box', cat: '移位', arity: 'multi', constPref: 'none' },
  { stl: 'RLD', kind: 'box', cat: '移位', arity: 'multi', constPref: 'none' },
  { stl: 'RRD', kind: 'box', cat: '移位', arity: 'multi', constPref: 'none' },

  // ---- 递增/递减(STL: OUT —— 单操作数,若 N 则根本无 N) ----
  { stl: 'INCB', kind: 'box', cat: '递增递减', arity: 'single', note: '字节递增 OUT' },
  { stl: 'DECB', kind: 'box', cat: '递增递减', arity: 'single', note: '字节递减 OUT' },
  { stl: 'INCW', kind: 'box', cat: '递增递减', arity: 'single', note: '字递增 OUT' },
  { stl: 'DECW', kind: 'box', cat: '递增递减', arity: 'single', note: '字递减 OUT' },
  { stl: 'INCD', kind: 'box', cat: '递增递减', arity: 'single' },
  { stl: 'DECD', kind: 'box', cat: '递增递减', arity: 'single' },

  // ---- 字逻辑运算(主人 MicroWIN 实测样本:LAD WAND_W 等三操作数盒在 STL 里走"主线式" --
  //   IN1 走前级主链预送 OUT,盒只写 IN2,OUT) ----
  { stl: 'ANDB', kind: 'box', cat: '字逻辑', arity: 'multi', note: '字节与 IN2, OUT' },
  { stl: 'ORB',  kind: 'box', cat: '字逻辑', arity: 'multi', note: '字节或 IN2, OUT' },
  { stl: 'XORB', kind: 'box', cat: '字逻辑', arity: 'multi', note: '字节异或 IN2, OUT' },
  { stl: 'ANDW', kind: 'box', cat: '字逻辑', arity: 'multi', note: '字与 IN2, OUT(实测样本:ANDW VW2, VW4)' },
  { stl: 'ORW',  kind: 'box', cat: '字逻辑', arity: 'multi', note: '字或 IN2, OUT' },
  { stl: 'XORW', kind: 'box', cat: '字逻辑', arity: 'multi', note: '字异或 IN2, OUT' },
  { stl: 'ANDD', kind: 'box', cat: '字逻辑', arity: 'multi', note: '双字与 IN2, OUT' },
  { stl: 'ORD',  kind: 'box', cat: '字逻辑', arity: 'multi', note: '双字或 IN2, OUT' },
  { stl: 'XORD', kind: 'box', cat: '字逻辑', arity: 'multi', note: '双字异或 IN2, OUT' },
  // ---- 取反(实测样本:LAD INV_W -> STL INVW OUT,单操作数) ----
  { stl: 'INVB', kind: 'box', cat: '取反求补', arity: 'single', note: '字节取反 OUT' },
  { stl: 'INVW', kind: 'box', cat: '取反求补', arity: 'single', note: '字取反 OUT(实测样本:INVW VW32)' },
  { stl: 'INVD', kind: 'box', cat: '取反求补', arity: 'single', note: '双字取反 OUT' },
  // ---- 块传送(实测样本:LAD BLKMOV_W -> STL BMW IN, OUT, N; N 裸数字) ----
  { stl: 'BMB',  kind: 'box', cat: '块传送', arity: 'multi', constPref: 'none', note: '字节块传送 IN, OUT, N' },
  { stl: 'BMW',  kind: 'box', cat: '块传送', arity: 'multi', constPref: 'none', note: '字块传送 IN, OUT, N(实测样本:BMW VW40, VW100, 10)' },
  { stl: 'BMD',  kind: 'box', cat: '块传送', arity: 'multi', constPref: 'none', note: '双字块传送 IN, OUT, N' },

  // ---- 程序控制 ----
  { stl: 'END', kind: 'special', cat: '程序控制', arity: 'single' },
  { stl: 'CALL', kind: 'special', cat: '程序控制', arity: 'single', note: '子例程调用 CALL SBRn' },
]

// 索引:助记符 -> 条目
export const stlEntry = new Map(STL_DICT.map((e) => [e.stl, e]))

/** 判断某助记符应否把多操作数以 ", " 分隔(盒/比较多操作数)。未知助记符按首字符启发式。 */
export function isMultiArity(mnemonic, nOps) {
  if (nOps <= 1) return false
  const e = stlEntry.get(mnemonic)
  if (e) return e.arity === 'multi'
  // 启发式:含 = < > 或 + - * / 号开头,或已知盒前缀,且多操作数 -> 用 ", " 分隔(对照 TON T110, +30 / +I IN1, OUT)
  return /[=<>]/.test(mnemonic) || /^[+\-*/]/.test(mnemonic) ||
    /^(TON|TONR|TOF|CTU|CTD|CTUD|MOV|FILL|S|R|ATT|FIFO|LIFO|BTI|ITB|ITD|DTI|DTR|ROUND|TRUNC|SEG|INCD|DEC|SHR|SHL|ROL|ROR)/.test(mnemonic)
}

export const stlDict = { STL_DICT, stlEntry, isMultiArity }
export default stlDict
