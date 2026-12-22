---
type: Verification Record
title: 扩展模块写入:四条路全试过，确认走不通(2026-10-22 终章)
description: SetDeviceType/SetDeviceVersion 必崩已定位到根因(SDBInfo 模块目录未就绪)，但 Startup 无法修复；PRJ_SetDeviceIDs 恒 RPC_E_SERVERFAULT；结构体内无型号字符串；set_signalModules 需先有可用模块对象。结论：扩展模块写入在现有条件下不可达。
tags: [sysblock, module, deadend, siginfo, empirical-boundary]
generated: { by: reference_agent/dsh, at: 2026-10-23T08:40:00Z }
verified: { by: reference_agent/dsh, at: 2026-10-23T08:40:00Z }
status: stable
---

# 扩展模块写入:四条路全试过，确认走不通

> 承接 `sysblock-module-readonly-2026-10-22.md`。本篇是**穷尽性结论**，
> 目的是让下一个人（或下一个我）**不必重走这四条路**。

## 1. 四条路与各自的结果

| # | 路径 | 结果 | 证据 |
|---|---|---|---|
| 1 | `SDBSignalModule::SetDeviceType` / `SetDeviceVersion` | **SEH 崩溃**（`0xC0000005`） | Probe27 动作0/1、Probe26、Probe33/34 复现 |
| 2 | `SDBSignalModule::SetTypeAndVersion`（组合版） | **SEH 崩溃** | Probe26 |
| 3 | `PRJ_SetDeviceIDs`（PRJ 层，非 SDB 层） | 恒 **`0x80010105`**（RPC_E_SERVERFAULT） | Probe8/9 全写法矩阵 |
| 4 | **直接改结构体内存**（绕过 API） | **不可行**：型号字符串不在结构体内 | Probe32 |

## 2. ★ 崩溃根因已定位（但无法修复）

Probe33 实测：

```
IsSmartModuleDataFileFound() = 0xE0000B05   ← 失败
D:\smart200\SMART_MODULE_DATA.bin 存在 = True, 993B
```

**文件在，但引擎说没找到** ⇒ `SDBInfo` 的模块目录（`m_aModuleData` / `m_aMappingData`）
**从未初始化**。`SetDeviceType` 内部要去这个目录查"EM DR32 是什么"，查到空指针就崩。

**尝试修复（Probe34，已证伪）**：
构造 `SDBInfo` 实例（ctor 导出存在）→ 调 `Startup()`（protected，导出存在）→ 再 `PRJ_Open`
→ `IsSmartModuleDataFileFound` **仍然是 `0xE0000B05`** → `SetDeviceType` **仍然崩溃**。

⇒ `SDBInfo::Startup()` 不是那个开关，或者它需要 MicroWIN 主程序的其它前置状态。

## 3. 为什么"直接改内存"也不行（Probe32 实测）

`GetDeviceType` 返回的 CString，其**数据指针指向结构体外**：

```
槽0  型号=CPU SR60  CString数据指针=0x...3D30  相对结构体 = -36488
槽1  型号=CPU SR60  CString数据指针=0x...3B28  相对结构体 = -37760
槽2  型号=CPU SR60  CString数据指针=0x...3B50  相对结构体 = -38472
```

型号字符串在**另一块堆内存**上（不是 `SDBSignalModule` 结构体内），
所以"往结构体里写型号字符串"这条路根本不存在。

结构体前 0x100 字节确实有 `0xB0` 间隔的重复块（`+0x010` 与 `+0x0C0` 内容完全相同），
那是内嵌的输入/输出配置子对象，**不含型号**。

## 4. 为什么"读"也无法交叉验证

- `PRJ_Open` 只认 **DEM**；主人现存 550 个 `.smart` 里 **533 个是 SH3**；
- 把 SH3 的 inflate 数据**重包成 DEM 头**再打开 —— 同样挂起（120 秒超时）；
- 唯一能打开的 DEM 只有 `template.smart`（0 模块）与探针自己 SaveAs 出来的空工程。

⇒ 读到的永远是**空槽**（型号恒 `CPU SR60`、点数全 0、`IsConfigured=0`）。

## 5. 剩下唯一未试的路（前置条件不满足）

`set_signalModules(CArray<SDBSignalModule>&)` 导出存在，理论上可以：
1. 自己构造一组 `SDBSignalModule`；
2. 设好型号/版本/点数；
3. 塞回 `SDBData`。

**但第 2 步正是卡住的地方** —— 设型号就会崩（路径 1）。
而且自制实例连 `GetDeviceType` 都读不出来（Probe31 实测：在自制实例上直接崩）。

⇒ 这条路的前置条件不成立。

## 6. 结论

**扩展模块写入在"只有 DLL + template.smart"的现有条件下不可达。**

不是没试，是四条路各自撞在不同的墙上：
- API 调用崩（根因是模块目录未初始化，而修复开关没找到）；
- PRJ 层被授权门限挡（`IsAuthorized=0`）；
- 内存直改无落点（型号字符串不在结构体内）；
- 反向构造缺前置（自制对象本身不可用）。

**如果要继续，需要的不是更多探针，而是新信息** —— 例如：
- 一份**能打开的、配了扩展模块的 DEM 工程**（这样至少能验证"读"是否正确，也能对照结构）；
- 或者 MicroWIN 里哪个操作会触发 `SDBInfo` 初始化（可在其主程序里下断点观察）。

按宪法铁律 15：这类"只能靠外部提供"的东西，应当**直接向主人要**，
而不是继续自己绕。

## 7. 复现脚本

| 脚本 | 作用 |
|---|---|
| `_sb/Probe26.cs` | 组合写入尝试（`SetTypeAndVersion` 崩） |
| `_sb/Probe27.cs` | 逐动作单独试 `Set*`（全失败） |
| `_sb/Probe31.cs` | 自制实例种字符串找字段（构造后 GetDeviceType 即崩） |
| `_sb/Probe32.cs` | ★ dump 真实结构体，证明型号字符串在结构体外 |
| `_sb/Probe33.cs` | ★ 查明 `IsSmartModuleDataFileFound = 0xE0000B05`（根因） |
| `_sb/Probe34.cs` | ★ 尝试 `SDBInfo::Startup()` 修复 → 证伪 |
