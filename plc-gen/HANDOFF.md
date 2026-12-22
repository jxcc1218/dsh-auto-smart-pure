# HANDOFF.md —— plc-gen 项目·给续接会话的自包含开工文件

> **给谁读**：在另一台电脑 / 另一个 DSH 会话里接着做本项目的 agent。
> **放哪**：与整个 `plc-gen/` 目录一起拷贝过去，放在项目根。
> **怎么用**：新会话 agent **先通读本文件**，按 §「续接行动顺序」行动。本文件是**唯一权威续接入口**，
> 替代并纠正早期 `CONTINUE.md` / `delivery-summary.md` / `README.md` 里**已过时**的指引（见 §6 过时清单）。
>
> ⚠️ 本文件不要求绝对盘符。`plc-gen/` 拷到任何目录皆可运行（纯 Node ESM，零第三方依赖）。
> 只要 `node`（≥ v18，建议 v20+）可用即可；MicroWIN 用于人工编译验证（见 §9 契约），非运行本引擎必需。
>
> 📦 **本目录已启用 git 版本控制（2026-09-10）**：`.git` 在项目根，含全部历史。
> **移植必读**：拷文件夹(robocopy/资源管理器)**带** `.git`；打 zip **必须用 `tar -a -c -f`**，
> **禁止用 PowerShell `Compress-Archive`**（会静默丢掉隐藏的 `.git` → 历史丢失）。新电脑装 git 即恢复全部能力。
> 使用说明见 `docs/git-使用说明.md`；日常只需对 agent 说"**归档**"/"**看这轮改了什么**"/"**回退到上一个存档**"。

---

## 1. 60 秒结论（务必先建立正确心智模型）

- 主人要的是：**给一段自然语言需求，自动产出"能在 STEP 7-MicroWIN SMART 里打开、编译、显示成梯形图(LAD)的 PLC 程序"**，落成文件即可，**编译/下载由人在 MicroWIN 里手工做**。
- **主路线（本会话已确认并主力推进）**：`自然语言 → 声明式规格 spec(JSON) → PlcProgram 中性模型 → 生成 .awl 文本 → 人在 MicroWIN 导入 → MicroWIN 自动渲染成梯形图`。
  **不需要逆向 .smart 二进制**——因为 MicroWIN 能直接"打开/导入 .awl 文本"并自己把可画 LAD 的指令画成梯形图。
- **辅路线（旧，基本冻结）**：逆向 .smart 专有格式字节、做"改既有 .smart(符号/地址)"编辑器。已**多次撞墙**，主人本会话已**转折放弃"从零合成 .smart"**。相关大量逆向工具/文档保留为背景，但**续接默认不在此攻坚**。

> 关键判据（主人反复强调）：产出程序必须**能转成梯形图**，不能只是 STL 文本。所有指令改动用"已验证可转 LAD"的小集合。

---

## 2. 环境前提与自检（新会话先跑，确认引擎健康）

```bash
cd plc-gen
node --version            # ≥18
node --test                      # 应全部通过(当前 381 条,以实际输出为准;自动发现 test/ 与 processes/*/test/)
node tools/plc-program.mjs examples/programs/motor_control.json --inspect   # 打印一份 .awl 文本即正常
node tools/plc-program.mjs examples/programs/pump_rotation.json -o samples/pump_rotation.awl   # 生成 4泵 .awl

# ★ .smart 链路自检(需要 D:\smart200 已装 MicroWIN;没有则跳过)
node processes/中央供料/tools/gen-smart.mjs --spec 中央供料
#   期望末尾出现:
#     CPU 型号: CPU ST40 → CPU SR60
#     系统块: (无版本) → V2.05.01  CPU CPU SR60 / CPU SR60  载荷 212B
```
任一失败：先修对应 lib，别臆测格式。生成 .awl 是 GBK(GB18030)编码、CRLF、含中文块名/注释；
`.smart` 是二进制容器（DEM/SH3），不要用文本编辑器打开。

---

## 3. 主攻文件地图（精简 · 这些才是"行动"层）

> 完整"功能→文件"索引(含旧 .smart 逆向/语料/测试分类)见 **`docs/files-map.md`**;本节只列续接最常动的行动层。
> **"一套程序该交付什么"合同**(梯形图 .awl / 符号表 .xlsx / 条件性数据块 / 参考性系统块核对单,各给不给+理由)见 **`docs/deliverables-definition.md`**。

| 作用 | 文件 |
|---|---|
| **规格→.awl 生成入口(最常用命令)** | `tools/plc-program.mjs` |
| **多回路参数化生成器(按规模出 11 块)** | `processes/中央供料/tools/gen-multicircuit.mjs`(预置 中央供料/骅国/考题6路/天海合聚;`--io-sheet <表.xlsx>` 即表驱动) |
| **IO 分配表 ↔ 读取(表驱动)** | 生成 `processes/中央供料/tools/io-sheet.mjs` / 读取 `processes/中央供料/lib/io-sheet-reader.mjs` + `processes/中央供料/tools/read-io-sheet.mjs` / xlsx 读取 `lib/xlsx-read.mjs` |
| 声明式程序规格示例(可当模板) | `examples/programs/motor_control.json`(电机,验证过) · `examples/programs/pump_rotation.json`(4泵,最新,含 symbols) · `examples/programs/logic_xor_blkmov.json`(单网多盒) · `examples/programs/data_block_test.json` |
| **.awl 渲染适配器(PlcProgram→.awl)** | `adapters/smart200-awl.mjs` |
| 声明式 rung 构造器(触点/盒/置位…) | `lib/plc-builder.mjs` |
| 每条 STL 助记符渲染元数据(kind/arity/constPref) | `lib/stl-dict.mjs` |
| LAD 名→STL 助记符翻译 | `lib/lad2stl.mjs` |
| GBK 编码器(纯 Node 查表,零依赖) | `lib/gbk-encode.mjs`(+ `lib/data/gbk_table.txt`) |
| 中性模型 + 地址解析 | `lib/model.js` |
| 符号表→.xlsx(独立符号 JSON) | `tools/symbols-xlsx.mjs` + `lib/xlsx-write.mjs` + `lib/symbols-xlsx.mjs` |
| 数据块→ASCII .txt | `tools/data-block.mjs` |
| 读官方帮助页(GB18030) | `tools/read-chm.mjs` |
| 测试 | `test/`(必须全绿;条数以 `AGENTS.md` §2 为准) |

**不属续接行动的旧路线文件**(背景,勿当行动):`adapters/smart200.js`、`adapters/stl-text.js`、`adapters/index.js`、
`lib/smart200-container.mjs`、`lib/smart200-edit.mjs`、`lib/smart200-network-operands.mjs`、`lib/parse-smart-symbols.mjs`、
`tools/` 下大部分 `*-smart`/`network`/`imm`/`ea07`/`diff` 工具、`samples/*.smart`(仅作真实样例参考)。完整清单见 `docs/files-map.md` §2。

---

## 4. .awl 权威事实（勿臆测，来自主人 MicroWIN 实测 + 帮助手册）

- 编码 **GBK/GB18030**(中文)，行结束 **CRLF**。块结构见下；`Network <N>` 有**尾随空格**；助记符列对齐。
- **LAD↔STL 黄金法则**(实测关键)：
  - **盒指令(TON/CTU/MOV/比较/INC 等)必须放"主线链"上**：`LD 触点 → box → A 触点 → 动作`；
    **不要**把盒塞进 LPS/LRD/LPP 并联分支(否则 MicroWIN 画不出 LAD，标"无效程序段")。
  - **置位 S / 复位 R 拆成独立网络**；网络开头用 LD/LDN/LD比较/TON 驱动，**不要用 AN 开网络**。
  - **同一网络不要出现两行独立的 `LD …`**(两个裸装载堆叠后置位 = MicroWIN 判"无效程序段")。要"条件1 且 条件2"用第二个 `A`；要"或"用 `O`。← 本会话 4泵 20-23 段就栽在此，已修。
- **立即数前缀**：多数立即数默认加 `+`(负为 `-`)；但**移位计数、S/R 的 N、自增自减等不要 `+`**(`SLW VW100, 2` 而非 `+2`)→ dict 的 `constPref:'none'` 控制，改 dict 别硬编。
- **计数器 STL 栈约定**：CTU=`LD CU/LD R/CTU`；CTD=`LD CD/LD LD装载/CTD`；CTUD=`LD CU/LD CD/LD R/CTUD`。
- **已 MicroWIN 实测可转 LAD 的指令**(放心用)：触点族 LD/A/AN/O、常闭 LDN/AN、线圈 `=`、置位复位 S/R(独立网)、
  TON、计数器 CTU/CTD/CTUD、传送 MOVB/MOVW/MOV_R、比较 LDW= / LDW>= 等、移位 SLW、自增 INCW、转换 BTI、边沿 EU、调用 CALL、系统位 SM0.0/SM0.1。

---

## 5. 权威文档层级（本会话的 docs 请按此优先级）

1. `docs/project-requirements.md` —— **目标/路线/边界/剩余待办 的唯一权威基准**（已随会话更新，含符号表 TODO 于 §6.7）。
2. `docs/pump-system-design.md` —— 4泵系统完整设计 + 末尾"实际交付实现说明"(failover 语义、符号表边界)。
3. `docs/natural-language-demo.md` —— 电机例子：自然语言→spec→.awl 的完整演示与可扩展架构。
4. `docs/awl-import-breakthrough.md` —— .awl 导入突破 + LAD 黄金法则细节 + 已验证指令清单。
5. 早期逆向文档(`CONTINUE.md`/`delivery-summary.md`/`MIGRATION.md`/`README.md`/`ladder-network-stage*.md`)→ **见下"过时清单"，勿作为主路线行动依据**。

---

## 6. ⚠️ 过时/需纠正的旧内容（防盲从）

- `MIGRATION.md` / `README.md` / `CONTINUE.md` / `delivery-summary.md` 主体是**旧 .smart 逆向路线**，且其中多处已过时：
  - README 称"19 tests、网络逻辑未完成" → 现 **168 tests 全绿**，且主路线已是 **.awl 生成**（非 .smart 合成）。
  - delivery-summary 断言"**未装 MicroWIN**"已过时（MicroWIN 本机装于如 `D:\smart200`），但**续接不依赖它跑引擎**。
  - delivery-summary 的"从零合成含 MAIN/网络 .smart 是主攻"已被主人**转折否决** → 主攻改为 .awl。
  - "符号表只能改等长不能新增"(old .smart 编辑约束) → 本会话对"符号表覆盖"能力的新结论见 `docs/project-requirements.md` §6.7。
- 根 `README.md` 已在本会话**对齐**到主路线(.awl)/测试数(当时 40;现在以 `AGENTS.md` §2 为准)/数据块/符号表能力,并加"功能→文件"入口 `docs/files-map.md`;如再更新请保持其与新状态一致。

---

## 7. 当前硬成果（已实测/已落地）

- **★ 最新进度(2026-12-16 续 · boxOf 数据框接入生成器 + 电表样本入库)**
  1. **【改动】** 新增 `lib/box-stl.mjs`（`boxStl(name, fields)` → 已对齐的 STL 行数组）：定时器/计数器编号走 `topLabel`；算术/字逻辑按 STL 累加器式方向（IN1 与 OUT 同址 ⇒ 单条；对称运算 IN2 与 OUT 同址 ⇒ 单条；SUB/DIV 的 IN2 与 OUT 同址 ⇒ 抛错；否则先 MOV 再 op）；`I_BCD`/`BCD_I` 就地转换要求 IN 与 OUT 同址；其余盒 slots 按 STL 参数顺序，缺值抛错。`lib/instructions.mjs` 补齐：BLKMOV_B/W/D、FILL_B 的 slots `['IN','OUT','N']`（STL 顺序）、ATT `['DATA','TBL']`、FIFO/LIFO `['TBL','DATA']`、READ_RTC/SET_RTC `['T']`、CTU/CTD/CTUD 加 `counter:true` 且 slots `['PV']`、BCD_I/I_BCD 加 `inPlace:true` + slots `['IN','OUT']`、字逻辑 9 条改 `A()`（arith，LAD 三引脚盒）。`processes/中央供料/blocks/{main,cur,io,alm,input-table,rtc-init}.mjs` 的盒指令全部改走 `...boxStl(...)`（保留 AENO 与空行位置）。
  2. **【验证】** 中央供料/骅国/考题6路/天海合聚 四份规格改造前后 `.awl` + `_数据块.txt` **逐字节相同**（sha256 一致）；全量测试 **380 条全绿**（新增 `test/box-stl.test.mjs` 8 例）；KB 42 概念 0 问题；rulecheck 8 项过。
  3. **【诚实边界】** FILL/BLKMOV/ATT/FIFO/TODR/TODW/I_BCD/BCD_I 只补了 slots、**未加 pins**（渲染仍走操作数个数回退，其它块渲染未验收；主人 2026-12-16 明确"不用"渲染验收）。
  4. **【样本】** `processes/中央供料/samples/modbus/电表.awl` 已入库（3878 B，sha256 `24ee8248…`，与工作区根 `_verify/电表.awl` 相同）。
  5. **【文档】** `docs/kb/project/stl2lad-lad-svg.md` 加「§7 生成侧 boxStl」；`docs/交接-STL反推与HTML梯形图-2026-12-16.md` §6 第 3/4 项标完成；`docs/files-map.md` 登记新文件。

- **★ 上一进度(2026-12-16 · STL→LAD 反推 + HTML 梯形图 + 指令模块表)**
  1. **【主人需求】** 「当你无法生成某些指令块的时候,用 HTML 梯形图直观地告诉我应该怎么手动去写梯形图」⇒ **要和 MicroWin 一模一样**(不许自己合并/简化)。已按主人 9 张 MicroWin 截图逐段核对电表块 27 个网络。**2026-12-16 主人复验：绘制的电表梯形图验证通过。**
  2. **【交付物】** `C:\Users\shinidg\Desktop\电表_完整梯形图.html`(27 网,53941 B);源 `C:\Users\shinidg\Desktop\dsh-auto_smart\_verify\电表.awl`(GBK,3878 B,在工作区根 `_verify/`,不在 `plc-gen/_verify/`)。
  3. **【新建/改动】** `lib/instructions.mjs`(指令模块表,单一真相源 —— 合并 `lad-svg` 的 BOX_PINS + `stl2lad` 的 STL_TO_LAD/ARITH_FROM_STL/CALL_PIN_NAMES/timerMs + `lad2stl` 的 LAD2STL;含数据框 `boxOf(name,{IN1,IN2,OUT})`)、`lib/stl2lad.mjs`(STL→LAD 结构树)、`lib/lad-svg.mjs`(LAD→SVG)、`tools/awl2html.mjs`(CLI,新增 `--call-map`)、`test/instructions.test.mjs` + `test/stl2lad.test.mjs`(各 8 例)、KB `docs/kb/project/stl2lad-lad-svg.md`。提交 `41edda3`、`073b12a`。
  4. **【四条反推语义(实测)】** ①共享 EN 的连续盒=并联(无 AENO);②AENO=串联;③`= L60.0`/`= L63.7` 是 MicroWin 自动插入的 EN 缓存位,不出 rung、CALL 参数里出现该位变成引脚条件树;④`MUL_R` 在 .awl 里是 `MOVR`+`*R` 两条,按条件合回三引脚盒(判据用**原始** STL 名 `box._stl`)。
  5. **【显示口径】** 比较触点 `>=I`/`<I`(宽度后缀)、转换盒 `I_DI`/`DI_R`、TON 编号在盒顶+时基脚注 `100 ms`、未接 ENO 画 `→|`(仅带 ENO 的盒)、EN 与 Mode 是两个独立 SM0.0 触点、串联中间变量两侧都显示、引脚行距 `PIN_ROW=56`。
  6. **【验证】** 全量测试 **372 条全绿**;KB 42 概念 0 问题;rulecheck 8 项全过;电表 27 网 + 组合测试 8 网渲染与合并前逐字节相同。
  7. **【交接文档】** `docs/交接-STL反推与HTML梯形图-2026-12-16.md`(给新会话)。

- **★ 上一进度(2026-12-07 · 系统块自动化收口 + 扩展模块定案 B 方案)**
  1. **【主人上机实测通过】** 系统块可写字段由「只读」改判为**可写并已上机验证(E4)**：
     · 通信站地址(RS485 addr 2→3)：`_verify/s33/S33_addr2to3.smart` → MicroWIN「系统块→通信」显示 **3**；
     · 启动模式(STOP→RUN)：`_verify/s33/S34_cpumode_STOPtoRUN.smart` → 显示 **RUN**，且 **addr 仍是 2**(两字段落点不串扰)；
     · 两者同改：`_verify/s33/S34_both_addr3_RUN.smart` → 两项都生效。
     ⇒ 落地代码 `platform/smart-comm-startup.mjs`(写 `addr` 双副本 + `cpumode`)，提交 `52028e7`。
  2. **【旧结论被推翻】** 2026-10-22 记的「cpumode 只读」错因 = **拿 A 结构的表基址套 B 结构**(受控实验取的是引擎 PRJ_Open+PRJ_Save 后的 tableBase 0x5c3，却拿原始 template 的 0x5a8 按同一 delta 写)。见 `docs/kb/project/sysblock-comm-startup-2026-12-07.md`。
  3. **【★ 扩展模块:定案由主人在 MicroWIN 手工加一次(B 方案,主人 2026-12-07 拍板)】**
     这条路线**已彻底放弃字节层生成** —— 四条 DLL 路全封(PRJ_SetDeviceIDs 恒 `0x80010105`、`IsSmartModuleDataFileFound`=`0xE0000B05`、AddSignalModule 等导出不存在、PRJ_IsAuthorized=0)，
     三条绕法**上机全败**(Z0 运行库闪退 / Z1 报错 / gen5 报错 / 三份真机 V02 重包成 DEM 当引擎模板全部挂起)。
     交付侧改为**如实交代**:系统块核对单新增「扩展模块(Signal Modules / EM)」小节 + `_README.md` 新增「5) 扩展模块(必须在 MicroWIN 里手工加一次)」，
     列出槽位/型号/输入点数/输入地址/输出点数/输出地址 + 照做 7 步 + 顺序加错会 I/Q 整体错位的警告(技能卡 `c024`)。
     定案文档:`docs/kb/project/sysblock-modules-handoff-2026-12-07.md`。
  4. **【E2 证据】** 地址规律 = 数字量**每槽前进 4 个地址号**(手册 V2.8 §5.2.5 表 5-18)，planner 的 `slotBase(slot)=8+4*slot` 与主人真机 2 模块工程(基础工艺:槽0 QR16 I8/Q8、槽1 DR08 I12/Q12)**逐项一致**。
     ⚠️ `readModules()` 对 `processes/中央供料/samples/中央供料/骅国/骅国.smart` 与 `天海合聚.smart` 读出 count=0 —— 是**样本本身没配模块**，不是解析失败。
  5. **【G43/G44/G45 三条新坑已入 KB】** G43 纯 Node 造结构三次上机全败(引擎/自检全绿也证明不了产物能打开)；G44 真机 V02 重包 DEM 当模板三份全挂起(程序零字节)；G45 符号表里 164 条系统 IO 名(104 条 `EM*` + 60 条 `CPU_输入/输出*`)必须先在 MicroWIN 删掉，才导得进自建表。
  6. **【S1.1.2 收尾(自然语言→spec→.awl→.smart)】** 样本 `_verify/s112fix/单斗吸料控制_修复版.smart`(CPU SR60 已补丁)主人复验「检查没问题」；修复点 = 网络首条常闭由 `AN` 规范成 `LDN`(否则 MicroWIN 画不出梯形图)，提交 `8f572cb`/并入 `761c91e`。
  7. **【诚实边界】** ①引擎只产 **V01 谱系**、真机手存全是 **V02 谱系**，两者**没有官方转换通道**；②一条命令产出「带扩展模块的 .smart」**未打通且已定案不做**；③`platform/smart-modules-v01.mjs` 与 `processes/中央供料/tools/gen-smart.mjs` 3e 段**保留未删**，去留等主人决定。

- **★ 上一进度(2026-09-15 · 防抢料落地 + 三张图教学 + G17/G18)**
  1. **【主人考题验证通过】** 6 回路多组共用截料 + 防抢料(组A=1#2#3#、组B=4#5#、组C=6#独占;
     4 对比较),MicroWIN 显示正常。产物 `processes/中央供料/samples/中央供料/考题6路/` 四件套。
  2. **【新能力】** ①`grouped` 按组共用截料(planner 自动展开 C(n,2) 比较对);
     ②防抢料三网(抢料判断/调用门控/防呆)严格照主人三张梯形图;
     ③符号表按组命名(方案甲:截料阀A1-A5/B1-B5/C1-C5)。
  3. **【G17(核心教训,踩 6 轮)】** `LPS/LRD/LPP` 链内每支必须用 **`A`** 续接 ——
     用 `LD` 会覆盖栈顶能流 → 链断裂 → "无效程序段"。并联支用 `LD/OLD` 后**还必须 `ALD`**;
     末支在 `LPP` 之后仍用 `A`;`LPP` 后可再接 `LPS` 开新链;
     局部变量位用 **L63.7 起递减**(低地址区是子程序参数区,会无效)。
  4. **【G18】** 线圈重复规则(主人:要具体情况具体分析):`=` 重复拦;
     同类 `S`/`R` 重复**放行+提示**(大多幂等);`S+R` 同网**放行+提示**(须确认互斥锁存对)。
  5. **【知识回写】** AGENTS.md 铁律 7 改写+新增 7b;KB G17/G18;skill §6.2。
  6. **【工艺规范】** `process-中央供料.md` 新增 C.5(按组共用+防抢料全机制)、F.4(操作清单);
     00-route 补 C.5。
  7. **【培训教材两份】** `processes/中央供料/docs/培训/中央供料基础工艺讲解.md`(完整版,含地址+钩子问题)
     与 `中央供料逻辑结构讲解.md`(纯逻辑零地址,含洗衣机/打印机类比)。
  8. **【主人决策】** ①骅国**不加**防抢料验证(保持 shared 原样,产物逐字节不变);
     ②考题作为 grouped+防抢料的能力证明;③MES 块等主人发起。
  9. **【诚实边界】** `grouped`+防抢料目前**只在考题规格上验证**;骅国仍是 shared(无防抢料代码)。

- **★ 上一进度(2026-09-14 · 架构重构:工艺插件化,三层落地)**
  1. **【主人确认项目定位】** 本项目不是"一个中央供料生成器",而是**多工艺平台** ——
     "以后我说要 xx 工艺,规格是 xxx,你根据这个插件就能自动做出来"。决策**方案 A**:
     先在已真机验证的 200 SMART 引擎上重构,再把分层复用到博途。
  2. **【三层架构落地(阶段1–6)】**:`processes/`(工艺,可插拔)+ `core/`(内核,工艺无关)
     + `platform/`(适配,平台相关)。新增 CLI:`--process <工艺名>` / `--list-processes`。
  3. **【加工艺 = 2 步（2026-12-22 更新）】** 按 `processes/README.md` 契约创建 `processes/<工艺>/index.mjs` → 实现 `meta`/`listBlocks()`/`generateBlock()`；宿主 `registry.mjs` 自动发现，**不需要手工登记**（源码仓库的 `_示例工艺/` 可作起点；纯净项目不含示例骨架）。**引擎/CLI/测试都不用改。**
  4. **【重构零风险的证明】**:6 个阶段全程 **产物逐字节不变**
     (`awl=f2e663b62088c291`、`数据块=54492529afae8f99`)+ 测试 **150→155 全绿**。
  5. **【新增测试】** `test/process-registry.test.mjs`（6 例：接口契约、未知工艺报错、示例工艺可独立生成等；纯净项目无示例工艺时相关分支跳过）。
  6. **【文档】** `docs/arch-process-plugin.md` 已更新为"已完成"+ 加工艺/换平台操作步骤。
  7. **【移植包已同步】** `PLC项目/_移植包-to-TIA/` 增 `01-制度规则/参考-三层架构.md`,
     并在说明里标注:`core/` 可移但须复核(**其 LAD 限制是 MicroWIN 经验,非通用真理**)。
  8. **【诚实边界】** 架构**不**解决"没知识变有知识" —— 新工艺仍需主人讲工艺+给样例
     → 沉淀规范 → 写 blocks → 实测验证。自然语言入口(直接说工艺名)仍未做。

- **★ 上一进度(2026-09-11 会话八 · 拆网一次性解决 + skill/插件补课)**
  1. **【主人指正 MAIN N9 同类问题】** "为什么不能一次解决" —— 承认此前是"哪里炸修哪里"。已改为**结构性方案**:统一发射器 `emitBranchChain`(三种实测连接器形态 stack/comment-then-lps/flat)+ 行数预算 `splitForRows`,MAIN 状态发送链、I_O 吸料/镜像、CUR 四个按斗网**全部走它**,禁止手写 forEach 直出。
  2. **【主人指正 N12 不该拆】** 中止网一网装得下(单层支路链约 22 行),凭错误的"16 支上限"模型拆了 → **已改回单网直出**,并照主人给的格式(`LD V2500.0 / TON / A / AN / ED / LPS / 支链 / LRD XORD / LPP`)。
  3. **【主人指正 CUR_2 N16 无效段】** 根因**不是行数,是结构**:我拆出的续网写成两层 LPS 嵌套 + 纯盒子支(XORD)→ MicroWIN 画不出。已修:续网只重发条件链,单层。
  4. **【主人立的铁律:双线圈】** 同一网内严禁对同一位两次线圈输出(编译不报错、后写覆盖先写、难排查)→ 已写入 skill §6.1,自检列入 §9.2 任务8。
  5. **【skill 更新】** `smart200-plc` 新增 §6.1(16 支/32 行两道墙、拆网模板 4 条、双线圈禁令)+ §11 同步 + **"skill 与 KB 分工"规则**(KB 更新后必须同步检查 skill,写进 §5.2⑤)。
  6. **【插件重建】** `plcg-1/pkg-1` 已 `cordis_define`+`cordis_run` 并获主人批准,`plc_program` 工具已注册确认(Tool.listTools 查到)。动态插件不跨会话,**每新会话按 §9.3 第 2 步重建**(已写进 HANDOFF)。
  7. **【会话开始清单】** §9.3 已加入:重建插件 → 读 skill §6.1 → 跑测试 → kb validate → 动手前先判断难度并问主人。
  8. **【遗留】** ①**2 条过期断言**(CUR_0 N12 断言 / 逐行一致的 N12 文字差异)待修(任务9);②AUTO_RUN 待主人拍板(任务10);③产物未归档 git(等主人 MicroWIN 验证 CUR_2 N12/MAIN/I_O 后一起提交);④**本次失败教训**:中途改了三次方案(15+2→16+1→双重上限),耗时过长——**执行前先评估难度并问主人**(主人已明文要求,写进 §9.3 第 6 步)。

- **★ 上一进度(2026-09-11 会话七 · 修掉 CUR_2"无效程序段")**
  1. **【主人截图发现真 bug】CUR_2 N10 显示"无效程序段"** —— 会话六的拆网只做了一半:`LAD_MAX_ROWS=32` **只在 `genIO` 实现**,`genCur` 按料斗循环的四个网(N1/N10/N11/N12)一个拆网都没有 → CUR_2(17 斗)N10 超限。**与 G12 同根**:等长小规模(2×8)不暴露,不等长(11/12/17)才炸。
  2. **【★ 关键认知】`无效程序段` 不报编译错** —— 它只是 LAD 渲染限制,STL 照样编译。所以 **"编译通过"≠"能画成梯形图"**,验收必须包含 MicroWIN 里逐块翻看。本 bug 只能靠眼睛发现(主人截图)。
  3. **【行数模型(校准自人工版+实测)】** 普通支 1 行;**EU置位+R复位型支 2 行**(N10 每斗 2 行,同 I_O 截料);网内固定行也占预算(N10 首网 1 行 `R T37,3` + 末网 3 行 XORD/清场)。**同一支里串联的多个线圈不各占一行**(AUTO_RUN 连续 26 个 `S` 线圈照常渲染,人工版实测)。⇒ **N10 每网容量 14 支(不是 16**,16×2+1=33>32),17 斗 → 拆 **15+2**。
  4. **【修复】** 新增通用 `splitForRows(total, rowsPerBranch, headRows, tailRows)`:装得下→不拆(产物不变);装不下→按行预算拆网,**续网重写使能链**、head 只首网、tail 只末网。应用于 N10/N11/N12(N1 容量 32 支 = R12 上限,永不拆)。**CUR_0/CUR_1(11/12 斗)逐字节不变** —— 已编译验证的部分不受影响。
  5. **【验证】** ①139→141 测试全绿(新增 G13 两条);②两种排版语义对照均 100% 一致;③kb validate 0 问题。
  6. **【产物更新】** `processes/中央供料/samples/中央供料/骅国/骅国中央供料程序.awl` 与 `_按回路.awl` 已重新生成(CUR_2 由 12 网 → 14 网,N10=15支/N11=2支)。**主人需重新导入 MicroWIN 确认 CUR_2 N10/N11 不再显示"无效程序段"**;若仍显示,用 `--lad-max-rows 30` 收紧预算重生成。
  7. **【待办】** ①~~上机验证~~(✅ 2026-09-12 真机通过);②骅国注释注入(`comments-rules.json` 缺 `CUR_2`/`I_O`/`ALM`);③老工具清理。

- **★ 上一进度(2026-09-11 会话六 · 排版差异结案 + 编译通过)**
  1. **【★ 主人反馈】骅国程序 MicroWIN 编译已通过** —— 任务1 的"编译"关达成。⚠️ **上机验证已补做**(主人 2026-09-12 真机验证通过 —— 见会话八进度;此前误记为"主人无硬件")。
  2. **【★ 网序做成配置项 `--layout`(主人拍板)】** I_O 两种网序习惯**不是生成器走偏,是主人两套程序写法不同**:
     - `byFunction`(**默认**)= 按功能分组 → **中央供料实测程序的网序**(保留它才能与实测逐行对照 = 抓错第一手段)
     - `byCircuit` = 按回路分组 → **骅国人工版的网序**(调试时盯一个回路不跳读)
     - ⚠️ **默认不改**(改默认会牺牲与实测程序的逐行回归能力),只加开关。
  3. **【★ 已核两者语义等价】** I_O 内**不存在"读一个后面才写的位"**(无扫描周期时序差);且 shared 模式"各回路写中间位 → 合成网 OR"的先后**两种排版都保持**。实测:两种排版**行多重集完全一致**(骅国 3483 行 / 中央供料 1762 行),**只挪位置不丢逻辑**。
  4. **【另两处排版差异结案(主人定"保持现状")】**:②缺料镜像拆点 **32+8 保持**(都合法,生成版是最大装填);③网内分支注释 **保持**(网内 `//` 在梯形图里看不见,不影响看图)。**不再列为待办**。
  5. **【测试】131 → 139 全绿**:新增 `processes/中央供料/test/gen-layout.test.mjs` 8 例(默认逐字节不变 / 两排版内容多重集一致 / 合成网顺序 / 分组特征)。
  6. **【产物】双版本**:`processes/中央供料/samples/中央供料/骅国/骅国中央供料程序.awl`(默认)+ `骅国中央供料程序_按回路.awl`(byCircuit)。**两者语义对照均 100% 一致**。
  7. **【澄清一个我犯的错】** 我上一轮先说"保留生成版(更符合规范)",又说"人工版更好定位故障"——**自相矛盾**。重读 `generation-norms §2` 后确认:该节讲的是"**按业务功能分*段***"(一段放一个功能),**规范对"多个网之间怎么排序"没有规定**。我把"分段依据"错套到"网序"上,那个"更符合规范"的理由**不成立,已撤回**。唯一成立的判据是**调试可读性**(支持按回路)。
  8. **【待办】** ①~~**上机验证**~~(✅ 2026-09-12 真机通过);②**骅国注释注入**(新发现缺口:`comments-rules.json` 无 `CUR_2`/`I_O`/`ALM` 网注释);③老工具清理(低优先)。

- **★ 上一进度(2026-09-11 会话五 · 符号表接入 planner —— 任务4 完成 + 修掉一个真 bug)**
  1. **【★ 修掉一个真 bug(严重)】旧符号表架构在不等长回路上产生【非法地址】**:`processes/中央供料/lib/symbols-spec.mjs` 旧实现读 `lib/symbols-config.json`,用 `hoppersPerCircuit` **单值**循环推 `I${byte}.${h-1}`。骅国 11/12/17 不等长 → 第 9 斗起推出 **`I0.8/I0.9/I0.10`** ——**位号只能 0–7,这是非法地址**,而该表此前只对"等长回路"的中央供料验证过,骅国一上就错。现已按铁律"地址只用 address-planner 算"重构消除。
  2. **【能力】符号表接入 planner**:新增 `processes/中央供料/lib/symbols-from-plan.mjs`(读 plan 出符号表)+ `processes/中央供料/lib/io-sheet-from-plan.mjs`(读 plan 出 IO 表)。`processes/中央供料/lib/symbols-spec.mjs` **削成纯命名规则 + 合规自检**(不再碰地址,杜绝再犯)。
  3. **【★ 单一真相源】新增 `processes/中央供料/lib/specs.mjs`**:预置规格(中央供料/骅国)从 `gen-multicircuit.mjs` 抽出,`.awl` 生成器与符号表生成器**共用同一份规模参数**(此前是两套,各说各话)。
  4. **【★ 验证三重】**:①骅国符号表的 I/Q 地址与生成的 `.awl` 实际用到的点 **115/115 完全一致**(不多不少);②`io-sheet --spec 骅国` 与主人规范表 **差异 0 格 / 字节数同为 46417**;③骅国 `.awl` 仍**逐字节一致**(重构没动程序)。
  5. **【测试】118 → 131 全绿**:新增 `processes/中央供料/test/symbols-from-plan.test.mjs` **13 例**,头两条就是**拦截非法位号**与**校验符号地址==.awl 地址**。
  6. **【产物】骅国符号表已产出**:`processes/中央供料/samples/中央供料/骅国/骅国_符号表.xlsx`(466791 字节,3 sheet:IO分配表 / 符号表(11 张堆叠) / 符号表-完整)。11 张 = 常用_回路1/2/3、常用_公共、参数与顺序位、详细_输入采集、详细_回路1/2/3、**截料阀(共用)**、详细_公共;合计 684 个符号,合规自检通过。
  7. **【命名澄清(主人追问后确认)】共用截料阀 = `截料阀1`–`截料阀17`(不带回路号)** —— 1#/2# 共用同一组物理 Q,加回路号会"一名指两点"。独立模式(中央供料)才按回路编 `截料阀1_1`。判据 = 点数关系(见 `processes/中央供料/docs/kb/project/io-sheet-driven.md`)。
  8. **【清理】** 删 `lib/symbols-config.json` + `lib/symbols-config-中央供料.json`(旧架构遗留,"配置双轨"取消)+ 删旧格式残留 `processes/中央供料/samples/中央供料系统基础工艺/骅国_IO分配表.xlsx`(注:该文件当年即删,此处保留**迁移前的历史路径**)。**换项目从此只改一处**:`processes/中央供料/lib/specs.mjs`。
  9. **【待办】** ①骅国程序 MicroWIN 编译(任务1,仍未反馈)★;②排版差异对齐(任务3,待主人定);③骅国注释注入(发现的新缺口:`comments-rules.json` 无 `CUR_2`/`I_O`/`ALM` 网注释,且其风格取决于任务3)。

- **★ 上一进度(2026-09-11 会话四 · IO 分配表读取器建成 —— 表驱动最后一环打通)**
  1. **【能力】`readIoSheet()` 建成**:`processes/中央供料/lib/io-sheet-reader.mjs`(解析规范 xlsx → planner 可用 spec)+ **`lib/xlsx-read.mjs`(零依赖 xlsx 读取器,新建)** + `processes/中央供料/tools/read-io-sheet.mjs`(CLI 自检/对照)。
  2. **【★ 主人决策】"连地址一起以表为准"** —— 表里的 I/Q 地址就是**权威**(不是"表只给初稿"),planner 只对表做合法性校验。
     - **职责划分**:物理 I/Q(缺料/膜片阀/截料阀/风机/破真空/除尘/过载/灯蜂鸣)**以表为准**;非物理地址(参数块 V / S 选择链 / M 入队 / T / C / 队列表 / 工作区)仍由 `address-planner` 按 R1–R16 推算(**表里没有,也不属于接线**)。
     - 实现:reader 产出 `spec.pinIo` → planner 的 `applyPins()` 覆盖物理点位;planner 仍**不读 xlsx**(职责不越界)。
  3. **【★ 验证】表驱动产物与预置规格逐字节一致**:`node processes/中央供料/tools/gen-multicircuit.mjs --spec 骅国 --io-sheet <表> --out out.awl` 与已交付的 `processes/中央供料/samples/中央供料/骅国/骅国中央供料程序.awl` **SHA256 相同**。**完成判据**(改表→程序跟着变)已实测:把表的"备用风机过载"从 `I9.7` 改到 `I9.3`(openpyxl 模拟 Excel 另存)→ 生成的 .awl 里跟着变 `I9.3`。
  4. **【测试】95 → 118 全绿**:新增 `processes/中央供料/test/io-sheet-reader.test.mjs` **23 例**(xlsx 读取 4 例 + 表解析 6 例 + pinIo 一致性 2 例 + 逐字节一致 2 例 + 共用/非共用判定 3 例 + 校验 6 例)。
  5. **【★ 新踩的坑(已固化 G10/G11)】**:①**模块分块不能靠"相同模块名相邻"** —— 配置 B 的槽1/2/3 都是 QR16,按名字相邻会并成"一块 48 点",槽位全错;**必须按 mergeCell 分块**(合并格即结构)。②**无名占位行不是分配** —— 规范要求列全空点位(有地址无名称),唯一性**只判有名称的点**;否则主人一改表就被自家空行误报"地址重复"。
  6. **【xlsx 读取能力】** 自家写入器是 STORE+inlineStr,但**主人用 Excel 另存会产生 sharedStrings+DEFLATE** → 读取器两种都支持(ZIP method 0/8、zlib 包装与裸 DEFLATE、`<is><t>` 与 `t="s"`、rich-text 多 run、数字实体、合并格)。
  7. **【知识库】新增 `processes/中央供料/docs/kb/project/io-sheet-driven.md`**(human-reviewed,职责划分表 + 5 条读表要点 + 验证);`gotchas` 新增 **G10/G11**。概念 25 → 26,`kb.py validate` 0 问题。
  8. **【★ 共用 / 非共用截料阀(主人追问后更正)】** 两种模式**表内命名完全相同**(`io-sheet.mjs` 都写 `截料阀1..N`,不带回路号)——所以**不存在"给非共用加回路号"这回事**。模式靠**点数关系**判定:
     - `shared`(共用):不重复阀点数 == **max**(每回路截料数) —— 骅国 17 == max(17,17,0)
     - `perCircuit`(独立):不重复阀点数 == **Σ**(每回路截料数) —— 中央供料 16 == 8+8
     - 非共用下"哪个阀属哪回路":planner 按回路顺序连续切池子,reader 按各回路截料数**依次切回**(`pins.cutValveOutputsPerCircuit`),**不需要改命名、不需要主人改表**。
     - **两种模式都做到"表驱动 .awl == 预置规格 .awl 逐字节一致"**(骅国 3482 行 / 中央供料 21341 字节)。
  9. **【待办】** ①骅国程序 MicroWIN 编译(任务1,仍未反馈);②符号表生成器接入 planner(任务4,`symbols-spec.mjs` 仍是旧架构每回路等斗数);③排版差异对齐(任务3)。

- **★ 上一进度(2026-09-11 会话三 · 多回路参数化生成器建成)**
  1. **【能力】按规格出任意规模的中央供料程序**:`processes/中央供料/lib/address-planner.mjs`(地址规划器,唯一地址真相源)+ `processes/中央供料/tools/gen-multicircuit.mjs`(.awl 生成器,全 11 块)。**11 块与主人实测程序逻辑逐行一致**(合计 1355 行);预置两套规格:中央供料(2回路×8斗,回归基准)、骅国(3回路,11/12/17斗,17截料共用)。
  2. **【验证】三重**:①规划器 45 项地址 vs 实测程序一致;②AUTO_RUN 56 行**逐行一致**;③骅国 I_O **语义对照**(截料中间位 34 条/合成 17 条/缺料镜像 40 条)**全部一致**。**测试 95/95 绿**。
  3. **【主人逐条确认的扩展规则】`processes/中央供料/docs/specs/骅国-多回路规则.md`(R1–R16)**:参数块**全局连续+20**(V110→V890);选择链 S **每回路预留 32 位**(S0–S3/S4–S7/S8–S11);入队 M **连续不预留**(M2.0–M6.7);报警位连续(V10.0–V14.7);**块编号连续化规范**(初始化 SBR14→SBR10,见 `processes/中央供料/docs/specs/多回路生成-差异与规范.md` 的"有意差异"白名单)。
  4. **【硬件配置 B(主人确认)】骅国 = SR60 + 槽0 DR32 + 槽1/2/3 QR16**(4 模块连续无空槽);过载 I9.4–I9.7(**显式指定**,IO表驱动);缺料跨模块 I0.0–I4.3+I8.0–I8.3。⚠️ 旧 R16(1×DR32+3×QR16 槽序连续)已废弃。
  5. **【截料阀双模式(主人确认)】**:`perCircuit`(中央供料:每回路独立阀组,直接写 Q)/ `shared`(骅国:**两段式** —— 各回路写 V 中间位(基址 V9000+回路×10),合成网 OR 到共用 17 个 Q)。**合成网解决"跨回路共用"**,也是将来"同料排队"功能的基础。
  6. **【★ LAD 32 行上限(主人实测;官方文档未写)】**STL 转 LAD 超 32 行显示"**无效程序段**"。**行数计算**:截料每阀 2 行(EU置位+ED复位)→ 16 阀/网;普通支每支 1 行 → 32 支/网。生成器已实现自动拆网(缺料镜像 40 斗 → 32+8;截料 17 阀 → 16+1,与人工版一致)。
  7. **【ALM 参数化】**`spec.alm` 配置:消警宽复位位数(92/80)、缺料判据(3双字/2双字+1字)、防御性复位 `R M22.0,1`(防卡死)、预留吸料相。**吸料指示统一"吸料中且无缺料"**(主人定,两版人工程序此处不同,以带 AN 的为准)。
  8. **【知识库新增】`processes/中央供料/docs/kb/project/multi-circuit-arch.md`**(human-reviewed):LAD 32 行规则、截料两段式全结构、配置 B、ALM 差异;`gotchas` 新增 **G9**(把"掩码判空"误读为"范围比较"的伪问题)。
  9. **【书写规范 §10.7】范围用 `–` 不用 `~`**(Markdown 删除线陷阱,批量修正 172 处);**描述程序一律报"块名+网号"**(如 ALM N7)。
  10. **【产物】**`processes/中央供料/samples/中央供料/骅国/骅国中央供料程序.awl`(3482 行,GBK+CRLF)+ `骅国_IO分配表.xlsx`(新工具 `processes/中央供料/tools/io-sheet.mjs`,读 planner 统一地址源;介绍文字在合并格 **B1**)。
  11. **【待办】**:①**IO 分配表读取器**(`readIoSheet()`:解析规范 xlsx → 喂 .awl 生成器,完成"表驱动"最后一环;主人可在 Excel 改表,生成器跟表走;改动约束:地址合法唯一/名称身份标识不动/结构不破坏);②骅国程序 **MicroWIN 编译+上机验证**;③三个排版差异待主人定(网序按功能 vs 按回路/镜像拆点 32+8 vs 16+24/分支注释有无);④人工版含 Modbus 通讯块(MBUS_*×7),不在本生成器范围(通讯是独立配置)。
  12. **【交接补充(会话末审计)——新会话容易漏掉的事】**:
      - **主人手工版骅国程序是"架构标准答案"**:`processes/中央供料/samples/中央供料/骅国/骅国_人工写的.awl`(4083 行,含 Modbus 块)。对照工具 `tools/compare-manual.py`(语义级:截料/合成/镜像映射)与 `tools/_diff_manual.mjs`(逐行,LCS 对齐)。**当前生成版与人工版的已知差异**:①截料"两段式"已实现(中间位 V9000+回路×10);②网序不同(人工按回路分组,生成按功能分组——纯排版);③镜像拆点 32+8 vs 16+24(都合法);④人工版 N19 `TOF T202, VW3812` 是**笔误**(应为 VW3822),生成器写正确值;⑤人工版 ALM N4 无 `AN 缺料`,主人定**统一带 AN**(生成器已带)。
      - **配置文件双轨**:`lib/symbols-config.json` = **骅国**(cutValveMode:shared);`lib/symbols-config-中央供料.json` = 中央供料备份。symbols-spec.mjs 读的是 `symbols-config.json`(当前指向骅国)——**生成中央供料符号表时要把中央供料那份复制回去**。
      - **Python 依赖**:知识库/对照工具依赖 `pypdf`(已装,`pip install pypdf`);换机需重装。
      - **工作区外还有**:`D:\DSH\西门子自动化\中央供料系统基础工艺\`(**原机**路径;原始资料**全部已在项目 samples 内**,可不动);`mwsmart-v28-adapt\`(主人决定留在项目外的草稿)。
      - **plc_program 动态插件**:随 DSH 会话消失,**重启后需用 `plugins/plcg1.host.mjs` 重建**(内含 2 处绝对路径,换机必改,文件头有注释标注)。
      - **映射统一原则(主人定)**:IO 表用 `<回路>-<斗号>#<名称>`;符号表用 `<功能名><回路>_<斗号>`——但**本次已决定统一**为符号表风格(无 -/#),IO 表也用 `料斗1_1` 形式(已在生成器落实)。

- **★ 上一进度(2026-09-10 会话二 · 交付物成型 + 知识库化)**:
  1. **【注释能力】**`processes/中央供料/comments-rules.json`(注释文本,**改注释只动它**)+ `lib/comments.mjs`(匹配逻辑)+ `tools/apply-comments.mjs`(给 .awl 注入注释)。产物 `processes/中央供料/samples/中央供料/中央供料系统基础工艺/中央供料系统基础工艺程序_注释版.awl`(24156 字节)。**主人 MicroWIN 验证:梯形图里确实能看到注释 ✅**。注释载体(官方+主人实测):`TITLE=`(POU标题)/ `BEGIN` 前的 `//`(POU注释)/ **`Network N ` 下一行的 `//`(程序段注释,梯形图可见)** / 网内 `//`(行注释,仅 STL 可见)。
  2. **【IO 分配表 + 符号表一套 xlsx】**`processes/中央供料/tools/symbols-spec.mjs` + `processes/中央供料/lib/symbols-spec.mjs`(命名/表结构/合规自检) + `lib/symbols-config.json`(**地址与规模,换项目只改这里**)。产物 `processes/中央供料/samples/中央供料/中央供料系统基础工艺/中央供料系统基础工艺_符号表.xlsx`(**3 sheet**:IO分配表 / 符号表(8张堆叠,表间空3行) / 符号表-完整(一列到底,供测试时一次粘贴))。
     - **命名规范(主人定)**:IO表与符号表**统一**为 `<功能名><回路>_<斗号>`(如 `膜片阀1_1`),**符号名不能用 `-`/`#`**(MicroWIN 硬限制:≤23 单字节字符、不能数字开头);中文表名可用。
     - **符号表分 8 张**:常用_回路1/2、常用_公共、参数与顺序位、详细_输入采集、详细_回路1/2、详细_公共。划分标准 = **主人在调试时"会不会经常看"**(主人:相位位/缺料报警位"基本不会变动"→ 不算常用)。
  3. **【硬件地址规则】`docs/io-addressing-rules.md`(新增)**——源自《S7-200 SMART 系统手册》V2.8(文档号 **109745610**)第5章"对本地 I/O 和扩展 I/O 进行寻址"+ 表5-18。要点:**SR60=36DI/24DO**;扩展槽位每槽前进 **4 个地址号**(I8→I12→I16→I20;Q8→Q12→Q16→Q20),但**单方向最多 2 字节**(主人纠正);数字量按**字节**递增预留;模拟量按 **2 点**递增。
  4. **【xlsx-write 能力扩展】**`lib/xlsx-write.mjs` 新增:跨行合并 `vmerge`、命名样式(填充/边框/居中/加粗)、列宽 `cols`、部分列样式 `moduleCols`(旧行为不变,测试 46/46 全绿)。
  5. **【本会话踩过的坑(已固化规范)】**:见 `generation-norms.md §10`,尤其新增 **§10.3b【先查证铁律】**(做 IO 表时未查手册、凭印象假设硬件规则 → 被退回;而官方手册 PDF 一直在 `docs/official/`)。
  6. **【官方手册知识库建成】`docs/kb/`(OKF v0.2 规范)** —— 2026-09-10 完成。
     - 结构:`index.md`(渐进式披露入口) + `manual/`(手册知识) + `project/`(主人实测) + `log.md`(变更日志)
     - **`manual/instructions/` 19 个指令族全部填充完毕(19/19,status: stable)**,每族含 STL 形式/操作数/引擎现状/项目用法核对
     - 工具:`python tools/kb.py find|show|toc|page|sec|validate|overview|log`
     - **信任分级**:`human-reviewed`(主人实测,如 addressing/gotchas/microWin-verified) > `machine-confirmed`(手册提炼)
     - **已发现并修复的引擎缺口**:`ATT`/`FIFO`/`LIFO`/`FND 系列` 未登记 → 已补;`FILL` 分类错(归"传送")→ 改归"表";补 `SWAP`
     - **关键规则沉淀**:定时器分辨率由编号决定(T37-T63/T101-T255=100ms)/100ms 每扫描只执行一次/数学 STL 操作数顺序(`-I +10,VW` = `VW-10`)/SCR 的 S 位不可跨 POU(本项目未用 SCR,无风险)/子例程同周期多次调用禁用 EU-ED-定时器-计数器
  7. **待办(已于会话三完成/取代)**:gen-variant 泛化 → 已由 **gen-multicircuit 参数化生成器**取代(会话三条目 1);变体真机验证 → 并入骅国程序验证。

- **★ 上一进度(2025-09-10 会话一 · 会话前半)**:
- **★ 最新进度(2025-09-10 更新 · 新会话续接先读本条)**:
  - **主人更正 CUR 中止网(N12)触发沿:ED(下降沿)→ `EU`(上升沿)**。已同步:spec(A.3/E/D/C.1 + 假说区 H1 改为"待澄清触发时序")、模板语料 `processes/中央供料/samples/中央供料/中央供料系统基础工艺/`(.awl+.smart 已更新)、变体生成器 `tools/gen-variant-1f6h4c.mjs`(硬编码 N12 已改 EU)、变体产物已重生成。
  - **agent 此前基于 ED 的"参数溢出"推演已作废(❌证伪,记录在 H1 防重犯)**。
  - **H1 已结案(主人现场实践定案)**:N12(EU 版)机制 = **关开关 → 膜片阀立刻关闭**,走正规 N12 路径。**关键前提:MAIN N4 的 `FILL +0, VW2100, 11` 挂在 `LPP` 之后、继承 `LD SM0.0` → 每扫描无条件执行**;开关关→N6 不再 BMW 拷贝→同扫描 N4 已把 VW2100 清零→V2100.4=0→EU 触发→复位 T37/C0/M14.0+XORD SD0→相位窗口塌→膜片阀立即断。T101=3.3s 防开吸初期误触发。**假说区现无待验证条目**;踩过的坑记在 D15(读栈结构:`LPP` 后指令继承最外层 LD)、D16(现象须现场复核)。
  - **新增【读码规范】(generation-norms §10 + skill §5.2,主人 2025-09-10 立规)**:①栈继承铁律(`LPS/LRD/LPP` 后指令继承最外层 `LD`,读网先标每条指令的使能触点);②链式推演铁律(向前查触发条件、向后查谁消费;自检四问:使能/何时执行/改了谁/谁读它);③提问门槛(禁止把能自己查清的问题抛给主人);④**输出用梯形图语言**(主人习惯梯形图,不要贴 STL 行;正文用触点/支路/线圈描述 + 行号);⑤可核验输出(结论须带行号+使能链+推演)。
  - **已删除 `tools/stl2lad.mjs`(主人判定无用)**:那是"STL→梯形图文字"的转换工具,主人指出**他平时直接看 `.smart` 的梯形图**,agent 转出的文字只是二手翻译、反而多一层。**已在 generation-norms §10.6 + skill §5.2④ 写明"禁止重造此类给主人用的转换工具"并注明原因**。⚠️ 本项目**不在 git 版本控制下**,删除不可追溯,故规范里保留原因说明作为唯一证据。
  - **待办**:①主人若给新需求→按 process-norms/模板生成;②~~变体真机验证~~(✅ 随骅国真机验证一并完成);③gen-variant 泛化成参数化生成器(主人此前表示可做)。
  - **已启用 git 版本控制(2026-09-10)**:仓库 `plc-gen/.git`,首次提交 `15788ca`(基线=中央供料工艺沉淀完成);`.gitignore` 排除官方大文件(docs/official、samples/_chm_out2)→ 受控 181 文件 1.42MB(原 55.8MB)。**归档方式已改:打 zip 必须用 `tar -a -c -f`(带 .git),禁用 `Compress-Archive`(实测静默丢 .git)**。说明文档 `docs/git-使用说明.md`。
- **★ 上一进度(2025-09-09 会话)**:
  1. **工艺规范体系已建成并填入第一个工艺**:`processes/中央供料/docs/process-norms/`(README 库宪法+铁律 / 00-route 路由 / 01-common-functions 通用范式×6✅ / **process-中央供料.md**=工艺模板权威,A大方向/B通用块/C专属块/D坑/E已确认/F扩展手册/⏳假说区)。路由:主人说"中央供料"→agent 读该文件按模板生成。
  2. **中央供料工艺**:主人实测完整 .awl(1780行/11块)逐行读通+主人逐条确认,语料在 `processes/中央供料/samples/中央供料/中央供料系统基础工艺/`(介绍txt/IO表/HMI变量csv/程序.awl+.smart)。通用范式(FIFO队列调度/时间窗时序/TOF拖停/计数保养/三色灯分级消警/总开关批量使能)已提炼进 01 库。
  3. **变体已生成待真机验证**:`tools/gen-variant-1f6h4c.mjs`(模板剪裁生成器,自检含栈平衡/CALL完整性)→ `processes/中央供料/samples/中央供料/中央供料系统基础工艺/变体_1机6斗4截.awl`(1风机1用1备+6斗+4截料;MicroWIN 编译已过,**真机/仿真测试待主人有硬件后做**)。
  4. **防污染铁律(主人 2025-09 立,已入 README 库宪法+skill 两处副本)**:事实/假说物理隔离——推演只进"⏳假说区",验证前不得作为修改依据,引用前须声明。背景:N12 机制假说曾被误写进已确认章,已移出。
  5. **明天可做的事**:a)主人下真实需求→按 00-route/模板生成; b)变体真机验证(有硬件时); c)假说区 H1(N12/关开关机制)真机验证; d)若主人要,把 gen-variant 泛化成参数化生成器(--fans/--hoppers/--valves); e)新工艺教学→按 process-norms 流程沉淀。
-- **交付物合同已定义 + 引擎已实现**(docs/deliverables-definition.md):一个主 spec 一次产出 `.awl` + (`spec.symbols`)._符号表.xlsx + (`spec.dataBlock`)._db.txt + (`spec.systemBlock`)._system_block.md + 汇总 `*_README.md`。
  - `tools/plc-program.mjs` 现读 `spec.dataBlock`(复用 `tools/data-block.mjs` 的 `renderDataBlock`)与 `spec.systemBlock`(新 `lib/system-block-checklist.mjs`,把 spec.systemBlock 渲染成 .md 人读核对单);无 dataBlock 时按规则给"为何不生成"理由。
  - **系统块诚实边界**:MicroWIN 导入/导出只支持 POU 与数据块;**系统块无文本导入通道**,只能 GUI 对话框填 → 所以系统块只出 .md 核对单(参考性,不声称可导入),字段以官方帮助 _chm_out2 页(31964389259/79019/48299/76459 等)为准。
  - `plugins/plcg1.host.mjs`(plc_program 工具)已按新 spec 更新:返回 `files[]`(各产物 kind/path/bytes/desc)+ `dataBlockReason` + `deliveryMarkdown`;需在目标 DSH 用 cordis_define 重建并改两行绝对路径。
  - 测试 `test/plc-program-deliverables.test.mjs` 覆盖上述(系统块渲染/数据块折入/无数据块给理由),全绿(现 46 例)。
- **工艺规范体系(骨架+路由,2025-09 加)**:`processes/中央供料/docs/process-norms/`(README=库宪法 + `00-route.md`=工艺路由 + `01-common-functions.md`=通用功能块占位)。
  - 目的:agent 拿工艺需求时,能自动采用最符合该工艺的写法 + 按细节加专属功能块。
  - **路由机制**:skill 加了 §5.1——主人指定工艺→agent 读 `00-route.md` 定位→读对应工艺文件与 `01-common-functions.md`;未沉淀工艺不臆造,按 generation-norms 先出可运行版并在交付说明注明待验证。skill 两处副本已同步。
  - **当前为骨架,内容留空(有意)**:主人此前做的 4泵/电机属测试不沉淀;工艺内容**只随真实工艺需求逐条填**,每条须 MicroWIN 验证,勿造空模板。新增工艺/功能块格式见 `process-norms/README.md` §3/§4 模板。
- `.awl` 生成链路端到端可用：`motor_control.json → gen_demo_motor_v4/motor_from_spec.awl`，5 网络 MicroWIN 全画梯形图、可编译、中文正常。
- **4泵系统**（最新）：
  - `docs/pump-system-design.md`(设计权威) + `examples/programs/pump_rotation.json`(25 网络声明式规格) + `samples/pump_rotation.awl`(GBK，待你在 MicroWIN 编译确认)。
  - 逻辑：4泵两两组合(6组合编码 VW100=1..6)、30分钟定时轮换(T37 TON PT=18000)、故障自锁+即时隔离+降级续供+轮换重并、声光报警、一键启停。
  - **已修**：20–23 故障自锁段原为 `LD/LD/S`(无效程序段)→ 改 `LD/A/S` 已重生成。
- DSH 插件：动态插件 `plcg-1`(`plc_program` 工具)已注册并 running——host half 用 fs+subprocess 跑
  `node tools/plc-program.mjs` 产出 .awl 并回传路径/字节；`Tool.listTools` 可见该工具。
  ⚠️ **机制**：harness 动态工具在**下一模型轮次**才成为可调用工具，同轮无法自调用。要验证"自然语言→工具→.awl"，
  需主人下一条发一句自然语言，届时 agent 用 `plc_program` 工具跑一次。
- **符号表交付能力(本会话新增)**:MicroWIN 符号表**只能随 .smart 保存、无独立导出文件**,但可用 **Windows 剪贴板**
  把 Excel 表格粘进 MicroWIN 符号表。已定稿交付格式 = **单 sheet 堆叠多张命名符号表(每张=合并表名行+符号名/地址/注释,
  表间空3行)**。零依赖 xlsx 写入器 `lib/xlsx-write.mjs` + 布局 `lib/symbols-xlsx.mjs` + 工具 `tools/symbols-xlsx.mjs` +
  权威文档 `docs/symbols-xlsx-format.md`。
  **✅ 已并入 `spec.symbols` 并接进 `plc_program`**:`tools/plc-program.mjs` 在 spec 含 symbols 时,同 spec 同目录写同名
  .xlsx;插件 pkg-2 返回含 xlsxPath/xlsxBytes。示例 `examples/programs/pump_rotation.json` 已带 symbols
  (→ `samples/pump_rotation.awl` + `samples/pump_rotation_符号表.xlsx`)。
- **DSH 插件移植/重建（重要）**：动态插件(`plcg-1`)只存在于当前进程，**不落盘、不随文件夹拷走**。
  可移植副本已存于 `plugins/plcg1.host.mjs`(host 源码 + 重建说明)。到另一台 DSH 要恢复 `plc_program`
  工具：让 agent 用 `cordis_define` 重建(把 `plugins/plcg1.host.mjs` 里 `return {...}` 内容作为 code.host)，
  **务必把其中两行硬编码路径 `PLCSYS`/`outDir` 改成目标机 plc-gen 绝对路径**，否则在别处找不到项目目录。
  注:当前副本内路径已设为 `D:/DSH/西门子自动化/PLC项目/plc-gen`(本机，2026-09-12 迁入 `PLC项目/`)——**原机绝对路径,换机须改**。
   📌 动态插件固有缺陷 + "转正成 npm 预设插件"可行性调研见 `docs/dsh-plugin-packaging.md`(只调研、未动环境)。
   若主人要"每次会话模型直接可调 + 改源码重启即用"，需按该文走正式打包(本地链接装 profile + 复制 cordis 预设加 row，新会话验证)；否则命令行 `node tools/plc-program.mjs` 已可靠够用。
- **指令扩(本会话新增,主人 MicroWIN 实测)**：
  - **字逻辑/取反/块传送**整族加入:`lib/stl-dict.mjs` + `lib/lad2stl.mjs`。实测样本 STL:`ANDW VW2,VW4 / ORW / XORW / INVW VW32 / BMW VW40,VW100,10`
    (字逻辑 2 操作数 IN2,OUT;取反 1 操作数 OUT;块传送 IN,OUT,N 且 N 裸数字)。样例 `examples/programs/logic_xor_blkmov.json`。
  - **建模原则**:程序段**按业务功能分**(非语法);同功能、共用单使能链且顺序正确的多个盒可同段(如 SM0.0 + 多盒并列,MicroWIN 渲染成并联盒,能编译能画)。详见 `docs/awl-import-breakthrough.md` §0c/§0d。
  - **空段陷阱**:MicroWIN 的 .awl **无法表达"纯空"程序段**(只有 `Network N` 无内容会被丢);要留空段必须**每段带一行注释**(如 `// 预留`)。主人给 `samples/加5空程序段.awl` 印证。详见 §0e。
- **官方知识已固化为可移植 skill**：
  - **`smart200-plc` skill**(两处安装,内容一致):项目内 `<本项目根目录>/.dsh/skills/smart200-plc/SKILL.md`(随文件夹移植;会话 cwd 在该项目内时自动被发现) + 用户级 `~/.dsh/skills/smart200-plc/SKILL.md`(本机任何会话可加载)。
  - 内容:LAD 元素/能流、逻辑栈指令(ALD/OLD/LPS/LRD/LPP)、官方 LAD→STL 示例、主线式/按功能分段/空段陷阱、立即数+/−、权威来源怎么查。已在本会话 skill 目录可见并可加载。
  - 配套人读:`docs/smart200-lad-stl-quickref.md` + 读官方帮助页工具 `tools/read-chm.mjs`(GB18030 解码 922 页 `samples/_chm_out2/`) + 官方中文手册 `docs/official/`。
  - ⚠️ **覆盖范围诚实声明**:skill 只吸收了帮助手册 922 页中的**精读几页**(逻辑栈/堆栈指令/从左至右/梯形元素),**未学全整本手册**,也**未整理网上 FAQ 大全**。需继续扩充时按 skill §8 用 `read-chm.mjs` 逐页精读补入。
  - 📦 **移植/查阅关系(主人 2025-06 确认,勿误读)**:
    - **资料本体随项目文件夹移植**:完整手册 = `samples/_chm_out2/`(922 页解包 html)+ `docs/official/`(官方中文手册 PDF)+ 读页工具 `tools/read-chm.mjs`,都在**本项目根目录**内,**拷文件夹即带走**。
    - **skill 不塞满整本手册**(那会让 skill 臃肿到不可用);skill = "精炼判据 + 查阅指引",新 DSH **工作目录(cwd/workspace)在该项目内时**,能(1)加载 skill 得核心规则,(2)按 skill §8 指引用 `read-chm.mjs` 去读完整手册 → 即"能学会/能查阅这 2 份资料"。
    - 若新 DSH 的 cwd 不在该项目内,则看不到项目内 `.dsh/skills` 与手册本体(仅用户级 skill 那份可用)。

### 7.x 能力盘点:smart200-plc"会了哪些 / 不会哪些"(⏳ 每次扩知识/指令后**必更新**本节)
> **怎么才算"会"**:已 MicroWIN 实测 + 已进 `lib/stl-dict.mjs`/`lib/lad2stl.mjs` + skill 已记录该指令的 LAD↔STL 排布与可画性。
> **更新约定**:新增指令族或精读新的官方章节后,把该条目从"不会/未验证"移到"会",并同步 skill 两处 + 本节。宁缺毋滥,勿把"只看过一眼"当"会"。

**✅ 指令(已会,能生成 LAD 且 MicroWIN 实测过)**:
- 位逻辑:LD/LDN/A/AN/O/ON、`=`/`=I`、S/R/SI/RI、EU/ED、ALD/OLD/LPS/LRD/LPP
- 定时器 TON(TONR/TOF 结构同)、计数器 CTU/CTD/CTUD
- 传送 MOVB/MOVW/MOVDW/MOV_R、FILL、块传送 **BMB/BMW/BMD**(本会话新)
- 比较:字节/字/双字/实数装载比较全系
- 数学 +I/-I/*I//I(+D/-D/R 族)、转换 BTI/ITB/ITD/DTI/DTR/ROUND/TRUNC/SEG
- 移位/循环 SL*/SR*/RL*/RR* 全尺寸、递增递减 INC*/DEC* 全尺寸
- **字逻辑 ANDB/ORB/XORB、ANDW/ORW/XORW、ANDD/ORD/XORD(新)**、**取反 INVB/INVW/INVD(新)**
- 程序控制 CALL、END

**⬜ 指令(未会:只在手册见过,未进 dict/未 MicroWIN 验 LAD↔STL 排布)**:
- 移位寄存器 SHRB、表格/队列 ATT/FIFO/LIFO、SWAP、BLKMOV_BIR/BIW
- 字符串指令(查找/复制子串/字符串↔数值)、ASCII 数组转换、编码/解码
- 中断指令 ATCH/DTCH 等、高速计数器 HSC、脉冲输出 PLS、时间间隔定时器、PID
- 通信:GET/PUT、自由端口收发、Modbus/USS、开放式通信(TCP/UDP)、PROFINET、EM DP01
- 运动指令:AXISx_*/GRPx_*/SINA_*(手册体量很大)

**知识领域(指令之外)会/不会**:
- ✅ 会:LAD 元素/能流/从左至右、逻辑堆栈与分支、.awl 块结构、程序段按功能组织、SM0.0/0.1
- 🟡 部分:符号表/SM 位语义、直接与间接寻址、数据块 V 区、程序块组织细节
- ❌ 不会(多为非生成/向导向,未必能走 .awl-LAD 主路线):系统块/CPU/通信组态、状态图调试/强制/监视、PID/运动/通信库细节、各类向导生成

> ⚠️ 诚实边界:上面"会"的判定锚定**引擎已实现 + 你的实测**;skill 只吸收了手册精读几页,**未学全 922 页**。扩前按 skill §8 用 `read-chm.mjs` 精读+你实测,勿当"已会"。

---

## 8. 主人是谁、怎么配合（续接时对话契约）

- 主人会用 MicroWIN SMART 手工做/存样例并实测你产的 .awl/**.smart**；**编译/梯形图验证由主人做**（主人不能无界面驱动 MicroWIN）。
- **节奏**：小步快跑、每类指令 MicroWIN 实测、**绝不臆测格式**。主人厌恶无休止的 hex/格式猜测。
- 涉及新指令/新结构 → 先用"已验证可转 LAD 的小集合"交付，让主人编译确认，再扩。
- 中文交流为主。

---

## 9. 续接行动顺序与未完成路线（2026-10-21 会话末更新 · 权威）

### 9.0 ★ 最新形态（2026-10-21：.smart 一步到位 + 系统块全自动）

**现在一条命令就能出"双击即开"的完整工程，主人不再手工导入任何东西：**

```bash
node processes/中央供料/tools/gen-deliverables.mjs --spec 天海合聚
#   → .awl + 数据块 + 符号表/IO 表 xlsx + 系统块核对单 + _README.md
#   → **<工程名>.smart**：程序 + LAD + 数据块 + 符号表 + 系统块(CPU/扩展模块/保持范围/通信口)
```

- 引擎入口：`processes/中央供料/tools/gen-smart.mjs`（用主人逆向的 `dsh-plc-smart` 的 `smart-engine.exe` 驱动官方 `executive.dll`）；
  LAD 由西门子在 `PRJ_Import` 时自动生成，**我们不需要写 LAD 生成器**（实测"梯形图能画出来"✅）。
- 系统块：CPU 型号 `platform/smart-cpu-patch.mjs` + 扩展模块/保持范围/通信口
  `platform/smart-sysblock.mjs`（整块移植，来源登记在 `processes/中央供料/lib/specs.mjs` 的 `sysBlockDonor`）。
- ⚠️ 三条必须记住的实测约束（详见 KB G37/G38/G39）：
  1. `SYMBOL_TABLE` 每行**只能 3 列**（插件 README 写 4 列是错的，会产出"引擎自己读不回来"的死文件）；
  2. **`PRJ_Open` 在 SH3 容器上会挂起** ⇒ 不能用引擎 `export` 往返校验我们的产物，改用
     `dsh-plc-smart-0.1.1/lib/smartcheck.py`（纯 Python，不依赖引擎）；
  3. FIFO 表两端控制字不能命名；超模板 V 上限(6143)的符号不进 `.smart`（xlsx 仍全量）。
- **仍未自动化的只有 Modbus 库指令**（`MBUS_CTRL`/`MBUS_MSG`，厂商版本门限主动拒绝，需原生 STL 重写或人手插）。
- 测试基线：**以 `AGENTS.md` §2 写的数字为准**（该行由 R4 断言守着，不会过期；本条 220 是 2026-10-21 快照）。

### 9.1 总目标路线图

> **★ 2026-12-04 起，分级/进度/在办/阻塞/待主人提供的唯一权威 = `docs/roadmap.md`。**
> 本节与 §9.2 保留作历史快照（很多条目仍是有效证据来源），但**不要再往这里加新任务**：
> 新任务写进 roadmap 的 §9 任务板，E 级变化写 roadmap §11 要求的那行 `kb.py log`。
> 一句话差异：HANDOFF 回答"新会话怎么接上"，roadmap 回答"现在做到哪、断在哪、能信到什么程度"。

```
总目标:给"中央供料类需求"(回路数/每回路斗数/截料阀数/硬件) → 一键产出
       可编译、可上机的完整交付物(.awl + IO表 + 符号表 + 注释)

已通:  实测程序(权威语料) → 工艺规范库(process-norms)
    → 地址规划器(address-planner,唯一地址真相源)
    → .awl 生成器(gen-multicircuit,全 11 块,双模式截料,LAD 32行拆网)
    → IO 分配表 xlsx(io-sheet) + 符号表 xlsx(symbols-spec)
    → **IO 分配表读取器(io-sheet-reader:表→spec→.awl,表即权威)** ← 会话四打通
    → 注释注入(apply-comments,梯形图可见注释)
    → **.smart 一步到位(gen-smart:程序+LAD+数据块+符号表+系统块)** ← 2026-10-21 打通

断点:  ①~~骅国程序未经 MicroWIN 编译/上机~~ **✅ 已达成**(任务1;2026-09-12 真机验证通过)
       ②~~符号表生成器未接 planner~~ **✅ 已达成**(任务4)
       ③~~排版差异未对齐~~ **✅ 已结案**(任务3,主人拍板)
       ⇒ **当前无硬断点**;§9.2 仅余任务7(长期研究,待主人发起)。
```

### 9.2 未完成任务(按优先级)

> 📌 本表里的"143/143 绿""141/141 测试绿"等数字是**各会话完成当时**的实测值(当时用 `test/*.test.mjs` 口径,且**漏了 `test/model.test.js`**)。
> **当前口径以 `AGENTS.md` §2 那行为准**(它由 rulecheck R4 断言守着,不会过期);`node --test` / `npm test` 自动发现 `test/` 下全部用例。表里的历史数字**保留不改**以存真。

| # | 任务 | 怎么做 | 完成判据 |
|---|---|---|---|
| ~~1~~ | ~~骅国程序 MicroWIN 编译 + 上机验证~~ **✅ 全部完成(会话八)** | 导入 `.awl` + **配套数据块** → 编译通过 + **真机运行验证通过**(主人 2026-09-12)。⚠️ **关键教训(G15)**:只导 `.awl` 不导数据块 → 参数全为 0 → 定时器预设 0 → 程序"启动了也瞬间结束",表现为毫无反应;曾误判为"上升沿 EU 失效"。交付必须**程序 + 数据块成对给** | ✅ **已达成** |
| ~~2~~ | ~~IO 分配表读取器 `readIoSheet()`~~ **✅ 已完成(会话四)** | ~~解析规范格式 xlsx → 喂 gen-multicircuit~~ | ✅ **已达成**:改表点位 → .awl 反映改动;表驱动产物与预置规格**逐字节一致**;**141/141 测试绿**。实现 `processes/中央供料/lib/io-sheet-reader.mjs` + `lib/xlsx-read.mjs` + `processes/中央供料/tools/read-io-sheet.mjs`;用法 `gen-multicircuit --io-sheet <表.xlsx>`。⚠️ 仅 `shared` 模式(骅国);`perCircuit` 截料阀命名待定 |
| ~~3~~ | ~~排版差异对齐~~ **✅ 已完成(会话六)** | ~~网序/镜像拆点/分支注释~~ | ✅ **已结案(主人拍板)**:①网序 → 做成 `--layout byFunction(默认)/byCircuit`;②镜像拆点 32+8 **保持**;③分支注释 **保持**。详见 `processes/中央供料/docs/specs/多回路生成-差异与规范.md` §3b/§3c |
| **4** | ~~符号表生成器接入 planner~~ **✅ 已完成(会话五)** | ~~symbols-spec 改读 address-planner~~ | ✅ **已达成**:`processes/中央供料/lib/symbols-from-plan.mjs` + `processes/中央供料/lib/specs.mjs`(单一真相源);骅国符号表已产出,地址与 `.awl` **115/115 一致**;顺带修掉旧架构的**非法位号 bug**(不等长回路 → I0.8) |
| ~~5~~ | ~~骅国注释注入~~ **✅ 已结案(会话八·实测前提已失效)** | 原描述"comments-rules 缺 I_O/ALM、骅国无注释版"**经实测不成立**:①生成器`gen-multicircuit.mjs` **自己就写注释**(不走 comments-rules.json);②骅国产物注释齐全 —— MAIN 10/11、CUR 12/12/15、I_O 26/26、ALM 7/7、初始化 4/4、INPUT_TABLE 41/43;③`comments-rules.json` 只被 `tools/apply-comments.mjs` 用于**给主人实测老程序补注释**,与生成器无关;④唯一"无注释"的 I_BCD/write_RTC/BCD_I/read_RTC 四个工具块,**人工版同样无注释**(且 TITLE 也空)—— 与人工版一致,不是缺口 | ✅ 无需改代码 |
| ~~6~~ | ~~变体/老工具清理~~ **✅ 已完成(会话八·A 方案)** | 删除临时脚本 `_tmp_audit.py`;归档 4 个"跑完即弃"脚本到 `tools/_archive/`(`kb_extract_toc.py`/`kb_migrate_toc.py`/`fix_tilde_ranges.py`/`gen-variant-1f6h4c.mjs`,附 README 说明使命);**保留** `_diff_block.mjs`/`_diff_manual.mjs`(抓错第一手段,§9.4 明确要用);.smart 逆向工具族保留(属长期研究任务7) | ✅ tools/ 47 → 41 个文件 |
| — | ~~I_BCD/write_RTC/BCD_I/read_RTC 补网注释~~ **❌ 不做(会话八定)** | 实测人工版这 4 个块**同样无注释、TITLE 也空** → 补了反而偏离人工版;它们是标准工具函数(时钟 BCD 转换/读写),逻辑仅 2–3 条指令 | 不做 |
| **7** | 长期研究(未动) | 符号表直接注入 .smart(`docs/research-symbol-inject.md`);同料排队功能(主人说后续教) | 主人发起时 |
| ~~8~~ | **双线圈自检** **✅ 已完成(会话八)** | `auditDoubleCoils()` 输出前扫描:同网同位两个 `=`/两个 S/两个 R/`=` 与 S-R 混写 → 拒绝生成报块名+网号;**同位 S 一次+R 一次 = 合法锁存对,放行**(截料阀 EU/ED 即此) | ✅ `processes/中央供料/test/double-coil.test.mjs` 2 例;三份产物零报告;143/143 绿 |
| ~~9~~ | ~~修 2 条过期断言~~ **✅ 已完成(会话八)** | N12 逐行对比**整网豁免**(skipNets)+ 新增专门断言(TON 串主线+ED 新格式、禁 EU、栈平衡 LPS==LPP) | ✅ **143/143 全绿** |
| ~~10~~ | ~~AUTO_RUN 处理决策~~ **✅ 已结案(主人 2026-09-11 拍板:保持现状)** | 连续 S/R 串联链超 32 行显示"无效程序段",但逻辑极简不需看图 → **接受**;生成器审计加白名单 `LAD_AUDIT_WHITELIST`(AUTO_RUN),skill §6.1 已记例外 | ✅ 143/143 绿 |

### 9.3 新会话续接动作(按序)

0. **★ 读项目根 `AGENTS.md`(规则总入口)** —— 14 条铁律速览 / 禁止清单 / 每次改动固定动作 / 指针表。
   ⚠️ **实测(2026-09-11):本 DSH harness 会【自动注入】工作目录下的 `AGENTS.md`** 作为附加指令(会话里出现 `Additional instructions from: ...AGENTS.md`)。**所以这一步通常不用手动做——它已经在我上下文里了**;但接手时仍应确认已注入(没看到注入提示就主动读一次)。
   ⚠️ **非 DSH 平台无自动注入** ⇒ 这一步**必须手动做**:显式读 `AGENTS.md` + `PORTING.md`(见 `PORTING.md` §3,这是移植时最容易漏的一件事)。
1. **读本文件**(HANDOFF)§1→§7 最新进度条目→§9;
2. **重建动态插件**(**仅 DSH;非 DSH 平台跳过本步** —— 那里没有 Cordis 插件机制,直接用命令行 `node tools/plc-program.mjs` / `node processes/中央供料/tools/gen-multicircuit.mjs`,生成能力等价。DSH 上必做,主人 2026-09-11 定):`cordis_inspect_self` 查插件,**为空则重建** —— 源码在 `plugins/plcg1.host.mjs`(把其 `return {...}` 内容填入 `cordis_define` 的 host 代码,`kind:"new"`,idPrefix `plcg`),流程见 `docs/dsh-plugin-packaging.md`。**本项目 = 插件 plcg-1(工具 `plc_program`)**,动态插件不跨会话存活,每会话必重建;
3. **读 skill**(`.dsh/skills/smart200-plc/SKILL.md`;是**纯文本文件,随文件夹移植**,非 DSH 平台照读即可)—— 特别注意 **§6.1 网内规模上限与拆网**(16 支/32 行两道墙、拆网模板、双线圈禁令);
4. `node --test` 确认测试数(**以 `AGENTS.md` §2 写的数字为准,那行由 R4 断言守着,不会过期**;本条旧的 168 是 2026-09 的快照。⚠️ 2026-10-14 起 `test/model.test.js` 已改名 `.mjs` 并入门槛 —— 旧 glob 曾漏掉它 6 例;现由 Node 自动发现 `test/` 与 `processes/*/test/`);
5. `python tools/kb.py validate` 确认知识库 OKF 合规(**概念数同样以 `AGENTS.md` §2 那行为准**;本条旧的 26 概念是 2026-09 快照);
6. 按主人当次的指令,从 §9.2 表中选任务执行;**动手前先判断难度并问主人是否执行**(主人 2026-09-11 要求),**一次最多问 3 个关键问题**;
7. **凡是新知识/新规则 → 回写知识库**(`tools/kb.py log`),凡改行为 → 加回归测试;**KB 更新后必须同步检查 skill 与 `AGENTS.md` 是否要跟着更新**;
8. **开场问灵枢一次**(**仅原 DSH 环境;非 DSH 平台跳过 —— 那里没有灵枢记忆,以 `AGENTS.md` + `docs/generation-norms.md` 为唯一权威**):`lingshu_cg op=read query="plc-gen 铁律"` —— 项目铁律已同步进灵枢记忆(知识层,7 条已落盘,检索 score 1.0),检索即得。策略文件 `docs/kb/policy.json` + profile `cordis.patch.yml` 的 `MDCG_POLICY_FILE` 已配置好(2026-09-11 实测落盘成功)。
9. **汇报用固定结构**:【本步目标】【改动】【检查项】【下一步】。

### 9.4 关键提醒(新会话易踩)

- **改生成器前先跑 `node tools/_diff_block.mjs <块名>`** 与实测程序对照(骅国用 `tools/compare-manual.py` 语义对照)——**这是抓错的第一手段**;
- **地址只用 address-planner 算**,不要在生成器里自己算(曾因两处各算一套而不一致);
- **LAD 32 行上限**是硬约束:每支 1 行、截料每阀 2 行,超了拆网;
- **符号名不能用 `-`/`#`**,范围书写用 `–` 不用 `~`(§10.7);
- **"基础知识答不上来"先查知识库**(`tools/kb.py find`),查不到再查官方 PDF,不许凭印象;
- **主人质疑时**:先带行号重读代码再回答;读错了立即修正文档并记入 gotchas。
