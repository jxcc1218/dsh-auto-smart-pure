---
name: s7-200-smart
description: >
  西门子 S7-200 SMART 系统手册 V2.8（STEP 7-Micro/WIN SMART）的能力入口。
  用于「S7-200 SMART 上这个功能具体怎么做、怎么判、怎么验收」：连接与下载、存储区与寻址、
  系统块组态、Modbus/OUC/USS/SINAMICS 协议库、以太网与 RS485 通信资源、高速计数与脉冲输出、
  运动轴、PID 预调节与精确调节、SM 读写规则、强制与排障、功率预算与选型判据。
  不用于：TIA Portal / S7-1200-1500；不用于安全回路组态（只给边界声明）。

# S7-200 SMART 系统手册 V2.8 — 能力入口（single 编译产物）

来源：《S7-200 SMART 系统手册》V2.8（Siemens AG，2023-08，A5E03822234-AI，1,130 页）。
能力卡 **56** 张，按 17 个能力域组织；每张卡 R/I/A1/A2/E/B 六段完整，带 PDF 页锚点。

## 使用方式

1. 按**意图**或**关键词**在路由表命中一行，打开对应卡片。
2. 阅读顺序：A2（适用前提与边界）→ E（执行契约）→ B（风险与缺口）。**A2 前提不满足就不要执行 E。**
3. 卡片写「回原手册取数」处（文本层不可复原的位图、参数表、错误码全表）：停止推断，回 PDF 原文或在线帮助。
4. 涉及下载、清除存储区、复位出厂、格式化存储卡、固件/存储卡传输、强制输出：影响在线设备或不可逆，必须现场确认后再做。

## 覆盖与不覆盖

- 覆盖：全书 1,083 页正文（产品/安装/PLC 与编程概念/设备组态/Web/指令章横切规则/通信/协议库/调试/PID/运动控制/技术规范/SM/错误码）。
- **指令章（p221-460）不逐条立卡**：只提炼横切规则（操作数与数据类型、EN/ENO 与 SM1.x、定时器计数器与扫描的关系、HSC/PTO/PID 的控制字节使用流程）；单条指令的参数表与示例属查阅，卡片给指针。
- 不覆盖：功能安全。手册明确 CPU/I/O 上断电行为「不能用于保障安全的目的」，安全回路须独立于 CPU。
- 术语与参数表在 `GLOSSARY.md` 与 `book-overview.md` 附录，属参考层。

## 通用裁决规则

1. **型号与固件优先**：CR / CRs / SR / ST、CPU 点数、固件 V1.x / V2.x / V2.4 / V2.8、有无以太网端口、可否挂扩展模块与信号板，决定一个做法能不能用。CR20s-CR60s 无以太网、不支持扩展模块与信号板，V2.4+ 不适用于 CR/CRs。
2. **下载即覆盖**：下载程序块/数据块/系统块会彻底覆盖 CPU 中原有内容；跨版本方向不可逆（V2.8 不可降级）。
3. **数值不轻信**：本手册多处在 PDF 文本层塌陷（SMB 位图、回路表、支持矩阵、HSC 表）。凡卡片 B 段标注 A5 的，只引用规则与顺序，不引用数值或位号。
4. **矛盾要选边**：书中 60 处登记在案的前后不一（回路表 80 vs 120/240 字节、只读 SM 区间声明、Error 类型、站名与 IP 口径等）。相关卡片已写明本卡采取哪个口径与依据页。

## 能力域总览

| 能力域 | 卡数 |
|---|---|
| 选型与版本兼容 | 2 |
| 安全与访问保护 | 1 |
| 连接与下载运行 | 1 |
| 安装接线与电源 | 2 |
| 运行时模型与存储 | 3 |
| 程序结构与项目 | 2 |
| 系统块组态 | 2 |
| Web 服务器与远程访问 | 2 |
| 指令与数据类型规则 | 17 |
| 通信网络与连接资源 | 6 |
| 协议库与现场总线 | 8 |
| 调试监视与强制 | 2 |
| PID 控制与自整定 | 1 |
| 运动控制与高速计数 | 2 |
| 技术规范与资源限额 | 2 |
| 诊断与错误码 | 1 |
| 特殊存储器 SM 地图 | 2 |

## 选型与版本兼容（2 张）

| 何时用（意图） | 能力 | 关键词 | 卡片 | 页锚点 |
|---|---|---|---|---|
| 新项目该选 CR 还是 SR/ST；这台 CPU 支持不支持以太网和扩展模块；要做脉冲输出选哪个型号 | 按通信/扩展/运动需求选定 CPU 产品线与固件门槛 | 产品线、紧凑型 CR、标准型 SR ST、无以太网端口、扩展模块上限、信号板、5 V DC 功率预算、晶体管输出、高速计数器 HSC | [`cards/c001-cpu-selection-and-family-gates.md`](cards/c001-cpu-selection-and-family-gates.md) | ['p21', 'p22', 'p23', 'p24', 'p32', 'p33', 'p35', 'p47', 'p49', 'p52', 'p65', 'p68', 'p71', 'p75', 'p99', 'p153', 'p155', 'p157', 'p172', 'p176', 'p180', 'p181', 'p185', 'p186'] |
| 这台 CPU 能不能刷 V2.8 / V2.7；升级后想退回原来的固件行不行；这个功能要什么固件版本 | 判定固件升降级与项目文件的跨版本可用性 | 固件升级、固件降级、订货号后缀、0AA0、0AA1、V2.8、V2.4 不适用于 CR、POU 加密、版本兼容 | [`cards/c002-firmware-upgrade-rollback-gate.md`](cards/c002-firmware-upgrade-rollback-gate.md) | ['p24', 'p26', 'p28', 'p32', 'p43', 'p163', 'p22', 'p35'] |

## 安全与访问保护（1 张）

| 何时用（意图） | 能力 | 关键词 | 卡片 | 页锚点 |
|---|---|---|---|---|
| 怎么把核心算法子程序加密不让别人看；为什么 V2.8 加密的项目在旧版 Micro/WIN SMART 里打不开；解锁 POU 时“永久删除密码”要不要勾 | 用 POU 密码保护程序块、区分临时授权与永久删除并迁移旧项目加密方案 | POU 密码保护、2.6.1、保护节点、对此 POU 进行密码保护、用密码保护所有 POU、永久删除密码、Permanently remove password、授权 Authorize、临时授权 | [`cards/c020-pou-password-protection-unlock-and-v28-migration.md`](cards/c020-pou-password-protection-unlock-and-v28-migration.md) | ['p43', 'p44', 'p45', 'p107'] |

## 连接与下载运行（1 张）

| 何时用（意图） | 能力 | 关键词 | 卡片 | 页锚点 |
|---|---|---|---|---|
| 新 CPU 第一次编程找不到 CPU，是不是电缆坏了；能查到 CPU 但连不上；只想更新程序不想动组态，能不能不勾系统块 | 首次建立与 CPU 的通信并完成“匹配→下载→RUN”闭环 | 首次连接 CPU、通信对话框、查找 CPU 添加 CPU、PC/PPI 电缆 PPI.1、RS485 默认地址 2 9.6 Kbps、网络类别 子网、系统块生效条件、下载块选择 CTRL+D、系统块有密码一起下载 | [`cards/c021-first-connect-and-download.md`](cards/c021-first-connect-and-download.md) | ['p48', 'p49', 'p50', 'p52', 'p53', 'p54', 'p58', 'p60', 'p61', 'p105', 'p108', 'p112', 'p113', 'p116', 'p123', 'p153', 'p154'] |

## 安装接线与电源（2 张）

| 何时用（意图） | 能力 | 关键词 | 卡片 | 页锚点 |
|---|---|---|---|---|
| 加了继电器模块后 CPU 偶发异常，是不是没装抑制电路；外部 24 V 能不能和 CPU 传感器电源并起来用；挂满 6 个扩展模块前要算什么 | 上电前审查 24 V 供电分工、安装布置与负载抑制接线 | 功率预算 5 V DC 24 V DC、非隔离 M 等电位、外部电源禁止并联、自然对流冷却 25 mm、垂直安装降 10 ℃、DIN 导轨 75 mm 端盖 8WA1、单点接地 屏蔽 CPU 端、导线温度高 30 ℃、表 4-11 端子规格 扭矩 | [`cards/c022-wiring-power-budget-suppression.md`](cards/c022-wiring-power-budget-suppression.md) | ['p63', 'p64', 'p65', 'p66', 'p67', 'p69', 'p70', 'p77', 'p78', 'p79', 'p80', 'p81', 'p82', 'p83'] |
| 挂满 6 个扩展模块前怎么算供电够不够；上电后模块时隐时现、少认一个模块是供电问题吗；24 V 预算不够能不能把外部电源并联上去 | 核算 CPU 与扩展模块的 5 V/24 V 双预算并遵守电源互连与 M 等电位规则 | 功率预算、附录 B、5 V DC、SM 总线、24 V DC 传感器电源 300 mA、可用电流 EM 总线 1400 mA、电流差额、功率要求计算、B.3 模板 | [`cards/c056-cpu-5v-24v-power-budget-and-supply-interconnection.md`](cards/c056-cpu-5v-24v-power-budget-and-supply-interconnection.md) | ['p1023', 'p1024', 'p1025', 'p1026'] |

## 运行时模型与存储（3 张）

| 何时用（意图） | 能力 | 关键词 | 卡片 | 页锚点 |
|---|---|---|---|---|
| 加了一块扩展模块后程序里的 I/O 地址全错位了怎么办；AIW 地址填奇数为什么报错；指针怎么建、为什么改了指针没反应 | 规划并核验存储区寻址、指针间接寻址与扩展 I/O 地址 | 寻址 绝对地址、过程映像 I/Q、V 存储器、L 局部变量、HC 只读双字、AIW AQW 偶数地址、扩展模块地址错位、信号板 I7.0 Q7.0 AI12 AQ12、间接寻址 指针 & 与 * | [`cards/c024-memory-addressing-pointer-io-plan.md`](cards/c024-memory-addressing-pointer-io-plan.md) | ['p89', 'p90', 'p96', 'p97', 'p98', 'p99', 'p100', 'p101', 'p102', 'p103', 'p104', 'p121', 'p135'] |
| 现场只有 PLC 没有源文件，能不能把程序弄回来；上传回来的工程为什么没有符号表和注释；我只想下程序，会不会把现场组态冲掉 | 程序与组态在 CPU / PC / 存储卡之间的安全搬运 | 上传 CTRL+U、上传到新项目、符号表 状态图表 注释不可上传、下载即覆盖、系统块 STOP 才能下载、下载五阶段 PLC 编译、S7_JOB.S7S TO_ILM RESET_TO_FACTORY FWUPDATE、MLFB .upd 固件更新、循环上电 LED 2 Hz 异相 | [`cards/c025a-program-config-transport.md`](cards/c025a-program-config-transport.md) | ['p104', 'p106', 'p107', 'p108', 'p109', 'p110', 'p111', 'p112', 'p113', 'p114', 'p115', 'p117', 'p139', 'p140', 'p141', 'p142', 'p143', 'p144', 'p145', 'p146', 'p147', 'p148', 'p183', 'p184', 'p185', 'p217'] |
| 为什么同一扫描里两次读 AIW 值不一样；什么时候才该用立即 I/O；子例程为什么能缩短扫描时间、结构上限是多少 | 用扫描模型决定 I/O 访问方式、程序结构上限与上电数据恢复 | 过程映像 PII PIQ、模拟量不进扫描、AIW AQW 偶数字节、立即指令 =I SI RI、扫描五任务、嵌套 8 级 4 级 14 层、L 存储器 64 60 字节、参数 16 个上限、局部变量井号 符号解析顺序 | [`cards/c025b-scan-model-structure-constraints.md`](cards/c025b-scan-model-structure-constraints.md) | ['p85', 'p86', 'p87', 'p88', 'p95', 'p96', 'p115', 'p121', 'p135', 'p136', 'p137', 'p138', 'p161', 'p162', 'p223', 'p230', 'p231'] |

## 程序结构与项目（2 张）

| 何时用（意图） | 能力 | 关键词 | 卡片 | 页锚点 |
|---|---|---|---|---|
| 不停机改个参数行不行，有什么风险；在线删了输出逻辑为什么设备还保持动作；RUN 编辑下载完为什么没起作用 | 判定改动能否在 RUN 模式下在线编辑下载并预判"改了不生效/删了不终止" | RUN 模式编辑 Edit in Run、固件 V2.0、程序块 OB1 子例程 中断、系统块 数据块 只能 STOP、首次扫描标志、输出保持最后状态、HSC PLS Motion 继续运行、ATCH DTCH ENI DISI、RCV 表地址 写旧地址 | [`cards/c026a-run-mode-online-edit-gate.md`](cards/c026a-run-mode-online-edit-gate.md) | ['p149', 'p150', 'p151'] |
| 把老 S7-200 的 .mwp 工程搬到 SMART 上；打开老项目后有几段网络不见了；系统块参数全变回默认了 | 迁移老 Micro/WIN 项目到 SMART 并复核被静默丢弃的内容 | mwp、Micro/WIN 4.0、项目迁移、系统符号表、绝对 SM 寻址、交叉引用表、向导块、默认系统块、版本兼容 | [`cards/c027-legacy-mwp-project-migration.md`](cards/c027-legacy-mwp-project-migration.md) | ['p122', 'p123', 'p131', 'p132'] |

## 系统块组态（2 张）

| 何时用（意图） | 能力 | 关键词 | 卡片 | 页锚点 |
|---|---|---|---|---|
| 改了 DI 滤波时间为什么现场出现漏检/漏计；5 ms 的接近开关脉冲 CPU 读不到怎么办；脉冲捕捉和输入滤波该先调哪个 | 组态并核验数字量输入滤波/脉冲捕捉与模拟量·温度输入的真实生效条件 | 数字量输入滤波、0.2 ms 12.8 ms、0.2 µs 12.8 µs、6.4 ms 默认、前 14 点 I0.0-I0.7 I1.0-I1.5、脉冲捕捉位、沿中断、断电再上电、下载系统块 | [`cards/c028a-di-filter-pulse-capture-and-analog-input-config-effect.md`](cards/c028a-di-filter-pulse-capture-and-analog-input-config-effect.md) | ['p157', 'p158', 'p159', 'p167', 'p168', 'p169', 'p170', 'p171', 'p172', 'p173', 'p174', 'p175', 'p176', 'p177', 'p178', 'p179', 'p180'] |
| CPU 进 STOP 后输出会是什么状态；停机时想让阀回零位该怎么组态；清除 PLC 存储区会不会把模拟量输出打回 0 | 在 RUN→STOP、清除存储区与复位出厂前评估输出状态与访问面 | STOP 模式输出、替换值、冻结在最后状态、默认替换值 OFF 0、-32512 32511、清除 PLC 存储区、选择性清除、删除系统块、状态图改 AQ | [`cards/c028b-stop-mode-output-clear-memory-and-startup-evaluation.md`](cards/c028b-stop-mode-output-clear-memory-and-startup-evaluation.md) | ['p111', 'p115', 'p160', 'p164', 'p165', 'p166', 'p167', 'p170', 'p171', 'p183', 'p184', 'p185'] |

## Web 服务器与远程访问（2 张）

| 何时用（意图） | 能力 | 关键词 | 卡片 | 页锚点 |
|---|---|---|---|---|
| 第一次开通 SMART 的 Web 服务器要做什么；浏览器打开 https 报证书不受信任怎么解；用户自定义 Web 页面资源下不进 CPU | 开通 S7-200 SMART Web 服务器并建立证书信任链 | Web 服务器、HTTPS、证书管理、内部证书、外部证书、p12 CA 4 KB、自动延期 7 天、用户权限、监控表 | [`cards/c029-web-server-https-enable.md`](cards/c029-web-server-https-enable.md) | ['p187', 'p196', 'p207', 'p215', 'p217'] |
| 想通过 Web 页面改某个量，这个量该放在哪个存储区；Web 上能不能改 I 点或高速计数值；激活 Web 服务器后 IP 可以动态分配吗 | 设计 Web 服务器暴露变量与用户权限并规避三处静默坑 | Web 服务器向导、固定 IP、暖启动或上电、PPI 下载改名称 IP、Web 监控表、只读 SM I HC AI T C 位、读写 V Q M AQ 当前值、三个监控表、四个用户 | [`cards/c030-web-server-exposed-variables-and-silent-limits.md`](cards/c030-web-server-exposed-variables-and-silent-limits.md) | ['p190', 'p191', 'p192', 'p193', 'p194', 'p195', 'p196', 'p209', 'p210', 'p211', 'p212', 'p213', 'p214'] |

## 指令与数据类型规则（17 张）

| 何时用（意图） | 能力 | 关键词 | 卡片 | 页锚点 |
|---|---|---|---|---|
| 中断偶发丢失怎么定位；改了 SMB34 定时中断周期没变；主程序和中断共用一个变量数据被写坏 | 诊断中断丢失/不响应并守住主程序与中断的共享数据一致性 | 中断、ENI、DISI、ATCH、DTCH、CEVNT、队列溢出位 SM4.0 SM4.1 SM4.2、优先级组、定时中断 SMB34 | [`cards/c032-interrupt-loss-diagnosis.md`](cards/c032-interrupt-loss-diagnosis.md) | ['p384', 'p387', 'p389', 'p390', 'p393', 'p395'] |
| CPU 无故跳 STOP 没原因；报扫描看门狗超时怎么办；HMI 突然掉线同时输出不刷新 | 用 END / STOP / WDR 与看门狗闭环管理扫描时间 | 扫描时间、看门狗、WDR、500 ms、001AH、END、STOP、立即 I/O、强制值更新 | [`cards/c034a-scan-time-watchdog-closure.md`](cards/c034a-scan-time-watchdog-closure.md) | ['p415', 'p416', 'p417', 'p1030', 'p1079', 'p1080'] |
| 重复工序步骤怎么写成顺控；并行工序汇合怎么判；SCR 段里能不能跳转 | 用 SCR 顺控继电器构建顺序控制结构并守住 S 位所有权 | SCR、顺控继电器、LSCR、SCRT、SCRE、CSRE、S 位、S 堆栈、分散流 | [`cards/c034b-scr-structure-and-sbit-ownership.md`](cards/c034b-scr-structure-and-sbit-ownership.md) | ['p405', 'p406', 'p407', 'p408', 'p409', 'p410', 'p411', 'p412', 'p413', 'p414', 'p415'] |
| 移位后用 SM1.1 判错总是误报；SHL/ROL 的 N 来自 HMI 写进去的值不确定会怎样；SHRB 最长能多长、方向怎么定 | 按 SM1.1/SM1.0 真实语义与 SHRB 边界核验移位类指令 | SHL、SHR、ROL、ROR、SHRB、SM1.1、SM1.0、饱和、求模 | [`cards/c035-shift-sm11-shrb-bounds.md`](cards/c035-shift-sm11-shrb-bounds.md) | ['p396', 'p399', 'p418', 'p419', 'p421', 'p422'] |
| 用表格做历史值队列该怎么起手；FIFO 出队后条目数为什么乱跳；ATT 写不进条目 | 表格族指令（ATT/FIFO/LIFO/FND）的建表、沿触发与结果判读纪律 | 表格指令、ATT 添表、FIFO LIFO、FND 查表、TL 最大表格长度、EC 条目计数、100 个数据条目、沿触发 EU、SM1.4 SM1.5 0091H | [`cards/c037-table-instruction-discipline.md`](cards/c037-table-instruction-discipline.md) | ['p429', 'p430', 'p431', 'p432', 'p433', 'p434', 'p435', 'p436', 'p437'] |
| 定时时间跟设定值对不上；定时器放在条件分支里为什么不准；我要 1 ms 分辨率该用哪只定时器 | 按“何时更新”选择定时器时基并诊断定时不准 | 定时器 TON TOF TONR、1 ms T32 T96、10 ms T33-T36 T97-T100、100 ms T37-T63 T101-T255、TONR T0 T64、时基不可指定、扫描起点更新、每扫描执行一次、PV 增大 1 最小间隔 | [`cards/c038-timer-resolution-and-drift.md`](cards/c038-timer-resolution-and-drift.md) | ['p437', 'p438', 'p440', 'p441', 'p442', 'p443', 'p444', 'p445'] |
| 子例程最多能套几层；中断里调用子例程限制是多少；子例程参数怎么定义传几个 | 设计子例程接口并规避同周期多次调用与累加器共享风险 | 子例程、SBR、CALL、CRET、嵌套深度、调用参数、IN_OUT、TEMP、局部存储器 L | [`cards/c039-subroutine-interface-hidden-failures.md`](cards/c039-subroutine-interface-hidden-failures.md) | ['p447', 'p448', 'p449', 'p450', 'p451', 'p452', 'p453'] |
| 两台 SMART 用 GET/PUT 传数据，表该怎么填；GET 一直不回来，状态位怎么判；错误码 1/2/4/5 分别是什么意思 | 建 16 字节表轮询 GET/PUT 交换数据并按状态位与错误码收口 | GET PUT 以太网、16 字节表 偏移、状态字节 D A E、错误码 1 2 3 4 5、222 字节 212 字节、16 条激活 8 个连接、FILL 清零、LDN SM0.1 互锁、最长未激活 回收连接 | [`cards/c042a-get-put-ethernet-table-polling.md`](cards/c042a-get-put-ethernet-table-polling.md) | ['p244', 'p245', 'p246', 'p247', 'p248', 'p249', 'p250', 'p251', 'p263', 'p264', 'p265', 'p266', 'p268'] |
| SMART 用 TCP 跟第三方设备通信，指令顺序怎么排；断网恢复后为什么不再通信，会自动重连吗；TSEND 为什么发了一遍又发一遍 | 用 OUC 建立 TCP/UDP/ISO-on-TCP 链路并守住消息边界与重连责任 | OUC 开放式用户通信、TCON TSEND TRECV TDCON、TCP 流 消息边界、ISO-on-TCP UDP、不会自动重连、REQ 上升沿 重复发送、表参数保持不变、1024 字节、连接 ID 0-65534 | [`cards/c042b-ouc-tcp-udp-connection-rules.md`](cards/c042b-ouc-tcp-udp-connection-rules.md) | ['p267', 'p268', 'p269', 'p270', 'p271', 'p272', 'p273', 'p275', 'p276', 'p277', 'p278', 'p279'] |
| 程序在跑但结果不对 CPU 也没故障；怎么读到具体错误代码；HMI 显示空白或假 0 | 捕获并译码非致命运行时错误并识别静默失败 | 非致命错误、ENO、GET_ERROR、GERR、ECODE、SM4.3、SM1.1、0091H、空格填充 | [`cards/c043-nonfatal-error-eno-sm-gerr.md`](cards/c043-nonfatal-error-eno-sm-gerr.md) | ['p281', 'p282', 'p283', 'p285', 'p286', 'p289', 'p290', 'p292', 'p297', 'p299', 'p300', 'p338', 'p342', 'p350', 'p351', 'p366', 'p382', 'p402', 'p417', 'p421', 'p429', 'p1028', 'p1029', 'p1030'] |
| 把接收的文本流转成实数为什么小了一百万倍还不报警；ITA/RTA 的缓冲区要留几个字节；转换指令执行后怎么知道结果可不可信 | 选型并校验数值↔ASCII/STRING 转换链的缓冲区、格式与量程变换 | 标准转换指令、9.5、ATH、HTA、ITA、DTA、RTA、ITS、DTS | [`cards/c044-conversion-chain-buffer-format-and-scaling-validation.md`](cards/c044-conversion-chain-buffer-format-and-scaling-validation.md) | ['p285', 'p286', 'p287', 'p288', 'p289', 'p290', 'p291', 'p293', 'p294', 'p295', 'p296', 'p297', 'p298', 'p299', 'p300', 'p302', 'p303', 'p304', 'p305'] |
| 接编码器计数怎么写程序；HSC 模式改不了 / 第二次 HDEF 报错；计数速率上不去只有几十赫兹 | 初始化高速计数器（HDEF 一次定终身 / 输入冲突 / 滤波瓶颈 / 测频档） | 高速计数器、HSC、HDEF、控制字节 SMB37、16#F8、SMB195、SMD38、HC0、中断事件 12 27 28 | [`cards/c045a-high-speed-counter-init.md`](cards/c045a-high-speed-counter-init.md) | ['p310', 'p311', 'p312', 'p313', 'p314', 'p315', 'p316', 'p317', 'p318', 'p320', 'p323', 'p324', 'p325', 'p326', 'p327', 'p328', 'p333', 'p334', 'p336', 'p337'] |
| 两个地方都用了 C5 结果计数被清零；计数器断电后数值还在不在；CTU 数到 32767 就不动了 | 普通计数器（C0-C255）的编号独占与保持性口径 | CTU、CTD、CTUD、计数器编号、C0-C255、当前值、计数器位、复位、32767 | [`cards/c045b-counter-number-and-retention.md`](cards/c045b-counter-number-and-retention.md) | ['p306', 'p307', 'p308', 'p161'] |
| PLS 输出点强制没反应是不是坏了；我的 CPU 有几个 PTO/PWM 通道；PWM 改频率档怎么改不生效 | 按 CPU 型号启用/接管/判读 PTO/PWM 输出 | PLS、PTO、PWM、Q0.0 Q0.1 Q0.3 Q0.2、控制字节 SMB67、更新位、强制无效、时基 001BH、使能位 | [`cards/c046a-pto-pwm-enable-status.md`](cards/c046a-pto-pwm-enable-status.md) | ['p338', 'p339', 'p340', 'p341', 'p342', 'p343', 'p344', 'p345'] |
| 多段 PTO 包络表怎么在 V 区排；加减速段的脉冲数和时长怎么算；包络跑着突然停了 | 计算并核验多段 PTO 包络表 | 包络表、多段 PTO、SM67.5、12 字节/段、起始频率 结束频率 脉冲计数、SMW168、SMB166、段持续 500 微秒、截断误差 | [`cards/c046b-pto-envelope-table-compute.md`](cards/c046b-pto-envelope-table-compute.md) | ['p341', 'p345', 'p347', 'p348', 'p349'] |
| 除法算出来的结果不对是不是除零了；SM1.0 能不能当"结果为 0"用；STL 写的减法符号反了 | 在采信数学结果前核验状态位与 STL 操作数语义 | SM1.1、SM1.3、溢出、除零、ENO、STL、OUT 兼作输入、MUL DIV 高低字、MINMAXI SORTI AVGB | [`cards/c047-math-status-bits-stl-verification.md`](cards/c047-math-status-bits-stl-verification.md) | ['p350', 'p351', 'p353', 'p355', 'p356', 'p357', 'p360', 'p361', 'p363', 'p364', 'p365', 'p366', 'p367', 'p397', 'p398', 'p399'] |
| PID 输出跳变或发散；切到自动瞬间输出打阶跃；手工填 PID 回路表各偏移 | 手写 PID 回路表并实现手动↔自动无扰动切换 | PID 回路表、80 字节、回路表偏移、增益 KC、采样时间 TS、偏置 MX、前一过程变量 PVn-1、0.0-1.0 标准化、无扰动切换 | [`cards/c048-pid-looptable-bumpless-transfer.md`](cards/c048-pid-looptable-bumpless-transfer.md) | ['p368', 'p369', 'p370', 'p371', 'p372', 'p373', 'p374', 'p375', 'p378', 'p379', 'p380', 'p381', 'p382', 'p383', 'p755', 'p760', 'p771', 'p1065'] |

## 通信网络与连接资源（6 张）

| 何时用（意图） | 能力 | 关键词 | 卡片 | 页锚点 |
|---|---|---|---|---|
| 通信对话框里找不到 CPU；换了台笔记本就连不上 PLC；IP 改了不生效 / 改不了 | 建立到 CPU 的第一条以太网连接（同子网 / IP 途径 / 站名 / HMI 联网） | 以太网、IP 地址、子网掩码、通信对话框、Find CPU、闪烁指示灯、静态 IP、SIP_ADDR、站名 | [`cards/c003a-ethernet-first-connection.md`](cards/c003a-ethernet-first-connection.md) | ['p462', 'p466', 'p467', 'p468', 'p470', 'p471', 'p472', 'p473', 'p475', 'p477', 'p479', 'p480', 'p552'] |
| 把 SMART CPU 做成 PROFINET 主站带第三方从站；让 S7-200 SMART 挂在 S7-1500 下面当子站；智能设备上位读到的全是 0 / 数据收发反了 | 组态 PROFINET 控制器与智能设备互联（角色门槛 / 命名 / 传送区 / 生效条件） | PROFINET、控制器、智能设备、I-Device、GSDML、PROFINET DCP、设备名称、传送区、子插槽 1000 | [`cards/c003b-profinet-controller-idevice-config.md`](cards/c003b-profinet-controller-idevice-config.md) | ['p455', 'p466', 'p475', 'p484', 'p485', 'p486', 'p490', 'p491', 'p492', 'p493', 'p495', 'p496', 'p500', 'p501', 'p502', 'p503', 'p504', 'p505', 'p506', 'p511', 'p513', 'p517', 'p518', 'p519', 'p661'] |
| DP 从站的缓冲区地址能不能在程序里写死 VB1000；换了主站的 DP 组态后 SMART 程序要不要跟着改；主站读到的数据总是慢一个扫描周期 | 组态 EM DP01 作 PROFIBUS DP 从站并按 SM 自学习搬移缓冲区 | PROFIBUS DP、EM DP01、DP 从站、缓冲区地址写死、I/O Offset in the V-memory、数据交换模式、主站读到的数据慢一个周期、缓冲区一致性、DPRD_DAT DPWR_DAT | [`cards/c004a-em-dp01-dp-slave-buffer-mapping.md`](cards/c004a-em-dp01-dp-slave-buffer-mapping.md) | ['p520', 'p521', 'p522', 'p523', 'p524', 'p525', 'p526', 'p528', 'p529', 'p531', 'p532', 'p533', 'p534', 'p536', 'p541', 'p544'] |
| DP ERROR 红灯闪烁和常亮有什么区别；DX MODE 灯灭了是不是模块坏了；主站重新 RUN 了从站还是不通信 | 按 EM DP01 四个 LED 分层定位 DP 故障并处置通信丢失后的断电锁死 | EM DP01、DP ERROR、DX MODE、DIAG、POWER LED、红色闪烁、红色点亮、断电锁死、数据交换模式 | [`cards/c004b-em-dp01-led-status-triage.md`](cards/c004b-em-dp01-led-status-triage.md) | ['p534', 'p535', 'p536'] |
| 怎么给 RS485 网上的 CPU 分配地址和波特率并让它生效；STEP 7 找不到/连不上 CPU，地址波特率该怎么组；多台 HMI 和编程设备共用一条 RS485 怎么排地址 | 组态 RS485/PPI 网并建立到 CPU 的连接 | RS485、PPI、系统块、网络地址、波特率、PC/PPI 电缆、查找 CPU、添加 CPU、EM DP01 | [`cards/c005a-rs485-ppi-config-connect.md`](cards/c005a-rs485-ppi-config-connect.md) | ['p545', 'p546', 'p547', 'p549', 'p550', 'p555', 'p560'] |
| CRs CPU 自制 RS485 线跑 Modbus/自由端口不通怎么办；自由端口下怎么还能在线调试；RS232/PPI 电缆连电子秤做自由端口要设哪些开关和延时 | 用自由端口模式经 RS485/RS232 接入第三方设备 | 自由端口、freeport、XMT、RCV、SMB30、SMB130、引脚9、CRs、USB-PPI | [`cards/c005b-free-port-interconnect.md`](cards/c005b-free-port-interconnect.md) | ['p557', 'p561', 'p562', 'p563', 'p564', 'p565'] |

## 协议库与现场总线（8 张）

| 何时用（意图） | 能力 | 关键词 | 卡片 | 页锚点 |
|---|---|---|---|---|
| 第三方 Modbus 主站要读我们 PLC 的 V 区，地址该怎么填；40001 对应 VB 几、30002 对应哪个模拟量通道；只想开放一部分数据给上位，MaxIQ/MaxAI/MaxHold 各设多少 | 为外部 Modbus 主站换算 CPU 存储区地址并裁剪可访问范围 | Modbus 寻址、Modbus 地址映射、保持寄存器、输入寄存器、线圈 离散量输入、MaxIQ MaxAI MaxHold、HoldStart、MBUS_INIT、MBUS_SERVER | [`cards/c006-modbus-address-mapping.md`](cards/c006-modbus-address-mapping.md) | ['p569', 'p570', 'p571', 'p572', 'p573', 'p587', 'p588', 'p602'] |
| S7-200 SMART 做 Modbus RTU 主站轮询仪表怎么起手；MBUS_CTRL 的 Done 一直是 FALSE、通信卡死怎么查；多条 MBUS_MSG 只有第一条成功、其余报错误 6 | 实现 Modbus RTU 主站轮询与 CPU 作从站，并按错误码分层排障 | Modbus RTU、MBUS_CTRL、MB_CTRL2、MBUS_MSG、MB_MSG2、MBUS_INIT、MBUS_SLAVE、每扫描调用、单条消息激活 | [`cards/c007a-modbus-rtu-master-slave-setup-and-error-triage.md`](cards/c007a-modbus-rtu-master-slave-setup-and-error-triage.md) | ['p573', 'p574', 'p575', 'p576', 'p577', 'p578', 'p579', 'p580', 'p581', 'p582', 'p583', 'p584', 'p585', 'p586', 'p587', 'p588', 'p589', 'p590', 'p591', 'p592', 'p593', 'p594', 'p602', 'p611'] |
| 库指令能不能一部分放主程序一部分放中断；引入这个库要吃掉多少 V 存储器和程序空间；改了库存储器的起始地址为什么程序空间也变了 | 引入任何 Siemens 库前的调用上下文、V 区/程序空间与用户库闸门检查 | Siemens 库、库调用上下文、主程序、中断例程、通用异常 165、OUC 错误码 5、库存储器命令、V 存储器块字节数、程序空间 VB0 | [`cards/c007b-siemens-library-call-context-and-resource-budget.md`](cards/c007b-siemens-library-call-context-and-resource-budget.md) | ['p567', 'p568', 'p569', 'p574', 'p575', 'p595', 'p613', 'p664', 'p739', 'p740'] |
| SMART 做 Modbus TCP 主站轮询几台服务器怎么写；MBUS_CLIENT 的 Done 一直不置位或看起来没执行；做 Modbus TCP 服务器让 SCADA 来读，MaxHold 填 2000 对不对 | 组态 Modbus TCP 客户端轮询骨架与服务器开放区并核算 OUC 连接配额 | Modbus TCP、MBUS_CLIENT、MBUS_SERVER、Connect、Req 上升沿、Done 门控、IPAddr1-4、IP_Port 502、Count 120 字 1920 位 | [`cards/c008-modbus-tcp-client-polling-and-server-zone-config.md`](cards/c008-modbus-tcp-client-polling-and-server-zone-config.md) | ['p462', 'p595', 'p596', 'p597', 'p598', 'p599', 'p600', 'p601', 'p602', 'p603', 'p604', 'p605', 'p606', 'p607', 'p608', 'p609', 'p610', 'p611', 'p612', 'p613', 'p637'] |
| 以太网 OUC 连接怎么写状态机管理；对端拔网线/重启后 TCP 通信再也不通怎么恢复；上电后客户端一直 Busy 是不是卡死了 | 用状态机建立并维持开放式用户通信（OUC）连接 | OUC、开放式用户通信、TCP_CONNECT、ISO_CONNECT、UDP_CONNECT、DISCONNECT、状态机、Busy、不自动重连 | [`cards/c009a-ouc-connection-state-machine.md`](cards/c009a-ouc-connection-state-machine.md) | ['p614', 'p615', 'p617', 'p618', 'p640', 'p651', 'p652'] |
| OUC 报错误码我该重连还是改程序；TCP 收到的报文粘在一起、四条消息变成一条怎么办；接收缓冲区太小数据被截了怎么处理 | 按错误码分诊 OUC 故障并守住 TCP 消息边界 | OUC、CheckErrors、错误码、Status、TCP 流协议、TCP_RECV、ISO-on-TCP、TSAP、UDP | [`cards/c009b-ouc-error-triage-stream-boundary.md`](cards/c009b-ouc-error-triage-stream-boundary.md) | ['p620', 'p623', 'p625', 'p628', 'p632', 'p649', 'p650'] |
| 一条 RS485 总线控多台 Micromaster 该怎么起手；给了 RUN 变频器为什么不转；HMI 连不上被 USS 占用的端口 | 用 USS 库经 RS485 轮询控制变频器并安全读写参数 | USS 协议库、USS_INIT、USS_CTRL、USS_RPM_x USS_WPM_x、Active 位图、端口独占 含 HMI、2.5 ms 中断抢占、轮询节拍 波特率、库存储器 400 字节 | [`cards/c011-uss-drive-polling-and-params.md`](cards/c011-uss-drive-polling-and-params.md) | ['p663', 'p664', 'p665', 'p666', 'p667', 'p668', 'p669', 'p670', 'p671', 'p672', 'p673', 'p674', 'p675', 'p676', 'p677', 'p678', 'p679'] |
| V90 PN 第一次挂到 S7-200 SMART 上怎么组态；SINA_POS 调了没反应；用报文 111 还是标准报文 1 | 组态并驱动 SINAMICS V90 PN 的位置、速度与参数读写 | SINAMICS 库、V90 PN、SINA_POS、SINA_SPEED、SINA_PARA_S、报文 111、标准报文 1、PROFINET 向导、间接寻址 &符号 | [`cards/c012-v90pn-pos-speed-para-setup.md`](cards/c012-v90pn-pos-speed-para-setup.md) | ['p680', 'p681', 'p682', 'p683', 'p684', 'p685', 'p686', 'p687', 'p688', 'p689', 'p690', 'p691', 'p692', 'p693', 'p694', 'p696', 'p700', 'p704', 'p706', 'p715', 'p716', 'p718', 'p721', 'p722', 'p724', 'p725', 'p726', 'p728', 'p729', 'p730', 'p731', 'p732', 'p737', 'p739'] |

## 调试监视与强制（2 张）

| 何时用（意图） | 能力 | 关键词 | 卡片 | 页锚点 |
|---|---|---|---|---|
| 程序改了下载了但不生效；状态图表怎么强制一个点；停机时输出还带电 | 用状态图表 / 强制 / 有限次扫描闭环定位程序异常 | 状态图表、强制、Force、STOP 模式下强制、有限次数扫描、单次扫描、交叉引用表、SM0.1、非易失性存储器 | [`cards/c013a-online-debug-force-limited-scan.md`](cards/c013a-online-debug-force-limited-scan.md) | ['p741', 'p742', 'p748', 'p749', 'p750', 'p751'] |
| 输出点突然不动了是不是模块坏了；CPU 的 ERROR 红灯一直亮；CPU 面板一个灯都不亮 | 按指示灯与症状分诊 S7-200 SMART 硬件故障 | 硬件故障排除、表 12-1、ERROR 灯、浪涌、抑制电路、接地、输入滤波器延时、避雷器、网络隔离器 | [`cards/c013b-hardware-symptom-triage.md`](cards/c013b-hardware-symptom-triage.md) | ['p752', 'p753'] |

## PID 控制与自整定（1 张）

| 何时用（意图） | 能力 | 关键词 | 卡片 | 页锚点 |
|---|---|---|---|---|
| 点“启动调节”立刻报错，是不是回路没在自动；预调节要满足什么条件才能开始；双向回路为什么必须先做加热再做制冷 | PID 预调节/精确调节的启动前提判据与整定结果判读 | PID 自整定、预调节、精确调节、两步整定法、继电器反馈、过零看门狗 WDOG、初始输出步 STEP、调节偏移、动态响应 ZN CHR | [`cards/c015-pid-autotune-preconditions-and-results.md`](cards/c015-pid-autotune-preconditions-and-results.md) | ['p755', 'p756', 'p757', 'p758', 'p759', 'p760', 'p761', 'p764', 'p765', 'p766', 'p767', 'p768', 'p769', 'p770', 'p771', 'p772', 'p773', 'p774'] |

## 运动控制与高速计数（2 张）

| 何时用（意图） | 能力 | 关键词 | 卡片 | 页锚点 |
|---|---|---|---|---|
| 用运动向导从零组一条轴要哪几步；组好轴下载了程序但轴不动；改了向导参数运行速度没变 | 组态一条运动轴并把三种块下载到 CPU 验证 | 运动轴、运动向导、PTO、系统块 数据块 程序块、AXISx_CTRL、输入引脚、HSC 作 ZP、相位、极性 | [`cards/c018a-motion-axis-config-download-verify.md`](cards/c018a-motion-axis-config-download-verify.md) | ['p775', 'p784', 'p787', 'p788', 'p789', 'p790', 'p791', 'p800', 'p804'] |
| 用绝对定位前怎么建立零位置；掉电或手动转过电机后坐标乱了怎么恢复；参考点搜索总错过 RP 怎么办 | 建立运动轴参考点/零位置并守住运行期调用规则 | 参考点、RP、RSEEK、LDOFF、LDPOS、RP_FAST、RP_SLOW、RPS 有效区、RP 搜索模式 | [`cards/c018b-axis-referencing-zero-point.md`](cards/c018b-axis-referencing-zero-point.md) | ['p784', 'p791', 'p798', 'p800', 'p801', 'p806', 'p812'] |

## 技术规范与资源限额（2 张）

| 何时用（意图） | 能力 | 关键词 | 卡片 | 页锚点 |
|---|---|---|---|---|
| AIW 读到 32767 是不是传感器坏了；模拟量换算该除以 27648 还是 32767；读数 28000 多算不算故障 | 用 27648 标度换算模拟量并分段判读有效值/过冲/溢出与滤波代价 | 模拟量标度 27648、满量程 32767 分母之错、过冲 下冲 27649-32511、上溢 下溢 32512-32767、7FFF 三种成因、断线检测、±10 V 361.7 μV、0-20 mA 20736 15 mA、抑制频率 积分时间 50 Hz | [`cards/c052-analog-quantity-scale-overflow-reading.md`](cards/c052-analog-quantity-scale-overflow-reading.md) | ['p973', 'p974', 'p983', 'p984', 'p985', 'p986', 'p987'] |
| 温度通道一直是 32767 是不是传感器断了；刚上电几分钟一堆报警是不是模块坏；组态里把断线报警关了为什么数值还是乱跳 | 判读热电偶/RTD 通道读数并识破"禁用报警仍报异常值" | EM AT04 热电偶、EM AR02 AR04 RTD、度数乘 10、27648 满量程、32767 7FFF、−32768 8000、冷端补偿、禁用断线报警 随机值、开路检测 红色 LED 闪烁 | [`cards/c053-thermocouple-rtd-value-reading-triage.md`](cards/c053-thermocouple-rtd-value-reading-triage.md) | ['p989', 'p990', 'p991', 'p992', 'p994', 'p996'] |

## 诊断与错误码（1 张）

| 何时用（意图） | 能力 | 关键词 | 卡片 | 页锚点 |
|---|---|---|---|---|
| CPU 自己跳 STOP、SF 和 STOP 灯一起亮，先查哪一步；PLC 报非致命错误但还在运行，要不要停；下载完停在 STOP 不进 RUN，怎么查 | 分诊并闭环处理致命错误、非致命错误与 RUN 禁止条件 | 致命错误、非致命错误、PLC 信息 对话框、运行禁止 0070 0071 0072 0073 0074、数据日志 0014、时间戳不匹配 比较、当前致命 上一个致命、事件日志 扫描速率、暖启动 Warm Start | [`cards/c057-error-code-triage-closure.md`](cards/c057-error-code-triage-closure.md) | ['p139', 'p140', 'p141', 'p142', 'p143', 'p144', 'p145', 'p146', 'p147', 'p148', 'p149', 'p152', 'p1027', 'p1028', 'p1029', 'p1030', 'p1031', 'p1032'] |

## 特殊存储器 SM 地图（2 张）

| 何时用（意图） | 能力 | 关键词 | 卡片 | 页锚点 |
|---|---|---|---|---|
| 编译过了但下载失败报操作数范围错误；旧项目升级到 V2.4/V2.8 要查什么；打开老 .mwp 后 SM 地址还能用吗 | 按只读/读写属性核验 SM 用法并迁移旧项目 SM 寻址 | 特殊存储器、SM、只读特殊存储器、读-写特殊存储器、SMB1800-SMB1999、V2.4 清除、操作数范围错误 下载失败、系统符号表、S7-200 符号表 | [`cards/c058a-sm-rw-attribute-legacy-migration.md`](cards/c058a-sm-rw-attribute-legacy-migration.md) | ['p1035', 'p1036', 'p1037', 'p1038', 'p1093'] |
| 高速计数或通信丢事件；SF 灯亮了先查哪块 SM；数据日志不再记录 | 用 SM 状态字节做分层系统排障 | 特殊存储器、SM4.0 中断队列溢出、SM5.0 IO_Err、SMB8-SMB19、SMB28 SMB29、SMW98、SMW100-SMW114、SMB480-SMB483 数据日志、SMB1800 PROFINET 设备状态 | [`cards/c058b-sm-layered-system-triage.md`](cards/c058b-sm-layered-system-triage.md) | ['p1030', 'p1039', 'p1041', 'p1042', 'p1043', 'p1044', 'p1045', 'p1046', 'p1047', 'p1048', 'p1052', 'p1053', 'p1062', 'p1063', 'p1065', 'p1066', 'p1076', 'p1077', 'p1080', 'p1081', 'p1082'] |

## 相邻能力跳转

卡片 A2 段给出显式跳转；Bundle 的 also_read 共 236 条边，可作二次路由。

## 文件地图

| 文件 | 用途 |
|---|---|
| SKILL.md | 本入口与路由表 |
| cards/*.md | 56 张六段能力卡 |
| GLOSSARY.md | 171 条术语（参考层） |
| DIGEST.md | 面向读者的精华长文 |
| numbers.md | 台账数字权威口径 |
| coverage-audit.md | 原书关键任务 T01-T30 覆盖与去向 |
| needs-review.md | 未编译能力 + 书内矛盾与不可复原登记 |
| references.md | 参考型内容及其交付位置 |
| verified.md | 通过三重验证的簇 |
| rejected/ | 记录级淘汰留痕 |
| .cangjie/capabilities/verified.yaml | 编译事实源（Capability Bundle） |
