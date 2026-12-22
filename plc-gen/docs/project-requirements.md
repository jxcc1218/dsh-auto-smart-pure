# plc-gen · 最终项目要求与路线(权威基准)

> 本文是本项目**目标与路线的唯一权威基准**。本会话发生**重大路线转折**(见 §3)。
> 任何后续开发若与此冲突,先读本文对齐。

## 1. 最终项目要求(主人原话 / 已确认)
- **目标**:做一个工具/DSH 插件,让 agent 用**自然语言需求**,自动产出**能在 MicroWIN SMART 里显示为
  梯形图(LAD)、逻辑正确、可编译**的 PLC 程序,落成文件即可;**编译/下载由人在 MicroWIN 里做**。
- **核心判据(主人反复强调)**:产出程序必须**能转成梯形图**,不能只是 STL 文本或无法转 LAD。
- **交付形态**:DSH 工作流/工具插件(agent 生成 → 落盘)。目标设备 S7-200 SMART(未来可扩 TIA)。
- **节奏约束**:小步快跑、每类指令 MicroWIN 实测、不臆测格式;主人无法无界面驱动 MicroWIN,受控验证靠主人手工。

## 2. 关键边界事实(本会话经主人 MicroWIN 实测确认)
- **MicroWIN SMART 能"导入 .awl 文本文件"**,并把它渲染成**梯形图(LAD)**。
- **已实测可转梯形图的指令**:触点族(LD/A/AN/O…)、线圈(=)、**定时器 TON**、
  **计数器 CTU/CTD/CTUD**、**字传送 MOVW(MOV_W 盒)**、**比较(LDW>= 等盒)**。
- **STL 是 .awl 的内部表示;MicroWIN 按每个指令能否画成 LAD 图形自动决定显示 LAD 或降级 STL**。
  用对 STL 语法 + 正确栈结构,LAD 可映射指令就能画成梯形图。

## 3. ★ 路线转折(替代旧的"从零合成 .smart 字节逆向")
- 旧路线(早期确认):完整逆向 .smart 字节 → 从零合成含梯形图的 .smart。**撞墙多次**(创建/插入/位移层
  极难离线收敛)。主人曾选此路线,但成本极高、需海量手工样例。
- **新路线(本会话主人确认,推荐并采用)**:
  **自然语言 → 中性模型(PlcProgram)→ 生成 MicroWIN 认的 .awl 文本 → 主人 MicroWIN 导入 → 梯形图**。
- 为什么成立:MicroWIN 导入 .awl 会自己把 LAD 可映射指令画成梯形图 → **无需逆向 .smart 字节**,
  只需生成 .awl 文本(LLM/程序擅长)。已实测:触点/线圈/TON/CTU/CTD/CTUD/MOV/比较全部可转 LAD。
- **因此:从零合成 .smart 的攻坚暂停**(不再必需)。旧的"改既有 .smart(符号/操作数/批量)"能力仍有效、
  可复用(编辑既有工程),但与 .awl 生成是两条独立路线,后者为主。

## 4. .awl 权威格式(来自主人 MicroWIN 导出 + 帮助手册,勿臆断)
- 编码 GB18030(中文),行结束 CRLF。块结构:
  ```
  ORGANIZATION_BLOCK <名>:OB1       / SUBROUTINE_BLOCK <名>:SBR<n>
  TITLE=<标题>
  // 注释
  [VAR_INPUT ... VAR_OUTPUT ...]    // 子程序接口变量(可选)
  BEGIN
  Network <N>                        // 注意尾随空格 "Network 1 "
  <指令>                             // 助记符列对齐,如 "LD     I0.0"
  ...
  END_ORGANIZATION_BLOCK / END_SUBROUTINE_BLOCK
  ```
- 指令用 S7-200 STL。**STL 是栈式**(RLO 累加器 + 逻辑堆栈),LAD 分支用 LPS/LRD/LPP,并联块用 ALD/OLD。
- **计数器 STL 栈约定(官方帮助)**:CTU `LD <CU>/LD <R>/CTU C,PV`(R=栈顶/末LD,CU=第二层/先LD);
  CTD `LD <CD>/LD <LD装载>/CTD`;CTUD `LD <CU>/LD <CD>/LD <R>/CTUD`。
- **符号表不在 .awl 里**(导出只含块);符号名是 MicroWIN 另一层,**不能单独导出文件、只能随 .smart 保存**;
  配套符号用 Excel 剪贴板粘贴进 MicroWIN 符号表(见 `docs/symbols-xlsx-format.md`)。中文符号名 MicroWIN 可直接用(勿以数字开头)。

## 5. 权威参考源(落地/续接时用,勿乱猜)
- `samples/refbase.awl`:主人导出的真实大工程(塞浦路斯A),含 46 SBR + OB1,海量真实指令/栈结构示例。
- `samples/demo_lad.awl` / `demo_boxes.awl` / `demo_boxes2.awl` / `demo_counter.awl`:
  本会话 .awl 探针,含触点/线圈/MOV/比较/TON/CTU/CTD/CTUD 实测。
- **MicroWIN 帮助手册**(反编译在 `samples/_chm_out2/`):每个指令含 LAD 图 + STL 指令 = LAD↔STL 权威映射。
  入口:`D:\smart200\help\S7MicroWinSmart_804.chm`(已解 922 html 到 _chm_out2;hhk 索引可搜)。
- `docs/awl-import-breakthrough.md`:突破记录。

## 6. 剩余待办(到"自然语言→梯形图程序"的收尾清单)
1. ✅ **.awl 生成适配器** `adapters/smart200-awl.mjs`(已注册;模型→.awl,触点/线圈/TON/MOV/比较/计数器/数学/移位/自增/转换/置位复位家族)。
2. ✅ **LAD↔STL 映射库**:`lib/stl-dict.mjs`(渲染元数据+constPref)+ `lib/lad2stl.mjs`(LAD名→STL 翻译)。
   LAD 渲染黄金法则已确(见 awl-import-breakthrough.md):盒指令用"主线式"写法,MicroWIN 必画 LAD;
   S/R 独立网络。`gen_demo_motor_v4.awl` 5 网络 LAD 全画。
3. ✅ **中文编码**:`lib/gbk-encode.mjs`(纯 Node 查表 GBK,零依赖)。
4. ✅ **符号表交付格式已定稿**:MicroWIN SMART 符号表**不能单独导出文件、只能随 .smart 保存**;
   改为"生成 .xlsx 表格(单 worksheet 堆叠多张符号表,每张=合并表名行+符号名/地址/注释),主人从 Excel 复制粘贴进
   MicroWIN 符号表"。零依赖写入器 `lib/xlsx-write.mjs` + 工具 `tools/symbols-xlsx.mjs` + 格式文档
   `docs/symbols-xlsx-format.md` + 示例 `examples/symbols/pump_symbols.json`/`samples/pump_symbols_符号表.xlsx`。
5. 🔵 **自然语言→模型层 + DSH 插件**:生成器已验证可用。DSH 动态插件 `plcg-1`(`plc_program` 工具)已注册并 running
   (host half:fs 写 spec → subprocess `node tools/plc-program.mjs` → .awl,回传路径+字节)。`Tool.listTools` 可见。
   剩余:真实模型调用该工具做一次自然语言→.awl 端到端(随 MicroWIN 实测一起确认执行路径)。
6. ✅ **4 泵轮休与故障投切样例**:`examples/programs/pump_rotation.json`(声明式规格,25 网络,仅用已验证可转 LAD
   的触点/置位复位/TON/INCW/MOVW/字比较)→ 已生成 `samples/pump_rotation.awl`(GBK 中文,待 MicroWIN 编译实测)。
   **已修复**:原 20–23 故障自锁网络为 `LD / LD / S`(两个独立 LD 堆叠后置位),MicroWIN 判无效程序段。
   改为 `LD / A / S`,已重新生成。
   逻辑详见 `docs/pump-system-design.md`(含实际交付 failover 语义说明)。
7. ✅ **符号表覆盖交付(Excel 剪贴板路线,已定稿)**:早期"删系统符号表、用自己命名符号表/覆盖默认符号"纠结于 .smart 逆向
   (等长改名/新增位移/模板 slot 限制),**已放弃走 .smart 逆向**。经主人实测确认 MicroWIN SMART **无独立符号表文件、只能随
   .smart 保存**,但可用 **Windows 剪贴板把表格粘进符号表**。已定稿的交付:生成 .xlsx(单 sheet 堆叠多张命名符号表,
   每张=合并表名行+符号名/地址/注释,表间空 3 行)→ 主人 Excel 复制 → 粘进 MicroWIN。详见 `docs/symbols-xlsx-format.md`。
   ✅ **已并入 `spec.symbols` 并接进 `plc_program`**:`tools/plc-program.mjs` 生成 .awl 时,若 spec 含 symbols,同目录写同名
   .xlsx;插件返回含 xlsxPath/xlsxBytes。示例 `examples/programs/pump_rotation.json` 已带 symbols。
8. 剩余指令族(TOF/TONR/逻辑与或异或/块传送等)可继续扩(结构类似,加 dict + MicroWIN 实测)。

## 7. 与主人最终要求对齐的验收判据
- 一段自然语言(如"一个电机,启动按钮 I0.0 自锁,停止按钮 I0.1,运行 5 秒后自动停")→ agent 产
  一个 .awl → 主人 MicroWIN 导入 → **显示为梯形图**,触点/线圈/定时器逻辑正确、可编译。
- **DEMO 已基本达标**:`gen_demo_motor_v4.awl`(触点/置位复位/TON/INCW/比较/中文/多块)MicroWIN LAD 全画 + STL 正常。
  剩:接 LLM 让自然语言直接产出此类模型 + 固化 CLI/插件入口。
