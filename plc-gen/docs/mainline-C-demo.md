# 主线 C 成果 · 演示 / 验收(demo + acceptance)

> ⚠️ **本文件已过时(2026-10-14 文档一致性核查)** —— 属**旧 `.smart` 逆向路线**(已冻结)的成果记录。
> **续接请以 `AGENTS.md` + `HANDOFF.md` 为准**;本文保留作历史背景与实测证据索引。

> 本文件是"主线 C(改既有 .smart 的编辑器)"当前可交付成果的**用法 + 验收清单**。
> 全部改地址能力均已 MicroWIN 实测可打开(不是臆测)。

## 0. 一句话能力
给一份既有 MicroWIN SMART `.smart`,能**改符号表、改单个/批量网络操作数地址**,产物 MicroWIN 直接可开;
无需重算块校验(实测 MicroWIN 打开时自算)。**尚不能**:从零合成、插入新符号/网络(位移类,待续)。

## 1. 交付物一览
| 产物 | 作用 | 状态 |
|---|---|---|
| `lib/smart200-edit.mjs` | 就地编辑库:editSymbolRecords / editNetworkOperand / remapNetworkOperands | ✅ |
| `adapters/smart200.js` | smart200 编辑器适配器(edit);generate(从零)未实现 | ✅ |
| `tools/edit-smart.mjs` | CLI 编辑既有 .smart | ✅ |
| `examples/edit-specs/` | CLI 规格示例(base_i01 / tmpl_remap) | ✅ |
| `test/smart200-edit.test.mjs` | 编辑库回归(现 5 例全绿) | ✅ |

## 2. 已 MicroWIN 实测可打开(D 关键证据)
| 产物 | 编辑类 | 源 |
|---|---|---|
| `samples/edited_M3p5.smart` | 改符号(名/区域/地址) | T1b |
| `samples/base_i01_edit.smart` | 改网络操作数 bit 触点地址 | base |
| `samples/tmpl_vw_edit.smart` | 批量重映射 word 盒操作数 | var_word |
→ **铁律**:MicroWIN 打开时会自行重算块头校验与 ea07 引用 → 编辑库/CLI **无需重算校验**。

## 3. 用法
### 3.1 CLI
```bash
node tools/edit-smart.mjs <src.smart> <edit.json> [-o <out.smart>]
node tools/edit-smart.mjs <src.smart> --list-net   # 列网络操作数(定 region)
node tools/edit-smart.mjs <src.smart> --list-sym   # 列符号记录(定 index)
```
edit.json 结构见 `examples/edit-specs/*.json`(字段含 `symbols` / `networkOperands` / `remaps`)。
CLI 产物与已实测成品**字节级一致**(base_i01 / tmpl_vw 已核对 identical)。

### 3.2 库调用
```js
import { readSmart, writeSmart } from './lib/smart200-container.mjs'
import { editSymbolRecords, editNetworkOperand, remapNetworkOperands } from './lib/smart200-edit.mjs'
const out = writeSmart(src, (inf) => remapNetworkOperands(inf, { mappings:[{from:'VW100',to:'VW300'}], regionStart:3100, regionEnd:4000 }).buffer)
```

### 3.3 常见错误(易踩)
- **region 界**:`networkOperands`/`remaps` 的 region 必须包住目标网络体且避开静态操作数目录区(~30xxx)。
  源不是 base 家族先 `--list-net` 看实际 offset。
- **同步副本**:同一操作数有主块体 + usage 两副本,`editNetworkOperand`/`remap` 会自动两处都改;
  目录区(静态列出 I/Q 各位)绝不可动(代码已默认避开)。
- **符号名不等长**:`editSymbolRecords` 只支持"等长/缩短名补空格";名变长会位移(不支持,会抛错)。

## 4. 验收清单(给续接者:验证这套能力没坏)
```bash
cd <plc-gen>
node --test                       # 168 passed
# 复现两个已实测产物(应与 samples/*.smart 逐字节一致):
node tools/edit-smart.mjs samples/base.smart    examples/edit-specs/base_i01.json  -o /tmp/a.smart
node tools/edit-smart.mjs samples/var_word.smart examples/edit-specs/tmpl_remap.json -o /tmp/b.smart
# 用 fc /b 或 node 比对 /tmp/a.smart == samples/base_i01_edit.smart 等
```

## 5. 明确未做 / 待续(勿误以为可用)
- **从零合成含 MAIN/网络的 .smart**(adapters generate 抛错)—— 网络记录/布局未全解。
- **插入新符号**(符号表加行)—— 机制已解到"填空行 + 均匀位移 + ea07 由 MicroWIN 自修",
  但通用字节安全实现未落地(见 `docs/ladder-network-stage3.md` §3d/3d2)。留后续专门攻坚。
- 符号名**变长**位移写回、改 area 跨区、加元素/加网络位移写回。
- **MAIN 块头 4 字节校验**机制(纯解码好奇项,写回已不依赖)。
