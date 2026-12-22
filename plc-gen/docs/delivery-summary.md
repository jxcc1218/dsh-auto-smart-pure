# 交付总结 —— STEP 7-MicroWIN SMART 自动读写(截至本阶段)

> 本文是这一阶段逆向工作的**收尾整理**,记录"已达成 / 未达成 / 已验证 / 下一步",
> 便于后续续接(新会话可直接据此继续)。
>
> ⚠️ **本文件已过时(2026-10-14 文档一致性核查)** —— 属**旧 `.smart` 逆向路线**(已冻结)的收尾整理。
> **续接请先读 `AGENTS.md`(规则总入口)+ `HANDOFF.md`(唯一权威续接入口)+ `PORTING.md`(换机自检)。**
> 本文与 `MIGRATION.md`/`CONTINUE.md` 均已被 `HANDOFF.md` §6 与 `docs/files-map.md` §3 列入**过时清单**;
> 下文保留作历史背景(注意:旧文曾让读者"先读 MIGRATION.md",那已是错误方向)。

## 0. 项目主人的原始需求与已确认决策(务必先读)

### 主人的原始意图(尽量用原话)
- 想做一个**能自动编写 PLC 项目**的工具/插件,核心是**能自动利用 STEP 7-MicroWIN SMART 完成任务**
  (即把 PLC 程序/项目内容"写"出来,而不只是读)。
- 一开始就问:"具有可行性吗?"——我们通过实际逆向验证回答:**部分可行,已跑通符号表读写;逻辑程序段仍待攻坚。**

### 项目主人一路确认的关键决策(别再重蹈)
1. **交付形态**:做成 "DSH 里的工具/工作流插件"方向(让 agent 生成、落盘 PLC 项目内容)。
2. **自动化边界**:以 **"生成项目内容、落成文件即可"** 为界——自动产出程序/符号/配置并成 `.smart`,
   **编译/下载由人在 MicroWIN 里完成**(不追求 UI 全自动点软件)。→ 这是可行性高的那一档。
3. **目标设备**:要兼顾 **S7-200 SMART / MicroWIN SMART**,未来可扩展 **S7-1200/1500 用 TIA Openness**。
   → 但目前已实际走的路线是 **200 SMART `.smart` 逆向**(因用户有真实工程、且软件可达)。
4. **路线选择**:用户明确选 **"继续完整逆向 .smart(多轮)"**,而非"模板 patch"或"转 TIA Openness"。
5. **工作机**:产 `.smart` 样例的 MicroWIN 机器与 DSH 工作机**同机/局域网、文件往返方便**;
   因此"你产受控样例文件 → 我 diff/解码 → 你在 MicroWIN 验证"的循环成本低。
6. **注意约束**:MicroWIN 符号名**不允许单字符 `A`**;`I0.0/Q0.0` 等是系统符号表已占用,用户自定义
   符号不能与系统重名/同址(所以测试地址用 V 区、M 区如 M0.0/M100.0 更稳)。

### 主人明确选择过的推进节奏
- 中途停在"程序网络段攻坚"前,先**收尾整理当前成果**;续接时先**固化正式符号写入器**,再攻网络段。

## 一句话结论
- ✅ **已打通 `.smart` 容器读写 + 符号表记录读写闭环**,产物经 MicroWIN SMART 实测**可打开且符号正确**。
- ✅ **【续接突破】网络段 BOOL/word/dword 操作数记录已解码并实测**(见 §里程碑 5-7 与
  `docs/ladder-network-stage2.md`)——从"只能写符号表"迈向"能读/改网络操作数"。
- ✅ **【主线 C】"改既有 .smart"编辑器闭环已实测**:`lib/smart200-edit.mjs` + `adapters/smart200.js`
  改符号 + 改网络操作数地址均 MicroWIN 实测可打开;确认 MicroWIN 打开时自算块校验(编辑库无需重算)。
- 🟡 网络**逻辑连线完整图语义**(哪触点触发哪指令 EN / cell 尾部字段)、符号名变长位移写回、
  从零合成含 MAIN 的 .smart 仍待续。
- 因此"编辑已有 .smart(改符号/改地址)"已落地可用;"从零自动生成完整梯形图逻辑"仍在推进但已获实质基础。

## ⚡ 里程碑 5-7(续接会话新增,均实测)
5. **网络段从"不可解"进入"可解"**: 非空受控对照(base vs 含第二网络的 var_network)使加网络的
   差异窗口从空程序时的 41909B 收敛到 **~3KB**;**本机即装 MicroWIN**(`D:\smart200\MWSmart.exe`,
   推翻"宿主未装"假设),验证成本大降。
6. **网络 BOOL 位操作数解码**(var_addr I0.0→V100.7): 记录 `02 00 <type> <area> 00 00 00 <addr> …`;
   type:bit=`01`;area:I=01 Q=02 V=10 M=20(**与符号表一致**);bit 地址 = 字节偏移×8+bit。
7. **word/dword 操作数类型码确认**(var_word MOV_W=VW、var_dword MOV_DW=VD): type:word=`04`,
   dword=`08`;word/dword 用**纯字节偏移**(VW100→`64 00`=100),无 bit。指令助记符(MOV_W/MOV_DW/EN/ENO)
   **明文 ASCII** 存于解包流。完整记录见 `docs/ladder-network-stage2.md` §9/9b/9c。

## 里程碑(均实测)
1. **容器解包**:`.smart` = `SH3` 头(0x00) + 版本 `R02.04.00.00` + 0x6C uint32 LE(解压长度)
   + 0x70 起 zlib 流。多文件实测 0x6C == 解包长度。
2. **内部工程名 = 磁盘文件名(去扩展名)**(MicroWIN"另存为"行为)。
3. **符号记录解码**(受控 diff 逐字节定位):
   - 名字 = 2B 长度前缀(uint16 LE)+ GBK/GB18030;**记录随名字变长/变短**。
   - 区域:V=0x10, M=0x20(名字结束处 +5 偏移)。
   - 位地址 = 字节偏移×8 + bit(名字结束处 +9 偏移)。
   - 中文名用 GB18030 解码已验证。
4. **写入器**:读 `.smart` → 解压 → 改符号记录 → 重 zlib → 更新 0x6C → 写回。
   - `edited_M3p5.smart`(T1b 的 符号1→V0.0 改写为 S1→M3.5)**被 MicroWIN 正常打开,
     符号表显示"S1 → M3.5"** ⇒ 读写闭环成立。

## 未达成 / 边界
- **非 BOOL 符号**(VW/MW/VD)记录 layout 未测(注:网络操作数的 B/W/DW 类型已测,但"符号表"内非 BOOL 记录布局仍未还原)。
- 符号记录中 5268-5272(`00 01 02 00 01`)等常量字节含义未定(疑类型/元数据)。
- **网络逻辑"完整图语义"(哪触点触发谁 EN / 触点·线圈·盒的完整行/列与触发图)尚未完整解码**;
  但已局部确立(见 `docs/ladder-network-stage3.md`): 35B 位格模型、串 vs 并判别字节、位格通用性。
- 35B 位格 **cell 尾部字段图**(角色/连接/几何各占哪几位)未逐一还原(需更多"同地址不同元素"成对样例)。
- **盒指令的稀疏大记录**(MOV_* 等,含 ASCII 助记符/EN/ENO + 指令签名 `02 03 01 a0 01…`)结构未完整解码。
- MAIN 块头后 4 字节校验机制未破(它随改触点地址变、不随加网络/并联拓扑变);**但写回已不依赖它** ——
  已 MicroWIN 实测:改网络操作数地址后不重算该校验,MicroWIN 打开时会自行重算(见 `base_i01_edit.smart`)。
- **符号名变长的整体位移写回**未做(编辑库现只支持等长/缩短名补空格)。
- **从零合成含 MAIN/网络的完整 .smart**(`adapters/smart200.js` generate 方向)未实现 —— 网络记录/
  布局未全解;当前 smart200 适配器是"编辑既有 .smart"形态,其改地址写回已实测成立。
- 加元素/加网络(会位移整条 rung 格子并重排引用表)的写回仍为难点,留后。

## 交付物(本项目根目录;原文写死原机路径 `D:\DSH\plc-gen\`)
| 文件 | 作用 |
|---|---|
| `lib/smart200-container.mjs` | 容器读(readSmart)/写(writeSmart),0x6C 长度,重 zlib |
| `lib/parse-smart-symbols.mjs` | 只读符号解析(名字 GB18030 / 区域 / 位地址) |
| `lib/smart200-network-operands.mjs` | **续接新增**:网络操作数扫描/解析(bit/byte/word/dword + 区域 + 偏移) |
| `lib/smart200-edit.mjs` | **主线C**:就地编辑库(editSymbolRecords / editNetworkOperand,同步多副本、避目录区) |
| `adapters/smart200.js` | **主线C**:smart200 编辑器适配器(edit 既有 .smart,已实测);generate 从零合成未支持 |
| `test/smart200-edit.test.mjs` | **主线C**:符号改写 + 网络操作数地址改写回归(现 5 例全绿) |
| `lib/model.js` | 中性程序表示层(与厂商无关的 PlcProgram) |
| `tools/unpack-smart.mjs` | 解包 + 字符串图 |
| `tools/diff-smart.mjs` | 对齐 diff(含名称/内容位移消除) |
| `tools/make-edit-sample.mjs` | 产出"改符号"的 .smart 供验证 |
| `test/*` | **必须全绿**(容器往返/符号读写/模型/解析 + 网络操作数 + 编辑库含批量重映射;条数见 `AGENTS.md` §2 —— 本文写于 2026-09,当时的 168 已过期) |
| `docs/smart200-format-plan.md` | 完整逆向记录(容器/符号/程序段难点) |
| `docs/ladder-network-stage2.md` | **续接新阶段**:网络操作数解码/样例/工具/校验观察 |
| `docs/ladder-network-stage3.md` | **主线 B 最新**:串 vs 并联连线语义 + 35B 固定格子模型 + 盒/线圈对照 + **加符号探针** |
| `docs/mainline-C-demo.md` | **主线C 成果**:用法/实测证据/验收清单/待续项 |
| `tools/series-parallel-diff.mjs` | 打印两解包流差异字节干净前后对照(串/并攻坚) |
| `tools/edit-smart.mjs` | **主线C**:CLI 编辑既有 .smart(改符号/改地址/批量重映射),规格例见 examples/edit-specs/ |
| `examples/edit-specs/` | edit-smart 规格示例(base_i01 / tmpl_remap,均对应已实测产物) |
| `tools/ea07-map.mjs` | 区域内列 ea07 元素头与 operand(含相对布局) |
| `tools/network-delta.mjs` | 尾部回比,量化差异窗口(网络 vs 符号) |
| `tools/shift-diff.mjs` | 带局部位移对齐的逐字节 diff(消除工程名长度差) |
| `tools/net-operands.mjs` | 解码网络 BOOL 位操作数记录 |
| `tools/rows.mjs` / `dump-region.mjs` / `probe-tags.mjs` / `inspect-smart.mjs` | 可读 hex/锚点/标签/容器探查 |

## 验证样例(samples/,均来自你产的真实 MicroWIN 文件)
- T1a/T1b、r1-r4:符号/地址 diff 语料
- p1a/p1b:程序网络段 diff 语料(空 vs 一个网络)
- 塞浦路斯A.smart:真实大工程(库程序),解析出 46 个 Modbus 库 V 区符号
- **a1b/a1c/a1d(加符号探针三件套)**:空程序 + 符号表"表格1",各含 1/2/3 个符号
  (符号1→V0.1 / +S2→M0.0 / +pump_1→V10.0)→ 交叉解出**符号记录布局 + 填空行 + 均匀位移**机制(stage3 §3d/3d2)
- edited_M3p5.smart:程序改写产物(已被 MicroWIN 实测打开)
- **base / var_contact / var_network / var_addr / var_word / var_dword / var_byte / var_sym / var_imm**(续接产出,网络操作数语料):
  - base:一网络 `I0.0--M0.0--Q0.0`
  - var_contact:I0.0→I0.1(触点变) · var_network:+第二同型网络
  - var_addr:I0.0→V100.7(跨区,解出 BOOL 位操作数)
  - var_word:MOV_W VW100→VW200(type=04) · var_dword:MOV_DW VD100→VD200(type=08)
  - **var_byte:MOV_B VB100→VB200(type=02)** → 类型码完整: bit=01/byte=02/word=04/dword=08
  - **var_sym:符号表加 阀门1(M0.0)/阀门2(M0.1)** → 澄清网络仍存绝对地址,符号名只存符号表(§9d)
  - **var_imm:MOV_W 源=立即数500→VW200** → 立即数存字面值 LE `f4 01`,非 area+offset(§9e)
- **par2 / ser3 / var_coil**(主线 B 攻坚语料,详见 `docs/ladder-network-stage3.md`):
  - par2:base 的 `I0.0·M0.0→Q0.0` 改**并联**(同操作数,只改连线)→ 逼出串/并判别字节
    (`ff 01` vs `00 02`);并联不增删 35B 格、不位移
  - ser3:base + 第三常开 I0.1(3 元素纯串联)→ 证实**加元素 = 插入 35B 格并位移**,文件 +236B
  - var_coil:var_word 网络2 的 MOV_W 盒换成线圈 Q0.1 → 盒/线圈同占驱动触点 I0.1@3155 后的元素格槽位
    (以 fresh 解包更正,勿按旧稀疏"坍缩"叙事)
- **base_i01_edit.smart**(主线 C 产物,MicroWIN 实测可打开):base 首触点 I0.0→I0.1,由
  `adapters/smart200.js` 的 edit 用 `lib/smart200-edit.mjs` 生成,证 bit 触点地址写回闭环。
- **tmpl_vw_edit.smart**(主线 C 批量改写产物,**MicroWIN 实测可打开**):var_word 网络2 MOV_W
  VW100/VW200→VW300/VW400,由 `remapNetworkOperands` 同步主+usage 两副本生成,证 **word 盒操作数地址写回**闭环。
- **⚠️ 方法学**:分析/改写一律用 `readSmart(x.smart).inflated` 现解,勿信磁盘上既存的 `.inflated.bin`
  —— 若 .smart 后来被重存,旧解包会过期(实例: var_word.inflated.bin 曾比 .smart 现解短 95B,误导了
  网络2 布局结论)。

## 下一步(续接点)
1. ✅ **主线A(操作数类型)已闭环**: 地址 bit/byte/word/dword + 符号名 + 立即数均解码。见 §9/9b/9c/9d/9e。
2. 🟡 **主线B(网络逻辑连线语义)已局部突破并归档**(见 `docs/ladder-network-stage3.md`):
   - ✅ 已确立: 35B 位元素格密排模型(加元素位移/并联不位移); 拓扑与地址解耦;
     串 vs 并判别字节(`ff 01` vs `00 02`,在前邻格右缘);盒/线圈同占元素格槽位(以 fresh 解包更正)。
   - ⭕ 未解: 35B cell 尾部字段图(角色/连接/几何); 盒指令记录的确切结构(35B 变体 or 独立,待更净对照);
     完整 EN 触发图语义。
   - 若续攻: 需"同地址不同元素"成对受控样例(主人 MicroWIN 手工产,一次一份,极精确放法)。
3. 🟢 **主线C(写回/编辑器)已闭环 + bit/word 操作数地址写回均 MicroWIN 实测**:
   - ✅ `lib/smart200-edit.mjs`(editSymbolRecords/editNetworkOperand/**remapNetworkOperands**)+
     `adapters/smart200.js`(edit 既有 .smart)+ `test/smart200-edit.test.mjs`(**现 5 例全绿**)。
   - ✅ **符号改写 + bit 触点地址改写 + word 盒操作数批量改写均 MicroWIN 实测可打开**
     (edited_M3p5.smart / base_i01_edit.smart / tmpl_vw_edit.smart);
     确认 MicroWIN 打开时会自行重算块校验 → 编辑库无需重算。
   - ✅ **CLI 已封装**:`tools/edit-smart.mjs`(改符号/单改/批量重映射)+ 规格例 `examples/edit-specs/`;
     CLI 产物与已实测产物 byte 级一致(已核对 base_i01 / tmpl_vw)。
   - ✅ **验收/用法文档**:`docs/mainline-C-demo.md`(交付物/实测证据/用法/常见错误/验收清单)。
   - ⭕ **插入新符号**已解到"填空行 + 均匀位移 + ea07 由 MicroWIN 自修",但通用字节安全实现未落地
     (符号记录布局已解明,见 stage3 §3d/3d2;a1b/a1c/a1d 三份对照已归档)→ **留后续专门攻坚**。
   - ⭕ 待续: 符号**名变长**的整体位移写回; 改网络操作数的 **area 跨区**; 从零合成(adapters generate)方向;
     **加元素/加网络**(会位移整条 rung)的写回最难,留后。
4. 破解 MAIN 块头后 4 字节(已非写回依赖;仍为纯解码好奇项:随改触点地址变、不随加网络/并联变 → 覆盖范围待定)。
5. 全程需在装有 MicroWIN 的机器(MicroWIN 在本机 `D:\smart200`)实测打开/编译;每步改动由人在 MicroWIN 里实测。
