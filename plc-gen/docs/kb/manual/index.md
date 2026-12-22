# manual/ — 官方手册知识

源自《S7-200 SMART 系统手册》V2.8(1130 页,文档号 **109745610**,A5E03822230-AL)。
本文档为 **machine-confirmed**(agent 从手册提炼),**未经主人 MicroWIN 实测**。

> 读原文:`python tools/kb.py page <页号>` / `python tools/kb.py sec <章节>` / `python tools/kb.py find <主题>`
> 完整目录索引:[toc.md](toc.md)

## 概念

* [hardware.md](hardware.md) - 硬件规格:CPU 型号与点数、扩展模块清单、信号板、存储器寻址范围
* [addressing.md](addressing.md) - I/O 地址分配规则:本地/扩展槽位起始地址、字节递增预留、模拟量 2 点递增

> 待写(索引曾误登记,已移除):`memory.md` 存储器、`system-block.md` 系统块组态、`diagnostics.md` 诊断。
> 需要时用 `python tools/kb.py find <主题>` 先从手册取原文。
* [instructions/](instructions/) - **指令集**:19 个指令族,每族一文件
* [toc.md](toc.md) - 手册完整目录索引(500 条,含页码)

## 指令族索引(instructions/)

| 文件 | 指令族 | 手册页 | 本项目引擎 |
|---|---|---|---|
| [9.1-bit-logic.md](instructions/9.1-bit-logic.md) | 位逻辑 | p221 | ✅ 已实现 |
| [9.2-clock.md](instructions/9.2-clock.md) | 时钟 | p238 | ✅ 已实现 |
| [9.3-communication.md](instructions/9.3-communication.md) | 通信 | p244 | ⬜ 未实现 |
| [9.4-compare.md](instructions/9.4-compare.md) | 比较 | p279 | ✅ 部分 |
| [9.5-convert.md](instructions/9.5-convert.md) | 转换 | p284 | ⚠️ 部分 |
| [9.6-counter.md](instructions/9.6-counter.md) | 计数器 | p306 | ✅ 部分(不含HSC) |
| [9.7-pulse.md](instructions/9.7-pulse.md) | 脉冲输出 | p338 | ⬜ 未实现 |
| [9.8-math.md](instructions/9.8-math.md) | 数学 | p350 | ⚠️ 部分 |
| [9.9-pid.md](instructions/9.9-pid.md) | PID | p368 | ⬜ 未实现 |
| [9.10-interrupt.md](instructions/9.10-interrupt.md) | 中断 | p384 | ⬜ 未实现 |
| [9.11-logic.md](instructions/9.11-logic.md) | 逻辑运算 | p396 | ✅ 部分 |
| [9.12-move.md](instructions/9.12-move.md) | 传送 | p401 | ✅ 部分 |
| [9.13-program-control.md](instructions/9.13-program-control.md) | 程序控制 | p405 | ⚠️ 部分 |
| [9.14-shift.md](instructions/9.14-shift.md) | 移位与循环移位 | p418 | ✅ 部分 |
| [9.15-string.md](instructions/9.15-string.md) | 字符串 | p423 | ⬜ 未实现 |
| [9.16-table.md](instructions/9.16-table.md) | 表 | p429 | ⚠️ 部分 |
| [9.17-timer.md](instructions/9.17-timer.md) | 定时器 | p437 | ✅ 已实现 |
| [9.18-subroutine.md](instructions/9.18-subroutine.md) | 子例程 | p447 | ✅ 已实现 |
| [9.19-profinet.md](instructions/9.19-profinet.md) | PROFINET | p453 | ⬜ 未实现 |
