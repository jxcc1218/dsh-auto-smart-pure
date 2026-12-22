---
type: Hardware Reference
title: I/O 地址分配规则
description: 本地 I/O 与扩展模块的地址如何分配;槽位起始地址、字节递增预留、单方向 2 字节上限。
tags: [hardware, addressing, io, slot]
generated: { by: reference_agent/dsh, at: 2026-09-10T18:00:00Z }
verified: { by: human:owner, at: 2026-09-10T18:00:00Z }
status: stable
sources:
  - id: manual
    resource: ../official/s7-200_SMART_system_manual_zh-CHS.pdf
    title: 《S7-200 SMART 系统手册》V2.8 第 5 章「对本地 I/O 和扩展 I/O 进行寻址」+ 表 5-18
    author: vendor:siemens
  - id: owner-correction
    resource: docs/io-addressing-rules.md
    title: 主人对"4 字节"说法的纠正(2026-09-10)
    author: human:owner
---

# 规则(权威)

## 1. CPU 本地 I/O:固定地址

从 **I0.0 / Q0.0** 起,点数由 CPU 型号决定(见 [hardware.md](hardware.md))。

**SR60 例**:36DI = `I0.0–I4.3`(占 I0–I4 共 5 字节);24DO = `Q0.0–Q2.7`(占 Q0–Q2 共 3 字节)。

## 2. 扩展槽位起始地址:每槽前进 4 个地址号

官方表 5-18「CPU 映射惯例」:

| 位置 | 起始地址 | 模拟量 |
|---|---|---|
| CPU | `I0.0 / Q0.0` | — |
| 信号板 | `I7.0 / Q7.0` | 无 AI,SBAQ12 |
| 扩展槽 0 | `I8.0 / Q8.0` | AI16 / AQ16 |
| 扩展槽 1 | `I12.0 / Q12.0` | AI32 / AQ32 |
| 扩展槽 2 | `I16.0 / Q16.0` | AI48 / AQ48 |
| 扩展槽 3 | `I20.0 / Q20.0` | AI64 / AQ64 |

**读法**:输入输出**各自**按 4 个地址号前进(`I8→I12→I16→I20`;`Q8→Q12→Q16→Q20`)。

## 3. ⚠️ 单方向最多 2 字节(主人纠正)

手册表里"每槽 4 个地址号"容易误读为"每槽占 4 字节"。**主人实测纠正**[^owner-correction]:

> "实际上 200 SMART 根本就没有会占用 4 个字节的模块,最多只会占用 2 个字节;
> 即便是最大的模块 DR32,也只会占用 2 个输入字节和 2 个输出字节,
> 虽然加起来是 4,但是它是 2 个输入 2 个输出字节,**这是分开的**。"

⇒ 每槽**每个方向**可用地址 = `I(8+4n).0 – I(9+4n).7` / `Q(8+4n).0 – Q(9+4n).7`(**2 字节**,即最多 16 点)。

## 4. 数字量:按字节(8 位)递增预留

> 官方原文:"数字量 I/O 的过程映像寄存器空间**总是以八位(一个字节)递增的形式预留**。
> 如果模块没有为每个保留字节中的每一位提供相应的物理点,**那些未使用的位就无法分配给 I/O 链中的后续模块**。
> 对于输入模块,这些未使用的位会在每个输入更新周期中被清零。"[^manual]

**含义**:模块没提供的点位**不能给后面的模块用**,地址空间照样被占用。

## 5. 模拟量:按 2 点递增分配

> 官方原文:"模拟量 I/O 点**总是以两点递增的方式分配**。如果模块没有为这些点分配相应的物理 I/O,
> 则这些 I/O 点将丢失,并且不能够分配给 I/O 链中的后续模块。"[^manual]

# 实例:本项目配置

| 项目 | CPU | 扩展槽 0 | 扩展槽 1 | 结果地址 |
|---|---|---|---|---|
| 中央供料系统基础工艺 | SR60 | QR16(16 点输出) | DR08(8 点输出) | QR16 → `Q8.0–Q9.7`;DR08 → `Q12.0–Q12.7` |

# 生成 IO 分配表时遵守(主人定)

1. **列出模块的全部物理点位**,含**未分配的空点位**(地址列出、**名称留空**)
2. **不列**预留字节/槽位余量(如 I5/I6、Q3–Q6、槽位空余的 Q10/Q11)——"不要画蛇添足"
3. **不加"占位说明"**:按实际物理点数列出即可
4. 左右两侧行数可不一致;模块列纵向合并按各侧实际行数各自处理

生成器:`lib/symbols-config.json`(硬件定义) + `processes/中央供料/tools/symbols-spec.mjs`(IO 表)。

# 相关概念

- [hardware.md](hardware.md) —— CPU/模块点数表
- [../project/microWin-verified.md](../project/microWin-verified.md) —— 主人实测事实汇总

[^manual]: 《S7-200 SMART 系统手册》V2.8 第 5 章,文档号 109745610
[^owner-correction]: 主人 2026-09-10 对"每槽 4 字节"说法的纠正(见 `docs/io-addressing-rules.md`)
