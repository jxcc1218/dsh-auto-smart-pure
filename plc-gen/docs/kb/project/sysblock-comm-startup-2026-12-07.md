---
type: Verification Record
title: 通信地址与启动模式可写(A/B 真机差分推翻"只读"结论,2026-12-07)
description: 用主人 MicroWIN 存出的 4 份成对真机样本做归一化 A/B 差分，证明 addr(tableBase-9 与绝对 0x0A 两副本)与 cpumode(tableBase+0xA5)均可写；旧"只读"结论的错因是把引擎 Open+Save 后的 tableBase 套到原始 template 上。含 200 份样本普查统计。
tags: [sysblock, comm-port, startup, addr, cpumode, ab-diff, retract]
generated: { by: reference_agent/dsh, at: 2026-12-07T10:10:00Z }
verified: { by: agent/dsh, at: 2026-12-07T10:10:00Z }
status: stable
---

# 通信地址与启动模式可写(A/B 真机差分,2026-12-07)

> **本文推翻** [sysblock-comm-startup-2026-10-22.md](sysblock-comm-startup-2026-10-22.md) 的
> 「cpumode 只读」「addr 只读」两条。实现文件：
> `platform/smart-comm-startup.mjs` + `test/smart-comm-startup.test.mjs`。

## 1. 结论先行

| 字段 | 读 | 写 | 落点 |
|---|---|---|---|
| **Baud** | ✅ | ✅ | `tableBase − 5` |
| **Port** | ✅ | ✅ | `tableBase − 1` |
| **Media** | ✅ | ✅ | `tableBase + 3` |
| **Addr** | ✅ | ✅ **(本文新增)** | `tableBase − 9` **与** 绝对 `0x0A`，**两副本必须同改** |
| **CPUMode** | ✅ | ✅ **(本文新增)** | `tableBase + 0xA5` |

`CPU_MODES = ['STOP', 'RUN', 'RUN-retentive']`，三个值在真机族里都实occurrence过。

## 2. 证据:四份成对真机样本的归一化 A/B 差分

主人 2026-12-07 在 MicroWIN 里存出四份，全部是一次只改一项：

| 文件 | inflated | 工程名字节 | 用途 |
|---|---|---|---|
| `_verify/空程序为基准.smart` | 49021 | 12 | 基线 |
| `_verify/带 IO符号表.smart` | 49039 | 11 | 基线（带符号表） |
| `_verify/rs485通讯地址从2改3.smart` | 49028 | **19** | addr 2→3 |
| `_verify/启动模式从stop改run.smart` | 49028 | **19** | cpumode 0→1 |

### 2.1 为什么必须归一化工程名

工程名字节数会推移其后整段结构（0x2E 是 u16 长度，名字正文从 0x30 起）。
未归一化时 rs→run 差分 **5007–6061 段**，全是位移噪声。

归一化做法：把 `[0x2C, 0x30 + nameLen)` 整段替换成两个 0 字节。

### 2.2 归一化后的差分（决定性）

```
norm rs → run        只剩 3 段：
  @0x0a      03 → 02
  @0x5b2     03 → 02      (= tableBase - 9)
  @0x660     00 → 01      (= tableBase + 0xa5)

norm base → run      过滤 04→14 噪声后只剩 1 段：
  @0x660     00 → 01

norm base → rs       过滤 04→14 噪声后只剩 2 段：
  @0x0a      02 → 03
  @0x5b2     02 → 03
```

**rs 与 run 的工程名同为 19 字节 ⇒ 二者差分干净到只有 3 段，且恰好覆盖两个字段的全部落点。**
三组差分互相佐证，不存在第二个候选偏移。

### 2.3 关于 `04 → 14` 噪声

大量单字节 `04`↔`14` 差异是引擎保存时写的位标志，
与 `platform/smart-modules-v01.mjs` 的 `applyBitFlags()`（`04 00 04 00`→`04 00 14 00`）同源。
**与本文两个字段无关**，差分时须先滤掉，否则会淹没真信号。

## 3. ★ 旧结论"cpumode 只读"的错因（重要，别再犯）

2026-10-22 的受控实验确实观察到 `SetCPUMode` 改动字节，但：

- 那次取的 `tableBase` 是**引擎 `PRJ_Open` + `PRJ_Save` 之后**的结构（`0x5c3`）；
- 却拿**原始 `template.smart`**（`tableBase = 0x5a8`）按同一个 delta 去写。

两者 `tableBase` 差 `0x1b` ⇒ **落点根本不是同一处**，写进去引擎自然不认
（读回 `GetCPUMode = 0`、`IsDefaultMode = 1`）。

**错因是「拿 A 结构的表头套 B 结构」，不是 delta 错。**

⇒ 教训：**做偏移实验时，写入方和读出方必须是同一个 `tableBase` 来源**。
跨结构族比对前，先用同一段代码把两边的 `tableBase` 打出来核对。

## 4. 200 份样本普查（排除"只在这 4 份上成立"）

扫描 `plc-gen/samples` + `_verify` 全部 `.smart`：**200 个可解，0 失败**。

`tableBase − nameLen` 分布（证明 tableBase 必须现算，不能写死）：

| d | 个数 |
|---|---|
| **1469**（真机族） | 101 |
| −13164 | 61 |
| −44497 | 29 |
| −11170 | 6 |
| 1228 | 2 |
| 1485 | 1 |

**cpumode（`tableBase+0xA5`）值分布**：`0×188  1×6  2×6` —— 三个值都真实存在。
非零的 12 份：

- `cpu=1`：`中央供料系统基础工艺程序.smart`、`samples/塞浦路斯A.smart`、
  `_verify/G1_上载0模块_加3QR16.smart`、`_verify/上载_0模块.smart`、
  `_verify/V01测试2_模块区加头部字段.smart`、`_verify/启动模式从stop改run.smart`
- `cpu=2`：6 份 `_sbprobe/out_仅系统块.smart` 与 `_verify/AWL_*.smart`
  （均 42152B、`d=-11170`、addr=0，非真机派生物）

按结构族看：`d=1469`（101 个）`cpu 0×98 1×3`；`d=1228` 全 1；`d=-11170` 全 2。

**addr 双副本一致性**：193/200 一致；**7 个不一致的全是非真机派生物**
（`I0_插8.smart` 的 nameLen=0，其余 6 份 nameLen=12618、abs 恒 0）。
真机族（`d=1469`）**100/101 一致**，唯一例外的 `addr=3` 就是主人给的 rs485 样本。

⇒ `addr` 双副本在真实工程上本就同步；写入时仍**强制同改**，顺带能把不一致的派生物掰回来。

## 5. 实现要点

```js
export const WRITABLE_FIELDS = {
  baud:    [{ delta: -5 }],
  port:    [{ delta: -1 }],
  media:   [{ delta: 3 }],
  addr:    [{ delta: -9 }, { abs: 0x0a }],   // 两副本
  cpumode: [{ delta: 0xa5 }],
}
export const READONLY_FIELDS = {}            // 已清空
```

每处落点二选一：`delta`（相对表基址）或 `abs`（容器体内绝对偏移）。
三道防线不变：写前查表 → 写后 `locateRetentiveTable` 复校表基址未变 → 越界即拒。

## 6. 验收结果（★ 主人上机实测，2026-12-07，E2 → **E4**）

先说明边界：**引擎无法回读复核**（`PRJ_Open` 在 SH3 容器上永久挂起，本次样本全是 SH3），
所以只能请主人在 MicroWIN 里打开看界面。**已拿到结果**：

| 样本 | 「系统块→通信」站地址 | 「系统块→启动」启动模式 | 判定 |
|---|---|---|---|
| `_verify/s33/S33_addr2to3.smart`（只改 addr） | **3**（原 2） | — | ✅ addr 可写 |
| `_verify/s33/S34_cpumode_STOPtoRUN.smart`（只改 cpumode） | **2**（未被改动） | **RUN**（原 STOP） | ✅ cpumode 可写，**且不串扰 addr** |
| `_verify/s33/S34_both_addr3_RUN.smart`（两者同改） | **3** | **RUN** | ✅ 一次同改两项互不干扰 |

**三条结论**：

1. `addr`（`tableBase−9` + 绝对 `0x0A` 两副本同改）在真机上生效。
2. `cpumode`（`tableBase+0xA5`）在真机上生效 —— **旧「只读」结论彻底作废**。
3. 两个字段写同一次也互不串扰：只改其一时另一项保持原值。

三份样本均以 `_verify/空程序为基准.smart` 为底，只改目标字节，改写后都做过
`locateRetentiveTable` 复校（表基址未漂移）。

## 7. 测试（`test/smart-comm-startup.test.mjs`，13 条）

新增/替换的 5 条：

1. `addr 可写，且两处副本必须同改` —— 写后 `relValue === absValue === 5`、`consistent === true`
2. `addr 两副本不一致的文件仍可写(写后强制一致)` —— 手工把表内副本改坏再写回
3. `cpumode 可写` —— 读回 `name === 'RUN'`，原件不变
4. `cpumode 越界必须拒绝` —— 3 被拒，「2 = RUN-retentive」必须放行（防误杀）
5. `addr 与 cpumode 可一次写` —— 三处落点互不干扰，未指定字段不被碰到

另加 `READONLY_FIELDS 已清空` 一条，把"不再有只读字段"钉死。
