---
type: Verification Record
title: 系统块可编辑:保持范围读写已实现(2026-10-22 实现)
description: 纯 Node 读写 .smart 的保持范围。定位判据、槽语义、DEM/SH3 通吃、与 DLL 的分工。附 CLI 用法。
tags: [sysblock, retentive, implementation, cli, sh3, dem]
generated: { by: reference_agent/dsh, at: 2026-10-22T14:20:00Z }
verified: { by: reference_agent/dsh, at: 2026-10-22T14:20:00Z }
status: stable
---

# 系统块可编辑:保持范围读写已实现

> 承接 `sysblock-editable-2026-10-22.md`（突破记录）。本篇是**落地实现**。
> 实现文件：`platform/smart-retentive.mjs` + `tools/sysblock.mjs` + `test/smart-retentive.test.mjs`。
>
> ⚠️ **边界(主人 2026-10-22 明确)**:
> 「你不要去改(中央供料 / 骅国 / 考题6路 / 天海合聚)的保持范围,
>   你现在只是在学习如何自由编辑系统块,没有实际的任务需要你去做。」
> ⇒ 本轮**只做能力，不给任何现有规格登记参数**。
> `processes/中央供料/lib/specs.mjs` 里四个规格**都没有** `sysBlock:` 字段，已用命令核验。

## 1. 用法

```bash
# 读：把一份 .smart 的系统块可读项全打印出来
node tools/sysblock.mjs show <in.smart>

# 自检：结构认识就打勾，不认识就报错退出（用于批量体检）
node tools/sysblock.mjs check <in.smart>

# 改：保持范围 + CPU（--out 必填，不会原地改原件）
node tools/sysblock.mjs set <in.smart> --out <out.smart> \
     --retentive "VB0-VB4561"                    # 设 slot 0
     --retentive-slot 1                          # 改第 2 个槽
     --cpu SR60                                  # 改 CPU 型号
```

## 2. ★ 关键设计决定:纯 Node，不用 DLL
**理由（实测）**：`PRJ_Open` 在 **SH3 容器上永久挂起**（70 秒超时也不返回），只认 DEM。
而主人现存 550 个 `.smart` 里 **533 个是 SH3** ⇒ DLL 路线对绝大多数真实工程不可用。

纯 Node 改字节则 **DEM / SH3 通吃**，且已验证引擎认：
把字段手工改成 3000 → `PRJ_Open` hr=0 → `GetNumberOfElements` 读回 **3000**。

⇒ 分工：
| 场景 | 用什么 |
|---|---|
| 读/写**保持范围**、改 **CPU 型号** | 纯 Node（本模块） |
| 需要 `SDBData` 子对象的 `Set*`（通信口/启动模式等） | 32 位 C# + DLL，但**只能 DEM** |

## 3. 表结构与定位判据（实测，12/12 文件唯一定位）

容器 zlib 解压后，紧跟项目头有一段定长记录表：

```
rec0        = 表头/默认记录
rec1..rec6  = 6 个保持范围槽，每条 20 字节
```

单条 20 字节布局：

| 偏移 | 类型 | 含义 |
|---|---|---|
| `+0x00` | u32 | 起始偏移（字节） |
| `+0x04` | u32 | **元素个数**（与 `GetNumberOfElements` 同口径） |
| `+0x08` | u32 | 标志（普通槽恒 0；rec6 上是 `0x00000105`/`0x00000305` 之类版本标记） |
| `+0x0C` | u32 | 内存区掩码（实测 2 / 4） |
| `+0x10` | u32 | 宽度（实测 16 / 32 / 64 / 128 / 256） |

**locateRetentiveTable 的判据**（缺一不可，全部来自实测）：
1. `rec0` 的 `+4..+7 == 00 00 00 01`（注意：这是**大端**读才等于 1，即 `readUInt32BE(4) === 1`）；
2. `rec0` 的 `+8 == 0`、`+12 == 2`、`+16 == 16`；
3. 6 个槽的 `偏移` 与 `个数` 都 ≤ 20479（V 区上限）；
4. 6 个槽的 `+8 ≤ 0xFFFF`（rec6 有版本标记，不能用 `== 0` 卡）。

⚠️ **踩过的两个坑**（写下来防重犯）：
- 一开始要求 **7 条记录的 +12..+19 全部相同** ⇒ 0 命中。实际只有 rec0 是"默认记录"，rec1..rec6 内容各不相同。
- 一开始要求 6 个槽的 `+8 == 0` ⇒ 0 命中。rec6 的 `+8` 是版本标记 `0x00000105`。

## 4. ★ 语义:`count` 是元素个数，不是末地址

实测链：
- 文件里 slot0 的 `count = 4561` ⇒ `GetNumberOfElements` 读回 **4561**；
- 把字段手工写成 `4561` ⇒ 读回 **4561**。

⇒ `范围 = VB<offset> – VB<offset + count - 1>`。
所以主人那份 `示例系统块.smart` 里字段是 **4561**，实际范围是 **`VB0 – VB4560`**，
**不是** `VB0 – VB4560`+1，也**不是** `VB0 – VB4561`。`show` 命令会如实打出来。

`parseRetentiveSpec('VB0–VB4561')` ⇒ `{offset:0, count:4562}`（止地址 − 起地址 + 1）。

## 5. 修掉的一个既有 bug:CPU 定长槽的标记不止 'R'

`platform/smart-cpu-patch.mjs` 原来只替换 `旧名.padEnd(16,' ') + 'R'`。
实测：
- 引擎产出的 `template.smart`：`CPU ST40        R`（**R** = 未初始化）
- **MicroWIN 真机存出来的**（主人给的 `示例系统块.smart`）：`CPU SR60        V`（**V** = 已初始化）

⇒ 只认 `'R'` 时，改 `V` 那份的 CPU **只改了名字那一处、定长槽没变**，
   于是 `readCpu()` 说变了、`describeSystemBlock().cpu` 还是旧的 —— 半截成功，最坑。
**已改为 `['R','V']` 两种标记都处理**，实测两处都改对。

## 7. 功能 B（第 2 层）:接进 gen-smart 的参数入口

`processes/中央供料/tools/gen-smart.mjs` 新增 **3d 段**（在 3c 系统块移植之后、往返核对之前）：

```bash
node processes/中央供料/tools/gen-smart.mjs --spec <名> --retentive "VB0-VB4561"                  # slot 0
node processes/中央供料/tools/gen-smart.mjs --spec <名> --retentive "VB0-VB4561" --retentive-slot 1
```

- 取值优先级：`--retentive` CLI 参数 > `SPECS[名].sysBlock.retentive`
- 写法就是字符串（主人 2026-10-22 定）：`retentive: 'VB0-VB4561'`
- 失败**只告警不阻断**（与 3c 同策略），产物仍可用
- **默认不动**：四个规格都没有 `sysBlock:` 字段，实测未传参时读回「(无 —— 全部默认)」

⚠️ **踩坑**：本文件的 `arg(k)` **不支持默认值**（只回 `argv[i+1]` 或 `undefined`）。
写成 `arg('--retentive-slot', '0')` 会拿到 `undefined` ⇒ `Number(undefined)=NaN`
⇒ 报「槽位索引越界: NaN」。正确写法 `Number(arg('--retentive-slot') ?? '0')`。

## 8. 仍未打通:扩展模块清单

见 `sysblock-editable-2026-10-22.md` §5。已知：
`SDBSignalModule` 在 SDBData 内存里无 vtable 命中（模板 0 模块，槽未实例化）；
`AddSignalModule`/`SetSignalModule`/`InsertSignalModule` 三个导出不存在；
`PRJ_SetDeviceIDs` 恒 `RPC_E_SERVERFAULT`。

**候选下一步**：`get_signalModules`/`set_signalModules`（`CArray<SDBSignalModule>` 版，导出都在）。

## 9. 守住它的测试

`test/smart-retentive.test.mjs`（6 条）：
1. 定位表并读出 6 个槽（含 `range` 计算）；
2. 写入后读回一致，**且原文件不动**；
3. **SH3 容器也能读能写**（DLL 做不到的事）；
4. 位置不对必须拒绝（不许猜）；
5. 槽位索引与数值越界必须拒绝；
6. `parseRetentiveSpec` 语义 = 元素个数（不是末地址）。

全量：**226/226 绿**（原 220 + 6）。
