---
type: Verification Record
title: 吸收 dsh-plc-decode 的符号表与块/指令解析（lib/smart-read.mjs）
description: 从插件 v0.3.2 吸收「符号表解析 + 块名与指令序列解析」两块（约 700 行）改写为零依赖 lib/smart-read.mjs，428 行；6 个样本 + 2 台真机工程与插件逐条对拍全部相同；不吸收梯形图渲染、地址冲突/空闲段、目录对比三项，各有理由。
tags: [smart, reader, symbols, blocks, absorb, dsh-plc-decode]
generated: { by: reference_agent/dsh, at: 2026-10-23T00:00:00Z }
verified: { by: reference_agent/dsh, at: 2026-10-23T00:00:00Z }
status: machine-confirmed
---

# 吸收 dsh-plc-decode：只取 ①②

代码：`lib/smart-read.mjs`（428 行）；测试：`processes/中央供料/test/smart-read.test.mjs`（8 例）。

## 1. 为什么吸收

读 `.smart` 的能力我们原先**只有一半**：

| 能力 | 吸收前 | 插件 v0.3.2 | 判定 |
|---|---|---|---|
| 容器解包（DEM/SH3 + inflate） | 有：`lib/smart200-container.mjs` | 有 | 我方够用，不吸收 |
| 指令/操作数提取 | 有：`lib/smart200-network-operands.mjs`（实测 m3 出 157 条） | 有 | 我方够用，不吸收 |
| **符号表解析** | **有但无效**：`lib/parse-smart-symbols.mjs` 77 行启发式，实测 m3 出 **0 条** | **312 条** | **★ 吸收** |
| **块名 + 指令序列** | **无**：只有 `lib/comments.mjs` 的预置规则表 | 有 | **★ 吸收** |
| 梯形图渲染 | 无 | 有 | 不吸收（见 §4） |
| 地址冲突/空闲段 | 有：`address-planner` + `auditRegions`（生成路径强制） | 有 | 不吸收（见 §4） |

⇒ 只吸收 ①②，约 700 行。

## 2. 落地形态

- 来源：`dsh-plc-decode` v0.3.2 `index.js` **L435–L1039**（63 个函数中的 12 个）。
- 文件头保留 MIT 版权声明与仓库地址。
- 导入只有 `node:zlib` 的 `inflateSync` + `node:fs` 的 `readFileSync` ⇒ **零外部依赖**，符合本项目纯 Node 要求。
- 对外 API：

```js
readSmartProgram(input)  // → { projName, innerVer, container:{kind,version,innerBytes},
                         //     pous, records, blockStreams, userSyms, sysSyms, textMap }
readSmartSymbols(input)  // → { userSyms, sysSyms }
readSmartBlocks(input)   // → [{ name, ops, instrCount }]
```

`input` 可为文件路径或 `Buffer`。

## 3. 对拍结果（铁律 13：不算「相同」就等于没验证）

以插件自身的解析器 `_parseSmartOnce` 为权威，对**用户符号数 / 系统符号数 / 指令记录数**三项逐条比对，
**8 个文件全部一致**：

| 文件 | 我方 user | 插件 user | 我方 sys | 插件 sys | 我方指令 | 插件指令 | 判定 |
|---|---|---|---|---|---|---|---|
| `m0.smart` | 216 | 216 | 156 | 156 | 4 | 4 | ✅ |
| `m1.smart` | 232 | 232 | 156 | 156 | 4 | 4 | ✅ |
| `m2.smart` | 264 | 264 | 156 | 156 | 4 | 4 | ✅ |
| `m3.smart` | 312 | 312 | 156 | 156 | 4 | 4 | ✅ |
| `m4.smart` | 224 | 224 | 156 | 156 | 4 | 4 | ✅ |
| `示例系统块.smart` | 320 | 320 | 156 | 156 | 4 | 4 | ✅ |
| `骅国.smart` | **158** | 158 | **0** | 0 | **2449** | 2449 | ✅ |
| `中央供料系统基础工艺程序.smart` | 98 | 98 | 11 | 11 | 1111 | 1111 | ✅ |

另外 6 项的逐条内容比对（用户符号列表、系统符号列表、指令记录、块指令流、项目名、内部版本）
在 6 个样本上也全部相同。

⚠️ **口径修正**：本篇初稿曾把骅国记为「693 用户符号 / 2360 指令记录」，
实测是 **158 用户符号 / 0 系统符号 / 2449 指令记录** —— 初稿把三种口径混算了。
凡是符号数，**必须标明是 userSyms 还是 sysSyms**，两者可能相差一个数量级
（`m0.smart` 是 216 vs 156，`骅国.smart` 是 158 vs 0）。

符号数实测（EM 条数 = 该配置的 I/O 点数之和）：

| 文件 | userSyms | EM 条 | 说明 |
|---|---|---|---|
| `m0.smart` | 216 | 0 | 无扩展模块 |
| `m3.smart` | 312 | 96 | DR32+DR32+QR16+QR16 |
| `示例系统块.smart` | 320 | **104** | SR60 + DR32×2 + QR16×2 + DR08 = 32+32+16+16+8 |
| `骅国.smart` | 158 | 0 | 该工程用自定义中文名，无 `EMxx_` 前缀 |

## 4. 明确不吸收的三项及理由

- **梯形图渲染**（`ladder.js` / `assets/smart-lad.mjs`）：
  会引入 `@deepseek-ai/dsh-skill` 依赖，破坏零依赖；且主人直接看 MicroWIN 里的梯形图
  （禁止清单：「把能给主人用的转换工具造出来」）。
- **地址冲突/空闲段**（`smart-conflict` / `smart-free-space`）：
  我方 `processes/中央供料/lib/address-planner.mjs` + `auditRegions()` 是**生成路径强制**的，
  且覆盖「跨族重叠 + 号段合法性」，比插件的通用实现更贴合本项目（铁律 1）。
- **`compareDecodedDirs`**（两目录解码对比）：与本项目交付流程无关，`tools/diff-smart.mjs` 已够。

## 5. 插件不覆盖的部分（系统块仍然自研）

在 `index.js`、`assets/decode-pack.mjs`、`assets/smart-lad.mjs`、`assets/smart-net-trace.mjs`
搜 `系统块|扩展模块|signalModule|SignalModule|sysBlock|systemBlock|retentive|保持范围|SDBData|0x7ef|212`
⇒ **全部 0 命中**。

实跑 `plc-decode` 于 `示例系统块.smart`（真配置 SR60 + DR32/DR32/QR16/QR16/DR08）：

- 解出 `EM0..EM4` 符号（32/32/16/16/8 条，与点数吻合）
- 但 **`DR32`/`QR16`/`DR08` 型号名 0 命中**
- 只有 `CPU SR60` 出现 2 次（容器 16 字节定长槽原文，非解析结果）
- `记录.json` 顶层键仅 `project, fingerprint, records, userSyms, sysSyms, blockStreams, blockIfaces`
  —— **无 hardware / cpu / sysblock / modules 字段**

⇒ 系统块与扩展模块配置这条主线仍须自研（已有 `platform/smart-modules*.mjs`、
`platform/smart-comm-startup.mjs`、`platform/smart-retentive.mjs`、`platform/smart-cpu-patch.mjs`）。

## 6. 抽取过程中的两个坑

1. **重复声明常量**：我在段间手工插了一份 `SYMS_START`/`SYS_SYMS_START`/`SYMS_END`/`SYM_AREAS`，
   而段 3 原文里已有 ⇒ `SyntaxError: Identifier 'SYMS_START' has already been declared`。
   ⇒ 删掉重复块。
2. **`OPS_TYPES` 被区间切掉**：它定义在 L967，落在 `L969–L1039` 之外 ⇒ 运行期 `OPS_TYPES is not defined`。
   ⇒ 补回常量。

教训：**按行号区间抽取纯函数时，必须把该函数引用的所有模块级常量一起核对**，
否则错误只在某些输入路径上才暴露。

## 6b. 第三个坑：符号数统计口径（本篇初稿就踩了）

初稿写「骅国 693 用户符号 / 2360 指令记录」，实测 **158 / 2449**。
原因是把「用户符号」「系统符号」「指令记录」三种口径混着记，且没跑复核就写进文档
（违反铁律 13：未经实测的数字不得写进 KB）。

⇒ **规矩**：凡在文档里写符号数，必须**分别**给出 `userSyms` / `sysSyms`，并附复查命令：

## 7. 复现

```bash
cd plc-gen
node --test "processes/中央供料/test/smart-read.test.mjs"        # 8 例
node --test "test/*.test.mjs"                 # 268 例
```

```js
import { readSmartProgram, readSmartSymbols } from './lib/smart-read.mjs'

const r = readSmartProgram('D:/样本/示例系统块.smart')
console.log(r.projName, r.userSyms.length, r.sysSyms.length, r.blockStreams.length)
```

对插件复核（三者必须相等，否则本篇表格作废）：

```bash
node -e "
const { readSmartProgram } = await import('./lib/smart-read.mjs')
const P = (await import('file:///C:/Users/shinidg/.dsh/profiles/desktop/node_modules/dsh-plc-decode/index.js'))._parseSmartOnce
const p = 'C:/Users/shinidg/Desktop/自动化项目/骅国.smart'
const a = readSmartProgram(p), b = P(p)
console.log(a.userSyms.length, b.userSyms.length, a.sysSyms.length, b.sysSyms.length)
"
```
