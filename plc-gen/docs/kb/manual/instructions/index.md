# instructions/ — 指令集(19 个指令族)

源自《S7-200 SMART 系统手册》V2.8 第 9 章「程序指令」(p221–p460)。
每族一文件,含:**LAD 视图 / STL 形式 / 操作数规则 / 本项目引擎现状**。

> 读原页:`python tools/kb.py page <页>` · 读整节:`python tools/kb.py sec <章节>`
> ⚠️ 本目录为 **machine-confirmed**(手册提炼),**"能否画成 LAD"须主人 MicroWin 实测**。

## 填充进度

## 填充进度

| 状态 | 数量 | 族 |
|---|---|---|
| ✅ **已完成**(stable) | **19 / 19** | 全部指令族已提炼完毕 |
| ⬜ **骨架**(draft) | 0 | 无 |

> 填充方法:读原页 → 登记 STL 形式/操作数/引擎现状/实测状态 → 改 `status: stable` → `python tools/kb.py log <概念id> "说明"`

> 填充方法:读原页 → 登记 STL 形式/操作数/引擎现状/实测状态 → 改 `status: stable` → `python tools/kb.py log <概念id> "说明"`

## 按指令族

* ✅ [9.1-bit-logic.md](9.1-bit-logic.md) - 位逻辑:触点/线圈/S/R/边沿/逻辑堆栈
* ✅ [9.2-clock.md](9.2-clock.md) - 时钟:读/写实时时钟
* ✅ [9.3-communication.md](9.3-communication.md) - 通信:自由口/Modbus/以太网
* ✅ [9.4-compare.md](9.4-compare.md) - 比较:数值/字符串比较(本项目时间窗/原料选择核心)
* ✅ [9.5-convert.md](9.5-convert.md) - 转换:整数/BCD/实数/ASCII/编解码/量程
* ✅ [9.6-counter.md](9.6-counter.md) - 计数器:CTU/CTD/CTUD/高速计数 HSC
* ✅ [9.7-pulse.md](9.7-pulse.md) - 脉冲输出:PLS/PWM
* ✅ [9.8-math.md](9.8-math.md) - 数学:四则/三角/对数/最大最小/随机/排序/平均/绝对值
* ✅ [9.9-pid.md](9.9-pid.md) - PID 回路控制
* ✅ [9.10-interrupt.md](9.10-interrupt.md) - 中断:ATCH/DTCH/中断例程
* ✅ [9.11-logic.md](9.11-logic.md) - 逻辑运算:取反/AND/OR/XOR/NAND/NOR/NXOR(XORD 清零惯用法)
* ✅ [9.12-move.md](9.12-move.md) - 传送:MOV/块传送 BMW/交换字节/立即传送(工作区投影核心)
* ✅ [9.13-program-control.md](9.13-program-control.md) - 程序控制:FOR-NEXT/JMP/SCR/END/STOP/WDR
* ✅ [9.14-shift.md](9.14-shift.md) - 移位与循环移位:SHR/SHL/ROR/ROL/SHRB(N 为裸数字)
* ✅ [9.15-string.md](9.15-string.md) - 字符串:复制/连接/查找/转换
* ✅ [9.16-table.md](9.16-table.md) - 表:ATT/FIFO/LIFO/FILL/查表
* ✅ [9.17-timer.md](9.17-timer.md) - 定时器:TON/TONR/TOF/时间间隔定时器
* ✅ [9.18-subroutine.md](9.18-subroutine.md) - 子例程:CALL/RET
* ✅ [9.19-profinet.md](9.19-profinet.md) - PROFINET 通信

## 已发现的引擎缺口(填充过程中发现)

| 指令 | 问题 | 状态 | 出处 |
|---|---|---|---|
| `ATT` | 程序用 16 处,`stl-dict` 未登记 | ✅ **已补**(cat: 表) | [9.16](9.16-table.md) |
| `FIFO` / `LIFO` / `FND 系列` | 未登记 | ✅ **已补**(cat: 表) | [9.16](9.16-table.md) |
| `FILL` | `cat` 归为"传送",应为"表" | ✅ **已修正** | [9.16](9.16-table.md) |
| `SWAP` | 未登记 | ✅ **已补**(传送类) | — |
| `FOR/NEXT/JMP/LBL/SCR` | 未登记 | ⬜ 待补(本项目未使用) | [9.13](9.13-program-control.md) |
