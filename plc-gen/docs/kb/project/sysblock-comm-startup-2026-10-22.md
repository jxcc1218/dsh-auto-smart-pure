---
type: Verification Record
title: 通信口与启动模式:相对定位、可读可写的边界(2026-10-22)
description: 通信口 baud/port/media 可读可写(相对保持范围表定位);启动模式 cpumode 与 addr 只读 —— 盲写会被引擎丢弃。含完整受控实验方法与三次失败记录。
tags: [sysblock, comm-port, startup, relative-offset, readonly, controlled-experiment]
generated: { by: reference_agent/dsh, at: 2026-10-22T16:45:00Z }
verified: { by: reference_agent/dsh, at: 2026-10-22T16:45:00Z }
status: stable
---

# 通信口与启动模式:相对定位、可读可写的边界

> 承接 `sysblock-retentive-impl-2026-10-22.md`。实现文件：
> `platform/smart-comm-startup.mjs` + `test/smart-comm-startup.test.mjs` + `tools/sysblock.mjs`。
>
> ⚠️ **2026-12-07 已被 [sysblock-comm-startup-2026-12-07.md](sysblock-comm-startup-2026-12-07.md) 推翻**：
> 本文结论「cpumode 只读」「addr 只读」**不再成立**，两者均已可写。
> 错因是把引擎 Open+Save 后的 `tableBase`(0x5c3) 套到原始 `template`(0x5a8) 的字节上。
> 下文「只读」的表述保留作历史记录，**不要再照它写代码**。

## 1. 结论先行

| 字段 | 读 | 写 | 位置（相对保持范围表 rec0） |
|---|---|---|---|
| **Baud** | ✅ | ✅ | `tableBase − 5` |
| **Port** | ✅ | ✅ | `tableBase − 1` |
| **Media** | ✅ | ✅ | `tableBase + 3` |
| CPCUMode（启动模式） | ✅ | **❌ 拒绝** | `tableBase + 0xA5`（但盲写无效） |
| Addr | ✅ | **❌ 拒绝** | `tableBase − 9` 与绝对 `0x0A` 两副本 |

## 2. ★ 核心教训:字段位置**不是绝对偏移**

一开始用绝对偏移（`addr=0x5BA`、`baud=0x5BE`、`port=0x5C2`、`media=0x5C6`、`cpumode=0x668`），
在受控实验的 template 派生文件上**全对**。但拿去读主人给的 `示例系统块.smart` 就露馅：
addr 两个副本读出 **2 和 0**（不一致）。

原因：**工程名 / 打印机名等变长字段会把整段结构推移**。实测 `tableBase` 在 6 份文件里：

| 文件 | tableBase |
|---|---|
| `template.smart`（原版） | 0x5a8 |
| `示例系统块.smart`（真机） | 0x5c7 |
| `骅国.smart`（真机） | 0x5b1 |
| `中央供料.smart` | 0x5c5 |
| 引擎 Open+Save 过的文件 | 0x5c3 |

⇒ **一律用 `tableBase + delta`**。测试里专门有一条「表基址变了字段跟着走」守着这点。

## 3. 受控实验方法（前两次都失败，第三次才成）

- **失败 1**：diff 被工程名长度污染。两次保存用了不同文件名（`templat` vs `templaX`），
  工程名差 1 字节 ⇒ **整个头部位移 6380 字节**，diff 出来一万多处差异，全是噪声。
- **失败 2**：多字段一起改（port+baud+media+addr 同时设），差异混在一起无法归因。
- **成功做法**：
  1. **A/B 两个目录，文件名完全相同**（`A/t.smart` 与 `B/t.smart`）；
  2. A 只 `PRJ_Open` + `Save`（不改），B 只改 **一个** 字段；
  3. 先测「不改」的**噪声基线** —— 实测只有 8 字节随机量：`0x6e4–0x6e5`、`0x709–0x70e`；
  4. 逐字段单改、剔除噪声位置，剩下的就是真字段。

结果（template 族，`tableBase = 0x5c3`）：

| 字段 | 绝对偏移 | 相对 delta |
|---|---|---|
| addr | `0x0A` + `0x5BA` | −9（两副本） |
| baud | `0x5BE` | **−5** |
| port | `0x5C2` | **−1** |
| media | `0x5C6` | **+3** |
| cpumode | `0x668` | **+0xA5** |

## 4. ★ 为什么 cpumode **不能写**（这条踩了三次）

`SetCPUMode` 在受控实验里确实改了字节，diff 落在 `tableBase + 0xA5`，
`ctl4/BB` 明确设成 1，读回也是 1。**看起来完全成功。**

但拿**原版 `template.smart`**（`tableBase=0x5a8`）写同一个相对位置：
- 字节确实写进去了（`B[0x5a8+0xa5] = 1` ✅）
- 但引擎读回 **`GetCPUMode = 0`、`IsDefaultMode = 1`** ⇒ **改动被丢弃** ❌

根因：该字段依赖**引擎 Open 时重建的结构**。两种结构族里同一 delta 指向不同东西：

| 结构族 | 表前 14 字节 | 说明 |
|---|---|---|
| 真机族（示例 / 骅国 / 天水 / template 原版） | `00 00 00 01 02 02 00 00 00 01 …` | 干净结构 |
| 引擎 Save 族（Open+Save 过的 / 中央供料产物） | `2e 30 30` + `01 02 02 …`（版本串残尾） | 紧邻版本串 |

⇒ **宁可只读，也不给一个"看起来成功、实际被丢弃"的写入接口。**
`writeCommStartup` 收到 `cpumode`/`addr` 会**抛错并说明原因**，测试里专门守这条。

同理 `addr` 也降级为只读：它有两个副本，只在部分结构里一致
（`template` 原版 rel=2 但 abs=0；5 份真机工程 rel=2 且 abs=2）。
只提供读，并在不一致时明确打印 `⚠ 两副本不一致(rel=x abs=y)`。

## 5. 通信口为什么可信

三方面证据：
1. **跨结构族读值一致**：真机族与引擎 Save 族里，`baud` 都读出 1 或 4、`port` 都 0、`media` 都 0；
2. **引擎读回确认生效**：`--baud 500k --port 1 --media rs232` 后
   `PRJ_Open` hr=0、`IsDefaults` 从 **1 → 0**（= 不再是默认配置）；
3. **写后自检**：`locateRetentiveTable` 仍唯一定位且位置不变，否则拒绝落盘。

## 6. 用法

```bash
# 读
node tools/sysblock.mjs show <in.smart>

# 改通信口（cpumode 不在可写项里）
node tools/sysblock.mjs set <in.smart> --out <out.smart> \
     --baud 500k --port 1 --media rs232
```

`--baud` 接受枚举名（`9.6k / 19.2k / 187.5k / 500k / 1M / 1.5M / 3M / 6M / 12M`）或数字 0–255；
`--media` 接受 `rs485 / rs232` 或数字。

## 7. 守住它的测试

`test/smart-comm-startup.test.mjs`（9 条）：
1. 用相对定位读出 4 个字段；
2. ★ **表基址变了，字段跟着走**（证明不是写死绝对偏移）；
3. 写入后读回一致，原文件不动；
4. SH3 容器也能读写（DLL 做不到）；
5. addr 写入必须被拒绝；
6. ★ **cpumode 必须被拒绝写入**（盲写会被引擎丢弃）；
7. 未知字段与越界值必须拒绝；
8. 写后保持范围表必须完好；
9. `parseFieldValue` 支持枚举名。

全量：**235/235 绿**（原 226 + 新增 9）。

## 8. 「自由编辑系统块」当前总账

| 项 | 读 | 写 | 通路 |
|---|---|---|---|
| 保持范围 | ✅ | ✅ | 纯 Node，DEM/SH3 |
| CPU 型号 | ✅ | ✅ | 纯 Node |
| 通信口 baud/port/media | ✅ | ✅ | 纯 Node，DEM/SH3 |
| 启动模式 cpumode | ✅ | ❌ | 盲写被丢弃 ⇒ 只读 |
| 通信口 addr | ✅ | ❌ | 两副本不一致 ⇒ 只读 |
| **扩展模块清单** | ✅ | **❌** | `SetDeviceType` SEH 崩溃 |

---

## 9. ★ 用主人截图做的交叉验证（2026-10-23）

主人提供了 `示例系统块.smart` 在 MicroWIN 里「系统块」对话框的截图，含两块信息。

### 9.1 通信口 —— 读取器完全对上

| 截图显示 | 本模块读出 | 判定 |
|---|---|---|
| RS485 地址 **2** | `addr rel=2 abs=2`（一致） | ✅ |
| 波特率 **9.6 Kbps** | `baud = 1` | ✅（修正后，见下） |
| 只用 RS485（以太网端口未启用） | `media = 0` → RS485 | ✅ |

### 9.2 ★ 发现并修正一处**凭猜**的错误

原先 `BAUD_RATES = ['9.6k', '19.2k', ...]`，把 `baud=1` 映射成 **19.2k**。
截图显示该工程是 **9.6 Kbps** ⇒ **映射错了一位**。

根因：当初这个数组是**按常规顺序猜的**，没有实测依据 —— 正是铁律 12 要防的事。

佐证（两处独立证据）：
1. 主人截图：该工程 9.6 Kbps ↔ 容器字节 `1`；
2. 技能卡 `c005a`：**出厂默认 = 地址 2 / 9.6 Kbps**，与截图一致。

修正后 `BAUD_RATES`（索引 0 是"未设置"）：

```js
[ '(未设置)', '9.6k', '19.2k', '187.5k', '500k', '1M', '1.5M', '3M', '6M', '12M' ]
```

⚠️ 索引 2 及之后的项**仍未逐项实测**（只有 1 被截图证实）。
`parseFieldValue` 接受数字，所以真要设非 9.6k 的档位时，建议先小范围验证再上机。

## 10. 模块清单 —— 截图给出的权威配置

同一张截图的上半部分是 **5 个扩展模块的权威清单**：

| 槽 | 模块 | 版本 | 输入 | 输出 | 订货号 |
|---|---|---|---|---|---|
| CPU | CPU SR60 (AC/DC/Relay) | V02.08.02_00… | I0.0 | Q0.0 | 6ES7 288-1SR60-0AA1 |
| EM0 | EM DR32 (16DI/16DQ Relay) | — | I8.0 | Q8.0 | **6ES7 288-2DR32-0AA0** |
| EM1 | EM DR32 (16DI/16DQ Relay) | — | I12.0 | Q12.0 | 6ES7 288-2DR32-0AA0 |
| EM2 | EM QR16 (16DQ Relay) | — | I16.0 | Q16.0 | 6ES7 288-2QR16-0AA0 |
| EM3 | EM QR16 (16DQ Relay) | — | — | Q20.0 | 6ES7 288-2QR16-0AA0 |
| EM4 | EM DR08 (8DQ Relay) | — | — | Q24.0 | 6ES7 288-2DR08-0AA0 |

**这份清单已用于反查容器编码，结果全部为否**（2026-10-23 实测）：
- 订货号明文（`2DR32-0AA0` 等）：**0 次命中**
- 地址起点序列 `8,12,16,20,24`（u8/u16le/u32le）：**全无**
- 点数序列 `16,16,16,16,8`（u8/u16le/u32le）：**全无**
- 模块数量 `5`、总出点 `72`：命中数海量（噪声级，无法区分）

⇒ 模块清单**不以明文/定长记录形式存在于可解压数据里**，
与 `sysblock-module-deadend-2026-10-23.md` 的结论一致。
