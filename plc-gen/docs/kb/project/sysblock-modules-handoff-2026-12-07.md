---
type: Decision Record
title: 扩展模块定案：由主人在 MicroWIN 手工加一次（B 方案，2026-12-07）
description: 字节层/引擎/DLL 四条写入路径全封死后，主人拍板走 B 方案 —— 我们交付程序+数据块+符号表+系统块（CPU/保持/通信/启动全部一次到位），扩展模块由主人在 MicroWIN 图形界面按核对单手工添加一次（每工程 2–3 分钟）。核对单与 DELIVERY.md 必须把这件事写清，不许再宣称 .smart 里带模块。
tags: [sysblock, module, decision, delivery, b-plan]
generated: { by: reference_agent/dsh, at: 2026-12-07T16:00:00Z }
verified: { by: owner/manual, at: 2026-12-07T15:50:00Z }
status: stable
---

# 扩展模块定案：手工加一次（B 方案）

> 承接 `sysblock-module-deadend-2026-10-23.md`（四条写入路全试尽）、
> `gotchas.md` G43（纯 Node 造结构三次上机全败）、G44（真机 V02 重包 DEM 当模板三份全挂起）、
> G45（I/O 符号住在 MicroWIN 系统符号表里）。
> 本篇是**决策记录**，也是对交付物形态的**合同性约束**。

## 1. 定案（主人 2026-12-07 拍板）

主人原话：「那就按照 B 来，做完后收入成果里面」。

| 项 | 谁负责 | 形态 |
|---|---|---|
| 程序（POU / LAD 网络） | 我们（引擎 `smart-engine.exe`） | 编进 `.smart`，双击即开 |
| 数据块 | 我们（同一份 awl 组合体） | 编进 `.smart` |
| 符号表 | 我们（`SYMBOL_TABLE` 3 列） | 编进 `.smart`；⚠️ 需先删 MicroWIN 自带系统 IO 表才不冲突（G45） |
| 系统块：CPU 型号 / 保持范围 / 通信口 / 启动模式 | 我们（容器字节改写，均已 E4 上机验证） | 直接写进 `.smart` |
| **系统块：扩展模块清单** | **主人（MicroWIN 图形界面）** | **核对单照做，每工程手工加一次（2–3 分钟）** |

## 2. 为什么不是"我们再试一次"

四条写入路径各自封死（详见 `sysblock-module-deadend-2026-10-23.md`）：`SetDeviceType/SetDeviceVersion` SEH 崩、`SetTypeAndVersion` 崩、`PRJ_SetDeviceIDs` 恒 `0x80010105`、直接改内存不可得（型号 CString 在结构体外）。

三条"绕过去"的路也已上机判死：纯 Node 造槽（Z0 闪退 / Z1 报错，G43）、V01 嫁接（`_verify/gen5/骅国.smart` 报错，G43）、真机 V02 重包成 DEM 当引擎模板（三份全挂起、程序零字节，G44）。

⇒ **不是难度问题，是授权层与谱系双重封死**。继续在字节层试属于 roadmap §13.4 硬禁止第 4 条（连续两次失败后继续猜）。

## 3. 交付物必须做到的（合同）

1. `<stem>_system_block.md` 必须有「扩展模块」小节：逐槽型号 + I/O 起址 + 「**这一步只能手工做**」的明确标注 + 照做步骤。
2. `<stem>_DELIVERY.md` 必须有对应小节，且排在小节 4) 系统块核对单之后。 <!-- rulecheck:allow R10 历史记录 -->
3. 数据只从 `processes/中央供料/lib/address-planner.mjs` 取（`plan.hardware.slots` + `plan._raw.{inSlots,outSlots}`），**禁止交付层自己算地址**（铁律 1）。
4. 不许在任何文档里宣称「一条命令产出带扩展模块的 `.smart`」—— 那是已被三次上机否决的说法。

## 4. 地址规律的证据等级

槽位起始 = `8 + 4 * slot`（字节号），与模块点数无关 —— 出处手册 V2.8 §5.2.5 表 5-18，活代码在 `processes/中央供料/lib/address-planner.mjs:344-355`。

**E2 对照（真机实测）**：`processes/中央供料/samples/中央供料/中央供料系统基础工艺/中央供料系统基础工艺程序.smart` 用 `readModules()` 读出 `count=2` → `槽0 QR16 I8/Q8`、`槽1 DR08 I12/Q12`，与 planner 对「中央供料」规格（`slots=[{0,QR16},{1,DR08}]`）的推算**逐项一致**。

⚠️ `processes/中央供料/samples/中央供料/骅国/骅国.smart` 与 `processes/中央供料/samples/中央供料/天海合聚/天海合聚.smart` 两份真机工程 `readModules()` 读出 **count=0** —— 说明这两份样本本身没配模块，**不是解析失败**，不能拿来当"planner 推错了"的反例。

## 5. 遗留与边界

- 主人手工加模块后，MicroWIN 会**按其模块清单自己生成系统 IO 符号表**（G45）⇒ 这才是 S2.6 目标形态的正确来源，不是我们塞表。
- 若将来出现"必须一条命令出带模块 .smart"的硬需求，唯一未试的方向是 S2.6.7（真机 V02 基座只换程序区），且需主人先给「同基座、同模块、唯一变量=程序」的成对样本。
- `platform/smart-modules-v01.mjs` 与 `processes/中央供料/tools/gen-smart.mjs` 3e 段在 B 方案下**不再被交付路径调用**（保留代码与测试作为历史记录，不删，等主人决定）。
