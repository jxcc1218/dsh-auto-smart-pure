# plc-gen 项目资产总览

> 本页回答：本包准备了哪些工具、规范与成果，分别在哪。
> 详细文件说明见 `docs/files-map.md`；规则总入口见 `AGENTS.md`。
> 架构：通用本体（core / lib / platform / tools）+ 可插拔工艺插件（`processes/`，本项目只带宿主与契约）+ 使用者自写声明式 spec / 脚本。

# 一、成果与样本

```text
examples/programs/                        ← 通用声明式示例（main 级）
├── motor_control.json                    电机起停（2 块 6 网）
└── pump_rotation.json                    4 泵轮休 + 故障投切（25 网 + 3 符号表）

samples/                                  ← 通用本体样本（T1.smart、测试夹具 .awl/.smart 等）
```

- 声明式路线的输出路径由命令行 `-o` 指定；不要把产物写回 `samples/` 以外必须保留的目录。
- 工艺规格与专用生成器由使用者按自己的设备编写，放在自己的项目目录中。

# 二、工具链（代码）

```text
tools/                                    ← 通用可执行入口
├── plc-program.mjs                       ★ 通用声明式 spec → .awl + 交付物
├── gen-smart.mjs                         ★ 通用声明式 spec → .smart
├── symbols-xlsx.mjs / data-block.mjs     符号表 xlsx / 数据块 txt
├── awl2html.mjs                          .awl → 单文件 HTML 梯形图（可选兜底；默认不交付）
├── apply-comments.mjs                    注释注入（--rules 指定规则文件）
├── rulecheck.py                          ★ 铁律自检器（10 项）
├── kb.py                                 ★ 知识库操作
├── kb-200smart.mjs                       技能卡库查询
└── stl2lad.mjs / inspect-smart.mjs 等   反推与 .smart 检查/解包/对比/改写

lib/                                      ← 通用库
├── model.js / plc-builder.mjs            中性模型与构造器
├── declarative-program.mjs               声明式 spec → 中性模型（.awl/.smart 共用）
├── stl-dict.mjs / lad2stl.mjs            STL 元数据 / LAD 名称映射
├── instructions.mjs / box-stl.mjs        指令模块表 / 生成侧盒指令发射器
├── stl2lad.mjs / lad-svg.mjs             STL→LAD 反推与 SVG 渲染
├── gbk-encode.mjs                        GB18030 编码
├── xlsx-read.mjs / xlsx-write.mjs        Excel 读写（无依赖）
├── comments.mjs                          注释匹配逻辑（规则文件由 --rules 提供）
├── system-block-checklist.mjs            系统块核对单
└── smart200-*.mjs                        .smart 容器/编辑/操作数

platform/                                 ← 平台适配与 .smart 容器改写
core/                                     ← 工艺无关内核（拆网/审计/STL 对齐）
processes/                                ← 工艺插件层（宿主 registry.mjs、README.md；当前未安装插件）
test/                                     ← 全部测试（node --test 自动发现）
```

# 三、知识资产（文档）

```text
docs/
├── generation-norms.md                   生成规范唯一权威
├── files-map.md / project-assets-map.md  文件地图 / 本资产总览
├── deliverables-definition.md            交付物合同
├── arch-process-plugin.md                 工艺插件架构与契约说明
├── io-addressing-rules.md                硬件地址规则
├── kb/                                   知识库（OKF v0.2；概念数以 AGENTS.md §2 为准）
│   ├── index.md
│   ├── manual/                           官方手册知识
│   └── project/                          通用项目实测知识
├── official/                             官方手册 PDF（不入库）
└── symbols-xlsx-format.md                符号表 xlsx 格式
```

# 四、行为规范

完整条文见 `AGENTS.md` 与 `docs/generation-norms.md`，KB 踩坑见 `docs/kb/project/gotchas.md`。

- 通用本体只保留通用规则；工艺规则、规格参数与专属知识由使用者按自己的设备沉淀，可做成 `processes/` 下的可插拔插件。
- 新知识回写 KB 并同步 skill；提交前跑 `node --test`、`python tools/rulecheck.py --skip R7`、`python tools/kb.py validate`。
- 规格示例看 `examples/`。

# 五、基础设施

```text
.dsh/skills/smart200-plc/SKILL.md   可移植 skill（LAD↔STL 判据与拆网规则）
HANDOFF.md                          会话交接文档
AGENTS.md                           项目规则总入口
README.md                           项目概览
PORTING.md                          换机/换平台移植自检
```
