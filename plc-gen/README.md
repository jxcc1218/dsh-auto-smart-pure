# plc-gen — 通用 PLC 程序生成工具链

> 本项目提供通用声明式程序生成、STL↔LAD（含按需 HTML 兜底）、符号表/数据块/系统块核对单与 `.smart` 容器平台能力，并内置**可插拔工艺插件宿主**（`processes/`）；不附带具体工艺实现、预置规格或工艺样本生成器。


## 文档从哪读起
- **★ 换机器/换 AI 平台(非 DSH)接手 → 先读 `PORTING.md`**
- **★ 项目规则总入口(必须读)**: `AGENTS.md`（15 条铁律 + 禁止清单 + 固定动作）
- **交付物合同（唯一来源）**: `docs/deliverables-definition.md`
- **生成规范唯一权威**: `docs/generation-norms.md`
- **功能→文件索引**: `docs/files-map.md`；**工具/规范/成果全景**: `docs/project-assets-map.md`
- **续接与历史**: `HANDOFF.md`；`docs/roadmap.md` 分级/进度/阻塞


- **插件接口与架构**: `processes/README.md`、`docs/arch-process-plugin.md`

## 主路线
```text
自然语言需求 → 声明式 spec(JSON) → PlcProgram 中性模型 → 生成 .awl(GBK/CRLF/中文)
                                         ├─ spec.symbols     → <名称>_符号表.xlsx
                                         ├─ spec.dataBlock   → 同名 _db.txt
                                         ├─ spec.systemBlock → 同名 _system_block.md
                                         ├─ <名称>_README.md（文件清单、.smart 与 JSON 生成源定位）
                                         └─ tools/gen-smart.mjs → .smart（必有交付件）
```
使用者在 MicroWIN 导入 `.awl` 与数据块 → 编译 → 逐块查看梯形图；`.smart` 用 `tools/gen-smart.mjs` 生成（边界见 `AGENTS.md` §2f/§2g 与 `docs/deliverables-definition.md`）。

## 通用本体 + 可插拔工艺插件
- **通用本体**:`core/`、`lib/`、`platform/`、`tools/` 提供声明式程序生成、STL↔LAD、`.smart` 容器与各类通用工具。

- **可插拔工艺插件**: 宿主 `processes/registry.mjs` 启动时自动发现 `processes/<插件>/index.mjs`；安装=复制插件目录，卸载=删除目录；`node processes/registry.mjs` 查看已安装插件。契约、目录约定与最小代码模板见 `processes/README.md` 与 `docs/arch-process-plugin.md`；本项目不附带具体或示例工艺插件。
- **通用边界**：不附带具体工艺实现、预置规格或工艺样本生成器；工艺扩展由使用者用自己的声明式 spec、脚本或插件表达，可复用核心库，但不要把工艺常量塞进 `lib/` 核心。


## 核心能力（均带测试）
- **.awl 生成**: `tools/plc-program.mjs`(spec→.awl,可 `--inspect`)；`adapters/smart200-awl.mjs`
- **.smart 生成**: `tools/gen-smart.mjs`(spec→`.smart`，自动处理 OB1=MAIN、数据块、符号表/I/O 分表与可选 CPU 型号；依赖本机 `smart-engine.exe` 与 MicroWIN)
- **LAD↔STL 映射**: `lib/stl2lad.mjs` + `lib/lad-svg.mjs` + `tools/awl2html.mjs`（HTML 仅按需兜底，默认不交付）
- **中文编码**: `lib/gbk-encode.mjs`(纯 Node 查表 GBK,零依赖)
- **符号表 xlsx / 数据块 / 系统块核对单**: `tools/symbols-xlsx.mjs`、`tools/data-block.mjs`、`lib/system-block-checklist.mjs`
- **DSH 插件**(**仅 DSH 平台;非 DSH 忽略,命令行能力等价**): 动态插件 `plcg-1`(`plc_program` 工具)，可移植副本 `plugins/plcg1.host.mjs`


## 现在能跑什么
```bash
node --test                        # 自动发现 test/ 与 processes/*/test/;必须全绿，条数以 AGENTS.md §2 为准
node tools/plc-program.mjs examples/programs/motor_control.json --inspect   # 打印 .awl 文本
node tools/plc-program.mjs examples/programs/pump_rotation.json -o samples/pump_rotation.awl
                                   # → pump_rotation.awl + pump_rotation_符号表.xlsx(含 symbols)
node tools/plc-program.mjs <spec含dataBlock+systemBlock>.json -o out.awl
                                   # → 一套: .awl + _符号表.xlsx + _db.txt + _system_block.md + _README.md
node tools/gen-smart.mjs examples/programs/pump_rotation.json -o samples/pump_rotation.smart
                                   # → 通用声明式 spec 一步生成 .smart
node tools/gen-smart.mjs <spec.json> --prepare-only --awl-out samples/_engine.awl
                                   # → 只准备引擎输入 STL，不调用引擎（调试/离线）
node tools/symbols-xlsx.mjs examples/symbols/pump_symbols.json -o out.xlsx  # 独立符号→xlsx
node tools/data-block.mjs examples/programs/data_block_test.json -o samples/data_block_test.txt  # 数据块→.txt


# 可选兜底（默认不交付；仅当存在无法生成的程序块且使用者明确选择时）
# node tools/awl2html.mjs samples/pump_rotation.awl --out samples/pump_rotation.html

# 查看已安装工艺插件（当前未安装，安装后列出）
node processes/registry.mjs

```

## 关键事实(勿臆测格式)
- MicroWIN SMART 能**导入 .awl 文本并渲染成梯形图**(无需逆向 .smart 字节)。
- **LAD 黄金法则**:盒指令放主线链;S/R 独立网;网络开头用 LD/LDN,勿用 AN;勿堆叠两个裸 LD。
- **符号表不能单独导出、只能随 .smart 保存**;交付用“Excel 剪贴板粘贴”(`.xlsx` 单 sheet 多表,表名行居中)。
- 产物编码 .awl=GBK/CRLF;xlsx=UTF-8;编译/梯形图验证由人在 MicroWIN 手工做。
- 规则与交付物定义以 `AGENTS.md` / `docs/deliverables-definition.md` 为唯一来源，本文不重复。
