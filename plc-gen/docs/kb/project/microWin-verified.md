---
type: Verified Facts
title: 主人 MicroWIN 实测事实汇总
description: 经主人用 MicroWIN SMART 实测确认的渲染/语法/注释规则,生成逻辑必须遵守。
tags: [verified, microwin, awl, lad, stl, ground-truth]
generated: { by: reference_agent/dsh, at: 2026-09-10T18:00:00Z }
verified: { by: human:owner, at: 2026-09-10T18:00:00Z }
status: stable
sources:
  - id: mw
    resource: project:microwin-smart
    title: 主人用 STEP 7-MicroWIN SMART 实测(导入/编译/查看梯形图)
    author: human:owner
---

# 注释(实测确认)

| 载体 | .awl 写法 | 是否梯形图可见 | 备注 |
|---|---|---|---|
| POU 标题 | `TITLE=xxx` | ✅ | 块标题栏 |
| **POU 注释** | `BEGIN` **之前**的 `//` 行 | ✅ | 显示在块顶端、程序段 1 之前 |
| **程序段注释** | **`Network N ` 的下一行** `//` | ✅ | **梯形图网络旁的说明** |
| 行注释 | 网内其它位置的 `//` | ❌ | 仅 STL 视图可见 |

- **上限**:每条 POU/程序段注释 ≤ 4096 字符;行注释整行 ≤ 255 字符
- 出处:官方帮助「如何输入程序注释」「如何在 STL 中输入程序注释」+ **主人实测**(2026-09-10 导入注释版 .awl 验证梯形图确实显示注释)

# 空程序段(实测确认)

- MicroWIN 的 .awl **无法表达"纯空"程序段** —— 纯 `Network N `(无内容)会被丢弃/不生成空段
- **要留可用的空白段,每段必须至少带一行注释**(如 `// 预留`)
- 出处:主人实测「加 5 空程序段.awl」

# 置位/复位 S/R(实测确认)

- 建议**独立程序段**;网内用 `LD 条件 / A 条件 / S 位, N`
- ⚠️ **勿用 `LD / LD / S`**(双 LD) —— MicroWIN 判为无效程序段
- 出处:主人实测 + `docs/generation-norms.md` §5

# 立即数 +/− 规则(实测确认)

- 多数指令的立即数需 `+` 前缀(如 `MOVW +0, VW100`)
- 例外:`S/R` 的位数 N、移位/递增/递减的次数 **为裸数字**(如 `S Q0.0, 1`、`SLW VW0, 3`)
- 出处:主人实测 + `lib/stl-dict.mjs` 的 `constPref` 字段

# 定时器(实测确认)

- `TON/TOF/TONR` 用 **100ms** 时基;要"秒"须 ×10 换算
- ⚠️ `TON` 的 PT 是**等于比较**用的;若 PT 中途变化,`TON` **继续计时不重置**
- 出处:主人实测 + `process-norms/process-中央供料.md` D 章

# 渲染/导入(实测确认)

- MicroWIN 导入 .awl 会把可映射指令**画成梯形图**(触点/线圈/TON/CTU/CTD/CTUD/MOV/比较 等)
- 编码:**GB18030/GBK**、换行 **CRLF**
- ⚠️ **.awl 文本与 LAD 视图可能不一致**(未编译时):主人实测 `Q20.0` 显示为 `Q2.4` —— 重新输入并编译后恢复。**.awl 文本与 LAD 冲突时,以 LAD + 编译结果为准**
- 出处:主人实测

# 相关概念

- [../manual/instructions/](../manual/instructions/) —— 官方指令定义(未实测)
- [gotchas.md](gotchas.md) —— 踩坑记录
- `docs/generation-norms.md` —— 完整生成规范(本文件是其知识库摘要)
