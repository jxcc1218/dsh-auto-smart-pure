# 功能 → 文件地图(plc-gen 项目·规范索引)

> 本文档按**功能/用途**给出每个文件的归属,便于读代码、扩展、断点续接时快速定位,也是本项目"可移植、可读"的单一文件索引。
> **续接唯一权威入口仍是 `HANDOFF.md`**;`README.md` 是项目概览;本文档是"哪个文件管哪个功能"的目录。三者指针一致。
> 标签:`★`=主线路(行动层,续接主要动这里);`(冻结)`=旧 .smart 逆向,背景保留勿攻坚;`(示例)`/`(语料)`=样例。

---

## 0. 快速分层

```
自然语言/JSON spec ─→ PlcProgram 中性模型(lib/model.js) ─→ .awl 渲染适配器(adapters/smart200-awl.mjs)
                            │ 构造器 lib/plc-builder.mjs / 指令元数据 lib/stl-dict.mjs / LAD名映射 lib/lad2stl.mjs
                            │ 编码 lib/gbk-encode.mjs(+data/gbk_table.txt)
                            └→ 产物: .awl(GBK/CRLF/中文) · spec.symbols→ _符号表.xlsx(符号表交付) · 数据块→ .txt
入口命令: tools/plc-program.mjs | tools/symbols-xlsx.mjs | tools/data-block.mjs | tools/read-chm.mjs
```

---

## 1. 主线路 ★(.awl 生成 = 现役行动层)

### 1.1 规格/入口命令 ★
| 功能 | 文件 |
|---|---|
| **规格 spec(JSON)→ 一套交付物主入口**(最常用命令;一个 spec 一次产出 .awl + `_符号表.xlsx` + dataBlock?_db.txt + systemBlock?_system_block.md + `*_README.md`；README 明确 JSON 生成源定位) | `tools/plc-program.mjs` ★ |
| **声明式 spec → .smart 一键入口**(自动 OB1=MAIN、数据块、符号表、I/Q 分表、`--cpu`) | `tools/gen-smart.mjs` ★ |
| 声明式程序规格示例(可当模板) | `examples/programs/motor_control.json`(电机·验证过) · `examples/programs/pump_rotation.json`(4泵·最新·含 symbols 3表) · `examples/programs/logic_xor_blkmov.json`(单网多盒) · `examples/programs/data_block_test.json` |
| 独立符号 JSON → .xlsx | `tools/symbols-xlsx.mjs` ★ |
| 数据块 spec → 数据块 ASCII(.txt,GBK/CRLF);也折入主 spec 复用 `renderDataBlock` | `tools/data-block.mjs` ★ |
| spec/示例格式说明 | `examples/programs/README.md` · `examples/symbols/` · `examples/edit-specs/` |

### 1.2 模型与生成核心 lib ★
| 功能 | 文件 |
|---|---|
| **PlcProgram 中性模型 + 地址解析** | `lib/model.js` |
| 声明式 rung/触点/盒/置位 构造器 | `lib/plc-builder.mjs` |
| 声明式 spec → PlcProgram 共享构建（`plc-program` 与 `gen-smart` 复用） | `lib/declarative-program.mjs` |
| **每条 STL 助记符渲染元数据**(kind/arity/constPref) | `lib/stl-dict.mjs` |
| **指令模块表(单一真相源)**:一条指令一条定义(显示名/STL 名/引脚/算术/定时器/数据框槽位);派生 STL_TO_LAD、ARITH_FROM_STL、LAD2STL、LIBRARY_BLOCKS、pinsOfMnemonic、callPinNames、timerMs、**boxOf(数据框)** | `lib/instructions.mjs` ★ |
| **生成侧盒指令发射器**:`boxStl(name, fields)` 把 boxOf 数据框变成对齐的 STL 行(定时器/计数器 topLabel、算术/字逻辑方向、就地转换同址检查、缺值抛错) | `lib/box-stl.mjs` ★ |
| **STL→LAD 反推**(.awl → 结构树:共享 EN 并联 / AENO 串联 / EN 缓存位 L60/L63 / MUL_R 合并) | `lib/stl2lad.mjs` ★ |
| **LAD 结构树 → SVG**(按网络渲染:母线/引脚/箭头/串联连线) | `lib/lad-svg.mjs` ★ |
| LAD 指令名 → STL 助记符 翻译(别名表;表已并进 `instructions.mjs`,此处保留历史入口) | `lib/lad2stl.mjs` |
| GB18030/GBK 编码器(纯 Node 查表,零依赖) | `lib/gbk-encode.mjs`(+ `lib/data/gbk_table.txt`,23940 字) |
| **.awl 渲染适配器(PlcProgram → .awl 文本)** | `adapters/smart200-awl.mjs` ★ |

### 1.3 符号表 xlsx 交付(Excel 剪贴板粘贴进 MicroWIN)
| 功能 | 文件 |
|---|---|
| 零依赖 .xlsx 写入器 | `lib/xlsx-write.mjs` |
| 单 sheet 多表符号表布局(表名行居中) | `lib/symbols-xlsx.mjs` |
| 交付格式权威说明 | `docs/symbols-xlsx-format.md` |

### 1.4 数据块交付(条件性,折入主 spec)
| 功能 | 文件 |
|---|---|
| spec.dataBlock → 数据块 ASCII(.txt,GBK/CRLF,多页 DATA_BLOCK_TAB/BEGIN/END);经 `renderDataBlock` 折入主 spec | `tools/data-block.mjs` ★ |
| 判定"为何不生成数据块"逻辑(无 V 区/无需预置初值…) | `tools/plc-program.mjs`(主入口内)+ 规则 `docs/deliverables-definition.md` §4 |
| 验证样例 | `examples/programs/data_block_test.json` |

### 1.5 DSH 插件(把 spec→.awl 包成 agent 工具 · **仅 DSH,非 DSH 平台忽略本节**)
| 功能 | 文件 |
|---|---|
| 可移植插件主机源码(`plc_program` 工具;动态插件 id=`plcg-1`,重建说明见文中注) | `plugins/plcg1.host.mjs` |

### 1.5b 可插拔工艺插件(宿主与契约)
| 功能 | 文件 |
|---|---|
| **工艺插件宿主**:启动时扫描 `processes/*/index.mjs` 自动注册;校验必需导出与唯一 id;直接运行列出已安装工艺 | `processes/registry.mjs` ★ |
| 插件契约、安装/卸载、目录约定与最小代码模板 | `processes/README.md` |
| 插件化架构、测试与自检说明 | `docs/arch-process-plugin.md` |
| 宿主测试（自动发现、空目录、坏插件、重复 id） | `test/process-registry.test.mjs` |

### 1.6 系统块配置核对单(参考性,全新·2026 会话加)
| 功能 | 文件 |
|---|---|
| spec.systemBlock → .md 人读核对单(核心组:CPU 型号/固件·数字输入·数字输出·保持范围·安全),字段以官方帮助为准 | `lib/system-block-checklist.mjs` ★ |
| MicroWIN 无系统块文本导入通道之结论/边界 | `docs/deliverables-definition.md` §5 |

### 1.7 交付物合同(权威)
| 功能 | 文件 |
|---|---|
| 一套程序该交付什么(.awl/符号/数据块/系统块,各给不给+理由) | `docs/deliverables-definition.md` ★ |
| 动态插件装载说明/打包(**仅 DSH**) | `docs/dsh-plugin-packaging.md` · `docs/dsh-wiring-plan.md` |

### 1.8 `platform/` —— 二进制改写层(V01 谱系,2026-12-04 起为活跃代码)

> ⚠️ 与 §2「旧 .smart 逆向(冻结)」区分:§2 是**只读研究**留下的工具,§1.8 是**生产路径**上真在跑的容器改写。

| 功能 | 文件 |
|---|---|
| **给引擎产物装扩展模块**(V01 谱系):`zlibOffset/readBody/writeBody/mainAt/baseAt/identPositions/buildSegA/applyBitFlags/planAddresses/applyModulesV01` | `platform/smart-modules-v01.mjs` ★ |
| CPU 型号改写(容器字符串,新名长度必须等于原名否则抛错) | `platform/smart-cpu-patch.mjs` ★ |
| 系统块 212B 载荷整块移植 | `platform/smart-sysblock.mjs` ★ |
| 官方引擎驱动(只调 exe,不含字节偏移) | `platform/smart-engine.mjs` |
| **骨架基线**(0 模块、CPU 已是目标;装模块时取其头与基座) | `platform/skeleton-v01-0mod.smart`(1842 B,body 17572 B) |
| **模块 donor**(取 segA 模板,含 DR32/QR16/DR08 三类块) | `platform/donor-vb-modules.smart`(9579 B,body 54414 B,10 处 ident) |

⚠️ 这两个 `.smart` 是**二进制基线**,不是样例语料:改了 `platform/smart-modules-v01.mjs` 的偏移常量,
必须同步核对它们仍能被 `mainAt/baseAt/identPositions` 正确定位(`test/smart-modules-v01.test.mjs` 用合成字节守结构不变量)。

### 1.6 官方帮助查阅工具
| 功能 | 文件 |
|---|---|
| **读 MicroWIN 帮助页**(GB18030 解码 922 页 `samples/_chm_out2/*.htm`,去 HTML) | `tools/read-chm.mjs` ★ |
| **S7-200 SMART 技能卡库查询**(56 卡 / 17 域,带 PDF 页锚点;list/find/show/probe) | `tools/kb-200smart.mjs` ★ |

---

## 2. 旧 .smart 逆向(冻结,背景保留勿攻坚)

> 这些是早期"逆向 .smart 字节 / 改既有 .smart"研究留下的**工具与文档**。主人已决定主路线不再逆向 .smart,续接**默认不在此攻坚**;仅在需要读 .smart 样例真实结构/语料参考时用,勿当主行动层。

| 功能 | 文件 |
|---|---|
| .smart 容器读写 | `lib/smart200-container.mjs` |
| 符号表只读解析器 | `lib/parse-smart-symbols.mjs` |
| 网络操作数只读解析器 | `lib/smart200-network-operands.mjs` |
| .smart 就地编辑函数(符号/地址字节改写) | `lib/smart200-edit.mjs` |
| 旧 .smart 适配器(edit 既有 .smart)/参考 STL 文本适配器/适配器注册表 | `adapters/smart200.js` · `adapters/stl-text.js` · `adapters/index.js` |
| 逆向分析工具(unpack/diff/结构/网络/立即数…) | `tools/unpack-smart.mjs` · `tools/inspect-smart.mjs` · `tools/diff-smart.mjs` · `tools/diff2.mjs` · `tools/network-delta.mjs` · `tools/net-pair.mjs` · `tools/shift-diff.mjs` · `tools/find-bitchange.mjs` · `tools/struct-net.mjs` · `tools/ea07-map.mjs` · `tools/net-operands.mjs` · `tools/operand-block.mjs` · `tools/operands.mjs` · `tools/rows.mjs` · `tools/series-parallel-diff.mjs` · `tools/imm-decode.mjs` · `tools/imm-verify.mjs` · `tools/movw-analyze.mjs` · `tools/probe-tags.mjs` · `tools/extra-region.mjs` · `tools/dump-region.mjs` · `tools/find-typebytes.mjs` · `tools/checksum-corpus.mjs` · `tools/align-after.mjs` · `tools/make-edit-sample.mjs` · `tools/edit-smart.mjs` · `tools/write-demo.mjs` |
| 逆向研究文档(背景) | `docs/smart200-format-plan.md` · `docs/ladder-network-stage2.md` · `docs/ladder-network-stage3.md` · `docs/research-symbol-inject.md`(符号写回卡点记录) · `docs/mwsmart-gui-automation-notes.md`(GUI 自动导入,主人已判暂不追) |
| 逆向样例语料(真实工程导出/主人实测,勿删) | `samples/*.smart` · `samples/测试补全.awl|.smart` · `samples/加5空程序段.awl|.smart` · `samples/refbase.awl` · `samples/_chm_out2/`(官方帮助解包 922 html) |

> 决策记录:`.smart` 符号注入(+13B 位移联动 offset/length 表)→ 冻结为长期攻坚;GUI 自动导入 MicroWIN → 主人判暂不追。见 `docs/research-symbol-inject.md`、`docs/mwsmart-gui-automation-notes.md`。

---

## 3. 规范/判据文档(读知识从这看)

| 规范 | 文件 | 角色 |
|---|---|---|
| **生成规范唯一权威**(主人 MicroWIN 实测确立) | `docs/generation-norms.md` | **规范最高权**;与任何外部/本文冲突以此为准 |
| **一套程序该交付什么(交付物合同权威)** | `docs/deliverables-definition.md` | 交付物合同(.awl/符号/数据块/系统块) |
| 续接唯一权威开工文件 | `HANDOFF.md` | 续接行动顺序 |
| .awl 导入突破 + LAD 黄金法则细节 | `docs/awl-import-breakthrough.md` | 主线路依据 |
| LAD↔STL 可画速查(离线,提炼官方帮助) | `docs/smart200-lad-stl-quickref.md` | 判据速查 |
| 可移植 skill(LAD↔STL 速查 + 会/不会清单) | `smart200-plc` skill(`.dsh/skills/smart200-plc/SKILL.md` 项目副本) | 给 agent 的判据 |
| 目标与路线权威基准 | `docs/project-requirements.md` | 需求依据 |
| **★ 分级/进度/在办/阻塞（唯一权威）** | `docs/roadmap.md` | L0–L5 分级 + P/E 标签 + 任务板 + E0 坟场 |
| 符号表 xlsx 交付格式 | `docs/symbols-xlsx-format.md` | 符号交付权威 |
| 4泵系统设计 | `docs/pump-system-design.md` | 设计样例 |
| 官方中文系统手册 PDF | `docs/official/` | 官方一手 |
| 过时文档(勿当主路线依据) | `MIGRATION.md` · `docs/CONTINUE.md` · `docs/delivery-summary.md` · `docs/mainline-C-demo.md` · `docs/natural-language-demo.md` · `docs/ladder-network-stage*.md` 等 | 历史背景 |

---


| 覆盖 | 文件 |
|---|---|
| 中性模型/地址 | `test/model.test.mjs` · `test/plc-builder.test.mjs` |
| .awl 渲染适配器 | `test/smart200-awl.test.mjs` |
| GBK 编码 | (并入 adapter 测试) |
| STL dict 扩展(字逻辑/取反/块传送族) | `test/stl-dict-extend.test.mjs` |
| xlsx / 符号表 | `test/xlsx-write.test.mjs` · `test/symbols-xlsx.test.mjs` |
| 数据块 / 交付物(系统块核对单等) | `test/data-block.test.mjs` · `test/plc-program-deliverables.test.mjs` |
| 铁律自检/旧交付名扫描 | `test/rulecheck-r10.test.mjs` |
| .smart 逆向相关(冻结,回归保留) | `test/smart200-edit.test.mjs` · `test/smart200-network-operands.test.mjs` · `test/parse-smart-symbols.test.mjs` · `test/smart200-writer.test.mjs` |
| **V01 模块装载(活跃,合成字节不依赖实机样本)** | `test/smart-modules-v01.test.mjs`(14 例:容器头/定位/segA/位标志/地址推算/组装顺序/拒绝路径) ★ |
| **指令模块表 + STL→LAD 反推 + 渲染契约** | `test/instructions.test.mjs`(8 例:三处同源/派生视图/库块引脚/boxOf 数据框) · `test/stl2lad.test.mjs`(8 例:四条语义 + 渲染契约,内联 .awl 不依赖仓库外文件) |
| **生成侧盒指令发射器(boxStl)** | `test/box-stl.test.mjs`(8 例:STL 参数顺序/算术方向/就地转换/定时器计数器编号/缺值报错) |

> ⚠️ **2026-10-14 教训**:旧写法 `node --test "test/*.test.mjs"` 会**漏掉 `test/model.test.js`**(扩展名是 `.js`)——
> 该文件 6 例长期未进门槛。已改名为 `test/model.test.mjs`。**整目录跑,别用只匹配 .mjs 的 glob 当门槛。**

---

## 5. 版本控制 / 移植

| 项 | 说明 |
|---|---|
| 仓库 | `plc-gen/.git`(含全部历史,随文件夹移植) |
| 使用说明(给主人) | `docs/git-使用说明.md` |
| 归档/打包 | **必须用 `tar -a -c -f out.zip plc-gen`**(带隐藏 `.git`);**禁用 `Compress-Archive`**(实测静默丢 `.git`) |
| 排除项 | 见 `.gitignore`:官方大文件 `docs/official/`、`samples/_chm_out2/` 不入库(靠拷文件夹携带) |

---

## 4b. 交付物生成工具(2026-09 新增)

| 功能 | 文件 |
|---|---|
| **.awl → 单文件 HTML 梯形图**(仅当存在无法生成的程序块且使用者明确选择时作为可选兜底；不是默认交付物;`--call-map SBR26=MBUS_CTRL,SBR27=MBUS_MSG` 把 CALL 画成库块盒) | `tools/awl2html.mjs` ★ |
| xlsx 写入器(已扩展:跨行合并/填充/边框/列宽) | `lib/xlsx-write.mjs` |
| xlsx **读取**器(零依赖:ZIP STORE/DEFLATE + inlineStr/sharedStrings + 合并格) | `lib/xlsx-read.mjs` |
| 硬件 I/O 地址分配规则(官方依据,做 IO 表必读) | `docs/io-addressing-rules.md` |
| .awl 变体生成器(从模板剪裁;**已被 gen-multicircuit 取代 → 已归档** 2026-09-11) | `tools/_archive/gen-variant-1f6h4c.mjs` |
| 知识库(OKF v0.2) | `docs/kb/` + `tools/kb.py`(find/show/toc/page/sec/validate/log) |
| **技能卡库**(56 卡,从官方手册 V2.8 蒸馏;**涉硬约束/号段/容量/属性必查**,铁律 12) | 与 `plc-gen` 同级的 `S7-200-SMART蒸馏技能/` + 查询入口 `tools/kb-200smart.mjs` |
| 官方手册原文(1130 页,不入库) | `docs/official/s7-200_SMART_system_manual_zh-CHS.pdf` |

---


## 5. 规范层级总览(谁约束谁,避免误读)

```
MicroWIN 实测事实(主人)          ←── 最高权(撞出来的、MicroWIN 认的)
   └─ docs/generation-norms.md   ── 生成规范的唯一成文权威
        ├─ docs/awl-import-breakthrough.md      (突破细节/黄金法则)
        ├─ docs/smart200-lad-stl-quickref.md    (判据速查)
        ├─ smart200-plc skill / .dsh/skills     (给 agent 的速查+会/不会)
        └─ 官方一手 docs/official/ + samples/_chm_out2/ (用 tools/read-chm.mjs 查,勿臆测)
外部 skill/规范(SemaPLC/bytesagain/moqui/MIGO plc-skill…)
   └─ 只借鉴通用工程方法论(→ generation-norms.md §8),渲染语法/格式一概不信外部
```

> 读代码/扩展/续接定位用**本文件**;判定"生成是否规范"用 **generation-norms.md**;接着做整段活先看 **HANDOFF.md**。
