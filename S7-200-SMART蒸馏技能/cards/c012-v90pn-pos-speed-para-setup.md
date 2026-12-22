# c012-v90pn-pos-speed-para-setup — 组态并驱动 SINAMICS V90 PN 的位置、速度与参数读写

## R — 原文锚点（Read）

1. `p683 · 11 库 > 11.8 SINAMICS 库 > 11.8.1.1 使用 SINA_POS 指令的前提`（核心判据：指令与报文硬绑定）：
   > "SINA_POS 指令仅支持 SIEMENS 报文 111"
2. `p682-p684 · 11.8.1.1`（核心判据：三处一致性要求；原文含文本层空格伪影 "PR OFINET"）：
   > "在 PR OFINET 向导中组态 PROFINET 网络时，确保报文与此步骤中的报文一致"
3. `p685 · 11.8.1.2 SINA_POS 指令的输入和输出接口`（四个 DWORD 参数的寻址模式）：
   > "必须在输入操作数的开头输入 & 符号并确保偏移量与 PROFINET 向导中的一致"
4. `p693-p694 · 11.8.1.3 使用 SINA_POS 指令选择 SINAMICS 的模式`（启动序列与信号互斥；原句在文本层截断）：
   > "必须将信号输入"CancelTraversing"和"IntermediateStop"设置为 1。"Jog1"和"Jog2"无效，必"
5. `p681-p682 · 11.8 SINAMICS 库 / 11.8.1.1`（容量前提）：
   > "如果程序较大，则需要使用 CPU ST30、ST40 和 ST60"
6. `p731 · 11.8.3.3 SINA_PARA_S 指令示例`（先读后写的次序判据）：
   > "从驱动器读取参数，获取参数数据类型信息"

## I — 解释（Interpretation）

- 手册说明（p683/p722/p730）：三条库指令各自只支持固定报文——SINA_POS 仅 SIEMENS 报文 111、SINA_SPEED 仅标准报文 1、SINA_PARA_S 仅报文 111 或标准报文 1。由该绑定推得：控制表/状态表的位映射是按报文定义的，换报文即换指令，不能只改 V-assistant 一侧。
- 手册说明（p682-684、p685）：V-assistant 侧的报文与 PN 站名、Micro/WIN SMART 侧 PROFINET 向导的报文与 I/Q 存储区偏移、指令操作数的 & 间接指针，三处必须一致；不一致则指令寻不到数据区／读写到错误的过程映像区。
- 手册说明（p693-720）：模式 1/2/3（MDI）可随时进入；选择大于 3 的模式时轴必须静止；绝对运动、运行程序段要求轴**已回零或经编码器调整**（参考点有效性决定能否用绝对坐标）。
- 手册说明（p731-739）：写入通道由参数的实际格式决定，因此必须先读（ReadWrite=0）拿到 Format，再决定写 REAL 还是 DINT 通道。
- 手册只给口径未给理由：书中未解释 CancelTraversing/IntermediateStop 为何默认为 1（其作用是"不拒绝运行任务、不中断"，属默认值口径），也未逐位解释 ConfigAxis 取 63 的构成。这条仍可用，因为它把"轴不动作"从猜测变成可核验的前置条件（报文/站名/偏移/启动序列/互斥位五项逐项对齐）。

## A1 — 原书适用性证据（Applicability, from source）

- p693-p720 · 八种 ModePos 模式的书中前提与结论（1 相对运动不需回零、方向由位置符号决定，例 -1000 即负向；2 绝对运动方向由到目标位置的最短距离决定，书中另给正向/负向/最短距离的方向选择位（属报文 111 的过程数据位，位表在 p688-689 图形层，需逐位核对该页）；3 恒速无目标位置；4 主动回零须轴静止、速度配置存在 V90 内、找到参考凸轮后置 AxisRef；5 设置参考点 Execute 上升沿在当前位置设参考点；6 运行程序段 Position 输入块号 0~15 共 16 块；7 点动 Jog1 负向源/Jog2 正向源；8 增量点动按 V90 设定的增量距离运行到达即停）。
- p693-p720 · 书中给出的越界结论：程序段号超范围 → Status_table 的 Overrange_Error 位 + 错误代码 5。
- p687-p688 · 超驰换算算例：Velocity=500 LU/分 且 OverV=120% → V90 中速度 600 LU/分；OverV 0%~199%（默认 100%）、OverAcc/OverDec 0%~100%（默认 100%），超限 → 错误代码 4。
- p721-p728 · SINA_SPEED 示例变量表（书中数值）：SpeedSp=100 (VD10002)、RefSpeed=3000 (VD10006)、ConfigAxis=VW10010 且**必须设为十进制 63 才能启用驱动器**、EnableAxis/AckError=V10000.0/.1、AxisEnabled/Lockout/Error=V10012.0/.1/.2、ActVelocity=VD10014。
- p731-p739 · SINA_PARA_S 示例（书中数值）：Parameter=29070 (VW2)、Device_Parameter=&VB16、ValueWrite1=VD6 (REAL)、ValueWrite2=VD10 (DINT)、输出 VD30/VD34/VB38/VW40/VD42/VD46/VB50/VB52；轴编号对 V90 选 2。
- p724-p726 · 书中口径不一致处：示例表把 Error 输出写作 REAL、表 11-56 写作 BOOL → 本卡取 **BOOL** 口径（依据 p724-726 参数表），并以现场位地址 V10012.2 验证。
- p680-p681 · 库资源占用（书中数值，已降 references 作前置核算）：SINAMICS_Control 3867 字节程序空间 + 188 字节 V 存储模块；SINAMICS_Parameter 5050 字节程序空间 + 1314 字节 V 存储模块。
- 合成演练（非书中事实）：无。

## A2 — 适用边界与相邻区分（Applicability, to this delivery）

**适用前提（照抄手册限定语，不放宽）**

- 驱动器：**仅 SINAMICS V90 PN**；书中未提其它 V90 报文与 V90 PN 之外的驱动器。
- 报文绑定：SINA_POS = SIEMENS 报文 111；SINA_SPEED = 标准报文 1；SINA_PARA_S = 报文 111 或标准报文 1。报文一经选择，PROFINET 向导中的报文与 I/Q 存储区偏移必须同步一致。
- 三项使用前提（p681-682）：V90 PN 驱动器和伺服电机已准备就绪；驱动器与 CPU 已连接 PROFINET 网络；V-assistant 软件已与 V90 PN 连接（需另行下载 V-ASSISTANT 与 V90 PROFINET GSD 文件）。
- CPU 侧：需带以太网/PROFINET 的 CPU（**CR 系列无以太网端口，不适用**）；**使用 SINAMICS_Parameter 且程序较大时须选 CPU ST30、ST40、ST60**（书中未给"较大"的字节阈值，ST20 未列入推荐）。
- 置入方式：项目树"指令 > Libraries"置入库指令；置入时 Micro/WIN SMART 会一并置入一个或多个关联子程序（SINAMICS_Parameter 含 PN_RD_REC_PARA_S、PN_WR_REC_PARA_S、SINA_PARA_S、ERROR_HANDLER）。
- 寻址模式：St_I_add / St_Q_add / Control_table / Status_table（及 SINA_SPEED 的 Starting_I_add / Starting_Q_add）**必须 & 开头间接寻址**，例 &IB128、&QB128、&VD8000、&VD9000。

**不适用/反例**

- 只在 V-assistant 改了报文而未同步 PROFINET 向导（或反之）→ 指令读写到错误的过程映像区，表现为轴不动作且无明确错误码。
- 未回零/未经编码器调整就使用绝对运动或运行程序段。
- 已选大于 3 的模式时直接切 MDI（1/2/3）之外的模式而轴仍在运行——跨模式切换须先停轴。
- Positive 与 Negative 同时为 1 或同时为 0；Jog1 与 Jog2 同时为 1 或同时为 0（恒速模式同时选择将停止轴，主动回零同时选择将产生故障）。
- 非点动模式里保留 Jog1/Jog2（必须为 0）。
- 用 ConfigAxis=0（默认值）试图启用驱动器——必须十进制 63。
- 直接把参数写进 ValueWrite1 而未先读出 Format（可能写错通道）。

**与相邻能力的区分**

- 要"把 V90 PN 接进来并驱动它"用本卡；要"PROFINET 控制器/智能设备角色与传送区组态"用 `c003b-profinet-controller-idevice-config`；以太网首次连通用 `c003a-ethernet-first-connection`。
- 要"PN_RD_REC / PN_WR_REC 裸记录读写"回原手册 11.6 PN Read Write Record 库 p660-662（该簇判为 reference，未立卡；参数须回原手册或在线帮助）。
- 要"USS/Modbus 驱动的变频速度控制"用 `c011-uss-drive-polling-and-params` / `c007a-modbus-rtu-master-slave-setup-and-error-triage`。
- 要"CPU 是否支持 PROFINET 的选型闸门"用 `c001-cpu-selection-and-family-gates`。

**产物覆盖声明**：Control_table/Status_table 与 ConfigEpos 对报文 111 的 31 位映射（p688-689）、ConfigAxis 各位定义（p724-726）、Format/ErrorNo/ErrorId 全表均已按 A5/查表性质降 references，**本卡不引用其中的位号与表格单元格**；Fault_code/Warn_code 的具体含义不在本书（须查《SINAMICS V90、SIMOTICS S-1FL6 操作说明》）。指令参数/引脚需回原手册或在线帮助。

## E — 执行契约（Execution）

1. **输入**：驱动器型号与当前控制模式；V-assistant 是否已连接；PROFINET 网络拓扑与 PN 站名；CPU 型号与是否已置入库；应用需求（位置控制／速度控制／运行期改参数）；已占用的 I/Q 偏移与 V 区段。**缺"控制模式与报文"就先问**，它决定后续所有对齐项。
2. **步骤**
   1. 容量前提：若计划用 SINA_PARA_S 且程序较大 → 确认 CPU 为 ST30/ST40/ST60，否则改设计；核对库占用（Control 3867/188、Parameter 5050/1314 字节）与现有 V 区不冲突。
   2. V-assistant 侧组态：在线 → 选工作模式 → 选已连接驱动器并确认 → "选择驱动"设定控制模式（POS 用"基本定位器控制 (EPOS)"；SPEED 用"速度控制 (s)"；PARA 两者之一）→ "设置 PROFINET"→"选择报文"（POS 选 111；SPEED 选标准报文 1；PARA 选 111 或标准 1）→ "配置网络"→ 在"PN 站名"定义站名 → "保存并激活"。观察点：保存并激活后**驱动器自动重启**且组态参数生效。
   3. Micro/WIN SMART 侧对齐（硬闸门）：PROFINET 向导中的**报文**与**设备名称**、以及 I/Q 存储区偏移必须与第 2 步逐字一致；不一致即停在此步修正，不得继续填指令。
   4. 填四个 DWORD 指针：St_I_add=I 区起始地址指针、St_Q_add=Q 区起始地址指针、Control_table、Status_table，全部以 & 开头，且偏移量取第 3 步确认值。
   5. 启动序列（SINA_POS 全模式）：CancelTraversing=1 → IntermediateStop=1 → Control_table 中 ConfigEpos 按十进制设为 3 → EnableAxis=1 启动轴 → 再用 ModePos 设置/更改模式。非点动模式：Jog1/Jog2=0。
   6. 模式分叉判据：需要绝对坐标？→ 是：确认轴已回零或经编码器调整（否则先做模式 4 主动回零或模式 5 设参考点，两者均要求轴静止）；不需要：可用模式 1/2/3（MDI，可随时进入）。需要外部信号点动？→ 用模式 7/8（轴须静止、无需回零）。需要工序步进？→ 模式 6（轴静止 + 已回零，Position 只填 0~15）。
   7. 互斥位自检（观察点）：Positive 与 Negative 不得同时为 1 或同时为 0；Jog1/Jog2 同理；超驰 OverV∈[0%,199%]、OverAcc/OverDec∈[0%,100%]，生效速度=Velocity×OverV（例 500 LU/分 ×120% → 600 LU/分）。
   8. 速度控制支路（SINA_SPEED）：按第 2 步组态为标准报文 1；建 SpeedSp/RefSpeed/ConfigAxis/EnableAxis/AckError 与输出 AxisEnabled/Lockout/Error/ActVelocity；**ConfigAxis 设为十进制 63**；RefSpeed 取值范围 (6, 210000) rpm，SpeedSp 随 RefSpeed 标定（RefSpeed=1000 rpm 时范围 (0,1000 rpm)）。
   9. 参数读写支路（SINA_PARA_S）：先读——ReadWrite=0，填 Device_Parameter（轴编号对 V90 选 2；API/插槽/子插槽号取自 PROFINET 向导）、Parameter、Index，Start=1 上升沿 → 由 Format 判定数据类型；后写——ReadWrite=1，若 Format∈{02,05,41,42,03,06,0A,08} 改 ValueWrite1(REAL)，若 Format∈{43,04,07,0D} 改 ValueWrite2(DINT)，Start=1；状态判读：Status 位 A=1 表示请求正在进行、E=1 表示出错；出错时按 ErrorNo（PROFIdrive 层）/ErrorId（块内部）/PN_Error_Code（PROFINET 层）分三层归因。
   10. 参数写后校验（必做）：在 V-assistant 中读回该参数，确认与写入值一致。
3. **输出**：`V90 PN 驱动就绪判定表`，字段＝`指令 | 控制模式 | 报文号 | PN 站名 | I/Q 偏移 | 四个指针操作数 | ConfigEpos/ConfigAxis 值 | ModePos | 超驰三值 | 互斥位自检结果 | 完成位读数 | ErrorNo/ErrorId/PN_Error_Code`。
4. **完成标准**（现场可核验）
   - 三处一致（V-assistant 报文/站名 ↔ PROFINET 向导报文/站名 ↔ 指令指针偏移）已由人工核对并记录。
   - 位置控制：到位时 Status_table 的 **AxisPosOk=1** 且 **AxisError=0**；回零后 AxisRef 置位。
   - 速度控制：**AxisEnabled=1、Lockout=0、Error=0**，且 ActVelocity 与 SpeedSp×标定一致。
   - 参数读写：V-assistant 中读回的参数值与写入值一致；Status 的 Done 已置位、Error 未置位。
   - 编译无错误且下载成功；切换网络后驱动器侧无 1 Hz 红闪类报警（观察点：驱动器 LED）。
5. **失败时**：轴完全不动作 → 依次查 CancelTraversing/IntermediateStop 是否为 1、ConfigEpos 是否为 3、EnableAxis 是否为 1、Jog1/Jog2 在非点动模式下是否为 0；报"不支持所选模式"→ 检查是否未回零就用绝对运动/程序段，或跨模式切换时轴未静止；Overrange_Error+错误代码 5 → 程序段号越 0~15；错误代码 4 → 超驰越界；读写到错误数据区 → 指针缺 & 或偏移与向导不一致；参数没生效 → 先看 ErrorNo（如"电机已开启拒绝更改""下载过程中不支持更改"类须按 V90 参数可更改属性 U/T 处理，该列表不在本书）。

## B — 边界与风险（Boundaries）

- **安全边界**：急停、安全转矩关断 (STO)、安全停车、安全限速等**不得依赖本链路**（PROFINET + 库指令）。不得据此执行安全回路相关操作，须依驱动器与 Safety 专门手册及现场规程。本簇切片内手册未给出"危险/警告/小心/注意"分级原文（在 2 安全性信息，须回手册第 2 章）。
- **不可逆/影响在线设备**：V-assistant "保存并激活"会**使驱动器自动重启**（在产线上等于一次不可回避的停机动作）；下载/覆盖 CPU 程序影响在线设备，均**需现场确认**；改报文会重排 I/Q 过程映像。
- **时效风险**：V-assistant 界面项名（"选择驱动""设置 PROFINET""配置网络""保存并激活"）、Micro/WIN SMART 的"指令 > Libraries"与 PROFINET 向导页名"随版本/硬件目录变化，须以实际软件核对"；GSD 文件版本随 V90 固件变化。
- **已知缺口与采取口径**：
  1. Error 输出类型书内两处不一致（REAL vs BOOL）→ 采 **BOOL**（p724-726 参数表），现场用 V10012.2 验证。
  2. 点动模式（7/8）下 CancelTraversing/IntermediateStop：p715 写"必须设为 1"、p718 写"无关，可设为 1" → 本卡对点动模式取 **p718 口径并要求现场验证**。
  3. ConfigEpos/ConfigAxis 位表、Status_table 各位与其对应驱动参数的映射在 p688-692/p724-726 属图形位表，文本层不可复原（A5）→ 本卡不引用位号；取数方法：回原页读表后，把你需要的功能位与 Control_table/Status_table 的字节基址（你的 &VDxxxx 起始）相加代入，确认该位在你写入的十进制值（ConfigEpos=3 / ConfigAxis=63）中确实为 1。
  4. "程序较大"无字节阈值 → 用第 E.1 步实测：置入库后编译，观察软件的程序空间/存储器使用指示，ST20 是否可行须实测。
  5. Fault_code/Warn_code 具体含义、V90 参数可更改属性 (U/T) 清单不在本书 → 须查 V90 操作说明。
  6. V 存储模块地址由软件分配，书中未给自动避让说明 → 置入后必须人工核对与现有 V 区不重叠。
