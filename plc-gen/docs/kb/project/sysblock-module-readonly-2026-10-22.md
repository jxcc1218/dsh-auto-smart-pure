---
type: Verification Record
title: 扩展模块清单:能读，不能写(2026-10-22 续)
description: 定位 signalModules = sdb+0x9F4 的 CArray(m_pData/m_nSize)，元素步进 0x2F0。能读到 4 个槽但全为空。SetDeviceType/SetDeviceVersion 必崩，SetSlot/SetIsConfigured 虽 hr=0 但不改型号。结论：模块清单读得通、写不通。
tags: [sysblock, module, signalmodule, carray, readonly, deadend]
generated: { by: reference_agent/dsh, at: 2026-10-22T15:10:00Z }
verified: { by: reference_agent/dsh, at: 2026-10-22T15:10:00Z }
status: stable
---

# 扩展模块清单:能读，不能写

> 承接 `sysblock-editable-2026-10-22.md` §5「仍未打通:扩展模块清单」。
> 本轮把**读**打通了，**写**确认走不通。以下是全部实测。

## 1. ★ 读:打通了

### 定位

`SDBData` 里 `signalModules` 是 **`CArray<SDBSignalModule, SDBSignalModule&>`**，
数据在**堆上**（所以前一轮用 vtable 在 SDBData 内嵌内存里搜，必然搜不到）。

实测偏移（**仅对 DEM 容器、本机 MicroWIN V2.8 实测**）：

| 项 | 值 |
|---|---|
| `CArray.m_pData` | **`sdb + 0x9F4`** |
| `CArray.m_nSize` | **`sdb + 0x9F8`** |
| `CArray.m_nMaxSize` | `sdb + 0x9FC` |
| 元素 `SDBSignalModule` 的 **sizeof** | **`0x2F0`（752 字节）** |

**sizeof 怎么来的**：在 `m_pData` 指向的堆块里按 4 字节步长搜 `SDBSignalModule` 的 vtable，
得到 4 个相等间隔的起点 `+0x0 / +0x2F0 / +0x5E0 / +0x8D0` ⇒ 步进 `0x2F0`。
（vtable 由 `??0SDBSignalModule@@QAE@XZ` 自己构造实例读首 4 字节得到，与 `Probe16` 同一手法。）

### 元素上可用的 Getter

`GetDeviceType` / `GetDeviceVersion` / `GetCountInputs` / `GetCountOutputs` /
`GetTotalModules` / `GetSlot` / `IsConfigured` / `GetStartingInput` / `GetEndingInput` /
`GetStartingOutput` / `GetEndingOutput` / `GetType` —— 全部能调，不崩。

### ⚠️ 但读出来的值是"空槽"

对 `template.smart`（DEM、0 扩展模块）实测，`m_nSize = 4`，4 个槽全部报：

```
idx | 型号     | 版本                    | In | Out | Tot | Slot | Cfg | I范围 | Q范围 | Type
  0 | CPU SR60 | V02.08.02_00.00.00.00 |  0 |   0 |  6 |    0 |  0  | 0-0   | 0-0   | 3
  1 | CPU SR60 | V02.08.02_00.00.00.00 |  0 |   0 |  6 |    1 |  0  | 0-0   | 0-0   | 3
  2 | CPU SR60 | V02.08.02_00.00.00.00 |  0 |   0 |  6 |    2 |  0  | 0-0   | 0-0   | 3
  3 | CPU SR60 | V02.08.02_00.00.00.00 |  0 |   0 |  6 |    3 |  0  | 0-0   | 0-0   | 3
```

- `Slot` 正确递增（0/1/2/3）⇒ **元素定位和步进是对的**；
- `型号` 全是 `CPU SR60`、点数为 0、`IsConfigured = 0`
  ⇒ **槽位对象存在，但内容未配置**（这是模板的常态，不是读错）。

⚠️ 因此**没法用真机工程交叉验证读取是否正确** —— 见 §3。

## 2. ★ 写:走不通

对槽 1 逐个试 `SDBBase` 上的 `Set*`（每次独立进程，DEM 容器，`template.smart`）：

| 动作 | 导出 | 结果 |
|---|---|---|
| 0 | `SetDeviceType` | **SEH 崩溃**（`0xC0000005` 访问违例） |
| 1 | `SetDeviceVersion` | **SEH 崩溃** |
| 2 | `SetIsConfigured(1)` | hr=0，Save 成功，**但型号没变**（本就不该变） |
| 3 | `SetSlot(1)` | hr=0，Save 成功，**但型号没变** |
| 4 | `SetTypeAndVersion`（组合） | **SEH 崩溃**（前一轮 `SetTypeAndVersion` 也崩） |
| 5 | `SetModuleIDent`（签名我猜的 `(int, CString)`） | **导出不存在**（hr=-999） |

⇒ **能改"槽位/是否配置"这类标量，但改不了"型号"**。
而"型号"恰恰是扩展模块清单的核心。

### 为什么 `SetDeviceType` 会崩

推断（**假说，未证实**）：`SDBBase::SetDeviceType(const CString&)` 内部会去查
`SDBInfo::m_aModuleData`（`SMART_MODULE_DATA.bin` 那个模块目录）并要求一个
**已初始化的 `SDBInfo`**；而 `SDBData::Factory()` 出来的对象里该目录可能未就绪
⇒ 空指针解引用。

**若要继续，下一步该验的是**：
1. `SDBData::IsSmartModuleDataFileFound()` 的返回值（该导出存在）；
2. `SDBInfo` 是否要单独 `Startup()`（`?Startup@SDBInfo@@IAEXXZ` 存在，是 protected）；
3. 或走 `set_signalModules(CArray&)`：把**自己构造**的一组 `SDBSignalModule` 塞回去 ——
   但这条要求构造函数之外的字段能设，而字段设置正是卡住的地方，**风险高**。

## 3. 为什么"读"也无法用真机工程验证

- `PRJ_Open` 只认 **DEM**；主人现存 550 个 `.smart` 里 **533 个是 SH3**；
- 把 SH3 的 inflate 数据**重包成 DEM 头**再打开 —— **同样挂起**（实测 120 秒超时），
  说明挂起不是"容器头类型"引起的，而是**工程内容**（POU 数量/指令库等）触发的；
- 唯一能打开的 DEM 只有 `template.smart`（0 模块）和我们在探针里自己 SaveAs 出来的空工程。

⇒ **能读，但只能读到"空槽"**。要验证"读真机模块清单是否正确"，需要一份
**能打开的、且配了扩展模块的 DEM 工程** —— 目前手上没有。

## 4. 复现脚本

| 脚本 | 作用 |
|---|---|
| `_sb/Probe21.cs` | 首次试 `get_signalModules`（CArray 布局猜错，失败） |
| `_sb/Probe22.cs` | 直接读指针 ⇒ SEH 崩溃（**教训：必须用 RPM**） |
| `_sb/Probe23.cs` | 用 `ReadProcessMemory` 安全扫描 ⇒ 找到 `sdb+0x9F4` |
| `_sb/Probe24.cs` | 顺着指针走，用 vtable 间距求 `sizeof = 0x2F0` |
| `_sb/Probe25.cs` | ★ 读 4 个槽全部字段（成功） |
| `_sb/Probe26.cs` | 组合写入尝试（`SetTypeAndVersion` 崩） |
| `_sb/Probe27.cs` | ★ 逐动作单独试 `Set*`（本轮结论来源） |

⚠️ `Probe27.cs` 有一个**我自己写出来的 bug 值得记**：
`outPath` 用了 `WORK`，但 `WORK` 在那行**之后**才赋值 ⇒ `Path.Combine(null, ...)` 直接抛，
表现为"所有动作都崩、且一行输出都没有"。修法是把 `WORK` 的赋值提到最前面。
**症状是"全都崩"，根因是自己的初始化顺序** —— 差一点又误判成"DLL 不行"。

## 5. 结论

| 能力 | 状态 |
|---|---|
| 读扩展模块清单（槽数/型号/点数/槽位/配置态） | ✅ **通**（但只能读到空槽） |
| 写扩展模块型号 | ❌ **不通**（`SetDeviceType`/`SetDeviceVersion` SEH 崩溃） |
| 重新布局模块清单（`set_signalModules`） | ⏸ 未试，前置条件不足 |

⇒ **"自由编辑系统块"当前达到**：
- 保持范围：读 ✅ 写 ✅（纯 Node，DEM/SH3 通吃）
- CPU 型号：读 ✅ 写 ✅（改容器字符串，纯 Node）
- 扩展模块：读 ✅ 写 ❌
- 通信口/启动模式：子对象偏移已知（`+0x148`/`+0x354`），`Set*` 未逐项验
