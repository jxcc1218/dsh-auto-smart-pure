# dsh-auto-smart-pure — 通用 PLC 程序工具链

把自然语言/结构化需求变成 **STEP 7-Micro/WIN SMART** 可导入并渲染成梯形图（LAD）的 `.awl` 程序；配合官方引擎封装可进一步生成 `.smart` 工程。


本项目是独立发布的通用 PLC 程序工具链，提供与具体工艺无关的**通用声明式路线**、核心算法库、规则与知识库，并采用 **通用本体 + 可插拔工艺插件** 结构：内置插件宿主 `plc-gen/processes/registry.mjs` 与契约说明。任何工艺都可以用你自己的 JSON spec、脚本或插件表达，不需要改核心代码；本项目不附带任何具体或示例工艺插件、预置规格或工艺样本生成器。

## 这个项目能做什么

- **声明式生成**：用 JSON 描述触点、线圈、定时器、计数器、比较、算术、子程序与网络，一键输出 `.awl`（GBK/CRLF，中文注释），同时按需输出符号表 `<名称>_符号表.xlsx`、数据块 `.txt`、系统块核对单 `.md` 和 `<名称>_README.md`。README 会写清每个文件定位，并明确 JSON 是生成源、不是 MicroWIN 导入件。
- **`.smart` 生成（必有交付件）**：同一份声明式 spec 可用 `tools/gen-smart.mjs` 直接生成 `.smart`（自动处理 OB1=MAIN、数据块、3 列符号表与 I/O 符号分表，可选 CPU 型号）；底层仍保留 `platform/` 的容器读写/改写能力。
- **STL 反推与按需可视化**：把 `.awl` 语句表解析为 LAD 结构树，用于核对逻辑；**默认交付不含 HTML 梯形图**，只有存在无法生成的程序块且使用者明确选择时，才用 `tools/awl2html.mjs` 渲染单文件 HTML 梯形图作为兜底。
- **符号表与数据块**：声明式符号 JSON → 多列表 `.xlsx`；数据块 JSON → ASCII 文本（GBK/CRLF）。
- **`.smart` 平台能力**：引擎构建/导出封装、SH3 容器只读检查、CPU 型号改写、保持范围读写、I/O 符号表、系统块只读解析等（详见 `plc-gen/platform/` 与边界说明）。
- **规则自检与知识库**：`tools/rulecheck.py` 10 项断言；56 张 S7-200 SMART 官方技能卡；`docs/kb/` 知识库与实测坑记录。
- **完整测试网**：`node --test` 自动发现 223 条测试，覆盖指令表、STL↔LAD、SVG、编码、声明式生成、`.smart` 生成/读写与错误路径。


## 仓库结构

| 路径 | 说明 |
|---|---|
| `plc-gen/` | 主项目：通用本体（`core/`、`lib/`、`platform/`、`tools/`）、样本、测试与项目文档 |
| `plc-gen/processes/` | 可插拔工艺插件层：宿主 `registry.mjs` 与契约说明；安装插件只需复制目录 |
| `S7-200-SMART蒸馏技能/` | 56 张能力卡 / 17 个能力域；`plc-gen/tools/kb-200smart.mjs` 的运行时依赖 |
| `dsh-plc-smart-0.1.1/` | 引擎封装插件：调用本机 STEP 7-Micro/WIN SMART 引擎生成/导出 `.smart`（MIT；生成 `.smart` 的依赖） |
| `文件夹地图.md` | 整个项目的定位与目录规范 |
| `AI使用说明.md` / `使用者思维导图.html` | 给 AI 的完整操作手册 / 给使用者的思维导图 |

## 项目里有什么

```text
dsh-auto-smart-pure/
├── README.md                 本文件
├── 文件夹地图.md              按目录说明每个位置放什么
├── AI使用说明.md              给 AI/自动化代理的完整操作手册（命令、契约、规则、边界）
├── 使用者思维导图.html         给使用者的单文件交互式说明（打开即看）
├── S7-200-SMART蒸馏技能/      56 张能力卡 / 17 个能力域（官方手册摘要，带页锚点）
├── dsh-plc-smart-0.1.1/       `.smart` 官方引擎封装（smart-engine.exe 等）
└── plc-gen/                   核心代码、工具、测试、文档
    ├── processes/             可插拔工艺插件层（宿主与契约；安装你的工艺插件）
    ├── tools/                 命令行入口与维护工具
    ├── lib/ core/ adapters/   中性模型、构造器、指令表、STL↔LAD、SVG、编码、XLSX、平台读写
    ├── examples/              声明式 spec、符号与数据块示例
    ├── test/                  223 条自动化测试
    ├── docs/                  规范、交付定义、文件地图、知识库、路线图
    └── samples/               通用样例与 `.smart` 测试夹具
```


## 快速开始

### 把提示词发给 AI Agent（推荐）

你不需要先手动下载项目：复制下面整段提示词，发给你使用的 AI Agent（DSH、Claude Code、Codex、Cursor 等）。Agent 会先从 GitHub 下载本项目、进入项目根目录，再读文档、检查环境并汇报能力与限制。若当前网络无法让 Agent 下载，可自己先克隆或下载解压，再把提示词一起发给它。

```text
你接手一个 S7-200 SMART PLC 程序生成项目（dsh-auto-smart-pure）。
请按顺序完成接手检查，不要在检查前生成或修改任何文件：

1. 如果你当前还不在项目根目录，请先从 https://github.com/jxcc1218/dsh-auto-smart-pure 下载或克隆项目，进入能看到 README.md 与 plc-gen/ 的项目根目录；如果当前已经是项目根目录，直接继续。下载后不要修改、删除或重命名包内文件。
2. 读根目录 README.md、文件夹地图.md；如果当前不是 DSH 环境，必须显式读 plc-gen/AGENTS.md 全文和 plc-gen/PORTING.md。
3. 读 AI使用说明.md，了解工具、交付合同和限制；命令都在 plc-gen/ 目录执行。
4. 路径一律以当前项目根目录为准，不要使用 AGENTS.md 里原机的 D:\DSH 路径。
5. 检查环境：node --version、python --version（Python 可选但推荐）。进入 plc-gen/ 后运行 node --test，期望 223 条全过；再运行 python tools/rulecheck.py --skip R7，期望 10 项通过。失败就先报告，不要继续。
6. 告诉我：这个包能做什么；哪些能力需要 Windows + STEP 7-Micro/WIN SMART；当前机器是否能生成 .smart。不要声称“已经编译/已上机”，除非真的在 MicroWIN 里验证过。
7. 等我的需求。后续按“确认 I/O 与工艺需求 → 写 spec → 生成 .awl、符号表、数据块、系统块核对单、.smart → 检查 → 交付”的顺序工作。
8. 默认不要生成 HTML 梯形图；只有遇到无法生成的程序块时，先说明原因和影响，再让我在“文本逻辑结构图”和“HTML 梯形图”中二选一。
```

**纯净包使用流程：**

1. **发提示词**：把上面的提示词整段发给 Agent；它自动下载/进入项目根目录并完成接手检查。
2. **说需求**：告诉 Agent 设备动作、I/O 点位、联锁、延时和报警；不清楚的先让它帮你列草案。
3. **确认后生成**：按“确认 I/O 与工艺需求 → 写 spec → 生成 .awl、符号表、数据块、系统块核对单、.smart → 检查 → 交付”推进；产出的 `<名称>_README.md` 会说明每个文件怎么用。
4. **上机验证**：在 MicroWIN 打开 `.smart`（或按交付说明导入 `.awl` 与配套数据块、符号表），编译并逐块看图；系统块与扩展模块按核对单人工设置/添加。
5. **现场验收**：先空载/点动，再自动、带载；安全回路独立，最终以现场为准。
6. **沉淀复用**：把成熟工艺整理成自己的 spec 或插件；插件放进 `plc-gen/processes/` 即安装，删除即卸载。

> 默认不交付 HTML 梯形图；只有遇到无法生成的程序块时，Agent 会先说明原因和影响，再让你在“文本逻辑结构图”和“HTML 梯形图”中二选一。

### 自己手动验证（可选）

环境要求：

- **Node.js ≥ 18**（核心生成器与测试；`dsh-plc-smart` 插件要求 Node `^22.19.0` 或 `≥24`）
- **Python 3**（可选但推荐：知识库校验与铁律自检；读取官方 PDF 时另需 `pypdf`）
- **STEP 7-Micro/WIN SMART**（仅生成 `.smart` 时需要；默认探测 `D:\smart200`，也可用 `PLC_SMART_INSTALL_DIR` 指定）

```bash
cd plc-gen
node --test                            # 自动发现 test/ 与 processes/*/test/（当前 223 条）
python tools/rulecheck.py --skip R7    # 铁律自检（10 项）
python tools/kb.py validate            # 知识库校验（当前 39 概念）

node tools/plc-program.mjs examples/programs/motor_control.json --inspect
node tools/plc-program.mjs examples/programs/pump_rotation.json -o samples/pump_rotation.awl
node tools/gen-smart.mjs examples/programs/pump_rotation.json -o samples/pump_rotation.smart  # spec→.smart



# 可选兜底（默认不交付；仅当存在无法生成的程序块且使用者明确选择时）
# node tools/awl2html.mjs samples/pump_rotation.awl --out samples/pump_rotation.html

# 查看已安装工艺插件（当前未安装，安装后列出）
node processes/registry.mjs

```

> 生成产物请使用项目内相对路径；`samples/` 下以下划线开头的输出默认被 `.gitignore` 忽略，用完可删。


## 工艺插件（可插拔）

- 宿主 `processes/registry.mjs` 启动时扫描 `processes/<目录>/index.mjs` 自动注册；安装=复制插件目录，卸载=删除目录，不改宿主。
- 查看已安装工艺：`node processes/registry.mjs`。
- 接口契约、目录约定与最小代码模板见 `plc-gen/processes/README.md` 与 `plc-gen/docs/arch-process-plugin.md`。
- 本项目不附带任何具体或示例工艺插件；按契约加入你的插件目录即可。


## 技能卡库

`S7-200-SMART蒸馏技能/` 由《S7-200 SMART 系统手册》V2.8 蒸馏而来，涉及硬约束、号段、容量、属性时必须先查：

```bash
cd plc-gen
node tools/kb-200smart.mjs list
node tools/kb-200smart.mjs find 定时器 号段
node tools/kb-200smart.mjs show cards/c024-memory-addressing-pointer-io-plan.md
```

## 引擎插件（生成 `.smart`）

`dsh-plc-smart-0.1.1/` 是 MIT 许可的封装插件，调用**本机已安装**的 STEP 7-Micro/WIN SMART 引擎组件（项目不包含西门子 DLL）。生成 `.smart` 失败不影响 `.awl` + 数据块等交付物。

通用声明式路线可直接用 `node tools/gen-smart.mjs <spec.json> -o out.smart` 生成 `.smart`，无需工艺插件。

## 项目文档

- `plc-gen/AGENTS.md`：项目规则总入口（15 条铁律、固定动作、禁止清单）
- `plc-gen/processes/README.md`：工艺插件契约、安装/移除与已安装查看
- `plc-gen/docs/arch-process-plugin.md`：本体与插件分层架构
- `plc-gen/HANDOFF.md`：续接与任务板
- `plc-gen/PORTING.md`：换机器/换 AI 平台移植说明
- `plc-gen/docs/`：规范、交付定义、知识库、路线图



## 给使用者与给 AI 的文档

- **第一次接触**：打开 `使用者思维导图.html`，按“能做什么 → 怎么用 → 怎么养工艺 → 要盯什么”浏览。
- **动手前**：读 `AI使用说明.md` 的防坑清单与最小上手；所有命令、规格字段、交付物契约、已知边界都在里面。
- **规则与历史**：`plc-gen/AGENTS.md` 为规则总入口；`plc-gen/docs/deliverables-definition.md` 为交付物合同唯一来源；`plc-gen/docs/generation-norms.md` 为规范权威；`plc-gen/docs/kb/` 为实测事实库。

## 重要边界

- `.awl` 必须与数据块一起导入，否则参数初值为 0、程序可能“没反应”。
- “编译通过”不等于“能画成梯形图”；必须在 MicroWIN 逐块翻看。
- 系统块（CPU/固件、扩展模块、保持范围、通信、库存储器）不会随通用 `.smart` 能力自动配置，需按核对单在 MicroWIN 设置；扩展模块手工添加。
- `MBUS_CTRL` / `MBUS_MSG` 是受保护库块，不能凭空生成 `CALL`；在程序中预留地址、建好符号，并在 MicroWIN 中手工插入指令。
- 详细条目见 `AI使用说明.md` 与 `plc-gen/AGENTS.md`、`plc-gen/docs/deliverables-definition.md`。


## 许可与说明

- 自研代码采用根目录的 MIT `LICENSE`。
- `S7-200-SMART蒸馏技能/` 内容由西门子官方手册蒸馏，相关原厂文档与商标权利归原权利人所有。
- 本项目不作为西门子官方产品分发；`.smart` 生成依赖本机合法安装的 STEP 7-Micro/WIN SMART。
