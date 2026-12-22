# LAD 路线结论（本机实测）

## 核心技术结论：STL 导入会自动构建 LAD 网格

`GRID_OpenPOU` + `GRID_GetNetworkDimensions` + `GRID_GetElement` 三件套实测证明：
**用 `PRJ_Import` 导入 STL 文本后，引擎已经为每个网络自动生成了 LAD 网格，不需要手工调用 `GRID_SetElementInst` 去搭图。**

### 实测证据（V95，`_spike/acc.awl` 三个网络）
```
[after-import] MAIN nets=3
  net0 dims r=2 c=3 l=3      <- LD I0.0 / O Q0.0 / AN I0.1 / = Q0.0
    cell(0,0) 14 00 00 00 03 00 00 00 02 00 00 00   <- 常开触点 + 操作数
    cell(0,1) 15 00 00 00 03 00 00 00 00 00 00 00   <- 常闭触点
    cell(0,2) 1B 00 00 00 04 00 00 00 00 00 00 00   <- 线圈
  net1 dims r=2 c=3 l=3      <- LD Q0.0 / TON T37, 100
    cell(0,2) F4 01 F4 01 01 00 00 00 00 00 00 00 05 00 00 00
  net2 dims r=2 c=4 l=4      <- LD T37 / +I 1, DB1.DBW0
    cell(0,2) 59 01 59 01 01 00 00 00 00 00 00 00 02 00 00 00 ... 41 44 44 5F  "ADD_"
    cell(1,2) 59 01 00 00 02 00 00 00 ... 06 00 00 00 49 4E 31 00  "IN1"
```
对比官方 `template.smart` / `sample.smart`：两者 `GRID_GetElement` 都只返回 `r=1 c=1`、`cell(0,0)=00 00 00 00 07 00 00 00`（空网络），可打印串里**没有任何指令名**。

而 STL 导入后保存的 `.smart`（`_spike/acc_lad.smart`，2457 字节 → 解压 20731）里**已经持久化了指令名**：
```
inflated 20731  ADD_I=1  TON=1  IN1=1  Raw=2
解压体 0x1264 附近： ... 02 00 03 00 41 44 44 5F 49 00 ...   (= "ADD_I")
```
→ **结论：`.smart` 里的 LAD 视图是导入 STL 时由引擎自己编译生成的，保存后带指令名字符串落盘。**

## 这意味着什么

| 原计划 | 实际情况 |
|---|---|
| AI → 我们生成 LAD 网格 → 保存 | ❌ 不需要 |
| AI → 生成 STL → `PRJ_Import` → `PRJ_SaveAs` | ✅ LAD 视图自动存在 |

**不需要做 LAD 生成器**。用户拿到的 `.smart` 用 MWSmart 打开，切到 LAD 视图就能看到梯形图——因为引擎导入 STL 时已经建好了网格。

## 已验证可用的 GRID API（如需读网格）

| 函数 | RVA | 签名要点 |
|---|---|---|
| `GRID_OpenPOU` | 0x11A20 | `(MW_ID by value, u16 net)` → hr=0 |
| `GRID_GetNetworkDimensions` | 0x10EB0 | `(MW_ID, u16 net, u8* rows, u8* cols, u8* layers)` → hr=0 |
| `GRID_GetElement` | 0x10CF0 | `(MW_ID, u16 net, u32 cell, GRID_MATRIX_ELEMENT* out, int last)` |
| `GRID_GetPOUDimensions` | 0x115C0 | `(MW_ID, u8* out)`，MAIN 返回 4 |

`cell` 打包格式：`(col << 8) | row`。
`GRID_MATRIX_ELEMENT` 头部：`+0 u32 元素类型 ID`、`+4 u32 子类型/参数数`、`+8 u32 参数1`、`+0xC ...`。

### 已观察到的元素类型 ID（部分）
```
0x00   空 cell
0x01   连线/其他
0x14   常开触点（CONTACT NO）
0x15   常闭触点（CONTACT NC）
0x1B   线圈（COIL）
0x07   空网络占位（官方 template 空网络里出现）
```

## 仍然不可用的部分（已判定放弃）

### 1. `GRID_SetElementInst` 对 type>=2 全部返回 `0xA0130001`
```
type=1 param=0        -> hr=0  （唯一能用，对应触点/线圈类内建元素）
type>=2 param=0..80   -> hr=0xA0130001（找不到指令签名）
```
根因：签名库查询失败。已排除的假设：
- `g_pISigServer` 非空（SYS_CreateCOMServers 后 = 0x60C44C8）
- `SYS_GetSigProfilePath` 正确返回 `D:\smart200\Communications\s7200.sig`
- `s7200.sig`（223838 字节，607 条指令名）确实存在
- 复制 s7200.sig 到 `D:\smart200\` 根目录后无变化
→ **未解决**，但由于「STL 导入自动建网格」这条路径已经覆盖需求，**不再继续投入**。

### 2. `GRID_SetOperand` 必崩（SEHException）
`(MW_ID, u16 net, GRID_OPERAND_LOCATION(8B), char* text)`。loc 试过 0x100 / 0 / 0x1 / 0x10000 全部崩。
需要先用 `GRID_GetOperand` 摸清 `GRID_OPERAND_LOCATION` 的真实布局，而 `GRID_GetOperand` / `GRID_IsOperand` 在空 cell 上也会崩。→ **放弃**。

### 3. `PRJ_SetLanguage` 在无工程时返回 `0xA00007DE`（未打开工程）
`PRJ_GetLanguage` 同样。但 `POU_CompileNetwork` 的输出参数 `lang` 恒为 2（LAD），说明**语言模式默认就是 LAD**，不需要显式设置。

## 结论

**LAD 不需要单独生成。** 走「AI 生成 STL → `PRJ_Import` → `PRJ_SaveAs`」这条路，产出的 `.smart` 打开时 LAD 视图已经存在且内容正确。

`GRID_*` 那套手工编辑 API 只在「修改已有 LAD 图」的场景才需要，而那个场景被 `0xA0130001` 和 `GRID_SetOperand` 崩溃卡死，**判定不做**。

## 相关文件

- `_spike/V84.cs` — 语言切换 + GRID_OpenPOU + CompileNetwork 全绿
- `_spike/V86.cs` — GRID_SetElementInst 正确签名 + type 扫描
- `_spike/V89.cs` — type 2..5 × param 0..80 全扫（无 HIT）
- `_spike/V92.cs` — GRID_OpenPOU / GetNetworkDimensions / CompileNetwork 综合
- `_spike/V93.cs` / `V94.cs` — GRID_GetElement 读取网格（V94 修正了签名）
- `_spike/V95.cs` — template / after-import / after-save-reopen 三阶段网格对比
- `_lad_api.md` — 子智能体产的 GRID/FBD/LAD API 调研报告（451 行）