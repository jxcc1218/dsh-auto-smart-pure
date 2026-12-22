# rejected — 阶段 1.5 记录级淘汰与降级留痕

共 117 条候选被簇级判定剔除（原因随簇登记）。簇级 rejected 为 0；
这些条目不进入任何能力卡。保留此文件以满足审计轨迹要求。

| 记录 ID | 所属簇 | 剔除/降级原因（判定原文节选） |
|---|---|---|
| T01-CS-09 | C021 | T01-CS-09: 自启动/自复位 T33 入门示例与波形 → references（方法论归 C038 卡，"短脉冲状态视图看不见"归 C013 卡）；T01-RE-30: 断电/触电警告与安装任务首条 → references，卡内只保留一句边界声明（作业安全靠 LOTO，不依赖 PLC） |
| T01-CS-45 | C024 | T01-PR-34: 常数表示法与数据范围/精度表 → references（卡内只保留"CPU 不做数据输入检查、浮点仅 6 位有效小数、字符串常数限 126 字节"三条硬口径）；T01-CS-45: 配方表与任意 V 单元指针算例 → references（作卡内 E 段示例，其无边界检查特性写进限制）；T01-TM-41: 术语族 → GLOSSARY |
| T01-CS-91 | C031 | T01-RE-89: 位逻辑族操作数/范围/编辑器可用性（LD 族、立即族、EU/ED 1024 条上限、S/R 1-255 位、复位 T/C 位会清当前值、SR/RS 不适用 STL、NOP 不适用 FBD、ALT/ALTP 为 V2.8 新增）→ references；T01-PR-90: 逻辑堆栈模型与 ALD/OLD/LPS/LRD/LPP/LDS/AENO 语义、ENO 规则 → ref |
| T01-FW-55 | C026 | T01-FW-55: 六步设计指南第 2/4/5/6 步为文档交付清单、第 3 步属安全电路（A4 不得提炼方法）→ references + 一句边界声明（安全回路独立于 CPU，CPU/I/O 断电行为信息不得用于保障安全）；T01-PR-57: 符号名/DB 语法规则、错误色码、排序与打印 → references（卡内保留"DB 首行必须显式地址""红字=语法无效、红波浪=重复符号名/地址 |
| T01-FW-86 | C029 | T01-PR-88: Web API 方法清单与 TCP 443 → references；其调用可执行性依赖《S7-200 SMART Web API 开发手册》（本手册无报文格式、编码与连接数），归 needs-review 不立卡；T01-FW-86 的算法/密钥建议清单（RSA2048、ECC P256、SHA256/384/512）与浏览器支持版本清单 → references；证书安装 |
| T01-PR-22 | C001 | T01-RE-03: 表 1-2/1-3 规格与尺寸对照属查表数据 → references.md（卡片只取"先定产品线再取列"的查法）；T01-RE-21: 通信选项容量（126 可寻址设备 / 12 Mbps / 每段 32 设备）为参数清单 → references.md；T01-PR-22: 编程电脑 OS/KB4474419/管理员权限/350 MB 为安装前置清单，无方法论 → ref |
| T01-PR-24 | C019 | T01-PR-25: 密码长度四套口径互不一致（POU 10-32、CPU 10-63、Web 用户 10-30、p42"至少十个字符"、CA 建议 ≥12 且该句在切片中被截断）→ 按 A3 转 needs-review.md；T01-PR-24: 端口表中"PROFINET UDP 34962/34963/34964 始终打开不能禁用"等行序为 OCR 断行产物，具体端口号须回原页核对；T01 |
| T01-PR-25 | C019 | T01-PR-25: 密码长度四套口径互不一致（POU 10-32、CPU 10-63、Web 用户 10-30、p42"至少十个字符"、CA 建议 ≥12 且该句在切片中被截断）→ 按 A3 转 needs-review.md；T01-PR-24: 端口表中"PROFINET UDP 34962/34963/34964 始终打开不能禁用"等行序为 OCR 断行产物，具体端口号须回原页核对；T01 |
| T01-PR-32 | C027 | T01-RE-31: 界面 13 个区域与项目树右键操作属 GUI 路径，降 references.md；T01-RE-58: 向导与调试功能清单为清单内容，降 references.md（供各功能卡索引用）；T01-PR-32: 编辑器互换性（LAD/FBD 可转 STL、STL 不一定可转图形）为规则事实，降 references.md/GLOSSARY |
| T01-PR-34 | C024 | T01-PR-34: 常数表示法与数据范围/精度表 → references（卡内只保留"CPU 不做数据输入检查、浮点仅 6 位有效小数、字符串常数限 126 字节"三条硬口径）；T01-CS-45: 配方表与任意 V 单元指针算例 → references（作卡内 E 段示例，其无边界检查特性写进限制）；T01-TM-41: 术语族 → GLOSSARY |
| T01-PR-57 | C026 | T01-FW-55: 六步设计指南第 2/4/5/6 步为文档交付清单、第 3 步属安全电路（A4 不得提炼方法）→ references + 一句边界声明（安全回路独立于 CPU，CPU/I/O 断电行为信息不得用于保障安全）；T01-PR-57: 符号名/DB 语法规则、错误色码、排序与打印 → references（卡内保留"DB 首行必须显式地址""红字=语法无效、红波浪=重复符号名/地址 |
| T01-PR-68 | C028 | T01-PR-68: RS485 端口地址 1–126/默认 2、波特率三档、IP/子网掩码/网关口径属参数与概念罗列，站名称 DNS 规则属规则清单 → references.md（GLOSSARY + 通信组态附录，对应 T22）；T01-PR-73: 四级权限"允许/有限制/不允许"矩阵为 p162–164 表格，文本层逐格不可复原（A5），且密码长度口径与书内他处不一致（A3，本簇记为 1 |
| T01-PR-69 | C026 | T01-FW-55: 六步设计指南第 2/4/5/6 步为文档交付清单、第 3 步属安全电路（A4 不得提炼方法）→ references + 一句边界声明（安全回路独立于 CPU，CPU/I/O 断电行为信息不得用于保障安全）；T01-PR-57: 符号名/DB 语法规则、错误色码、排序与打印 → references（卡内保留"DB 首行必须显式地址""红字=语法无效、红波浪=重复符号名/地址 |
| T01-PR-73 | C028 | T01-PR-68: RS485 端口地址 1–126/默认 2、波特率三档、IP/子网掩码/网关口径属参数与概念罗列，站名称 DNS 规则属规则清单 → references.md（GLOSSARY + 通信组态附录，对应 T22）；T01-PR-73: 四级权限"允许/有限制/不允许"矩阵为 p162–164 表格，文本层逐格不可复原（A5），且密码长度口径与书内他处不一致（A3，本簇记为 1 |
| T01-PR-88 | C029 | T01-PR-88: Web API 方法清单与 TCP 443 → references；其调用可执行性依赖《S7-200 SMART Web API 开发手册》（本手册无报文格式、编码与连接数），归 needs-review 不立卡；T01-FW-86 的算法/密钥建议清单（RSA2048、ECC P256、SHA256/384/512）与浏览器支持版本清单 → references；证书安装 |
| T01-PR-90 | C031 | T01-RE-89: 位逻辑族操作数/范围/编辑器可用性（LD 族、立即族、EU/ED 1024 条上限、S/R 1-255 位、复位 T/C 位会清当前值、SR/RS 不适用 STL、NOP 不适用 FBD、ALT/ALTP 为 V2.8 新增）→ references；T01-PR-90: 逻辑堆栈模型与 ALD/OLD/LPS/LRD/LPP/LDS/AENO 语义、ENO 规则 → ref |
| T01-RE-03 | C001 | T01-RE-03: 表 1-2/1-3 规格与尺寸对照属查表数据 → references.md（卡片只取"先定产品线再取列"的查法）；T01-RE-21: 通信选项容量（126 可寻址设备 / 12 Mbps / 每段 32 设备）为参数清单 → references.md；T01-PR-22: 编程电脑 OS/KB4474419/管理员权限/350 MB 为安装前置清单，无方法论 → ref |
| T01-RE-04 | C002 | T01-RE-04: V2.3→V2.8 逐功能变更史属"版本变更说明" → references.md（卡片只引用"功能名→引入版本→受影响订货号"的查法，并逐条标版本相关 A2） |
| T01-RE-18 | C022 | T01-RE-18: 安全边界与绝缘口径声明（"不能用于保障安全的目的""24 V DC 电路间隔离仅适于工作状态""须用急停/机电超驰等独立于 PLC 的冗余保护"）按 A4 只作边界声明，不入可执行步骤，转 references.md + needs-review.md 登记 |
| T01-RE-21 | C001 | T01-RE-03: 表 1-2/1-3 规格与尺寸对照属查表数据 → references.md（卡片只取"先定产品线再取列"的查法）；T01-RE-21: 通信选项容量（126 可寻址设备 / 12 Mbps / 每段 32 设备）为参数清单 → references.md；T01-PR-22: 编程电脑 OS/KB4474419/管理员权限/350 MB 为安装前置清单，无方法论 → ref |
| T01-RE-23 | C019 | T01-PR-25: 密码长度四套口径互不一致（POU 10-32、CPU 10-63、Web 用户 10-30、p42"至少十个字符"、CA 建议 ≥12 且该句在切片中被截断）→ 按 A3 转 needs-review.md；T01-PR-24: 端口表中"PROFINET UDP 34962/34963/34964 始终打开不能禁用"等行序为 OCR 断行产物，具体端口号须回原页核对；T01 |
| T01-RE-29 | C020 | T01-RE-29: 项目密码的 GUI 路径 + 三级密码关系说明为清单，降 references.md/GLOSSARY（其中"项目密码长度与构成规则本切片未给"须回原页） |
| T01-RE-30 | C021 | T01-CS-09: 自启动/自复位 T33 入门示例与波形 → references（方法论归 C038 卡，"短脉冲状态视图看不见"归 C013 卡）；T01-RE-30: 断电/触电警告与安装任务首条 → references，卡内只保留一句边界声明（作业安全靠 LOTO，不依赖 PLC） |
| T01-RE-31 | C027 | T01-RE-31: 界面 13 个区域与项目树右键操作属 GUI 路径，降 references.md；T01-RE-58: 向导与调试功能清单为清单内容，降 references.md（供各功能卡索引用）；T01-PR-32: 编辑器互换性（LAD/FBD 可转 STL、STL 不一定可转图形）为规则事实，降 references.md/GLOSSARY |
| T01-RE-54 | C025 | T01-RE-54: CPU/EM 状态 LED 全表属状态位定义罗列 → references.md（A 卡只取"2 Hz 异相=Busy、STOP 2 Hz=卡操作成功、STOP+ERROR 同相=存储卡错误、1 Hz 闪=存在强制值"四条判据，EM 通道 LED 与禁用诊断时 I/O 错误不可见两条留作排障提示）；T01-TM-37: 扫描周期定义与五任务 → GLOSSARY；其中"表 5 |
| T01-RE-58 | C027 | T01-RE-31: 界面 13 个区域与项目树右键操作属 GUI 路径，降 references.md；T01-RE-58: 向导与调试功能清单为清单内容，降 references.md（供各功能卡索引用）；T01-PR-32: 编辑器互换性（LAD/FBD 可转 STL、STL 不一定可转图形）为规则事实，降 references.md/GLOSSARY |
| T01-RE-79 | C028 | T01-PR-68: RS485 端口地址 1–126/默认 2、波特率三档、IP/子网掩码/网关口径属参数与概念罗列，站名称 DNS 规则属规则清单 → references.md（GLOSSARY + 通信组态附录，对应 T22）；T01-PR-73: 四级权限"允许/有限制/不允许"矩阵为 p162–164 表格，文本层逐格不可复原（A5），且密码长度口径与书内他处不一致（A3，本簇记为 1 |
| T01-RE-89 | C031 | T01-RE-89: 位逻辑族操作数/范围/编辑器可用性（LD 族、立即族、EU/ED 1024 条上限、S/R 1-255 位、复位 T/C 位会清当前值、SR/RS 不适用 STL、NOP 不适用 FBD、ALT/ALTP 为 V2.8 新增）→ references；T01-PR-90: 逻辑堆栈模型与 ALD/OLD/LPS/LRD/LPP/LDS/AENO 语义、ENO 规则 → ref |
| T01-TM-37 | C025 | T01-RE-54: CPU/EM 状态 LED 全表属状态位定义罗列 → references.md（A 卡只取"2 Hz 异相=Busy、STOP 2 Hz=卡操作成功、STOP+ERROR 同相=存储卡错误、1 Hz 闪=存在强制值"四条判据，EM 通道 LED 与禁用诊断时 I/O 错误不可见两条留作排障提示）；T01-TM-37: 扫描周期定义与五任务 → GLOSSARY；其中"表 5 |
| T01-TM-41 | C024 | T01-PR-34: 常数表示法与数据范围/精度表 → references（卡内只保留"CPU 不做数据输入检查、浮点仅 6 位有效小数、字符串常数限 126 字节"三条硬口径）；T01-CS-45: 配方表与任意 V 单元指针算例 → references（作卡内 E 段示例，其无边界检查特性写进限制）；T01-TM-41: 术语族 → GLOSSARY |
| T02-CE-17 | C042 | T02-FW-14、T02-FW-15、T02-CE-17、T02-PR-16、T02-PR-13: 自由端口接收开始/结束条件与 SMB30/SMB87 位组合的控制字节位序，p254 与 p256-257 在本切片为乱码图形，按 A5 全部转 needs-review.md（不引用具体位号即可保留"SMB94/194 必须设为预期最大缓冲区""空闲线时间须大于一个字符时间""消息定时器取最长消 |
| T02-CE-22 | C042 | T02-FW-14、T02-FW-15、T02-CE-17、T02-PR-16、T02-PR-13: 自由端口接收开始/结束条件与 SMB30/SMB87 位组合的控制字节位序，p254 与 p256-257 在本切片为乱码图形，按 A5 全部转 needs-review.md（不引用具体位号即可保留"SMB94/194 必须设为预期最大缓冲区""空闲线时间须大于一个字符时间""消息定时器取最长消 |
| T02-CE-66 | C034 | T02-CE-66: "请勿在一个以上 POU 中使用同一 S 位"属书中警告级安全条款且该页未含安全边界原文，按 A4 只作边界声明并写入 SCR 卡的"必须保留的限制"，不独立成步；T02-PR-64: FOR-NEXT/JMP-LBL 的操作数清单与栈行为属指令规则表，降 references.md（其中"INIT>FINAL 不执行循环""JMP 与 LBL 必须同一代码段"作为编程提示保 |
| T02-CS-76 | C047 | T02-CS-76: MINMAXI/SORTI/AVGB/RANDR/LPF/FND 的书中算例与表格完整程序 → references（仅作卡内 E 段算例，其中两条规则上卡：SHRB 的 S_BIT+N 跨字节算例 V33.4+14→V35.1；FND 的 TBL 比 ATT 高一个字） |
| T02-FW-14 | C042 | T02-FW-14、T02-FW-15、T02-CE-17、T02-PR-16、T02-PR-13: 自由端口接收开始/结束条件与 SMB30/SMB87 位组合的控制字节位序，p254 与 p256-257 在本切片为乱码图形，按 A5 全部转 needs-review.md（不引用具体位号即可保留"SMB94/194 必须设为预期最大缓冲区""空闲线时间须大于一个字符时间""消息定时器取最长消 |
| T02-FW-15 | C042 | T02-FW-14、T02-FW-15、T02-CE-17、T02-PR-16、T02-PR-13: 自由端口接收开始/结束条件与 SMB30/SMB87 位组合的控制字节位序，p254 与 p256-257 在本切片为乱码图形，按 A5 全部转 needs-review.md（不引用具体位号即可保留"SMB94/194 必须设为预期最大缓冲区""空闲线时间须大于一个字符时间""消息定时器取最长消 |
| T02-PR-02 | C044 | T02-PR-02: 操作数地址区×数据类型×读写方向为跨指令族总表，且自述多张表文本层残缺 → 降 references.md（不得引用具体行）；T02-PR-26: FMT 字节的位序（c/nnn/ssss 位置）在 p290/p291/p293/p296/p298 为乱码图形，且"nnn>5 是报 0091H 还是空格填充"两处表述冲突 → 按 A5/A3 转 needs-review.md |
| T02-PR-04 | C048 | T02-RE-71: 纯查阅入口清单（p755/p760/p771/p1065）→ references.md；T02-PR-54: 控制区/死区/报警限的默认值与区间属向导参数表且自述"两列表格逐字引用可能错位"，降 references.md 并转 needs-review.md；T02-PR-04: 编译期/运行期/钳位三级错误口径与 C043、C057 的排障卡重叠，移交该卡 |
| T02-PR-13 | C042 | T02-FW-14、T02-FW-15、T02-CE-17、T02-PR-16、T02-PR-13: 自由端口接收开始/结束条件与 SMB30/SMB87 位组合的控制字节位序，p254 与 p256-257 在本切片为乱码图形，按 A5 全部转 needs-review.md（不引用具体位号即可保留"SMB94/194 必须设为预期最大缓冲区""空闲线时间须大于一个字符时间""消息定时器取最长消 |
| T02-PR-16 | C042 | T02-FW-14、T02-FW-15、T02-CE-17、T02-PR-16、T02-PR-13: 自由端口接收开始/结束条件与 SMB30/SMB87 位组合的控制字节位序，p254 与 p256-257 在本切片为乱码图形，按 A5 全部转 needs-review.md（不引用具体位号即可保留"SMB94/194 必须设为预期最大缓冲区""空闲线时间须大于一个字符时间""消息定时器取最长消 |
| T02-PR-23 | C043 | T02-PR-23: 比较指令的 B/W/D/R 类型标识符与常数位置属操作数规则表，降 references.md（其中"常数字符串必须是顶部/第一参数"作为编程提示保留） |
| T02-PR-26 | C044 | T02-PR-02: 操作数地址区×数据类型×读写方向为跨指令族总表，且自述多张表文本层残缺 → 降 references.md（不得引用具体行）；T02-PR-26: FMT 字节的位序（c/nnn/ssss 位置）在 p290/p291/p293/p296/p298 为乱码图形，且"nnn>5 是报 0091H 还是空格填充"两处表述冲突 → 按 A5/A3 转 needs-review.md |
| T02-PR-30 | C038 | 无（T02-PR-30 全表另存 references 供查表） |
| T02-PR-54 | C048 | T02-RE-71: 纯查阅入口清单（p755/p760/p771/p1065）→ references.md；T02-PR-54: 控制区/死区/报警限的默认值与区间属向导参数表且自述"两列表格逐字引用可能错位"，降 references.md 并转 needs-review.md；T02-PR-04: 编译期/运行期/钳位三级错误口径与 C043、C057 的排障卡重叠，移交该卡 |
| T02-PR-57 | C059 | T05-PR-22: 中断优先级/队列取舍与 SMB34/35 重连流程 → references（与本组 C032 T02-PR-57、PR-58 完全重复，由 C032 卡承载）；T05-PR-25: 定时器编号分组 → references（与 C038 T02-PR-30 重复，且其 1ms TONR 组缺失，口径取 p437）；T05-RE-25、RE-26、RE-27、RE-28 →  |
| T02-PR-64 | C034 | T02-CE-66: "请勿在一个以上 POU 中使用同一 S 位"属书中警告级安全条款且该页未含安全边界原文，按 A4 只作边界声明并写入 SCR 卡的"必须保留的限制"，不独立成步；T02-PR-64: FOR-NEXT/JMP-LBL 的操作数清单与栈行为属指令规则表，降 references.md（其中"INIT>FINAL 不执行循环""JMP 与 LBL 必须同一代码段"作为编程提示保 |
| T02-PR-68 | C033 | T02-PR-68: MOVB/W/D/R、BMB/BMW/BMD（N=1-255，越界 0091H）、SWAP 原地换字节序、BIR/BIW 操作数与指针写法 → references |
| T02-RE-59 | C032 | T02-RE-59: 中断事件编号 × CPU 型号支持矩阵 → references；其 p385 操作数行文本层残缺（出现"CPU 和 32"），CR 系列完整事件集不可复原 → 该矩阵的型号结论按 needs-review 处理，ATCH 前须实测确认 |
| T02-RE-71 | C048 | T02-RE-71: 纯查阅入口清单（p755/p760/p771/p1065）→ references.md；T02-PR-54: 控制区/死区/报警限的默认值与区间属向导参数表且自述"两列表格逐字引用可能错位"，降 references.md 并转 needs-review.md；T02-PR-04: 编译期/运行期/钳位三级错误口径与 C043、C057 的排障卡重叠，移交该卡 |
| T02-TM-79 | C042 | T02-FW-14、T02-FW-15、T02-CE-17、T02-PR-16、T02-PR-13: 自由端口接收开始/结束条件与 SMB30/SMB87 位组合的控制字节位序，p254 与 p256-257 在本切片为乱码图形，按 A5 全部转 needs-review.md（不引用具体位号即可保留"SMB94/194 必须设为预期最大缓冲区""空闲线时间须大于一个字符时间""消息定时器取最长消 |
| T02-TM-80 | C046 | T02-TM-80: 术语条目（包络表/管道化/超驰/时基/非致命错误/EC-TL/SCR/S 堆栈/过程映像）→ references.md 的 GLOSSARY，其中非脉冲类术语按原章归位 |
| T03-CE-10 | C003 | T03-RE-02: 含 A6 可疑老 S7-200 口径（以太网 32 网段/1024 节点、铜缆 1.5 km），不得作设计依据；T03-TM-02: UDP/TCP/ISO-on-TCP 语义属术语，移 GLOSSARY 并供 C042 OUC 卡引用；T03-PR-10/PR-11/PR-12/PR-13: 主被动、端口范围、TSAP 编码为规则表，移交 C042 的 OUC 卡作 E 辅 |
| T03-CE-19 | C004 | T03-RE-05: GSD 全参数表（Ident 0x81C7、MaxTsdr、DPV1 各值）→ references，仅 Max_Input/Output_len=244、Set_Slave_Add_Supp=0、Fail_Safe=0、I/O Offset 0-20479 作卡A限额；T03-CE-19: MPI/HMI 占后台时间，本切片无百分比口径 → 移交背景时间卡（C028/C02 |
| T03-CE-20 | C004 | T03-RE-05: GSD 全参数表（Ident 0x81C7、MaxTsdr、DPV1 各值）→ references，仅 Max_Input/Output_len=244、Set_Slave_Add_Supp=0、Fail_Safe=0、I/O Offset 0-20479 作卡A限额；T03-CE-19: MPI/HMI 占后台时间，本切片无百分比口径 → 移交背景时间卡（C028/C02 |
| T03-CE-30 | C007 | T03-RE-08: 库清单与"置入指令时自动加入受保护子例程/中断例程"属目录/菜单位置 → references.md；T03-CS-05: 从站示例 STL 只给 11 个操作数，与 MBUS_INIT 的 12 参数表及网络文字注释三方不一致（T03-CE-30），照抄必然错位 → 移 needs-review.md，卡片仅保留"SM0.1 触发 INIT 一次 + SM0.0 每扫描调用 |
| T03-CE-43 | C010 | T03-CE-43 的子断言①"PN_WR_REC 参数表中没有单独的 RecordIndex 行与 BufferLength 行对齐"与③"DataAddress 写成 DWORD 却没有给出操作数列表"经 p660/p662 回读**证伪**（PN_WR_REC 表中确有 Input/RecordIndex 与 BufferLength，DataAddress 明确给出操作数 VB、偏移 1- |
| T03-CS-05 | C007 | T03-RE-08: 库清单与"置入指令时自动加入受保护子例程/中断例程"属目录/菜单位置 → references.md；T03-CS-05: 从站示例 STL 只给 11 个操作数，与 MBUS_INIT 的 12 参数表及网络文字注释三方不一致（T03-CE-30），照抄必然错位 → 移 needs-review.md，卡片仅保留"SM0.1 触发 INIT 一次 + SM0.0 每扫描调用 |
| T03-CS-08 | C009 | T03-RE-12: OUC 错误码族全表 → references（卡B 只引用带处置动作的 8/12/13/14、15/31、16-21、24、25）；T03-RE-11: 库指令清单与"需 50 字节 V 存储器" → references，仅"带以太网口 CPU 才可用、库指令与底层 TCON/TSEND 不可混用"留在卡A前提；T03-CS-08: 符号表地址/超时基线（RecvTime |
| T03-PR-06 | C003 | T03-RE-02: 含 A6 可疑老 S7-200 口径（以太网 32 网段/1024 节点、铜缆 1.5 km），不得作设计依据；T03-TM-02: UDP/TCP/ISO-on-TCP 语义属术语，移 GLOSSARY 并供 C042 OUC 卡引用；T03-PR-10/PR-11/PR-12/PR-13: 主被动、端口范围、TSAP 编码为规则表，移交 C042 的 OUC 卡作 E 辅 |
| T03-PR-10 | C003 | T03-RE-02: 含 A6 可疑老 S7-200 口径（以太网 32 网段/1024 节点、铜缆 1.5 km），不得作设计依据；T03-TM-02: UDP/TCP/ISO-on-TCP 语义属术语，移 GLOSSARY 并供 C042 OUC 卡引用；T03-PR-10/PR-11/PR-12/PR-13: 主被动、端口范围、TSAP 编码为规则表，移交 C042 的 OUC 卡作 E 辅 |
| T03-PR-26 | C003 | T03-RE-02: 含 A6 可疑老 S7-200 口径（以太网 32 网段/1024 节点、铜缆 1.5 km），不得作设计依据；T03-TM-02: UDP/TCP/ISO-on-TCP 语义属术语，移 GLOSSARY 并供 C042 OUC 卡引用；T03-PR-10/PR-11/PR-12/PR-13: 主被动、端口范围、TSAP 编码为规则表，移交 C042 的 OUC 卡作 E 辅 |
| T03-PR-29 | C005 | T03-RE-06: 电缆电气规格（回路电阻/电容/阻抗/衰减/截面/直径）属参数表且提取后单位错位 → references.md；T03-RE-07: 端口 0 与 CM01 连接器引脚定义罗列 → references.md（B 卡只保留"CRs 的引脚 9 不得接"这一条规则）；T03-PR-29: 表 10-16 距离/波特率数值与 V01 组已降级的 T03-PR-26 同源、须实测（ |
| T03-RE-02 | C003 | T03-RE-02: 含 A6 可疑老 S7-200 口径（以太网 32 网段/1024 节点、铜缆 1.5 km），不得作设计依据；T03-TM-02: UDP/TCP/ISO-on-TCP 语义属术语，移 GLOSSARY 并供 C042 OUC 卡引用；T03-PR-10/PR-11/PR-12/PR-13: 主被动、端口范围、TSAP 编码为规则表，移交 C042 的 OUC 卡作 E 辅 |
| T03-RE-03 | C003 | T03-RE-02: 含 A6 可疑老 S7-200 口径（以太网 32 网段/1024 节点、铜缆 1.5 km），不得作设计依据；T03-TM-02: UDP/TCP/ISO-on-TCP 语义属术语，移 GLOSSARY 并供 C042 OUC 卡引用；T03-PR-10/PR-11/PR-12/PR-13: 主被动、端口范围、TSAP 编码为规则表，移交 C042 的 OUC 卡作 E 辅 |
| T03-RE-04 | C003 | T03-RE-02: 含 A6 可疑老 S7-200 口径（以太网 32 网段/1024 节点、铜缆 1.5 km），不得作设计依据；T03-TM-02: UDP/TCP/ISO-on-TCP 语义属术语，移 GLOSSARY 并供 C042 OUC 卡引用；T03-PR-10/PR-11/PR-12/PR-13: 主被动、端口范围、TSAP 编码为规则表，移交 C042 的 OUC 卡作 E 辅 |
| T03-RE-05 | C004 | T03-RE-05: GSD 全参数表（Ident 0x81C7、MaxTsdr、DPV1 各值）→ references，仅 Max_Input/Output_len=244、Set_Slave_Add_Supp=0、Fail_Safe=0、I/O Offset 0-20479 作卡A限额；T03-CE-19: MPI/HMI 占后台时间，本切片无百分比口径 → 移交背景时间卡（C028/C02 |
| T03-RE-06 | C005 | T03-RE-06: 电缆电气规格（回路电阻/电容/阻抗/衰减/截面/直径）属参数表且提取后单位错位 → references.md；T03-RE-07: 端口 0 与 CM01 连接器引脚定义罗列 → references.md（B 卡只保留"CRs 的引脚 9 不得接"这一条规则）；T03-PR-29: 表 10-16 距离/波特率数值与 V01 组已降级的 T03-PR-26 同源、须实测（ |
| T03-RE-07 | C005 | T03-RE-06: 电缆电气规格（回路电阻/电容/阻抗/衰减/截面/直径）属参数表且提取后单位错位 → references.md；T03-RE-07: 端口 0 与 CM01 连接器引脚定义罗列 → references.md（B 卡只保留"CRs 的引脚 9 不得接"这一条规则）；T03-PR-29: 表 10-16 距离/波特率数值与 V01 组已降级的 T03-PR-26 同源、须实测（ |
| T03-RE-08 | C007 | T03-RE-08: 库清单与"置入指令时自动加入受保护子例程/中断例程"属目录/菜单位置 → references.md；T03-CS-05: 从站示例 STL 只给 11 个操作数，与 MBUS_INIT 的 12 参数表及网络文字注释三方不一致（T03-CE-30），照抄必然错位 → 移 needs-review.md，卡片仅保留"SM0.1 触发 INIT 一次 + SM0.0 每扫描调用 |
| T03-RE-09 | C006 | T03-RE-09: 书中"警告 安全"级边界声明（Modbus/OUC/USS 通信无安全功能、须限制物理访问），按 A4 只作边界声明不入步骤，转 needs-review.md + references |
| T03-RE-10 | C008 | T03-RE-10: 客户端/服务器/协议异常码全表属查表内容，降为卡内 E 辅助段并同步 references.md |
| T03-RE-11 | C009 | T03-RE-12: OUC 错误码族全表 → references（卡B 只引用带处置动作的 8/12/13/14、15/31、16-21、24、25）；T03-RE-11: 库指令清单与"需 50 字节 V 存储器" → references，仅"带以太网口 CPU 才可用、库指令与底层 TCON/TSEND 不可混用"留在卡A前提；T03-CS-08: 符号表地址/超时基线（RecvTime |
| T03-RE-12 | C009 | T03-RE-12: OUC 错误码族全表 → references（卡B 只引用带处置动作的 8/12/13/14、15/31、16-21、24、25）；T03-RE-11: 库指令清单与"需 50 字节 V 存储器" → references，仅"带以太网口 CPU 才可用、库指令与底层 TCON/TSEND 不可混用"留在卡A前提；T03-CS-08: 符号表地址/超时基线（RecvTime |
| T03-RE-14 | C011 | T03-RE-14: USS_INIT/USS_RPM_x 操作数与示例 STL 属指令表 → references.md（其中"EN 用边沿脉冲""DB_Ptr 须 16 字节缓冲"两条规则已在 T04-FW-01/T04-PR-01 保留）；T04-RE-01: 表格 PDF 拆行、字/双字/实数变体的操作数对应关系需回原页核对（A5）→ references.md，不作依据；T04-RE-0 |
| T03-TM-02 | C003 | T03-RE-02: 含 A6 可疑老 S7-200 口径（以太网 32 网段/1024 节点、铜缆 1.5 km），不得作设计依据；T03-TM-02: UDP/TCP/ISO-on-TCP 语义属术语，移 GLOSSARY 并供 C042 OUC 卡引用；T03-PR-10/PR-11/PR-12/PR-13: 主被动、端口范围、TSAP 编码为规则表，移交 C042 的 OUC 卡作 E 辅 |
| T04-FW-01 | C011 | T03-RE-14: USS_INIT/USS_RPM_x 操作数与示例 STL 属指令表 → references.md（其中"EN 用边沿脉冲""DB_Ptr 须 16 字节缓冲"两条规则已在 T04-FW-01/T04-PR-01 保留）；T04-RE-01: 表格 PDF 拆行、字/双字/实数变体的操作数对应关系需回原页核对（A5）→ references.md，不作依据；T04-RE-0 |
| T04-FW-07 | C014 | T04-FW-07: 状态图表四种新建入口、插入行、从程序创建、Ctrl 拖拽、Excel 粘贴 → references（GUI 路径）；T04-PR-09: 17 操作数/4 堆栈值/11 状态位与"工具>选项"组态位置 → references（显示容量表） |
| T04-PR-01 | C011 | T03-RE-14: USS_INIT/USS_RPM_x 操作数与示例 STL 属指令表 → references.md（其中"EN 用边沿脉冲""DB_Ptr 须 16 字节缓冲"两条规则已在 T04-FW-01/T04-PR-01 保留）；T04-RE-01: 表格 PDF 拆行、字/双字/实数变体的操作数对应关系需回原页核对（A5）→ references.md，不作依据；T04-RE-0 |
| T04-PR-09 | C014 | T04-FW-07: 状态图表四种新建入口、插入行、从程序创建、Ctrl 拖拽、Excel 粘贴 → references（GUI 路径）；T04-PR-09: 17 操作数/4 堆栈值/11 状态位与"工具>选项"组态位置 → references（显示容量表） |
| T04-PR-21 | C017 | T04-PR-21: 核心数值"SS_SPEED 通常取 MAX_SPEED 的 5%~15%"的原文锚点只剩"通常"二字、audit 判为未命中，且不是已知的 U+2011 假阴性类型 → 依 V1 规则 3（未补读而依赖猜测）转 needs-review.md；T04-PR-22: "JERK_TIME 最佳设置为 ACCEL_TIME 的 40%"锚点被截为"JERK_TIME 值的最佳设置 |
| T04-PR-22 | C017 | T04-PR-21: 核心数值"SS_SPEED 通常取 MAX_SPEED 的 5%~15%"的原文锚点只剩"通常"二字、audit 判为未命中，且不是已知的 U+2011 假阴性类型 → 依 V1 规则 3（未补读而依赖猜测）转 needs-review.md；T04-PR-22: "JERK_TIME 最佳设置为 ACCEL_TIME 的 40%"锚点被截为"JERK_TIME 值的最佳设置 |
| T04-PR-25 | C018 | T04-PR-25: 仅"表 14-? 的 P1 行单元格"降级 needs-review（p789 文本层把"双相（2 输出）"英文写成 Two-phase **(3** output)，并出现与 DIS 行冲突的 Q0.6/Q0.7 行），卡片保留"输出引脚硬编码不可选 + 相模式挤占相邻轴 + P0/DIS 映射"三条规则，不引用歧义单元格 |
| T04-RE-01 | C011 | T03-RE-14: USS_INIT/USS_RPM_x 操作数与示例 STL 属指令表 → references.md（其中"EN 用边沿脉冲""DB_Ptr 须 16 字节缓冲"两条规则已在 T04-FW-01/T04-PR-01 保留）；T04-RE-01: 表格 PDF 拆行、字/双字/实数变体的操作数对应关系需回原页核对（A5）→ references.md，不作依据；T04-RE-0 |
| T04-RE-02 | C011 | T03-RE-14: USS_INIT/USS_RPM_x 操作数与示例 STL 属指令表 → references.md（其中"EN 用边沿脉冲""DB_Ptr 须 16 字节缓冲"两条规则已在 T04-FW-01/T04-PR-01 保留）；T04-RE-01: 表格 PDF 拆行、字/双字/实数变体的操作数对应关系需回原页核对（A5）→ references.md，不作依据；T04-RE-0 |
| T04-RE-03 | C012 | T04-RE-03: 库构成与程序/V 区占用字节数为参数事实，降 references.md（作卡内前置核算）；T04-RE-04: Control_table/Status_table 位定义与 ConfigEpos 对报文 111 的 31 位映射（p688-689 表）为位图内容，按 A5 不入正文、降 E 辅助段并须回原页核对；T04-RE-05: ConfigAxis 位表同上；T04 |
| T04-RE-04 | C012 | T04-RE-03: 库构成与程序/V 区占用字节数为参数事实，降 references.md（作卡内前置核算）；T04-RE-04: Control_table/Status_table 位定义与 ConfigEpos 对报文 111 的 31 位映射（p688-689 表）为位图内容，按 A5 不入正文、降 E 辅助段并须回原页核对；T04-RE-05: ConfigAxis 位表同上；T04 |
| T04-RE-05 | C012 | T04-RE-03: 库构成与程序/V 区占用字节数为参数事实，降 references.md（作卡内前置核算）；T04-RE-04: Control_table/Status_table 位定义与 ConfigEpos 对报文 111 的 31 位映射（p688-689 表）为位图内容，按 A5 不入正文、降 E 辅助段并须回原页核对；T04-RE-05: ConfigAxis 位表同上；T04 |
| T04-RE-06 | C012 | T04-RE-03: 库构成与程序/V 区占用字节数为参数事实，降 references.md（作卡内前置核算）；T04-RE-04: Control_table/Status_table 位定义与 ConfigEpos 对报文 111 的 31 位映射（p688-689 表）为位图内容，按 A5 不入正文、降 E 辅助段并须回原页核对；T04-RE-05: ConfigAxis 位表同上；T04 |
| T04-RE-07 | C013 | T04-RE-07: "另参见"页码入口清单属目录信息 → references.md（映射到卡内 E 辅助段：时间戳不匹配 p1027、附录 C 错误代码、通信 p461） |
| T04-RE-08 | C015 | T04-RE-08: 回路表偏移清单 → references.md；其中控制规范字节（偏移 99/219）的位号在 p762/p764 表头与 8 个位列无法对齐、提取后位序不可复原（A5）→ 该位号部分单独转 needs-review.md，卡片不得引用具体位号；T04-RE-09: 结果代码 00-23 与警告位 W0-W3 对照表 → references.md（卡片取分诊用途，已按 p7 |
| T04-RE-09 | C015 | T04-RE-08: 回路表偏移清单 → references.md；其中控制规范字节（偏移 99/219）的位号在 p762/p764 表头与 8 个位列无法对齐、提取后位序不可复原（A5）→ 该位号部分单独转 needs-review.md，卡片不得引用具体位号；T04-RE-09: 结果代码 00-23 与警告位 W0-W3 对照表 → references.md（卡片取分诊用途，已按 p7 |
| T04-RE-10 | C016 | T04-RE-10: PWM 通道映射（PWM0=Q0.0、PWM1=Q0.1、PWM2=Q0.3、PWM3=Q0.2）、PWMx_RUN 操作数（Cycle 时基 ms 2~65535 / µs 10~65535、Pulse 0~65535）与错误码 131 属位定义+指令操作数表 → references.md（映射到 14.1 附录 + GLOSSARY 的 PWMx_RUN 条目） |
| T04-TM-01 | C015 | T04-RE-08: 回路表偏移清单 → references.md；其中控制规范字节（偏移 99/219）的位号在 p762/p764 表头与 8 个位列无法对齐、提取后位序不可复原（A5）→ 该位号部分单独转 needs-review.md，卡片不得引用具体位号；T04-RE-09: 结果代码 00-23 与警告位 W0-W3 对照表 → references.md（卡片取分诊用途，已按 p7 |
| T05-CE-08 | C057 | T05-RE-15 与 T05-RE-16: 非致命/致命代码全表属查表内容，降为卡内 E 辅助段并同步 references.md（已由本组 p1028-1031 回读核对子表结构，但逐码含义须以原页为准）；T05-RE-17: PROFINET 报警 USI/报警数据表在本切片只呈现一行、书中未说明程序如何读到 USI → 按 A5/A3 转 needs-review.md；T05-CE-08 |
| T05-PR-07 | C050 | T05-PR-15 与 T05-RE-04: PROFINET 过程映像末地址在 A 章写 I/Q128.0-I/Q1279.7、在 E.5 写 I/Q128.0-I/Q1151.7（是否含智能设备段口径不一）→ 按 A3 转 needs-review.md，本组不得据此定地址上限；T05-TM-04: "隔离组"在切片内无定义（书中未给形式定义），不得据其判接线分组 → needs-review |
| T05-PR-15 | C050 | T05-PR-15 与 T05-RE-04: PROFINET 过程映像末地址在 A 章写 I/Q128.0-I/Q1279.7、在 E.5 写 I/Q128.0-I/Q1151.7（是否含智能设备段口径不一）→ 按 A3 转 needs-review.md，本组不得据此定地址上限；T05-TM-04: "隔离组"在切片内无定义（书中未给形式定义），不得据其判接线分组 → needs-review |
| T05-PR-17 | C058 | T05-RE-18、RE-19、RE-20、RE-21、RE-22、RE-23、RE-24: 状态/ID/报警位/轴 SM 表族与交叉引用（含 p1074 插槽 4 序列号印为 SMB1322-1327 与 16 字符结构矛盾的疑点）→ references，只作地址索引不作数值依据；T05-PR-17: SMB0 逐位定义罗列 → references（保留"只有一扫描周期的位不可用于跨周期锁存 |
| T05-PR-19 | C058 | T05-RE-18、RE-19、RE-20、RE-21、RE-22、RE-23、RE-24: 状态/ID/报警位/轴 SM 表族与交叉引用（含 p1074 插槽 4 序列号印为 SMB1322-1327 与 16 字符结构矛盾的疑点）→ references，只作地址索引不作数值依据；T05-PR-17: SMB0 逐位定义罗列 → references（保留"只有一扫描周期的位不可用于跨周期锁存 |
| T05-PR-22 | C059 | T05-PR-22: 中断优先级/队列取舍与 SMB34/35 重连流程 → references（与本组 C032 T02-PR-57、PR-58 完全重复，由 C032 卡承载）；T05-PR-25: 定时器编号分组 → references（与 C038 T02-PR-30 重复，且其 1ms TONR 组缺失，口径取 p437）；T05-RE-25、RE-26、RE-27、RE-28 →  |
| T05-PR-23 | C059 | T05-PR-22: 中断优先级/队列取舍与 SMB34/35 重连流程 → references（与本组 C032 T02-PR-57、PR-58 完全重复，由 C032 卡承载）；T05-PR-25: 定时器编号分组 → references（与 C038 T02-PR-30 重复，且其 1ms TONR 组缺失，口径取 p437）；T05-RE-25、RE-26、RE-27、RE-28 →  |
| T05-PR-25 | C059 | T05-PR-22: 中断优先级/队列取舍与 SMB34/35 重连流程 → references（与本组 C032 T02-PR-57、PR-58 完全重复，由 C032 卡承载）；T05-PR-25: 定时器编号分组 → references（与 C038 T02-PR-30 重复，且其 1ms TONR 组缺失，口径取 p437）；T05-RE-25、RE-26、RE-27、RE-28 →  |
| T05-RE-04 | C050 | T05-PR-15 与 T05-RE-04: PROFINET 过程映像末地址在 A 章写 I/Q128.0-I/Q1279.7、在 E.5 写 I/Q128.0-I/Q1151.7（是否含智能设备段口径不一）→ 按 A3 转 needs-review.md，本组不得据此定地址上限；T05-TM-04: "隔离组"在切片内无定义（书中未给形式定义），不得据其判接线分组 → needs-review |
| T05-RE-07 | C050 | T05-PR-15 与 T05-RE-04: PROFINET 过程映像末地址在 A 章写 I/Q128.0-I/Q1279.7、在 E.5 写 I/Q128.0-I/Q1151.7（是否含智能设备段口径不一）→ 按 A3 转 needs-review.md，本组不得据此定地址上限；T05-TM-04: "隔离组"在切片内无定义（书中未给形式定义），不得据其判接线分组 → needs-review |
| T05-RE-09 | C052 | T05-RE-09: EM AE04/AE08/AQ02/AQ04/AM03/AM06 与 SB AE01/AQ01 技术数据（精度、噪声/共模抑制、耐压耐流、稳定时间、负载阻抗、电缆长度、隔离）→ references |
| T05-RE-10 | C053 | T05-RE-10: EM AT04 技术数据与热电偶选型表（各型范围/精度、更新时间、冷端误差、绝缘等级）→ references；T05-RE-11: EM AR02/AR04 技术数据与 RTD 传感器/电阻量程表 → references；T05-TM-03: 冷端补偿定义 → GLOSSARY |
| T05-RE-11 | C053 | T05-RE-10: EM AT04 技术数据与热电偶选型表（各型范围/精度、更新时间、冷端误差、绝缘等级）→ references；T05-RE-11: EM AR02/AR04 技术数据与 RTD 传感器/电阻量程表 → references；T05-TM-03: 冷端补偿定义 → GLOSSARY |
| T05-RE-13 | C050 | T05-PR-15 与 T05-RE-04: PROFINET 过程映像末地址在 A 章写 I/Q128.0-I/Q1279.7、在 E.5 写 I/Q128.0-I/Q1151.7（是否含智能设备段口径不一）→ 按 A3 转 needs-review.md，本组不得据此定地址上限；T05-TM-04: "隔离组"在切片内无定义（书中未给形式定义），不得据其判接线分组 → needs-review |
| T05-RE-14 | C049 | 无（T05-RE-14 的订货号与电气参数同时抄入 references.md；其中 USB/PPI 6ES7901-3DB30-0XA0 与附录 F.5 的 6ES7901-3BD30-0XA0 冲突按 A3 记入 needs-review.md，与本组 C060 同条互引） |
| T05-RE-15 | C057 | T05-RE-15 与 T05-RE-16: 非致命/致命代码全表属查表内容，降为卡内 E 辅助段并同步 references.md（已由本组 p1028-1031 回读核对子表结构，但逐码含义须以原页为准）；T05-RE-17: PROFINET 报警 USI/报警数据表在本切片只呈现一行、书中未说明程序如何读到 USI → 按 A5/A3 转 needs-review.md；T05-CE-08 |
| T05-RE-16 | C057 | T05-RE-15 与 T05-RE-16: 非致命/致命代码全表属查表内容，降为卡内 E 辅助段并同步 references.md（已由本组 p1028-1031 回读核对子表结构，但逐码含义须以原页为准）；T05-RE-17: PROFINET 报警 USI/报警数据表在本切片只呈现一行、书中未说明程序如何读到 USI → 按 A5/A3 转 needs-review.md；T05-CE-08 |
| T05-RE-17 | C057 | T05-RE-15 与 T05-RE-16: 非致命/致命代码全表属查表内容，降为卡内 E 辅助段并同步 references.md（已由本组 p1028-1031 回读核对子表结构，但逐码含义须以原页为准）；T05-RE-17: PROFINET 报警 USI/报警数据表在本切片只呈现一行、书中未说明程序如何读到 USI → 按 A5/A3 转 needs-review.md；T05-CE-08 |
| T05-RE-18 | C058 | T05-RE-18、RE-19、RE-20、RE-21、RE-22、RE-23、RE-24: 状态/ID/报警位/轴 SM 表族与交叉引用（含 p1074 插槽 4 序列号印为 SMB1322-1327 与 16 字符结构矛盾的疑点）→ references，只作地址索引不作数值依据；T05-PR-17: SMB0 逐位定义罗列 → references（保留"只有一扫描周期的位不可用于跨周期锁存 |
| T05-RE-25 | C059 | T05-PR-22: 中断优先级/队列取舍与 SMB34/35 重连流程 → references（与本组 C032 T02-PR-57、PR-58 完全重复，由 C032 卡承载）；T05-PR-25: 定时器编号分组 → references（与 C038 T02-PR-30 重复，且其 1ms TONR 组缺失，口径取 p437）；T05-RE-25、RE-26、RE-27、RE-28 →  |
| T05-TM-01 | C058 | T05-RE-18、RE-19、RE-20、RE-21、RE-22、RE-23、RE-24: 状态/ID/报警位/轴 SM 表族与交叉引用（含 p1074 插槽 4 序列号印为 SMB1322-1327 与 16 字符结构矛盾的疑点）→ references，只作地址索引不作数值依据；T05-PR-17: SMB0 逐位定义罗列 → references（保留"只有一扫描周期的位不可用于跨周期锁存 |
| T05-TM-02 | C058 | T05-RE-18、RE-19、RE-20、RE-21、RE-22、RE-23、RE-24: 状态/ID/报警位/轴 SM 表族与交叉引用（含 p1074 插槽 4 序列号印为 SMB1322-1327 与 16 字符结构矛盾的疑点）→ references，只作地址索引不作数值依据；T05-PR-17: SMB0 逐位定义罗列 → references（保留"只有一扫描周期的位不可用于跨周期锁存 |
| T05-TM-03 | C053 | T05-RE-10: EM AT04 技术数据与热电偶选型表（各型范围/精度、更新时间、冷端误差、绝缘等级）→ references；T05-RE-11: EM AR02/AR04 技术数据与 RTD 传感器/电阻量程表 → references；T05-TM-03: 冷端补偿定义 → GLOSSARY |
| T05-TM-04 | C050 | T05-PR-15 与 T05-RE-04: PROFINET 过程映像末地址在 A 章写 I/Q128.0-I/Q1279.7、在 E.5 写 I/Q128.0-I/Q1151.7（是否含智能设备段口径不一）→ 按 A3 转 needs-review.md，本组不得据此定地址上限；T05-TM-04: "隔离组"在切片内无定义（书中未给形式定义），不得据其判接线分组 → needs-review |
