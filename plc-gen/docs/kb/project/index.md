# project/ — 项目实测知识

本目录收录**主人 MicroWIN 实测确认**的事实,以及本项目独有的约定与踩坑记录。
**信任层级最高** —— 与 `manual/`(官方手册理论)冲突时,以本目录为准。

## 概念

### 程序生成

* [microWin-verified.md](microWin-verified.md) - **主人 MicroWIN 实测事实汇总**(渲染/语法/注释/定时器…)
* [gotchas.md](gotchas.md) - 踩过的坑与教训(含 agent 犯错记录,防重犯)

### 读 `.smart`(逆向解析)

* [smart-read-absorb-2026-10-23.md](smart-read-absorb-2026-10-23.md) - **吸收 dsh-plc-decode 的符号表与块/指令解析**:零依赖 `lib/smart-read.mjs`,6 样本 + 2 真机工程与插件逐条对拍全同;明确不吸收梯形图渲染/地址冲突/目录对比三项
* [stl2lad-lad-svg.md](stl2lad-lad-svg.md) - **STL→LAD 反推与 HTML 梯形图**:四条语义(共享 EN 的连续盒=并联、AENO=串联、EN 缓存位 L60/L63 不出 rung、MUL_R=MOVR+*R 合回)+ 显示口径(比较符带宽度后缀 `>=I`、转换盒 `I_DI`/`DI_R`、TON 编号在盒顶+时基脚注、未接 ENO 画 `→|`、EN/Mode 是两个独立 SM0.0 触点)+ 指令模块表 `lib/instructions.mjs`(一条指令一条定义,生成/反推/画图同源)与 `tools/awl2html.mjs`

### 外部项目吸收

> I/O 变量表的 API 实测结论见 `gotchas.md` **G54**(与 G52 同根:API 只改名字,不填类型/地址)。

* [dll-capabilities.md](dll-capabilities.md) - **MicroWIN DLL 能力全景**:12 DLL / 33038 导出、16 个可调家族的分级实测;`DEV_` 41 个完整可用(区容量唯一真相源),`DB_` 数据块全文读写可落盘,`POU_` 块注释/网络注释可读可写可落盘(写注释别碰 title,存盘会并进 comment),\`POU_IsValidNet\` 在自起宿主里恒报有效(无判别力,与外部资料冲突),\`XREF_\` 恒 0,**梯形图/STL 逻辑读回经 P88–P97 穷举确认全线不可用**(反编译写进内存但无 API 能取成文本;`TXT_GetLines`/`GetLine(MWString)`/`ValidateLine` 会崩进程),\`PRJ_Export\`/\`WIZ_GetAddressDetailsFromOpString\`/\`SYM_InsertSymbol\` 调不通;**读回落地改走纯 Node 的 smart-read.mjs**(真实工艺 12–26 块全出,指令名/子程序调用/操作数可读,三连坑见 gotchas G60);**数据块(DB)页名/地址/初值/注释亦已纯 Node 读回**——`readSmartDataBlocks()` + `tools/db-read.mjs`(--all/--txt/--json),与 DLL `DB_GetLine` 基准比对值 0 不符、注释 0 不符,导出可再导入 ASCII 往返 124 条 0 不符(注释 id 偏移坑见 G63);**`COM_` 在线家族离线无判别力**(在线类统一 0xA0188007,且未 PRJ_Open 即调 `IsConnected` 会崩进程,§5 C4),**`FBD_` 8 条全是格子交互入口、无编译/读回入口,不投入**(§5 C5);梯形图指令流假操作数已用 MAX_OP_VAL 地址越界校验清零(gotchas G65);**指令记录切分改按操作数槽头 `flag=0x07`**(`0x0f` 归上一条),五样本 `records[].operands` 总量与 `blockStreams[].ops` 逐条相等(旧判据把整网 20 个操作数吞成一条、又把 `MOV_B[VB1999,K0]` 拆成两条,gotchas G67)
* [smart200mcp-study-2026-12-09.md](smart200mcp-study-2026-12-09.md) - **学习 xzcnmb/Smart200MCP v0.6.0**:五关验证口径、「COMPILE ret=0 不算过」、`POU_IsValidNet` 权威逐网络判据、导入侧四坑(ORGANIZATION_BLOCK / OB1 替换整个程序集 / 一文件一块 / 未定义符号整网无效)、V2.8 `SYM_*` 与 G52 互证、可借优先级 A–E 与**不照搬**清单

> 待写:本项目约定(命名/地址规划/块结构/文件命名)。原先 index 登记了 `conventions.md`,但该文件从未创建,已移除死链。

### 系统块逆向与编辑(2026-10-21 ~ 10-23)

> 目标:让 agent 不依赖 MicroWIN,就能读/写 `.smart` 的系统块(CPU、保持范围、
> 通信口、启动模式、扩展模块)。下面按时间顺序,后一篇可能推翻前一篇的结论 —— **以日期最新者为准**。

* [sysblock-reverse-2026-10-22.md](sysblock-reverse-2026-10-22.md) - 复核 G38/G39:212B 载荷**不含**扩展模块/点数/保持范围;DLL 只读通、写配置被授权门限挡住
* [sysblock-retentive-impl-2026-10-22.md](sysblock-retentive-impl-2026-10-22.md) - **保持范围读写已实现**(纯 Node):定位判据、6 槽语义、DEM/SH3 通吃、CLI 用法
* [sysblock-editable-2026-10-22.md](sysblock-editable-2026-10-22.md) - 推翻「拿不到子对象指针」:子对象**内嵌**,vtable 检索得全部偏移;`Set*`→`SetSystemBlockData`→`Save` 全链路通
* [sysblock-comm-startup-2026-10-22.md](sysblock-comm-startup-2026-10-22.md) - ~~通信口 baud/port/media **可读可写**(相对保持范围表定位);启动模式 cpumode 与 addr **只读**(盲写被引擎丢弃)~~ ⚠️ **其中 cpumode/addr 只读的结论已被 2026-12-07 那篇推翻**
* [sysblock-module-readonly-2026-10-22.md](sysblock-module-readonly-2026-10-22.md) - 扩展模块清单定位:`sdb+0x9F4` 的 `CArray`(m_pData/m_nSize),元素步进 `0x2F0`;**能读、写不通**
* [sysblock-module-deadend-2026-10-23.md](sysblock-module-deadend-2026-10-23.md) - 扩展模块**写入**四条路全试过,确认不可达(`SetDeviceType` 必崩根因 = SDBInfo 模块目录未就绪)
* [sysblock-modules-solved-2026-10-23.md](sysblock-modules-solved-2026-10-23.md) - **★ 模块记录结构破解**:每模块 2 条 41B 记录;标识码在 `+0x28`;体积成本 DR08=455 / QR16=853 / DR32=1621;只读解析器与主人截图逐项一致
* [sysblock-modules-write-2026-10-23.md](sysblock-modules-write-2026-10-23.md) - **★ 扩展模块写入(纯 Node)**:segA 插点 `0x7EF`、块长 DR08=103/QR16=135/DR32=177、插入时删 8×n;donor 必须按 ident 逐块扫描;长度 4/4 精确,残差 12~19B 全属工程名与保存时刻(非结构)。**尚未上机验证**
* [sysblock-comm-startup-2026-12-07.md](sysblock-comm-startup-2026-12-07.md) - **★ 推翻上文「cpumode 只读」「addr 只读」**:4 份成对真机样本归一化 A/B 差分 + 200 份普查;addr 落 `tableBase−9` 与绝对 `0x0A` 两副本须同改,cpumode 落 `tableBase+0xA5`;附旧结论错因(把引擎 Open+Save 后的 tableBase 套到原始 template)
* [sysblock-module-anchor-bug-2026-12-01.md](sysblock-module-anchor-bug-2026-12-01.md) - **★ 修正上文的写死插入点**:segA 插入点 = 48 + 工程名字节数 + 1981(随工程名变),写死 0x7EF 只对 2 字节工程名成立 ⇒ 用户换名字即闪退/转圈。5 模块产物与真机参照逐块 0 差异
* [sysblock-modules-handoff-2026-12-07.md](sysblock-modules-handoff-2026-12-07.md) - **★★ 定案(主人拍板 B 方案)**:扩展模块**由主人在 MicroWIN 手工加一次**(每工程 2–3 分钟);我们只交付 程序+数据块+符号表+系统块(CPU/保持/通信/启动)。核对单与 DELIVERY.md 必须写明「这一步只能手工做」;地址规律 `8+4*slot` 有 E2 真机对照(基础工艺 2 模块 I8/I12 逐项一致)。四条写入路 + 三条绕法全部判死后的唯一可交付形态
