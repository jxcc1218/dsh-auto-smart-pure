---
type: Verification Record
title: 扩展模块清单写入（纯 Node）—— 往返精度与两类「非结构残差」
description: segA 插入点 0x7EF、块长 DR08=103/QR16=135/DR32=177、插入时删 8×n 字节；donor 模板必须按 ident 逐块扫描（踩过 QR16 被 DR32 填充）；容器头 inflate 长度字段 0x6C(SH3)/0x40(DEM) 必须同步重写（否则 MicroWIN 报「无效项目文件」）；**已上机验证**：产物在 MicroWIN 打开，五模块逐项正确。**已接入 gen-smart 3e 段**：`--modules` + 可重复的 `--module-donor`，地址由 `planModuleAddresses` 自动推算（EM0=I8…EM5=I28，与点数无关，禁止手填）；引擎产物无 I/O 符号表故需 `requireSymbols:false`。
tags: [sysblock, modules, write, reverse-engineering, smart]
generated: { by: reference_agent/dsh, at: 2026-10-23T00:00:00Z }
verified: { by: reference_agent/dsh, at: 2026-10-23T00:00:00Z }
status: 已上机验证
---

# 扩展模块清单写入：结构与往返精度

代码：`platform/smart-modules-write.mjs`；测试：`test/smart-modules-write.test.mjs`。

> ✅ **已上机验证（2026-10-23，主人 MicroWIN 截图）**。
> 产物 `SR60_五模块测试.smart`（以 m0 为基线、写入 DR32/DR32/QR16/QR16/DR08）在 MicroWIN 中正常打开，
> 「系统块」对话框逐项正确：
>
> | 槽 | 型号 | 输入 | 输出 | 订货号 |
> |---|---|---|---|---|
> | CPU | CPU SR60 (AC/DC/Relay) | I0.0 | Q0.0 | 6ES7 288-1SR60-0AA1 |
> | EM0 | EM DR32 (16DI/16DQ Relay) | I8.0 | Q8.0 | 6ES7 288-2DR32-0AA0 |
> | EM1 | EM DR32 (16DI/16DQ Relay) | I12.0 | Q12.0 | 6ES7 288-2DR32-0AA0 |
> | EM2 | EM QR16 (16DQ Relay) | — | Q16.0 | 6ES7 288-2QR16-0AA0 |
> | EM3 | EM QR16 (16DQ Relay) | — | Q20.0 | 6ES7 288-2QR16-0AA0 |
> | EM4 | EM DR08 (8DQ Relay) | — | Q24.0 | 6ES7 288-2DR08-0AA0 |
>
> 左侧目录「数字量输入 I0.0–I4.7 分段」与「数字量输出」也按模块点数正确分段；
> 通信页随基线（RS485 地址 2 / 波特率 9.6 Kbps），与产物一致。
>
> ⚠️ 一个**读法**注意：`readModules()` 的 `inStart`/`outStart` 是**槽位基址**，不是点数。
> QR16 的 `inStart=16` 是"该槽从 I16.0 起算"，而 QR16 本身没有输入点 ⇒ 界面输入列显示 `-`。
> 别把 `inStart` 当成"这个模块有几个输入"。

## 1. 结构（全部逐字节实测）

以主人提供的 5 份受控样本 `m0..m4`（同一空工程、程序全空、未编译，只有扩展模块不同）为准。

| 项 | 值 |
|---|---|
| segA 插入点 | `0x7EF` |
| 单模块块长 | DR08 = 103 / QR16 = 135 / DR32 = 177 |
| 插入 segA 同时要从基线删掉 | `8 × 模块数` 字节 |
| 块内随槽号变化的字段 | `+0x0C` 输入起始×256、`+0x10` 输出起始×256、`+0x18` 槽号×256、`+0x31` 第二记录里的槽号 |
| 符号表排列 | `[CPU_输入 36][EM_输入][CPU_输出 24][EM_输出]`，每条 = 36B 头 + GBK 名 |
| 位标志 | 全文件 71 处 `04 00 04 00` → `04 00 14 00` |
| 型号标识 | DR08 `0x80003002` / DR32 `0x80003006` / QR16 `0x80003018` |

## 2. ⚠️ 一个已经踩过的坑：donor 模板必须按 ident 逐块扫描

`harvestTemplate()` 最初写成「恒取 donor 的 `SEG_A_AT` 处第一块」，只用 `model` 决定**长度**。
donor 的第一个模块未必是所需型号（`m2` 的槽0 是 DR32、槽1 才是 QR16），
于是 QR16 被 DR32 的字节整块填充。

后果（修复前后对比）：

| 样本 | 修复前残差 | 修复后残差 |
|---|---|---|
| m2 | 36 B | 12 B |
| m3 | 60 B | 12 B |

⇒ 必须从 `SEG_A_AT` 起按 `MODULE_IDENT` 逐块走，块长取 `MODULE_BLOCK[型号]`，
命中目标 ident 才返回；走不到就**抛错**，不许静默返回错块。
donor 允许多份（`donorPath` 可为数组），不同型号来自不同样本时各取所需。

## 3. 往返精度（以 m0 为基线重建 m1..m4）

| 样本 | 目标配置 | 长度 | 残差 |
|---|---|---|---|
| m1 | QR16 | 49864 ✔ | 15 B (0.030%) |
| m2 | DR32 + QR16 | 51485 ✔ | 12 B (0.023%) |
| m3 | DR32×2 + QR16×2 | 53959 ✔ | 12 B (0.022%) |
| m4 | DR08 | 49466 ✔ | 19 B (0.038%) |

**长度 4/4 精确命中。**

## 4. 残差的真实身份：两类「身份/时刻」差异，不是模块结构

剩余残差**全部**落在这两类上，没有第三类。

### a) `0x30` 内嵌工程名

```
m0/m1 → 6d 31 = "m1"     m2 → 6d 32 = "m2"
m3    → 6d 33 = "m3"     m4 → 6d 34 = "m4"
```

- 位置 `0x30`，全长**只出现一次**（`indexOf` 实测）。
- 前面 `02 00` 是名字长度，后面 0 填充到定长槽。
- 五份样本的内嵌名都来自 **m1**（`m0` 里也是 `"m1"`）⇒ 都是 m1 另存派生的痕迹。
- 注意：文件名与内嵌名是**两个东西**。改文件名不影响这里的字节；
  改内嵌名要同步前面的长度 u16，且必须保证槽足够长。

### b) `0x55C` 起 4 份「保存时刻」副本

每份 = 日期 6B + 时:分:秒 6B + 一个 u16，四份出现在 `0x55C / 0x56D / 0x8DB / 0x9A4` 一带
（随整体位移而移动）。

- 决定性证据：**m0 内部两处就差了 1 秒**（`09 00 2E 00 3B 00 9C 01` = 9:46:59
  vs `09 00 2E 00 3A 00 00 00` = 9:46:58）。
  ⇒ 同一文件内的同类记录**不唯一**，是保存动作写的快照，不是配置的确定性函数。
- 另有 `0x56D` 那处是同一时刻的「前一秒 / 归零」变体。

**结论**：这两类由「基线是谁、什么时候保存的」决定，与模块配置无关，
**无法也不应由配置推导**。就地修改用户已有工程时它们天然正确，不需要重算。

## 5. ⚠️ 另一个已经踩过的坑：容器头的 inflate 长度字段

**现象**：MicroWIN 打开产物报「**指定的文件是无效项目文件**」，无其他提示（主人截图 2026-10-23）。
产物**回读解析全对**——5 个模块、164 条符号、71 处位标志、长度也全对，但编辑器直接拒收。

**根因**：`writeBody()` 只重写了 zlib 段，容器头里声明 inflate 长度的 u32 一直是**基线的旧值**。
`platform/smart-retentive.mjs` 里 body 长度不变，所以那边不需要改头；
但本模块**会改变 body 长度**（插模块记录 + 重建符号表）⇒ 长度字段必须同步重写。

**字段位置**（实测，全部样本命中）：

| 容器 | tag | zlib 起点 | inflate 长度字段 |
|---|---|---|---|
| SH3 | `SH3\0` | `0x70` | **`0x6C`**（u32 LE） |
| DEM | `DEM\0` | `0x44` | **`0x40`**（u32 LE） |

验证：6 个 SH3 样本（m0/m1/m2/m3/m4/示例系统块）的 `0x6C` 全等于各自 inflate 长度；
`template.smart`（DEM）的 `0x40` = 42152 = 其 inflate 长度。

**头部其它字节是恒定的**：`0x00–0x6B` 与 `0x6E–0x6F` 在所有真实文件里完全相同
（`SH3\0` + `R02.04.00.00` + 全 0），**除这一个 u32 外头部没有任何需要重算的字段**
⇒ 不存在"还有第二个校验/长度字段"的风险。

实现：`bodyLenOffset(buf)` 按容器 tag 选偏移，`writeBody()` 写回前重写它。
回归测试见 `test/smart-modules-write.test.mjs` 的「writeBody 同步重写头里的 inflate 长度」。

## 6. 交叉验证：与主人真机保存的文件只差 0.427%

主人提供的 `示例系统块.smart` 恰好就是**同一套配置**（SR60 + DR32/DR32/QR16/QR16/DR08），
是 MicroWIN 真机保存的产物。去掉内嵌工程名长度差（我的 `m1`=2B，它的「示例系统块」=10B，差 8B）后逐字节对齐：

```
共 54356 字节，差异 232 处 = 0.427%
```

差异**全部**归为四类，无一是结构差异：

| 类别 | 位置 | 说明 |
|---|---|---|
| 保存时间戳 | `0x548` / `0xAF7` / `0x1169` 三处副本 | 保存动作写入，必然不同 |
| 随机哈希 | `0xB8F` / `0x1456` | 每次保存随机 |
| 堆指针 | `0x9365` 起等 | MicroWIN 保存时写入的进程地址（`0x012FE2D8` vs `0x00EFE510`） |
| 保持范围端点 | `0x5D7` | 产物 0（继承基线 m0）/ 示例 `0x11D1`=4561 |

⇒ **结构层面产物与真机保存的文件几乎逐字节相同**，前三类是"身份/时刻"、第四类是保持范围未写入。

## 8. 已接入主流程：`gen-smart` 3e 段（2026-10-23 补齐）

`processes/中央供料/tools/gen-smart.mjs` 新增 **3e 段**（插在 3d 保持范围之后、往返核对之前）：

```bash
node processes/中央供料/tools/gen-smart.mjs --spec 中央供料 --modules "DR32,DR32,QR16,QR16,DR08" \
  --module-donor m1.smart --module-donor m2.smart --module-donor m4.smart
```

- `--modules`（或 `spec.sysBlock.modules`）：逗号/空白分隔，自动转大写。
- `--module-donor` **可重复给**（不同型号分散在不同样本里）；`spec.sysBlock.moduleDonor` 亦可。
- **无 donor 时明确抛错**（`没有 donor 样本...`），不许静默产出 0 模块；失败即 `process.exit(1)`。

### 8.1 ★ 地址一律自动推算，禁止手填

`platform/smart-modules.mjs` 的 `slotAddress(slot)` / `planModuleAddresses(modules)`：

- 依据手册 V2.8 **§5.2.5 表 5-18**「数字量 I/O 的过程映像寄存器空间总是以八位（一个字节）递增方式保留」
  ⇒ **EM 槽的 I/Q 起始字节只由槽号决定，与模块自身点数无关**：
  `EM0=I8/Q8`、`EM1=I12/Q12`、`EM2=I16/Q16`、`EM3=I20/Q20`、`EM4=I24/Q24`、`EM5=I28/Q28`。
  （`EM_IO_BASE=8`、`EM_IO_STRIDE=4`、`EM_SLOT_MAX=5`）
- 校验（全部抛错）：槽号非整数/越界、`slot` 与数组顺序不符、槽号重复、未知型号、模块数 >6、非数组输入。
- ⚠️ 曾手工把 5 模块填成 `I8/I12/I16/I17/I18` —— **错的**。现由 `test/smart-module-address.test.mjs`
  的回归用例钉死（该用例断言必须算出 `I8/I12/I16/I20/I24`，共 11 个用例）。

### 8.2 ★ 引擎产物没有 I/O 符号表 ⇒ `requireSymbols` 开关

`setModules({ baselinePath, donorPath, modules, outPath, requireSymbols = true })`：

| 基线来源 | `CPU_输入0` 记录 | `setModules` 行为 |
|---|---|---|
| MicroWIN 手存工程（`m0.smart` / `samples/empty.smart`） | **有**（36 条 `CPU_输入` + 24 条 `CPU_输出`） | 重建 `[CPU_输入 36][EM_输入][CPU_输出 24][EM_输出]` + 回写记录总数 |
| **官方引擎产物**（`smart-engine.exe` build 出） | **无**（`0` 命中） | `requireSymbols:false` ⇒ `tStart = null`，只插模块记录 + 删 8n，不碰符号表 |

- 实测扫描：`C:/Users/shinidg/Desktop/dsh-auto_smart` + `D:/smart200` 共 **140 个 `.smart`**，
  只有 **56 个**含 I/O 符号表；**所有带模块的手存样本（m1/m2/m3/m4、`示例系统块.smart`）都有**，
  而引擎产物与 `D:/smart200/template.smart` 都**没有**。
- 结构差异旁证：`m0` 的 `0x7e0` 处是 `06 00 00 00`；引擎产物 `0x7e3` 处直接是 `4d 41 49 4e`（`MAIN`），
  即引擎产物在该区域直接排程序块。`0x7ef` 起连续 0 字节：`m0` = 48、引擎产物 = 40（都是 8 的倍数）。
- 返回值新增 `withSymbols: boolean`；`gen-smart.mjs` 传 `requireSymbols: false`，
  日志按 `符号表 跳过(基线无 I/O 符号表)` 或 `符号表 N 条(已重建)` 区分。
- ⚠️ **尚未验证**：引擎产物 + 模块在 MicroWIN 打开后，是否由 MicroWin 自动补出 I/O 符号表。
  若不补，则「引擎产物 + 模块」需改为以手存空工程做基线（会失去引擎生成程序的能力）。

### 8.3 端到端实测

```
扩展模块: 5 个 → EM0=DR32(I8/Q8) EM1=DR32(I12/Q12) EM2=QR16(I16/Q16) EM3=QR16(I20/Q20) EM4=DR08(I24/Q24)
           segA 727B,位标志 73 处,body 508653B(删 40B),符号表 跳过(基线无 I/O 符号表)
读回模块: EM0=DR32(I8/Q8) EM1=DR32(I12/Q12) EM2=QR16(I16/Q16) EM3=QR16(I20/Q20) EM4=DR08(I24/Q24)
模块数: 5   POU: 1   指令记录: 1097   用户符号: 99   系统符号: 0
```

测试 **279 条全绿**（新增 11 条）。

## 9. 尚未验证

- 超出 DR08/DR32/QR16 三种型号（`MODULE_BLOCK` / `MODULE_POINTS` 未收录）。
- 超过 4 个模块的总数上限、以及 AGP/信号板形态。
- **引擎产物 + 扩展模块的产物尚未经 MicroWIN 上机验证**（见 8.2）。
- 保持范围**没有随模块写入一起改**：产物继承基线的值（`0x5D7` = 0）。
  保持范围是独立功能（`platform/smart-retentive.mjs`），需要时单独调用。
