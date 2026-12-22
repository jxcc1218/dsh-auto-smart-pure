# plc-gen · 迁移续接引导(MIGRATION / HANDOFF)

> ⚠️ **本文件已过时(2026-10-14 文档一致性核查)** —— 它自述的"迁移唯一权威入口"**已作废**。
> **迁移 / 续接请先读 `AGENTS.md`(规则总入口)+ `HANDOFF.md`(唯一权威续接入口)+ `PORTING.md`(换机自检清单)。**
> 本文主体是**旧 `.smart` 逆向路线**(主人已决定不再攻坚,该线冻结),自检数字亦为旧值;
> 已被 `HANDOFF.md` §6 与 `docs/files-map.md` §3 列入**过时清单**。保留作历史背景。原文指引如下(仅作参考):
>
> **本文件是迁移到新电脑 / 新 DSH 会话时的唯一权威入口。**新会话请**先读本文件**,再按需深读:
> - `docs/project-requirements.md`(**最终目标与路线**,权威基准)
> - `docs/awl-import-breakthrough.md`(**.awl 导入 → MicroWIN 梯形图**重大突破 + 格式黄金法则)
> - `docs/natural-language-demo.md`(自然语言 → spec → .awl 端到端演示)
> - `docs/delivery-summary.md`(交付总结)、`docs/ladder-network-stage2.md`、`docs/ladder-network-stage3.md`(旧逆向记录)
> 本文件把"项目是干什么 / 做到哪 / 有什么 / 下一步 / 怎么自检 / 怎么接回 DSH"全部浓缩于此。

---

## 0. 项目一句话
做一个**能自动编写 STEP 7-MicroWIN SMART PLC 工程(.smart)**的工具/DSH 插件:核心是逆向 `.smart`
专有格式,实现"读/写符号表 + 读/写梯形图网络操作数(乃至逻辑)",把需求转成可被 MicroWIN SMART
打开的 `.smart` 文件。**编译/下载由人在 MicroWIN 里做;工具负责"生成内容并落盘"。**

## 1. 环境(重要)
- **MicroWIN SMART 装在哪?看新机器**。本项目运行时**不需要** MicroWIN(纯 Node 逆向/生成);
  只有"产受控样例 / 实测打开验证"才需要 MicroWIN,且只能人在 GUI 里点(参考 `D:\smart200\MWSmart.exe`)。
- 依赖:仅 Node(ESM)。运行 `node --test` 即可,无第三方包。
- **唯一硬约束**:验证 `.smart` 能否被打开,必须在一台装了 MicroWIN 的机器上人工做。
- **⚠️ 方法学**:分析/改写一律用 `readSmart(x.smart).inflated` 现解,勿信磁盘上既存的 `.inflated.bin`
  —— 若 .smart 后来被重存,旧解包会过期(实例: var_word.inflated.bin 曾比现解短 95B,误导了布局结论)。

## 2. 已完成(全部可复现,带测试)
`cd <本项目根目录> && node --test` → 应 **168/168 全绿**。

### A. 容器读写闭环(实测)
- `.smart` = `SH3` 头 + 版本 `R02.04.00.00` + `0x6C`(uint32 LE=解压长度) + `0x70` 起 zlib 流。
- 读/写:`lib/smart200-container.mjs`(readSmart/writeSmart,重压缩 + 更新 0x6C)。
- 注:`D:\smart200\template.smart` 是另一容器族(`DEM`/`R01.00`),勿与 SH3 混用。

### B. 符号表读写闭环(实测可打开)
- 符号记录:名字(GBK/GB18030 + uint16 LE 长度前缀) / 区域(V=0x10,M=0x20) / 位地址(byte*8+bit)。
- 改写产物 `samples/edited_M3p5.smart` 被 MicroWIN 实测可打开。

### C. 网络操作数编码已解码并入库+回归测试
- 网络操作数记录:`02 00 <type> <area> 00 00 00 <offlo> <offhi> …`;type bit=01/byte=02/word=04/dword=08;
  area I=01/Q=02/V=10/M=20;bit 用 byte*8+bit,B/W/DW 用纯字节偏移。符号名操作数仍存绝对地址;立即数存字面值。
- 库:`lib/smart200-network-operands.mjs`。

### D. 主线B:网络连线语义局部突破(见 docs/ladder-network-stage3.md)
- 位 rung = **35B 固定元素格密排**(加元素位移整条 rung / 并联不增删格只改字段);拓扑与操作数地址解耦。
- **串 vs 并判别字节 `ff 01`(串联)vs `00 02`(并联)**,位于前邻格右缘输出连接字段。
- 盒/线圈同占元素格槽位(以 fresh 解包更正)。cell 尾部含角色/连接/几何,字段图未逐一还原。

### E. 主线C:改既有 .smart 的编辑器已闭环(实测)
- `lib/smart200-edit.mjs`:editSymbolRecords / editNetworkOperand / remapNetworkOperands(批量重映射)。
  同步"主块体 + usage"两副本、避开静态操作数目录区。
- `adapters/smart200.js`:编辑既有 .smart 的适配器(edit);generate(从零合成)未实现。
- **符号改写 + 改网络操作数地址均 MicroWIN 实测可打开**(edited_M3p5.smart / base_i01_edit.smart);
  确认 MicroWIN 打开时会自行重算块校验与 ea07 引用 → 编辑库无需重算。

## 3. 尚未完成 / 真正难点(下一步靶子)
1. **网络逻辑"完整图语义"**(最关键,仍为难点):`ea 07 …` 描述符 + midline `01 03 01` 如何编码
   "哪个触点/指令在哪一列、串联/并联、谁触发谁的 EN"。已局部确立:35B 位格密排、串/并判别字节、
   位格通用;cell 尾部字段图 + 盒指令记录确切结构未还原。
2. **MAIN 块头后 4 字节校验**:随改触点地址变、不随加网络/并联拓扑变,机制未破(纯解码好奇项);
   写回已不依赖它(MicroWIN 打开时自算)。
3. **符号名变长 / 改 area 跨区**的写回未做;变长会整体位移 + 重排引用字段(难)。
4. **从零合成含 MAIN/网络的 .smart**(adapters generate)未实现 —— 网络记录/布局未全解。
5. **加元素/加网络**(会位移整条 rung + 重排引用表)的写回最难,留后。

## 4. 关键受控样例(都在 `samples/`,全部来自真 MicroWIN,已编译)
| 文件 | 内容 / 意义 |
|---|---|
| `base.smart` | MAIN 一网络 `I0.0--[ ]--M0.0--[ ]--( )--Q0.0`(基准) |
| `var_contact.smart` | base 改 I0.0→I0.1(触点变) |
| `var_network.smart` | base + 第二个同型网络(加网络) |
| `var_addr.smart` | base 首触点 I0.0→**V100.7**(跨区大跨度 → 解出 BOOL 位操作数) |
| `var_byte.smart` / `var_word.smart` / `var_dword.smart` | MOV_B/W/DW VB/VW/VD100→200 |
| `var_sym.smart` | 符号表加 阀门1/阀门2 → 证网络仍存绝对地址 |
| `var_imm.smart` | MOV_W 源=立即数 500 → 立即数存字面值 |
| `par2.smart` | base 触点改并联 → 逼出串/并判别字节(主线 B) |
| `ser3.smart` | base + 第三常开(3 串联)→ 证加元素=插入 35B 格并位移(主线 B) |
| `var_coil.smart` | var_word 网络2 MOV 盒→线圈 → 盒/线圈同占元素格槽位(主线 B) |
| `base_i01_edit.smart` | **主线C 产物**:base 首触点 I0.0→I0.1,MicroWIN 实测可打开 |
| `tmpl_vw_edit.smart` | **主线C 产物**:MOV VW100/VW200→VW300/VW400(批量重映射),MicroWIN 实测可打开 |
| `a1b/a1c/a1d.smart` | **加符号探针三件套**:空程序+符号表,各 1/2/3 符号(符号1/S2/pump_1)→ 解符号记录布局+填空行+均匀位移 |
- 也有更早语料:`samples/{T1a,T1b,a1b,a2b,a3b,r1..r4,p1a,p1b}.smart`,`塞浦路斯A.smart`(真实大工程)。
- **注意**:MicroWIN"另存为"会把磁盘文件名写进头部当工程名 → 不同文件名 = 不同内部名 + 位移,
  对比前用 `tools/shift-diff.mjs` 按锚点消位移,或产同长文件名样例。

## 5. 库 / 工具 / 测试
- 库:`lib/`:`smart200-container.mjs`(容器)、`parse-smart-symbols.mjs`(符号)、
  `smart200-network-operands.mjs`(网络操作数)、`smart200-edit.mjs`(就地编辑/批量重映射)、`model.js`。
- 适配器:`adapters/`:`index.js`(注册表)、`stl-text.js`(参考)、`smart200.js`(编辑器,edit 既有 .smart)。
- 工具:`tools/` 20+ 个,常用:`network-delta.mjs`、`shift-diff.mjs`、`series-parallel-diff.mjs`、
  `ea07-map.mjs`、`net-operands.mjs`、`rows.mjs`/`dump-region.mjs`、`unpack-smart.mjs`、
  **`edit-smart.mjs`**(CLI:编辑既有 .smart,规格见 `examples/edit-specs/`)。
- 测试:`test/` 下 20 个文件,共 **168 例全绿**(2026-10-14 实测;原文写"4 个文件 24 例"为旧值)。

## 6. 新电脑自检(应全绿)
```bash
cd <本项目根目录>
node --test            # 168 passed
node tools/unpack-smart.mjs samples/base.smart --out samples   # 解包 OK,重建 base.inflated.bin
node lib/smart200-network-operands.mjs samples/base.inflated.bin 2350   # 应解出 I0.0 M0.0 Q0.0
```
若 `.inflated.bin` 缺失,逐个用 unpack-smart 重建(它从 `.smart` 生成)。

## 7. 挂回 DSH(agent 工具方向 · **仅 DSH 适用,非 DSH 平台忽略本节**)
见 `docs/dsh-wiring-plan.md`。终局是把生成器挂成 DSH 工具/插件:agent 产 PlcProgram → smart200 适配器 →
`.smart`。当前尚未挂,项目本体是独立 Node 库。

## 8. 下一步(续接点,按主线分)
- **主线 A(操作数类型)已闭环**(地址 bit/byte/word/dword + 符号名 + 立即数)。见 delivery。
- **主线 B(网络逻辑连线语义)已局部突破并归档** → `docs/ladder-network-stage3.md`:
  ✅ 35B 位格密排、串 vs 并判别字节 `ff 01` vs `00 02`、位格通用。⭕ cell 尾部字段图、盒指令结构、完整 EN 图。
  续攻需"同地址不同元素"成对受控样例(主人 MicroWIN 一次产一份)。
- **主线 C(改既有 .smart 编辑器)已闭环 + 改地址写回已实测**:
  `lib/smart200-edit.mjs` + `adapters/smart200.js` + `test/smart200-edit.test.mjs`(现 5 例;全套共 168 例全绿)。
  ✅ 符号改写 + 改网络操作数地址均 MicroWIN 实测可打开(edited_M3p5.smart / base_i01_edit.smart)。
  ✅ 批量重映射(remap)已做并测试,**tmpl_vw_edit.smart MicroWIN 实测可打开**(MOV VW100/VW200→VW300/VW400,
  word 盒操作数批量改写,同步主+usage)。
  ✅ 用法/验收见 `docs/mainline-C-demo.md`。
  ⭕ **插入新符号**已解到"填空行+均匀位移+ea07 自修"(符号记录布局见 stage3 §3d/3d2,a1b/a1c/a1d 归档),通用实现留后续。
  ⭕ 待续:符号名变长、改 area 跨区、从零合成(adapters generate)、加元素/加网络位移写回。

## 9. 与 DSH 对话历史无关的部分
迁移只需打包**整个 `plc-gen` 项目文件夹**。把项目文件夹原样拷到新机器任意位置,在该目录跑 `node --test` 自检。
