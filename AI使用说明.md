# AI 使用说明（通用 PLC 程序工具链）

> **读者：AI / 自动化代理。** 本文件覆盖本项目**全部能力**：声明式生成、`.smart` 一键生成、STL↔LAD 与按需 HTML 审图、符号表/数据块/系统块核对单、`.smart` 平台层、可插拔工艺插件、知识库与技能卡、规则自检、测试与扩展方式。
> 本项目不附带任何具体或示例工艺插件、预置工艺规格或工艺样本生成器；具体工艺由使用者用自己的声明式 JSON spec、脚本或自己的插件表达。

---

## 0. 规则与交付合同（单源，先读）

本说明只讲**怎么用**；规则与交付物定义不在本文重复，唯一来源是：

- `AGENTS.md`：15 条铁律、固定动作、禁止清单、可视化兜底（§2h）。
- `docs/deliverables-definition.md`：一套程序的交付物合同（§1、§2.5、§2.6、§3）。

接手先读 `AGENTS.md` §1–§3 与 `docs/deliverables-definition.md` §1–§3。本文中涉及工具用法/能力边界的说明与单源冲突时，以单源与源码/实测为准。
---

## 1. 内容与入口

```text
plc-gen/
├── tools/                 命令行入口 + 维护/研究探针
├── lib/ core/ adapters/   核心库
├── platform/              .smart 容器平台层
├── processes/             可插拔工艺插件层：宿主 registry.mjs 与契约说明（当前未安装插件）
├── examples/              声明式 spec / 符号 / 数据块示例
├── samples/               通用样例与测试夹具
├── test/                  223 条自动化测试（node --test）
├── docs/                  规范、文件地图、知识库、路线图、交接
├── AGENTS.md              规则总入口（15 条铁律）
├── PORTING.md             换机/换平台移植说明
├── .dsh/skills/           可移植的 smart200-plc 技能（LAD↔STL 拆网规则）
└── plugins/               仅 DSH 平台需要的本地插件桥接，其他平台忽略
```

包根同级的 `S7-200-SMART蒸馏技能/` 是 56 张能力卡 / 17 域；`dsh-plc-smart-0.1.1/` 是 `.smart` 官方引擎封装。**以下命令都在 `plc-gen/` 目录执行。**

本项目聚焦通用声明式路线与核心工具，并提供可插拔工艺插件宿主；多回路批量生成、表格驱动与工艺专用交付器等，可由使用者按 §5 复用核心库或写成插件扩展。

---

## 2. 环境与运行前提

| 依赖 | 用途 | 注意 |
|---|---|---|
| Node.js ≥ 18 | 生成、测试、全部 `.mjs` 工具 | 只用内置模块，零 npm 依赖 |
| Python 3 | `tools/kb.py`、`tools/rulecheck.py` | 标准库即可 |
| STEP 7-Micro/WIN SMART | 导入 `.awl` + 数据块、编译、逐块看梯形图 | 人工验收环境 |
| `dsh-plc-smart-0.1.1/smart-engine.exe` | 由官方引擎构建 `.smart`（调用 `platform/smart-engine.mjs`） | 需 Windows；由 `tools/gen-smart.mjs` 调用（见 §7） |
| `S7-200-SMART蒸馏技能/` | `tools/kb-200smart.mjs` 默认卡库 | 可用 `KB200SMART_ROOT` 覆盖位置 |

- 路径不要写死原机 `D:\DSH\...`；用项目内相对路径。
- 本项目没有工作区外的样式/字体/网络依赖：HTML 梯形图是单文件自包含。
- `.smart` 的 ANSI 路径限制真实存在；相关脚本会把临时 ASCII 路径重定向到工作区。

---

## 3. 验证门禁（改任何东西都要跑）

```bash
node --test                          # 自动发现 test/*.test.mjs，当前 223 条，必须全绿
python tools/rulecheck.py --skip R7  # 10 项断言；R7=工作区干净，仅在 Git 仓库内自查用
python tools/kb.py validate          # 当前 39 概念 / 0 问题
```

规则条目、强制钩子与判据边界以 `AGENTS.md` §2b 为唯一来源；本说明不重复列举。**改判据先造反例**：只验证成功路径等于没验证。
---

## 4. 路线 A（主路线）：声明式 spec → `.awl` + 配套交付物

### 4.1 命令与产物

```bash
node tools/plc-program.mjs <spec.json> --inspect           # 只打印 .awl 文本，不写文件
node tools/plc-program.mjs <spec.json> -o out.awl          # 落盘 .awl
node tools/plc-program.mjs examples/programs/motor_control.json --inspect
node tools/plc-program.mjs examples/programs/pump_rotation.json -o samples/pump_rotation.awl
```

`plc-program.mjs` 由 `spec.json` 驱动，经 `PlcProgram` 中性模型由 `adapters/smart200-awl.mjs` 输出 GBK/CRLF `.awl`。按 spec 是否存在对应字段附带：

| spec 字段 | 产物 | 说明 |
|---|---|---|
| `blocks` | `<out>.awl` | 必填核心；OB/SBR 网络 + rungs |
| `symbols` | `<base>_符号表.xlsx` | 多表符号表（符号名/地址/注释列；文件名明示“符号表”，Excel 剪贴板可直接粘贴进 MicroWIN 符号表） |
| `dataBlock` | 与 `.awl` 同名的 `.txt` | 数据块 ASCII 文本（GBK/CRLF），在 MicroWIN 用“文件导入 DB”；字段/文件存在才生成 |
| `systemBlock` | 与 `.awl` 同名的 `_system_block.md` | 系统块核对单（参考性，人工在 MicroWIN GUI 填写） |
| `title`/`description` | `_README.md` | 项目 README/文件定位/导入方式/使用步骤（存在时生成，并明确 JSON 是生成源、非 MicroWIN 导入件） |

> 说明：`<base>.json` 是声明式生成源，**不是 MicroWIN 导入件**；README 与使用步骤都按这一区分来写。`_README.md` 会列出实际交付件，并在数据块/系统块核对单未生成时给理由。

### 4.2 spec 结构（完整字段）

```jsonc
{
  "title": "工程名",
  "description": "说明",
  "blocks": [
    {
      "type": "OB | SBR",
      "name": "主程序 | 子程序名",
      "number": "1 | 0",
      "networks": [
        {
          "comment": "网络注释（中文可用，进 .awl 注释）",
          "rungs": [ /* 见下表，一条网按顺序给出 */ ]
        }
      ]
    }
  ],
  "symbols": { "title": "符号表标题", "tables": [ { "name": "表名", "rows": [["符号名","地址","注释"]] } ] },
  "dataBlock": { /* 见 examples/programs/data_block_test.json 与 tools/data-block.mjs 头注释 */ },
  "systemBlock": { /* 见 docs/deliverables-definition.md，输出核对单 */ }
}
```

### 4.3 rung（指令/元件）kind 全表

| kind | 含义 | 字段 |
|---|---|---|
| `contact` | 常开触点 `LD` | `addr`（如 `I0.0`） |
| `nc` | 常闭触点 `LDN`/`AN` | `addr` |
| `coil` | 输出线圈 `=` | `addr` |
| `set` / `reset` | 置位 `S` / 复位 `R`（独立网或主线链末） | `addr`, `n`（位宽，默认 1） |
| `and` / `or` | 串联 `A` / 并联 `O` | `addr` |
| `rise` / `fall` | 上升沿 `EU` / 下降沿 `ED` | 无（作用于当前能流） |
| `alwaysOn` / `firstScan` | `SM0.0` 常 ON / `SM0.1` 首扫 | 无 |
| `box` | 盒指令（定时/计数/传送/算术/比较等） | `mnemonic`, `operands`（数组；立即数可给数字/字符串/点对象） |
| `insn` | 原始 STL 指令（高级/逃生口） | `mnemonic`, `operands` |

`operands` 里的点可写成对象（`{kind:'point', point:{area:'m',offset:0,bit:0,type:'bool'}}`）或普通地址字符串；具体按示例与 `lib/plc-builder.mjs`/`lib/instructions.mjs` 的引脚表。

> ⚠ **同一 rung 内 `contact` / `alwaysOn` / `firstScan` 只能放首位**：第二个 `contact` 会被编成一条新的 `LD` 链，静默切断前级串联逻辑。生成器现在会直接报错并指出“块/网络/rung 序号”。后续串联必须用 `and`，并联必须用 `or`；`nc` 可放首位或作后续串联常闭。

### 4.4 LAD 渲染黄金法则（必须遵守，否则 MicroWIN 画不出）

- **盒指令放主线链**：`contact → box → and → 动作`（触点驱动盒，盒输出用 `A` 串联再接动作）。
- **置位/复位尽量拆独立网络**；不要在一条链里背靠背多个 `S`/`R` 加其它 `LD`。
- **少用 `LPS/LRD/LPP`**：只在确实要画多输出并联支路时用，且必须成对。
- 每网并行支路 ≤16，每网行预算 ≤32（超限由 `core/branch.mjs`/`splitForRows` 或 `--lad-max-rows` 类自检处理；声明式路径若产出超限，先拆网或简化）。
- 不等长/不对称逻辑必须测：等长小样例能过不代表复杂样例能过（G12：曾产出非法 `I0.8`）。
- 线圈重复与地址合法性：声明式路线不自动审计，落盘前用 `core/audit.mjs` 在自写脚本里检查，或在 MicroWIN 编译/逐块看时核对。

### 4.5 交付物合同与验收

交付物清单、`.smart` 构成、按需件、可视化兜底与验收顺序以 `docs/deliverables-definition.md`（§1、§2.5、§2.6、§3）为唯一来源。改完地址/块后按 §3 跑测试与规则自检。

### 4.6 生成后、交付前检查（必须逐项做）

1. **先看生成的 `.awl`/STL**：每网是否只有一条有效主干；串联应为 `A`，并联应为 `O`/`OLD`，盒指令应在主链。不要只看“生成成功”。
2. **模拟必须针对生成结果**：不要在临时脚本里另写一套逻辑来“验证”；按生成网络逐条实现状态更新，别把模拟器自己的笔误当程序错误。
3. **定时器时基先查技能卡**：时基由编号决定（如 `T37` 为 100 ms，`PT=20` 即 2 秒），不要把 PT 当毫秒直接写。
4. **`.smart` 必查**：生成后跑 `dsh-plc-smart-0.1.1/lib/smartcheck.py info <file>` 与 `check <file>`；报错/未生成时按 §7、§9 处理。
5. **如实汇报边界**：未在 MicroWIN 实际导入编译时，只能写“生成/静态/模拟验证通过，未上机编译”，不得写成“已编译验证”。
---

## 5. 扩展自己的工艺（声明式、脚本或可插拔插件）

工艺扩展有两条路：轻量需求直接写 spec；需要可安装/卸载、可带独立测试和文档的工艺包时做成插件。两种方式都可复用核心库，**不要把工艺常量塞进 `lib/` 核心**。

### 5.1 直接写 spec 或脚本

1. **单项目小规模**：直接写 `spec.json`（§4.2）→ `plc-program.mjs`。把项目 spec/输出放你自己的目录；要复用就做成脚本。
2. **多回路/批量/表格驱动**：在自己的工程里写生成脚本，导入本项目 `lib/plc-builder.mjs`、`core/branch.mjs`（拆网/行预算）、`core/audit.mjs`（审计）、`adapters/smart200-awl.mjs`（输出），自己实现规格表 → 网络/地址规划。
3. **地址规划必须自证**：你自写的规划器要内置越界/号段/跨族重叠审计，配套越界拒绝测试（参考 R2 的要求）；不得在生成器里各拼一套 `byte.bit`。
4. **配规则与样本**：项目内保留规格源（唯一规模参数处）、IO/符号/数据块来源、测试样本与人工验收记录；工艺知识写入你自己的 `docs/`，不要覆盖核心 KB。
5. **必须进测试**：不等长回路、边界规模、越界拒绝、重复线圈、行预算/支路数都要覆盖。

### 5.2 可插拔工艺插件（`processes/`）

宿主 `processes/registry.mjs` 启动时扫描 `processes/<目录>/index.mjs` 自动注册，**安装=复制插件目录，卸载=删除目录**，不改宿主、不改引擎。宿主说明与最小代码模板见 `processes/README.md`，分层与契约见 `docs/arch-process-plugin.md`。

1. **先看契约**：`index.mjs` 至少导出 `meta`（唯一 `id`、`blocks[]`）、`listBlocks()`、`generateBlock(plan, blockId, opts)`；块生成返回 S7-200 SMART STL 行数组。`processes/README.md` 有可直接照抄的最小形态。
2. **看已安装插件**：在 `plc-gen/` 下执行 `node processes/registry.mjs`；未安装时输出 `[]`，不会报错。
3. **插件目录建议**：`processes/<工艺>/index.mjs`（入口），其余 `blocks/`、`lib/`、`tools/`、`docs/`、`samples/`、`test/` 自行组织；插件可 `import` 本体的 `core/`、`lib/`、`platform/`、`tools/`，本体不反向依赖插件。
4. **测试与自检**：插件测试放在 `processes/<工艺>/test/`，`node --test` 自动发现并在独立进程运行；改代码后仍跑全量 `node --test`、`python tools/rulecheck.py --skip R7`、`python tools/kb.py validate`。
5. **只在需要时做插件**：单项目小需求优先 §4 的声明式 spec；插件适合需要反复复用、可分享或可卸载的工艺能力。本项目不附带具体或示例插件，按契约自行编写即可。

---

## 6. 全量能力清单（工具、库、平台）

### 6.1 命令行工具（`plc-gen/tools/`）

**主线路**

| 工具 | 用途 | 关键用法 |
|---|---|---|
| `plc-program.mjs` | 声明式 spec → `.awl` + 按需配套交付物 | `<spec.json> [-o out.awl] [--inspect]` |
| `gen-smart.mjs` | 声明式 spec → `.smart`（自动 OB1=MAIN、数据块、符号表、I/O 分表） | `<spec.json> [-o out.smart] [--prepare-only] [--cpu] [--no-io-symbol-table]` |
| `awl2html.mjs` | `.awl` → 单文件 HTML 梯形图（**可选兜底：仅存在无法生成的程序块且使用者明确选择时使用**；不是默认交付物） | `<file.awl> [--out x.html]` |
| `symbols-xlsx.mjs` | 独立符号 JSON → 多表 `.xlsx` | `<symbols.json> [-o out.xlsx] [--inspect]` |
| `data-block.mjs` | 数据块 JSON → ASCII 文本（GBK/CRLF） | `<db.json> [-o out.txt] [--inspect]` |
| `../processes/registry.mjs`（插件宿主） | 列出已安装工艺插件；启动时自动扫描 `processes/*/index.mjs` | `node processes/registry.mjs` |
| `apply-comments.mjs` | 按规则 JSON 注入 POU/网络注释 | `<in.awl> --rules <规则.json> [-o out.awl] [--inspect] [--replace]`；**规则文件由调用方显式提供 `--rules`**（不传时默认路径 `lib/comments-rules.json` 不存在会报错退出）<!-- rulecheck:allow R9 说明默认规则文件不存在 --> |
| `sysblock.mjs` | `.smart` 系统块只读字段查看/核对/按需改写 | `show <in.smart>` / `check <in.smart>` / `set <in.smart> --out <out.smart> [--retentive "VB0–VB4561"] [--retentive-slot N] [--retentive-offset N] [--cpu SR60]` |
| `inspect-smart.mjs` | 打印 `.smart` 容器头信息 + 解包 + 可读摘要 | `<file.smart>` |
| `unpack-smart.mjs` | 解包 `.smart` 到目录 | `<file.smart> [--out <dir>]` |
| `diff-smart.mjs` | 对比两个 `.smart` 解包流/字节差异 | `<A.smart> <B.smart> [--align] [--ctx N]` |
| `edit-smart.mjs` | 基于已验证写回规则改写 `.smart` 网络/符号记录 | `<src.smart> --list-net` / `--list-sym`；编辑说明见脚本头（配合 `edit.json`） |
| `net-operands.mjs` | 列出 `.inflated` 某区间的网络操作数 | `<file.inflated> <regionStart> <regionEnd>` |
| `kb-200smart.mjs` | 56 张技能卡查询 | `list` / `find <词>` / `show <卡路径>` / `probe` |
| `kb.py` | 项目知识库：查找/校验/记日志 | `python tools/kb.py validate`；`find <词>`；`show/toc/page/sec/log` |
| `rulecheck.py` | 10 项铁律自检 | `[--list] [--only R5] [--skip R7]` |

**维护/研究/非主路径工具**（明确不作为必需生成路径）：

- `.smart` 只读/逆向探针：`diff2.mjs`、`network-delta.mjs`、`net-pair.mjs`、`shift-diff.mjs`、`find-bitchange.mjs`、`struct-net.mjs`、`ea07-map.mjs`、`operand-block.mjs`、`operands.mjs`、`rows.mjs`、`series-parallel-diff.mjs`、`imm-decode.mjs`、`imm-verify.mjs`、`movw-analyze.mjs`、`probe-tags.mjs`、`extra-region.mjs`、`dump-region.mjs`、`find-typebytes.mjs`、`checksum-corpus.mjs`、`align-after.mjs`、`make-edit-sample.mjs`、`write-demo.mjs`；归档在 `tools/_archive/`。
- 生成/维护辅助：`db-read.mjs`、`gen-roadmap-png.py`、`gen-roadmap-xlsx.py`、`kb_gen_instr.py`、`_note.py`、`read-chm.mjs`（依赖 MicroWIN 帮助解压目录，若不存在则不可用）。
- `plc-gen/` 根目录的 `_*.mjs` 是历史草稿/探针，**不要当 API 使用**。

### 6.2 核心库（`lib/`、`core/`、`adapters/`）

| 文件 | 作用 |
|---|---|
| `lib/model.js` | `PlcProgram` 中性模型 + 地址解析 `parseAddr` |
| `lib/plc-builder.mjs` | 声明式构造器：`contact/contactNC/coil/setBit/resetBit/box/and/or/rise/fall/net/ob/sbr/build/...` |
| `lib/declarative-program.mjs` | 声明式 spec → `PlcProgram` 共享构建（`plc-program` 与 `gen-smart` 复用） |
| `lib/instructions.mjs` | **指令元数据单一真相源**：LAD 名/STL 名/引脚/算术/定时器/计数器/库块；派生 `STL_TO_LAD`/`ARITH_FROM_STL`/`LAD2STL`/`LIBRARY_BLOCKS`/`pinsOfMnemonic`/`callPinNames`/`timerMs`/`boxOf` |
| `lib/stl-dict.mjs` | STL 助记符字典（含比较触点）；`stlEntry`、`isMultiArity` |
| `lib/box-stl.mjs` | 生成侧盒指令发射 `boxStl`/`boxOf`（盒描述→对齐 STL） |
| `lib/lad2stl.mjs` | LAD 名→STL 兼容入口（主表并入 `instructions.mjs`） |
| `lib/stl2lad.mjs` | `.awl` STL → LAD 结构树（共享 EN 并联、AENO 串联、EN 缓存位等） |
| `lib/lad-svg.mjs` | LAD 结构树 → SVG（按网络渲染母线/引脚/连线） |
| `lib/gbk-encode.mjs` + `lib/data/gbk_table.txt` | 纯 Node GB18030/GBK 编码/解码 |
| `lib/xlsx-write.mjs` / `lib/xlsx-read.mjs` | 零依赖 Excel 写/读（ZIP/XML） |
| `lib/symbols-xlsx.mjs` | 单 sheet 多表符号表布局 |
| `lib/system-block-checklist.mjs` | `spec.systemBlock` → 人读 `.md` 核对单 |
| `lib/comments.mjs` | 注释注入引擎；`loadRules(path)` 按路径加载并缓存，文件不存在抛出明确错误，`applyComments(..., {replacePou, rulesPath})` |
| `lib/data-block.mjs` | 数据块 JSON → 文本 |
| `lib/parse-smart-symbols.mjs`、`lib/smart-read.mjs` | `.smart` 符号/文本读取辅助 |
| `lib/smart200-*.mjs` | `.smart` 二进制读写的底层辅助（改动必须配测试，见 R8） |
| `core/stl.mjs` | 通用 STL 行模型/发射辅助 |
| `core/branch.mjs` | 分支拆网、行预算（`splitForRows` 等） |
| `core/audit.mjs` | 审计：`auditOperandRange()`（越界/号段）、`auditDoubleCoils()`（重复线圈/混写）、`auditRowLimits()`、`LAD_AUDIT_WHITELIST`（未经明示不许扩大） |
| `adapters/smart200-awl.mjs` | `PlcProgram` → `.awl` 文本（GBK/CRLF） |

### 6.3 平台层（`.smart` 容器）

| 文件/模块 | 作用 | 状态/注意 |
|---|---|---|
| `platform/smart-engine.mjs` | 定位 `smart-engine.exe`/MicroWIN；`buildSmart`/`exportSmart`（重定向 TMP/TEMP 到工作区） | 构建/导出主通道；由 `tools/gen-smart.mjs` 调用（见 §7） |
| `platform/smartcheck.mjs` + `dsh-plc-smart-0.1.1/lib/smartcheck.py` | SH3 容器只读解析/结构核对 | 只读；`PRJ_Open` 在 SH3 会挂起，不能靠引擎 export 核对 SH3 产物 |
| `platform/smart-cpu-patch.mjs` | 容器 CPU 字符串改写 | 新名长度必须等于原名（ST40/SR60 都 8 字节），不相等拒绝 |
| `platform/smart-retentive.mjs` | 保持范围读写（6 槽） | 只读/按需写；不改 spec 默认 |
| `platform/smart-io-symbol-table.mjs` | 建 I/O 符号表，把 I/Q 行从系统符号表移出，改写行尾 22→32B | 关键：路径必须纯 ASCII；失败会回退旧行为 |
| `platform/device-caps.mjs` | 查询设备能力（V 区上限等） | 拿不到时用内置基线常量（V 上限 6143 等） |
| `platform/smart-sysblock.mjs` | 系统块只读 `describeSystemBlock`/`locateSystemBlock`（含整块移植代码，但移植路径已禁用） | **整块移植 2026-12-08 上机判失败：MicroWIN 打开无响应；默认与显式都不要再做整块移植** |
| `platform/smart-modules-v01.mjs`、`smart-modules*.mjs` | 扩展模块自动写入研究 | **2026-12-07 真机判失败；默认不触发；勿用** |
| `platform/smart-comm-startup.mjs` | 通信/启动配置研究 | 背景；交付以系统块核对单手工配置为准 |
| `platform/donor-vb-modules.smart` 等 | 平台测试夹具 | 测试用 |

### 6.4 支持的指令族（生成与 STL↔LAD 覆盖范围）

位逻辑（`LD/LDN/A/AN/O/ON/ALD/OLD/LPS/LRD/LPP/EU/ED/S/R`）、定时器（`TON/TOF/TONR`）、计数器（`CTU/CTD/CTUD`）、传送（`MOVB/MOVW/MOVDW/MOVR`）、块传送/填充（`BMB/BMW/BMD/FILL`）、整数/双整数/实数算术（`+/-/*//` 与 `I/DI/R`）、转换（`BTI/ITB/ITD/DTI/DTR/ROUND/TRUNC/SEG`）、BCD（`BCDI/IBCD`）、表（`ATT/FIFO/LIFO`）、时钟（`TODR/TODW`）、移位/循环（`SLB/SRB/SLW/SRW/SLD/SRD/RLB/RRB/RLW/RRW/RLD/RRD`）、增/减（`INCB…DECD`）、字逻辑（`ANDB/ORB/XORB/ANDW/ORW/XORW/ANDD/ORD/XORD`）、取反（`INVB/INVW/INVD`）、`CALL`、`END`、比较触点（`LDW>=` 等，见 `stl-dict.mjs`）。

**未在表里的指令不要假设可用**；首次使用必须查技能卡库/官方资料，补 `lib/instructions.mjs` 元数据与测试。

---

## 7. 生成与处理 `.smart`：可用能力与硬边界

**`.smart` 必有件**：其必含内容、交付清单与验收口径以 `docs/deliverables-definition.md` §1、§2.6、§3 为唯一来源，本说明不重复；生成失败时必须报告错误并视为交付未完成。系统块自动边界见本节末尾。

**一键生成**：`node tools/gen-smart.mjs <spec.json> -o out.smart`。它复用与 `plc-program.mjs` 相同的声明式 spec，自动完成：

1. 用 `lib/declarative-program.mjs` 构建程序，经 `adapters/smart200-awl.mjs` 渲染；
2. 把 OB1 头归一为 `ORGANIZATION_BLOCK MAIN:OB1`（引擎只认这个名字；其它名字会丢弃整个程序）；
3. 按 spec 拼入可选 `dataBlock` 与 3 列符号表；I/Q 符号默认走「I/O 符号」表（`platform/smart-io-symbol-table.mjs`），失败则回退到系统符号表并告警；
4. 调 `platform/smart-engine.mjs` 的 `buildSmart`；`errorCount > 0` 拒绝写出；默认 CPU 取 `spec.hardware.cpu.model`，可用 `--cpu` 覆盖；
5. 可选 `--prepare-only --awl-out <file>` 只导出引擎输入；`--no-io-symbol-table` 跳过 I/Q 分表；`--exe`/`--install-dir`/`--work-dir` 覆盖引擎与临时目录。

引擎临时目录默认位于 `plc-gen/samples/_smartbuild-*`（受限环境对系统 Temp 写入会被拒，实测 rc=9）。生成的 `.smart` 用 `smartcheck.py info/check` 复核（SH3 结构级必要条件）；要确认能打开/渲染仍需在 MicroWIN 上机查看。

**已知硬边界（必须如实告诉使用者）**

- 自动构建只带**程序/LAD、数据块、符号表**；**系统块（CPU 固件、扩展模块、保持范围、通信口、库存储器起始地址）不会自动配好**，按 `_system_block.md` 在 MicroWIN 设置；扩展模块必须按核对单顺序手工加。
- **符号表每行必须 3 列**；FIFO 两端控制字（EC=基址+2、弹出字=基址−2）不能命名；超过模板 V 上限（基线 6143）的符号不进 `.smart`（xlsx 仍可全量）。
- **`MBUS_CTRL`/`MBUS_MSG` 不能自动带入**，需在 MicroWIN 手工插入；同一时刻只能一条 `MBUS_MSG` 激活，请求须轮流发，`First` 必须受上升沿控制。
- 系统块整块移植/自动装模块已在真机判失败：**不要使用** `--sysblock`/`--modules` 类能力（本项目 CLI 也未提供）；`sysblock.mjs set` 可改保持范围/CPU，但除非使用者明确要求并确认，否则不要动系统块。
- `smart-engine.exe` 缺失时：先交付 `.awl` + 数据块 + 符号表，人工在 MicroWIN 导入。
- CPU 改写等底层改写前先备份原文件；改后用 `sysblock.mjs check` 或 `inspect-smart.mjs` 复核。

---

## 8. 知识库与技能卡

```bash
node tools/kb-200smart.mjs list                      # 17 个能力域
node tools/kb-200smart.mjs find 定时器 号段           # 检索卡片
node tools/kb-200smart.mjs show cards/c024-memory-addressing-pointer-io-plan.md
python tools/kb.py validate                          # 39 概念 / 0 问题
python tools/kb.py find <词>                         # 项目 KB 检索
python tools/kb.py log <概念id> "说明"               # 记日志（改 KB 后必须）
```

- 技能卡库（56 卡 / 17 域，带 PDF 页锚点）：涉硬约束/号段/容量/属性/对齐**必须先查**；位置 `../S7-200-SMART蒸馏技能/`，`KB200SMART_ROOT` 可覆盖。
- 项目 KB（39 概念）：`docs/kb/index.md` 为目录；`docs/kb/project/gotchas.md`（G1–G70）为踩坑权威；`docs/kb/project/microWin-verified.md` 为实测事实；`docs/kb/project/` 下其他概念文件由 `tools/kb.py validate` 双向校验。
- 改 KB concept 后要 `kb.py log` 并在 `docs/kb/project/log.md` 留痕；改新增概念要同时改 index 与 run 校验。
- 工艺专属知识不进本项目 KB；请放在你自己的工程 `docs/`。

---

## 9. 故障排查（按顺序查）

| 现象 | 先查什么 | 处理 |
|---|---|---|
| 程序导入后“没反应” | 数据块是否一起导入；V 区参数/定时器预设是否为 0；沿/自锁条件 | 补导数据块/核对初值（G15），再看逻辑 |
| MicroWIN 报“无效程序段” | 每网并行支路数与 LAD 行预算；单支网是否误用 `LPS`；盒指令是否在主线链；置位/复位是否堆在一网 | 拆网/压行预算/去掉多余 LPS；逐块重新导入验收 |
| 编译错误 37（存储器寻址范围无效） | 位号 >7；I/Q/M/S >31 字节；T/C 越界；TON/TOF 落入 T64–T100；AIW/AQW 奇数起始字节；V 区超过 6143 上限 | 用 `core/audit.mjs` 检查并按技能卡修正 |
| 生成的 `.awl` 打开乱码/中文注释损坏 | 文件是否被按 UTF-8 保存/改写；是否用 PowerShell 批量改过 | 用 `.awl` 原编码 GBK/CRLF 重新生成/保存；不要手工转码 |
| 符号表在 MicroWIN 粘不进去/列错位 | `.xlsx` 表结构；每行 3 列规则（若用于 `.smart` 文本） | 用 `symbols-xlsx.mjs` 重新生成；`SYMBOL_TABLE` 行必须 3 列 |
| `.smart` 打不开/导出 0 字节 | 系统块是否被改/移植；符号是否 4 列；FIFO 控制字是否命名；是否 SH3 用 `PRJ_Open` | 回归默认系统块；检查符号；SH3 用 `smartcheck` |
| `apply-comments` 报“规则文件不存在” | 是否传 `--rules <规则.json>` | 本项目无默认规则，显式提供规则文件 |
| KB 校验失败/rulecheck R4 | AGENTS 测试数/概念数、KB index 双向一致、frontmatter、log.md | 按报错补齐；改 assert 前先造反例 |
| 路径问题 | 是否写死 `D:\DSH\...` 或中文/空格路径；`.smart` 引擎 ANSI 限制 | 用相对路径/ASCII 临时路径；见 `PORTING.md` |
| `.smart` 生成报 `EPERM`/`EACCES` | 引擎所在目录是否被当前环境拒绝执行 | 按日志提示，改用可执行副本并指定可写目录：`--exe <smart-engine.exe> --work-dir <可写目录>` 重试；仍失败则先交付 `.awl` + 数据块并如实说明 `.smart` 未完成 |
| 生成时报“第二个加载型元件/LD 链” | rung 内是否多写了 `contact`/`alwaysOn`/`firstScan` | 按报错定位；串联改 `and`、并联改 `or`；`alwaysOn`/`firstScan` 只能作首条 |

---

## 10. 扩展与维护指南

### 10.1 新增声明式能力/指令

1. 元数据进 `lib/instructions.mjs`（单一真相源）与 `lib/stl-dict.mjs`（若需 STL 解析/反向）；盒发射看 `lib/box-stl.mjs`。
2. 构造器/生成侧在 `lib/plc-builder.mjs` 与 `tools/plc-program.mjs` 接入；不要绕开模型手拼文本。
3. STL→LAD 识别在 `lib/stl2lad.mjs`，渲染在 `lib/lad-svg.mjs`；补对应测试（`test/stl2lad.test.mjs`/`instructions.test.mjs` 等）。
4. 首次出现的指令族必须查官方手册/技能卡并写测试；实数/库块等易错点按 `AGENTS.md` §3 的相关条目与技能卡。

### 10.2 改 `.smart` 二进制改写代码时

`platform/smart-*.mjs` 或 `lib/smart200-*.mjs` 改动必须同时新增/修改 `test/` 下的测试（R8 强制）；偏移错了不会抛异常，只有测试能拦。改后优先用 `smartcheck.py`/`sysblock.mjs check` 复核，并备份样本。

### 10.3 新增/修改注释规则

`lib/comments.mjs` 只负责引擎，规则 JSON 由调用方给；`tools/apply-comments.mjs` 用 `--rules` 传入；建议规则随你的工艺项目存放，不要假设包内有 `lib/comments-rules.json`。<!-- rulecheck:allow R9 说明默认规则文件不存在 -->

### 10.4 新增 spec 字段或配套产物

遵守交付物合同（§4.5）：新产物要有明确文件名/编码/用途与验证测试；不破坏已有 `.awl` 输出（小规模/已有 spec 逐字节回归）；更新 `docs/deliverables-definition.md` 与测试。

### 10.5 测试与规则

- 全套 `node --test` 自动发现 `test/*.test.mjs` 与 `processes/*/test/*.test.mjs`；当前 223 条，加测试后更新 `AGENTS.md` §2 数字（R4 会核）。
- 规则自检 `rulecheck.py` 在本项目 10 项（R2 无规划器则跳过并 ✓）；判据边界见 `AGENTS.md` §2b，改判据先造反例验失败路径。
- 新知识先落 `docs/kb/project/gotchas.md` 等 KB 概念并 `kb.py log`，再同步本文件/技能（如有）。

---

## 11. 最小上手（5 分钟）

```bash
cd <包>/plc-gen
node --test                                  # 先确认 223 条全绿
node processes/registry.mjs                  # 查看已安装工艺插件（未安装时输出 []）
node tools/plc-program.mjs examples/programs/motor_control.json --inspect
node tools/plc-program.mjs examples/programs/pump_rotation.json -o samples/pump_rotation.awl
# 可选兜底（默认不交付；仅当存在无法生成的程序块且使用者明确选择时）
# node tools/awl2html.mjs samples/pump_rotation.awl --out samples/pump_rotation.html
```

1. 看 `examples/programs/README.md` 的 spec 结构与 rung 表；默认不需要 HTML 审图，若遇到无法生成的程序块，再按 `AGENTS.md` §2h 与 `docs/deliverables-definition.md` §2.5 让使用者选择文本逻辑结构图或 HTML 梯形图。
2. 复制 `examples/programs/motor_control.json` 改地址/网络成你的需求，先 `--inspect` 看 `.awl`（确认每网只有一条主干、串联用 `A`、并联用 `O`），再落盘。
3. 把 `.awl` 和同名 `_db.txt`（若生成）导入 MicroWIN → 编译 → 逐块看 LAD；`_符号表.xlsx` 按需粘贴。
4. 有参数/保持范围/扩展模块等系统块需求，按 `_system_block.md` 人工设置；完整交付还必须有 `.smart`：运行 `node tools/gen-smart.mjs <spec.json> -o out.smart`，边界见 §7。

---

## 12. 权威指针与可移植性

| 要什么 | 去哪 |
|---|---|
| 规则总入口 | `AGENTS.md`（15 条铁律、固定动作、禁止清单） |
| 生成规范权威 | `docs/generation-norms.md` |
| 交付物定义 | `docs/deliverables-definition.md` |
| 文件与资产全景 | 包根 `文件夹地图.md`、`docs/files-map.md`、`docs/project-assets-map.md` |
| 踩坑与规则全文 | `docs/kb/project/gotchas.md`、`docs/kb/index.md` |
| MicroWIN 实测事实 | `docs/kb/project/microWin-verified.md` |
| STL↔LAD 判据/拆网规则 | `.dsh/skills/smart200-plc/SKILL.md`（尤其 §6.1）；非 DSH 平台直接读该原文 |
| 生成路线/分级 | `docs/roadmap.md` |
| 换机/换平台 | `PORTING.md`；本项目不写入本机专用路径（原机 `D:\DSH\...` 一律理解为本项目所在目录） |
| 工艺插件宿主/契约 | `processes/README.md`、`processes/registry.mjs`；架构见 `docs/arch-process-plugin.md` |
| 历史交接 | `HANDOFF.md`、`docs/交接-STL反推与HTML梯形图-2026-12-16.md`（可能提及已不随包提供的工艺样例，以本文件与 README 为准） |
| DSH 平台插件 | `plugins/plcg1.host.mjs` + `docs/dsh-plugin-packaging.md`；仅 DSH 平台需要，其他平台忽略 |

**一句话**：用声明式 spec 在 MicroWIN 里产出可导入、可逐块验收的梯形图；地址/线圈/行预算/编码与系统块边界按 `AGENTS.md` 与 `docs/deliverables-definition.md` 自查；工艺扩展可以用你写的 spec 与脚本，也可以按 `processes/README.md` 做成可插拔工艺插件。
