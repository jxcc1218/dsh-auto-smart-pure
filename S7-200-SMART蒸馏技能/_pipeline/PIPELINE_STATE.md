# PIPELINE_STATE — books/s7-200-smart

内容：S7-200 SMART 系统手册 V2.8（Siemens AG，2023-08，A5E03822234-AI，1,130 页，STEP 7-Micro/WIN SMART V2.8）
输出模式：**single** ｜ 交付：**知识文件，不安装**，打包到桌面 ｜ 范围：**全量含指令章**（用户确认）
状态：**全流水线完成**（阶段 4 已两轮）

| 阶段 | 状态 | 产出 |
|---|---|---|
| 前置：语料提取 | done，**改用 pypdf** | `s7200_pages.json`（逐页精确）。本机 poppler 缺 Adobe-GB1 CMap，整页丢中文：26 页近空白 vs pypdf 2 页 —— 弃用 |
| 前置：清洗与切片 | done | `prep_s7200.py`、`s7200_clean.txt`、`slices_s7200/`（5 切片，每片 ≤8.4 万 tok，4 分块） |
| 阶段 0 整书理解 | done（用户确认范围与交付） | `BOOK_OVERVIEW.md`（三层骨架 + 贯穿主线 + 硬规则 + 坑表 + T01-T30 任务）、`extract_rubric.md` |
| 阶段 1 全量扫描 | **done**：5 切片逐片全扫 → 471 条候选 | `candidates/slices/T01-T05.md`、`candidates/{framework,principle,case,counter_example,glossary,reference}.md`、`candidates/audit.md` |
| 阶段 1.5 三重验证 | **done**：60 簇 → verified 42 / reference 12 / needs_review 6 / rejected 0 | `verified.md`、`references.md`、`needs-review.md`（含 60 条 A3/A5 登记）、`coverage-audit.md`、`rejected/record-level-rejects.md`（117 条留痕）、`verify/V01,V02a,V02b,V03.md` |
| 阶段 1.6 晋级门 | done：**56 能力全部 served_by 入口，promoted_to = 0** | `.cangjie/capabilities/destinations.json` |
| 阶段 2 RIA++ | **done**：56 张六段卡（42 簇按拆分建议落地） | `.cangjie/capabilities/cards/*.md`、`verified.yaml`（56 能力 / 236 also_read / 112 评测用例） |
| 阶段 3 链接与术语 | done：236 条 also_read 边、171 术语、跨卡显式区分；悬空引用 11 处已清零 | `GLOSSARY.md`、`.cangjie/capabilities/book/{glossary,overview}.md` |
| 阶段 4 压力测试 | **done ×2 轮**：14 条路由（pass 11 / weak 3 / miss 0）+ 12 卡实际执行 → 发现 A5 红线与判据断链 → 回炉 14 卡 + 联动 22 卡 + 裁定 11 条冲突 → 复测 **12 fixed / 2 partial / 0 still-broken** | `tests/router-test.md`、`exec-A-comms-pid.md`、`exec-B-runtime-sm.md`、`conflict-resolution.md`、`retest-round2.md` |
| 阶段 5 编译与交付 | **done**：single 编译体 + 入口路由（17 域，56 行全覆盖）+ DIGEST + 权威台账 | `dist/s7-200-smart/`、`DIGEST.md`、`numbers.md`、`PIPELINE_STATE.md` |

## 语料台账（权威口径见 `numbers.md`）

```
raw        432,779 tok / 1,130 页   （pypdf；poppler 会整页丢中文，已弃用）
clean      421,747 tok              （剥页眉页脚/样板页/乱码行）
剔除        17,001 tok / 47 页      （前言、目录、索引、版权与法律资讯页）
实入       404,746 tok / 1,083 页 / 5 切片
候选           471 条 → 60 簇 → verified 42 / reference 12 / needs_review 6
能力卡          56 张 · 17 个能力域 · 236 also_read · 112 评测用例 · 171 术语
```

与上一本《博途 V19》不同，本册**未剔除指令章**（p221-460，240 页）：横切规则（操作数与数据类型、EN/ENO 与 SM1.x、定时器计数器与扫描的关系、HSC/PTO/PID 控制字节流程）已提炼为卡，逐条指令参数表降级为参考层。

## 交付体

`books/s7-200-smart/dist/s7-200-smart/`（1.8 MB）：`SKILL.md` 入口 + `cards/` 56 张 + `GLOSSARY.md`(171) + `DIGEST.md` + `numbers.md` + `coverage-audit.md` + `needs-review.md` + `references.md` + `verified.md` + `rejected/` + `.cangjie/capabilities/`（Bundle 与 destinations）

主卡分布（域｜卡数）：协议库与现场总线 11 ｜ 通信网络与连接资源 8 ｜ 运行时模型与存储 6 ｜ 指令与数据类型规则 6 ｜ 特殊存储器 SM 地图 5 ｜ 选型与版本兼容 4 ｜ 调试监视与强制 4 ｜ 安装接线与电源 4 ｜ 连接与下载运行 3 ｜ 运动控制与高速计数 3 ｜ PID 控制与自整定 3 ｜ 程序结构与项目 3 ｜ 诊断与错误码 3 ｜ 系统块组态 2 ｜ Web 服务器与远程访问 2 ｜ 技术规范与资源限额 2 ｜ 安全与访问保护 1

## 已知偏差与残余风险（如实记录）

1. **文本层不可复原内容是本册最大缺口**：SMB 位图（SMW100-114 系统报警、SMB8-19 模块 ID、PID ACNTL/ASTAT 位号）、HSC 与 PTO 的输入/输出点分配逐格值、5 V/24 V 逐档电流、错误码全表、PROFINET 报警表、回路表偏移。凡此类一律不写数值与位号，只给"回 pNNNN〈表名〉取数 + 取数后的判断式"；受影响项在 `needs-review.md` 附录逐条登记。
2. **书内矛盾 60 条登记**，压力测试发现的 11 条跨卡冲突已处理：9 条裁定（含依据页）、2 条不可裁定采保守档（子例程嵌套超限的暴露时机、PID 回路表 80 vs 120/240 字节与偏移 108）。Siemens 未裁定的，不能视为定论。
3. **2 张卡仍为 partial**：`c013a`（"取消强制"的界面项名书中未给）、`c058b`（一处跨卡口径为轻微不一致）。均属书中确无对应条文，已在卡内 B 段登记为检查项而非完成标准。
4. **功能安全边界**：手册明确声明 CPU/I/O 上断电行为"不能用于保障安全的目的"，要求安全回路独立于 CPU。所有相关卡只给边界声明，不产出安全组态方法。
5. **指令级细节仍需回原书**：单条指令的操作数类型表、LAD/STL 形式与示例程序在参考层，产物给规则不给逐条手册。
6. **工具偏离**：本 skill 安装缺 methodology/ extractors/ templates/ scripts/，流水线按 SKILL.md 正文规范执行；编译与校验由 `.cangjie_work/` 下脚本承担（`bundle_s7200.py` 编译、其内建校验覆盖六段结构/ID 唯一/引用长度/路由表与 Bundle 一致性，并报告 0 问题）。

## 与上一本的关系

《博途 V19》是 TIA Portal + S7-1200/1500 体系；本册是 Micro/WIN SMART + S7-200 SMART 体系，两者**不做跨书合并**：存储模型（V/M/L/SM vs 优化块访问）、编程环境、通信栈、下载语义均不同，合并会产生错误指导。共用的只是纪律：A2 前提优先、一致性/闸门判据、表格数值不轻信。
