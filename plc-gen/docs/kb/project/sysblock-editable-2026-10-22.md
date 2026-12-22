---
type: Verification Record
title: 系统块可编辑突破:子对象内嵌偏移 + 保持范围编码定位(2026-10-22 续)
description: 推翻「拿不到子对象指针」:SDBData 子对象是内嵌的,用 vtable 检索得到全部偏移。Set* → SetSystemBlockData → Save 全链路 hr=0 且往返读回一致。保持范围编码 = inflate 后 0x5DB u16LE(字节数)。
tags: [sysblock, reverse-engineering, dll, executive, retentive, editable, breakthrough]
generated: { by: reference_agent/dsh, at: 2026-10-22T14:00:00Z }
verified: { by: reference_agent/dsh, at: 2026-10-22T14:00:00Z }
status: stable
---

# 系统块可编辑:突破记录(2026-10-22 续)

> 前一篇 `sysblock-reverse-2026-10-22.md` 的结论是「只能整块移植」。
> **本篇推翻了那个限制** —— 系统块**可以逐项自由编辑**。
> 触发:主人 2026-10-22 提供 `示例系统块.smart`（SR60 + DR32/DR32/QR16/QR16/DR08 +
> CPU 自带通信口 + 保持范围 VB0–VB4561），并明确目标 =「**做出一个能自由编辑系统块的功能**」。

## 1. ★ 核心突破:子对象是**内嵌**在 SDBData 里的

G39 曾记「所有 `Set*` 都在子对象上，但没有任何 API 返回子对象指针 ⇒ DLL 路线到此为止」。
**这个判断错了。** 子对象不是堆上分配的、也不是通过 getter 返回的 ——
它们**内嵌**在 `SDBData` 对象内存里，只是接口不暴露偏移。

### 定位方法（可复用，关键手法）

1. `Interface Classes.dll` 每个子类都有**默认构造函数导出** `??0<Class>@@QAE@XZ`；
2. 自己 `AllocHGlobal` 一块内存，调该 ctor 构造一个实例；
3. 读实例**首 4 字节 = vtable 地址**；
4. 在 `SDBData` 对象内存（前 64 KB）里按 4 字节步长搜这个 vtable 值 ⇒ 命中处即内嵌偏移。

C# 原型见 `_sb/Probe16.cs`。实测结果：

| 子对象 | 内嵌偏移（相对 SDBData） | 命中数 |
|---|---|---|
| `SDBCommon` | **+0x098** | 1 |
| `SDBCommunicationPorts` | **+0x148** | 2（+0x944 是另一个实例） |
| `SDBRetentiveRanges` | **+0x1AC** | 1 |
| `SDBSecurity` | **+0x264** | 1 |
| `SDBBackgroundTime` | **+0x310** | 1 |
| `SDBStartup` | **+0x354** | 1 |
| `SDBEthernet` | **+0x3A0** | 1 |
| `SDBDataWrite` | **+0x440** | 1 |
| `SDBCPU` | **+0x48C** | 1 |
| `SDBDigitalInputs` | +0x53C | 2（+0x744） |
| `SDBDigitalOutputs` | +0x590 | 2（+0x798） |
| `SDBAnalogInputs` | +0x5E8 | 2（+0x7F0） |
| `SDBAnalogOutputs` | +0x63C | 2（+0x844） |
| `SDBSignalBoard` | +0x694 | 1 |
| `SDBBatteryBoard` | +0x9A8 | 1 |
| `SDBSignalModule` | — | **未命中**（模板只有 1 个 CPU 实例，无扩展模块；`GetNumModules`=6 但槽位未实例化） |

⇒ **`SDBData` 是一个"聚合体"，子对象全部内嵌**（不是指针跳转，是 `this + offset`）。
拿到偏移后，`IntPtr obj = sdb + 0x1AC;` 就是 `SDBRetentiveRanges&`，可直接调它的成员函数。

## 2. ★ 写链路打通:Set* → SetSystemBlockData → Save 全 hr=0，且往返一致

```
IntPtr sdb = SDBData::Factory();                  // ord 3067 @ Interface Classes.dll
PRJ_GetSystemBlockData(sdb);                      // hr=0，填充对象
IntPtr rr = sdb + 0x1AC;                          // = SDBRetentiveRanges&
SetNumberOfElements(rr, 0, 4562);                 // thiscall(this, int idx, int n)
SetOffset(rr, 0, 0);                              // 起始偏移（字节）
PRJ_SetSystemBlockData(sdb);                      // hr=0
PRJ_Save();                                       // hr=0（无参）
```

**往返验证（实测）**：重新 `PRJ_Open` 该产物 →
`GetNumberOfElements(rr, 0)` 读回 **4562**，`IsDefaults()` 从 1 变 **0**。 ✅

⚠️ 注意 `GetNumberOfElements(rr, i)` / `GetOffset(rr, i)` / `GetSize(rr, i)` 的 `i` 有效范围是 **0–5**
（6 个保持范围槽）。`i≥6` 会读到垃圾值（实测 i=6 得到 109515264），**不是数组越界崩溃，但结果无意义**。

## 3. ★ 保持范围在容器里的编码位置:**inflate 后 0x5DB，u16 LE，单位=字节**

受控实验（`_sb/Probe18.cs`）：同一路径、只改一个字段，diff 两版容器的 inflate 数据：

| 偏移 | 基线(NE=0) | 改后(NE=4562) | 含义 |
|---|---|---|---|
| `0x5DB..0x5DC` | `00 00` | `d2 11` | **保持范围长度（字节）** = 4562 |
| `0x6E4..0x6E5` | `bd 05` (1470) | `73 06` (1667) | 后续某个块的**文件内偏移**（随前面的长度变） |
| `0x709..0x70E` | — | — | 同上，链式偏移 |
| `0x20` | `62`('b') | `63`('c') | 文件名（a→b→c 的差异，非系统块字段） |

**语义确认**：主人给的 `示例系统块.smart` 在 `0x5DE` 存 `d1 11` = **4561**（**末地址**）；
我用 API 设 `NE=4562`（**元素个数**）得到 `d2 11`。
⇒ **同一字段，两种语义：`NE` = 末地址 + 1**。写的时候注意别差 1。

⚠️ 该字段**不在** 212 字节系统块载荷里（载荷零差异），是系统块之外的**独立区域**。

## 4. 系统块其余可读项(实测值，供后续接线)

对 `template.smart`（ST40）实测：

| 项 | 读法 | 值 |
|---|---|---|
| CPU 版本 | `GetVersion@SDBCPU` @ sdb+0x48C | `V02.08.02_00.00.00.00` |
| 通信口是否默认 | `IsDefaults@SDBCommunicationPorts` @ +0x148 | 1（模板默认） |
| 通信口数量 | `PRJ_GetNumPorts` | 见 Probe19 输出 |
| CPU 模式 | `GetCPUMode@SDBStartup` @ +0x354 | 0 |
| 启动是否默认模式 | `IsDefaultMode@SDBStartup` | 1 |
| 启动是否默认硬件 | `IsDefaultHardware@SDBStartup` | 1 |
| 保持范围是否默认 | `IsDefaults@SDBRetentiveRanges` | 1 |

## 5. 仍未解决:扩展模块清单

- `SDBSignalModule` 在 SDBData 内存里**未命中 vtable** ⇒ 模板（0 扩展模块）没有实例化任何模块槽；
- `AddSignalModule` / `SetSignalModule` / `InsertSignalModule` **三个导出都不存在**；
- `PRJ_SetDeviceIDs` 恒 `RPC_E_SERVERFAULT`（前一篇已记）。
- 但 `SDBData::Factory` + `GetNumModules`=6 说明**槽位存在**。
  ⇒ 下一步候选：`get_signalModules(CArray<SDBSignalModule>&)` / `set_signalModules(...)`
  （两者都有导出），以及 `ClearAllSignalModules` + 手工构造 `SDBSignalModule` 再 `SetTypeAndVersion`。

**这是"自由编辑系统块"目前唯一还缺的一块。**

## 6. 复现脚本

| 脚本 | 作用 |
|---|---|
| `_sb/Probe16.cs` | ★ vtable 检索，定位全部子对象内嵌偏移 |
| `_sb/Probe17.cs` | Set* 生效验证（回读 + IsDefaults 翻转） |
| `_sb/Probe18.cs` | ★ 受控实验：改单字段 → Save → 供 diff |
| `_sb/Probe19.cs` | 读回验证：保持范围全部槽 + CPU/通信口/启动 |

用法：
```bash
cd plc-gen/_sb
csc -nologo -platform:x86 -out:Probe19.exe Probe19.cs     # 用 PowerShell，Git Bash 会转换参数
./Probe16.exe                    # 偏移表
./Probe18.exe <in.smart> <out.smart> 4562 0
./Probe19.exe <out.smart>        # 读回
```
