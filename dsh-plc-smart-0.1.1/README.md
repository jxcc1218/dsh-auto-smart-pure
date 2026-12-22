# dsh-plc-smart

把「AI 写 PLC 程序」变成一句话的事：**STL 文本进去，可以直接用 STEP 7-Micro/WIN SMART 打开的 `.smart` 工程出来。**

生成的工程同时包含：

- **程序**（STL 源 + 由引擎自动构建的 LAD 梯形图网格）
- **数据块 DB**（含初值）
- **符号表**（名字 / 地址 / 数据类型 / 注释）

---

## 它是怎么做到的

不是重新实现西门子的文件格式，而是**驱动官方引擎**：

```
AI 写 STL 文本
   ↓
smart-engine.exe（32 位子进程）
   ↓ LoadLibraryEx
executive.dll / storeretrieveverify.dll / datamanagers.dll
   ↓ PRJ_Import → TAB_Insert+DB_SetBlock → SYM_* → POU_CompilePou → PRJ_SaveAs
.smart 工程文件
```

所以格式正确性、编译正确性、交叉引用、LAD 网格全部由西门子自己的代码保证。

**关键发现**：`PRJ_Import` 导入 STL 时，引擎会自动把每个网络编译成 LAD 网格并落盘——**不需要单独写 LAD 生成器**。

---

## 安装

```bash
dsh plugin add dsh-plc-smart
```

或者手工：把本目录放进 `<profile>/node_modules/dsh-plc-smart`，然后在 `cordis.yml` 里加：

```yaml
- id: plc-smart
  name: dsh-plc-smart
  config:
    installDir: 'D:\\smart200'   # 可选，默认自动探测
```

### 前置条件

| 项 | 说明 |
|---|---|
| **STEP 7-Micro/WIN SMART** | 必须装。默认找 `D:\smart200`，也探测 `C:\Program Files (x86)\Siemens\STEP 7-MicroWIN SMART` |
| **Python**（可选） | 只用于只读校验器 `plc_check`。不装也能用 `plc_build` |
| **Windows x86** | 引擎 DLL 是 32 位，插件已经内置了 32 位的 `smart-engine.exe`，你不需要装 VS |

---

## 给 AI 用的三个工具

### `plc_build`

把 STL 文本编译成 `.smart`。

```jsonc
{
  "awl": "ORGANIZATION_BLOCK MAIN:OB1\nTITLE= Pump\nBEGIN\nNetwork 1 \nLD I0.0\n= Q0.0\nEND_ORGANIZATION_BLOCK\nDATA_BLOCK DB1\nTITLE= Settings\nBEGIN\nVW0 1500\nEND_DATA_BLOCK\n",
  "out_path": "E:\\work\\pump.smart",
  "inline": false
}
```

返回：

```json
{
  "ok": true,
  "path": "E:\\work\\pump.smart",
  "bytes": 8549,
  "errorCount": 0,
  "networkCount": 3,
  "dbCount": 1,
  "symbolCount": 5,
  "errors": [],
  "dbErrors": []
}
```

失败时 `errors` 里是**中文编译错误原文**，模型可以据此自纠：

```json
{
  "ok": false,
  "errors": [
    { "code": "0xA0000020", "text": "程序段 1，行 1，错误 32： 指令操作数的语法非法." }
  ]
}
```

### `plc_check`

纯 Python 只读校验器，**不依赖引擎**，直接解析 `.smart` 容器：

```jsonc
{
  "path": "E:\\work\\pump.smart",
  "pous": ["MAIN", "SBR_0"],
  "dbs": ["DB1"]
}
```

```
OK    pou  MAIN
OK    pou  SBR_0
OK    db   DB1
all 3 check(s) passed
```

为什么要它：**S7-200 SMART 的编译器不校验 `DB3.DBW0` 里 DB3 是否存在**，写错了也照样通过。这个校验器补上这个洞。

### `plc_export`

把已有的 `.smart` 反编译回 STL 文本。这是「改别人给的工程」的唯一入口：

```jsonc
{
  "path": "E:\\work\\existing.smart",
  "out_path": "E:\\work\\existing.awl"   // 可选，同时另存
}
```

```json
{
  "ok": true,
  "exitCode": 0,
  "bytes": 8549,
  "length": 612,
  "outPath": "E:\\work\\existing.awl",
  "awl": "ORGANIZATION_BLOCK MAIN:OB1\nTITLE= Pump\nBEGIN\n..."
}
```

导出的文本里含全部 POU 与全部 DB（正文 + 注释），**可以直接喂回 `plc_build`**。
典型闭环：`plc_export` → 读 → 改 → `plc_build` → `plc_check`。

> 编码：引擎对输入按 BOM → 严格 UTF-8 → GBK 顺序探测，导出一律 UTF-8（无 BOM）。
> 所以中文注释在两条方向上都能无损往返。

---

## STL 写法要点

完整指令表见 [`docs/STL_SUPPORTED.md`](docs/STL_SUPPORTED.md)（90 条候选 / 86 条实测可用）。

最容易踩的几个坑：

| 坑 | 正确写法 |
|---|---|
| 用 IEC 风格助记符 | S7-200 是紧凑写法：`+I VW0, VW4` 不是 `ADD_I VW0,VW2,VW4` |
| `S`/`R` 不带计数 | **会崩编译器**，必须 `S Q0.0, 1` |
| 引用 DB 写成 `DB1.VW0` | 必须 `DB1.DBW0`（配 MOVW）/ `DB1.DBB0`（MOVB）/ `DB1.DBD0`（MOVD） |
| `FILL_N` | 不可用，用 `FILL VW0, VW10, 10`（源, 目标, 个数） |
| `READ_RTC` | 用 `TODR` |
| `B_I` / `I_B` | 用 `BTI` / `ITB` |
| `VAR_INPUT` 每行没分号 | 必须 `IN1 : INT ;` |

### 符号表写法

```
SYMBOL_TABLE
Start_1	I0.0	BOOL	Start pushbutton
Pump_1	Q0.0	BOOL	Pump output
Speed_SP	VW100	INT	Speed setpoint
END_SYMBOL_TABLE
```

（名字、地址、类型、注释之间用 **Tab** 分隔。）

---

## 配置项

| 键 | 默认 | 说明 |
|---|---|---|
| `installDir` | 自动探测 | STEP 7-Micro/WIN SMART 安装目录（需含 `executive.dll` 与 `template.smart`） |
| `dataDir` | 插件自身目录 | 放 `engine/smart-engine.exe` 与 `lib/smartcheck.py` 的地方 |
| `python` | `python` | 校验器用的解释器；也可用环境变量 `PLC_SMART_PYTHON` 覆盖 |

---

## 已知边界

| 能力 | 状态 |
|---|---|
| STL → `.smart`（86 条指令） | ✅ |
| LAD 梯形图 | ✅ 导入 STL 时引擎自动生成 |
| 数据块 DB（含初值、编译校验） | ✅ |
| 符号表 | ✅ |
| 中文编译错误回传 | ✅ |
| `.smart` → STL 导出 | ✅ |
| **标准库指令**（Modbus / USS / Sinamics） | ❌ 三条加载路径全部失败，需用原生指令自实现 |

标准库的结论与排查过程见 [`docs/LAD_FINDINGS.md`](docs/LAD_FINDINGS.md)。

---

## 容器格式说明

引擎 `PRJ_SaveAs` 产出的 `.smart` 是 **SH3** 容器（`SH3\0` + `R02.04.00.00` + zlib@0x70），MWSmart 原生模板是 **DEM** 容器（`DEM\0` + zlib@0x44）。两种都能被 MWSmart 正常打开。

校验器两种都认。

---

## 许可

MIT。本插件不包含、不再分发任何西门子文件；运行时调用的是你本机已安装的 STEP 7-Micro/WIN SMART。
