---
type: Reference Note
title: MicroWIN DLL 能力全景 —— 12 个 DLL / 16 个可调家族的实测可用性
description: 自起 32 位宿主 LoadLibraryEx 调 MicroWIN SMART 的 DLL,逐个家族实测后的可用性分级。核心结论:DEV_ 设备能力族完整可用且已在生产使用;PRJ_/POU_/SYM_ 读取侧可用;DB_ 数据块可全文读写并落盘、TAB_ 可枚举工程对象、POU_ 块注释与网络注释可读可写可落盘(写入时 title 会被并入 comment);POU_IsValidNet 在我们的宿主里对任何 AWL 恒报有效(无判别力);XREF_ 计数恒 0;梯形图/STL 逻辑读回经 P88–P97 穷举后确认全线不可用(反编译能写进内存但没有任何 API 能取成文本);PRJ_Export、WIZ_GetAddressDetailsFromOpString、SYM_InsertSymbol 调不通。
tags: [dll, api, capability, probe, reverse, executive, storeretrieveverify, xref, dev]
generated: { by: reference_agent/dsh, at: 2026-12-10T05:30:00Z }
verified: { by: reference_agent/dsh, at: 2026-12-10T05:30:00Z }
status: machine-confirmed
sources:
  - id: probe
    resource: project:microwin-dll-probe
    title: 自起 32 位探针 _sb/P40.cs–P98.cs,日志 _sb/work/p40.log–p98_*.log
    author: reference_agent/dsh
  - id: exports
    resource: project:microwin-dll-exports
    title: PE 导出表全量 _sb/work/exports_all.txt(6008 行) + 去重短名 _sb/work/api_names.txt(1051 行)
    author: reference_agent/dsh
  - id: install
    resource: project:microwin-install
    title: STEP 7-MicroWIN SMART 安装目录 D:\\smart200
    author: human:owner
---

# MicroWIN DLL 能力全景

`platform/device-caps.mjs:10` 与 `:35` 引用本卡(说明 `DEV_` 能力从哪里来、为什么可信)。那些位置改口径时,先改本卡,再改代码。

**所有结论都来自我们自己的探针**,不是逆向推测。探针 = 自起 32 位 .NET 进程 `LoadLibraryEx` + `GetProcAddress` 调 DLL,**不注入 MicroWIN 主窗口**,不依赖 GUI 已安装运行。

---

## 1. 宿主口径(复现本卡任何一条都要先满足这些)

| 项 | 值 |
|---|---|
| 位数 | **必须 32 位**(`csc.exe /platform:x86`);64 位进程直接加载失败 |
| 线程区域 | `SetThreadLocale(0x804)`;COM 用 `CoInitializeEx(NULL, 0)`(MTA)或 `2`(STA),**两种对结论无差别** |
| 搜索路径 | `SetDllDirectory(D:\\smart200)` + `Environment.CurrentDirectory = D:\\smart200` |
| 加载标志 | `LoadLibraryEx(路径, 0, 0x8)`(`LOAD_WITH_ALTERED_SEARCH_PATH`) |
| 加载顺序 | executive → regmgr → evtmgr → Res409 → res404 → res804 → Interface Classes → systemdata → compilers → datamanagers → objectmanagers → storeretrieveverify |
| MFC CString | `mfc140.dll` **序号 310** 是构造器(`GetProcAddress(GetModuleHandle("mfc140.dll"), (IntPtr)310)`),手工造 16 B 对象 |
| 启动 | `SYS_CreateCOMServers("MWSMART")` 再 `PRJ_Open(prj,"","",prj)` |
| ⚠️ 初始化陷阱 | **DEV_ 在「从未调用过 PRJ_Open」的进程里会直接崩**;不打算读工程也必须先 `PRJ_Open` 一次(可以传不存在的路径,只为初始化) |
| ⚠️ 落盘陷阱 | 加载 MicroWIN DLL 后**往 %TEMP% 或 D:\\smart200 写文件会抛未捕获异常**,连日志都写不出来(stderr 只剩「无法打印异常字符串」)⇒ 结果必须走 **stdout**,或写到进程自身目录 |

> 导出名是 MSVC 修饰名,`GetProcAddress` 必须传**完整修饰名**(含 `?…@@YGJ…@Z`)。短名清单见 `_sb/work/api_names.txt`,完整名见 `_sb/work/exports_all.txt` 或 `_p/q*.py` 的 PE 解析。

---

## 2. 12 个 DLL 与导出规模

| DLL | 导出数 | 说明 |
|---|---|---|
| Interface Classes.dll | 7236 | COM 接口基类(Retrieve/Store/Factory/GetClassInfo 一族),不直接当 API 用 |
| systemdata.dll | 4513 | 系统数据对象(GetAt/Empty/QueryBase/RenumberCall) |
| libcrypto-1_1.dll | 4397 | OpenSSL,与本项目无关 |
| datamanagers.dll | 3980 | 数据管理器 |
| storeretrieveverify.dll | 3536 | **MWStore/MWRetrieve 单例在这里**;`?POU_/`_`TXT_/`_`SYM_/`_`DB_/`_`VAR_/`_`LAD_/`_`FBD_` 的 ThisCall 版本 |
| objectmanagers.dll | 3028 | 对象管理器 |
| **executive.dll** | 3119 | **自由函数版 API 主力**:`?PRJ_ COM_ WIZ_ CHT_ POU_ GRID_ TAB_ DEV_ SYM_ TXT_ XREF_ VAR_ TREE_ SYS_` |
| compilers.dll | 2687 | 编译器对象 |
| libssl-1_1.dll | 495 | OpenSSL,无关 |
| regmgr.dll | 27 | 注册表/字体/颜色(ResMgr 5 个),无关 |
| evtmgr.dll | 17 | 全部 `LOG_` 前缀 |
| PnPlanner.dll | 3 | C 导出,无关 |
| MWSmart404/804.dll、res404/804.dll、Res409.dll | **0** | 纯资源 DLL,无导出 |

合计 17 个文件 33038 个导出(`_sb/work/exports_all.txt`)。**真正要用的不到 60 个。**

---

## 3. 16 个可调家族(去重后,跨 DLL)

| 前缀 | 条数 | 归属 | 现状 |
|---|---|---|---|
| `PRJ_` | 206 | executive + storeretrieveverify | 打开/导入/保存可用,导出不可用 |
| `COM_` | 100 | 两者 | **离线无判别力**(§5 C4):在线类统一 `0xA0188007`;仅 `IsConnected` 可安全调,未 `PRJ_Open` 即调会 AV |
| `POU_` | 83 | 两者 | 枚举可用;**块注释与网络注释可读可写可落盘**(§4 A4);校验判据 `IsValidNet` 无效 |
| `CHT_` | 74 | 两者 | 计数/行数可读,`CHT_GetRow` 一调即崩,见 §5 C |
| `DB_` | 74 | storeretrieveverify | **全文读写可用,可新建数据块并落盘**,见 §4 A2 |
| `WIZ_` | 74 | 两者 | 两可用一不可用,见 §5 |
| `TXT_` | 59 | 两者 | **文本读回全线不可用**(§5 C2);反编译后行数对但取不回指令行 |
| `SYM_` | 57 | 两者 | 建表/命名可用,**按行读写不可用** |
| `FBD_` | 56 | 两者 | **不投入**(§5 C5):8 条全是格子交互入口,无编译/读回入口 |
| `LAD_` | 51 | 两者 | 只能拿到成功码,拿不到网格;`LAD_OpenPOU` 返 `0xA0130001`、`LAD_GetPOUDimensions` 返 `0xA00007D2`;`LAD_GetNetworkDimensions` 恒 `0xA00007D3` 且连调会死进程 |
| `GRID_` | 43 | executive | 成功码 `0x0` 但输出缓冲不写(仍 `0xCDCDCDCD`),见 §5 C |
| `TAB_` | 43 | executive | **可枚举全部工程对象**,见 §4 A3 |
| `DEV_` | 41 | executive | **完整可用,已在生产使用** |
| `XREF_` | 25 | 两者 | 调用成功但**计数恒 0**,无数据 |
| `VAR_` | 22(store 侧 23) | 两者 | 行数可读(4),`VAR_GetRow` 一调即崩 |
| `SYS_` | 12 | executive | `CreateCOMServers`/`ReleaseCOMServers`/`IsOperandValidRange` 可用 |

---

## 4. A 级 —— 可用,且已在生产链路里用

| 能力 | 关键符号 | 用途/证据 |
|---|---|---|
| 设备能力基线(41 个) | `?DEV_Get*` / `?DEV_Is*` | `platform/device-caps.mjs` → `platform/dll/devicecaps.exe`(源码 `platform/tools/P60.cs`) |
| 打开工程 | `?PRJ_Open@@YAJABV?$CStringT…@@Z`(4 参:prj/空/空/prj) | 一切的前提 |
| 导入 AWL | `?PRJ_Import@@YAJPBDPAG@Z` | 返回 0 = 导入成功 |
| 保存 | `?PRJ_Save@@YAJXZ` / `?PRJ_SaveAs@@YAJPBPD@Z` | |
| 建 I/O 符号表 + 命名 | `?SYM_CreateIOSymbolTable@@YAJAAVMW_ID@@@Z` / `SYM_InsertRow` / `SYM_SetName` | G55/G58/G59,已上机通过 |
| POU 枚举 | `?POU_GetCount@@YGJ…` / `?POU_GetId` / `?POU_FindPouByName` / `?POU_GetNetCnt` | 见 §6 的 type 码 |
| POU 元数据 | `?POU_GetName@MWRetrieve@@QBEJ…`(ThisCall,`MWRetrieve*` 单例偏移 `0x8A42C`) | 返回 `MAIN` 等 |
| 地址→字符串 | `?WIZ_GetOpStringFromAddressDetails@@YGJ…` | 唯一可用的地址构造方向 |
| V 区越界判定 | `?WIZ_IsVMemoryUseWithinDeviceLimit@@YGJHHAAH@Z` | 100/6000 判可、7000 判否 |
| 库内存核对 | `?XREF_VarifyLibMemoryOverLop@@YGJAAG@Z` | 返回 0 |

### `DEV_` 实测值(与工程无关、与 CPU 型号无关)

四组对照(DEM 模板 ST40 / SH3 真程序 SR60 / 改成 SR20 的模板 / `PRJ_Open` 失败的进程)**逐项完全相同**:

```
GetVMemBytes 24576        GetMMemBytes 32          GetIMemBytes 1280
GetQMemBytes 1280         GetAIMemBytes 112        GetAQMemBytes 112
GetOnBoardAIMemBytes 0    GetOnBoardAQMemBytes 0   GetNumRetentiveMemBytes 12288
GetLadMemWords 30720      GetMaxSubroutines 128    GetMaxInterruptRoutines 128
GetNumHSCs 6              GetNumPorts 2            GetNumRecipes 0
GetTotalPIDs 16           GetLinearPTOClockSpeed 200
GetNumDataLogsAndMaxRecordSize 4 / 203            GetNumHSCModes(hsc=0) 16
```

41 个 `DEV_Is*` 里**只有 `DEV_IsLinearPTOSupported = 0`**,其余(Start/Stop/Upload/Download/Force/MultipleScan/DST/DataBlock/ExecutionStatus/STLStatus/ReadVar/WriteVar/WriteMC/AutoTune/PowerupReset/ResetScan/ReadTOD/WriteTOD/WriteAnyMode…)全 1。`DEV_GetSMemBytes` **不存在**这个导出。

⇒ 派生结论:`V 上限 = GetVMemBytes/4 − 1 = 6143`;M ≤ 31 与 `GetMMemBytes = 32` 一致 —— **别在代码里写死区容量,查 DEV_**。

### A2. `DB_` 数据块 —— 全文读写 + 新建 + 落盘(★ 本卡最重要的新增能力)

`DB_` 是 **storeretrieveverify.dll 的 `MWStore` ThisCall 一族**(executive.dll 只有 2 个,不够用)。整条链路已跑通并落盘验证:

| 步 | 符号 | 实测 |
|---|---|---|
| 1 | `?TAB_GetCount@@YAJABW4MW_IDType@@AAG@Z`(executive,type=5000) | `0x0` n=**2** |
| 2 | `?TAB_GetId@@YAJABW4MW_IDType@@GAAVMW_ID@@@Z`(type=5000, idx) | `0x0`,id = `CDCDCDCD 88130000 0000CDCD 01000000` |
| 3 | `?DB_GetLineCnt@MWStore@@QBEJABVMW_ID@@AAH@Z` | `0x0`,DB[0] **115** 行 / DB[1] **23** 行 |
| 4 | `?DB_GetLine@MWStore@@QAEJABVMW_ID@@HAAV?$CStringT…@@Z` | `0x0`,逐行文本(GBK) |
| 5 | `?DB_SetLine@MWStore@@QAEJABVMW_ID@@HABV?$CStringT…@@Z` | `0x0`,回读确认生效 |
| 6 | `?DB_InsLine@MWStore@@QAEJABVMW_ID@@HH@Z`(row, cnt) | `0x0`,**115 → 116 行** |
| 7 | `?DB_Insert@MWStore@@QBEJABW4MW_IDType@@AAVMW_ID@@@Z`(type=5000) | `0x0`,**新建数据块**,`TAB_GetCount` 2 → 3,新块 6 行 |
| 8 | `?PRJ_SaveAs@MWRetrieve@@QBEJABV?$CStringT…@@Z` | `0x0`,文件真的生成(38038 B / 38058 B / 38168 B) |

- **写入必须走 `MWStore`(偏移 `0x8A430`),读单例是 `MWRetrieve`(偏移 `0x8A42C`)** —— 两个单例指针都从 `executive.dll` 模块基址直接读,`GetProcAddress` 拿导出符号恒得 `00000000`。
- 落盘后用 `PRJ_Open` 重新打开新文件回读,第 0 行 = `VW112  99                          //p81write` ⇒ **写入真的进了工程文件,不是内存假象**。
- ⚠️ `DB_SetName` 返 `0xA000072E`(改名失败);新块仍能加行、能存,只是名字改不了。
- ⚠️ 读回的每行文本**会重复拼接一遍**(`//数据页注释//数据页注释`)。`DB_GetLineLen` 恒返 `0x0` 但出参值正确(2 / 24 / 142 / 98 / 102 / 86 字节)。语义不受影响,但解析时要防重复。
- ⚠️ 该 MFC `CString` 布局实测是 `{char* m_pszData; int m_nLength; int m_nAllocLength; …}`(16 B);`MakeCS` 必须用 `mfc140.dll` 序号 310 构造器造,不能传托管 `string`。

### A3. `TAB_` 页签 —— 工程对象全枚举

`TAB_GetCount(type)` / `TAB_GetId(type, idx)` / `TAB_GetName` / `TAB_GetProperties` / `TAB_Insert` / `TAB_Delete` / `TAB_Move` / `TAB_Copy` / `TAB_Paste` 全在 **executive.dll**,签名都是 `ABW4MW_IDType`(**type 按引用传指针**,不是整数!传整数会静默返回未写的 `-12851`)。

- type=**3000** 用户符号表 / **3001** POU 与 I/O 符号表 / **4000** 图表(CHT) / **5000** 数据块(DB)。
- ⚠️ `TAB_GetName` 的 **executive 版可用**;`?TAB_GetName@MWRetrieve@@…` 在 storeretrieveverify 里**不存在**(`GetProcAddress` 返 `0xFFFFFC19` 占位,不判空就会调空指针)。

### A4. `POU_` 注释与标题 —— 块注释/网络注释可读可写可落盘(★ P85/P86 打通)

工程里的「块注释」和「网络注释」是**纯文本资产**,现在可以整批读出来、改完写回去、存盘并重开验证。P83 曾误判为「全空」,根因是 **`CString` 出参的 `m_nLength` 恒 0**,必须走指针读(见 §7 规则 10)。

| 能力 | 符号 | 实测 |
|---|---|---|
| 读块注释 | `?POU_GetComment@@YAJABVMW_ID@@AAV?$CStringT…@@Z`(executive, Cdecl) | `0x0`,多行原文完整 |
| 写块注释 | `?POU_SetComment@MWStore@@QAEJABVMW_ID@@ABV?$CStringT…@@Z`(ThisCall, `MWStore`=`0x8A430`) | `0x0`,回读生效 |
| 读网络注释 | `?POU_GetNetComment@@YAJABVMW_ID@@GAAV?$CStringT…@@Z` | `0x0`,8/8 网全有 |
| 写网络注释 | `?POU_SetNetComment@@YAJABVMW_ID@@GABV?$CStringT…@@Z` | `0x0`,回读生效 |
| 读网络标题 | `?POU_GetNetTitle@@YAJABVMW_ID@@GAAV?$CStringT…@@Z` | `0x0` 但**恒空**(真工程不用 title) |
| 写网络标题 | `?POU_SetNetTitle@@YAJABVMW_ID@@GABV?$CStringT…@@Z` | `0x0`,内存可见,**但不落盘** |
| 块标题 | `?POU_GetTitle@MWRetrieve@@QBEJABVMW_ID@@G**A**AV?$CStringT…@@Z` | 带 `G`(`ushort net`)参数;按无参签名调**会崩**,按带 G 调返 `0x0` 值恒空 |

**★ 存储模型(实测,决定怎么写):网络只有 comment 一个字段,title 是运行时视图。**
P86 给 MAIN 的 net2 写 `title='TT2'` + `comment='CC2'` 后 `SaveAs`,重开读回是 **`net2 comment = 'TT2\nCC2'`、title = ''**。⇒ **写注释时不要碰 title**,否则你的标题会以一行文本的形式混进注释开头。§7 规则 11。

**★ 落盘验证(真实工艺 中央供料 q1.smart,MAIN 8 网 + 11 个子程序)**
- 读:块注释 `中央供料系统基础工艺程序 / 2主风机，1备用风机 / 风机1——8膜片阀——8截料阀 / 风机2——8膜片阀——8截料阀`(多行原样);网络注释 8 网全有(`时钟读写`/`初始化`/…);子程序 `INPUT_TABLE` 18 网、`CUR_0` 12 网等 11 个全可读。
- 写:改 MAIN net2 注释 + 子程序[0] 块注释 → `PRJ_SaveAs` `0x0` 生成 37981 B → `PRJ_Open` 重开,**两处修改都在**,其余 82 个网络的注释一字未变。

**⚠️ 与生产链路的边界**:本能力只覆盖**注释文本**。网络的**梯形图逻辑**仍读不回来(§5 C:`GRID_`/`LAD_`/`SIT`/`TXT_` 全灭)⇒ 可以「读注释 + 改注释」,不能「读程序」。

---

## 5. B/C 级 —— 能调,但没有判别力 / 调不通

### B1. `POU_IsValidNet` 恒报有效(★ 重要,与外部资料冲突)

两版都试过,结论一致:

| 版本 | 修饰名 | 调用 | 结果 |
|---|---|---|---|
| 自由函数 | `?POU_IsValidNet@@YAJABVMW_ID@@GAAH@Z` | StdCall | 82 个网络全 `out=1` |
| MWRetrieve | `?POU_IsValidNet@MWRetrieve@@QBEJABVMW_ID@@GAAHW4LANGUAGE@@@Z` | ThisCall | lang=0 全 1;**lang=1 全 0** |

- `GetProcAddress` 两版都拿得到(自由版 `0x651E4580`,MWRetrieve 版 `0x0644D4A0`)—— gotchas.md:2152 的「开工前置」是满足的,**但拿到了也没用**。
- 越界语义正确:net = cnt / cnt+1 / 999 两版都返 `0xA00007D3` 且不写 out。
- **11 条坏样本矩阵**(正常对照 / 未定义符号 / 未知助记符 / 缺操作数 / 超范围地址 / `_NETR` / 类型不匹配 / 双线圈 / 空网络 / 未定义子程序 / 语法垃圾)**在两个工程上全部返回 1**。
- 逐条排除了三个成因:①不是「编译没跑」—— 在 `CompilePous` 返回 0 的 dev_tpl 上照样全 1;②不是「不在编辑器态」—— `POU_SetProgramEditing(1)` 后 `IsProgramEditing` 确实变 1,结果不变;③不是「文本没进引擎」—— `TXT_OpenPou` 成功但 `TXT_GetLineCnt` 恒 `0xA00007DD`。
- **差异只能来自运行环境**:外部资料(Smart200MCP)记的是「坏样本命中 9/9、好样本 0 误报」,但他们是**注入已安装的 MWSmart 主窗口**;我们是自起宿主 `LoadLibraryEx`。
- ⇒ **不许把 `IsValidNet` 当校验判据,也不许照抄别人的命中率。** 要判网络有效性,只能自建 STL 解析器或走真实 MicroWIN。

### B2. 编译/索引

- `?POU_CompilePous@@YGJAAG0H@Z`:同一 SH3 真程序 `q1.smart` 返 `0x80010105`(`RPC_E_SERVERFAULT`),DEM 模板 `dev_tpl.smart` 返 0 —— **返回值与网络好坏无关**。
- `POU_CompilePou` 同上;`POU_PostCompile` 恒 0。
- `XREF_` 25 个:`SetCurrentPou`/`Clear`/`GetNumberReferences` 等 hr 全 0,但 `GetNumberReferences` **恒 0**;`SetTimeStamp` 能把 `IsXrefCurrent` 从 0 翻到 1,**索引仍是空的**。
- `PRJ_LoadInstructionLibs` 返 0(指令库已加载),不改变上述任何结论。
- STA/MTA 无差别。
- ⇒ **交叉引用/双线圈检查拿不到引擎数据**,只能自研。

### C. 调不通 / 会挂(踩过的,别重试)

| 符号 | 症状 |
|---|---|
| `?PRJ_Export@@YAJVMW_ID@@PBD@Z` | 恒 `0xA00003E8`,回导出文件不生成 ⇒ **往返比对路线不存在** |
| `?WIZ_GetAddressDetailsFromOpString` | 恒 `0xA000070C`,输出结构全是 `0xCDCDCDCD` ⇒ **字符串→地址方向不可用**,只有 地址→字符串 单向 |
| `?WIZ_FindNextUnusedMemoryRegion` | `SEHException`(外部组件发生异常) |
| `?SYM_InsertSymbol` / `SYM_GetRow` / `SYM_GetNumberRows` | `0xA0000967`;`CreateUndefinedSymbolTable` 返 `0xA0000973`;行数读 `-1`;硬调会崩 ⇒ **按行读写符号表这条路走不通**(与 G52/G54 同源) |
| `?PRJ_ValidateProjectFile` | 未开工程直接调 → **进程崩** |
| `?TXT_GetLineCnt@MWStore` | 恒 `0xA00007DD` |
| `?CHT_GetRow@@YAJABVMW_ID@@GAAUCHT_ELEMENT@@W4CHT_REFRESH_TYPE@@@Z` | 计数/行数正常(1 个图表 / 5 行),取行**一调即崩** |
| `?GRID_GetPOUDimensions@@YAJVMW_ID@@PAE@Z` | 返 `0x0` 但输出缓冲**一个字节都不写**(仍 `0xCDCDCDCD`);把 id 首 4 字节清零后重试结果相同 |
| `?LAD_GetPOUDimensions@MWRetrieve@@QBEJVMW_ID@@PAE@Z` | 按值传 `0x0` 不写数据;按引用传 `0xA00007D2` ⇒ **成功码不可信** |
| `?POU_GetSITRow@@YAJABVMW_ID@@GGAAUSYM_ELEMENT@@@Z` | 行数正常(net0 = 1),取行**一调即崩**;1 MB 缓冲、越界 row、先进编辑器态都救不了 ⇒ 是解引用 `SYM_ELEMENT` 内部指针 |
| `?VAR_GetRow@@YAJABVMW_ID@@GAAUVAR_ELEMENT@@@Z` | 行数可读(4),取行**一调即崩**,与 `SYM_GetRow` 同因 |
| `?LAD_GetNetworkDimensions` | 恒 `0xA00007D3`,连调两三次进程死 |
| `POU_GetTitle` | **executive.dll 里没有这个导出**(只有 storeretrieveverify 的 MWRetrieve 版)⇒ `GetProcAddress` 返 NULL,不判空就 `ArgumentNullException`。★ 修正(§4 A4):MWRetrieve 版带 `G`(`ushort net`)参数,`?POU_GetTitle@MWRetrieve@@QBEJABVMW_ID@@GAAV?$CStringT…@@Z`,按无参签名调会崩;按带 G 调返 `0x0` 但**值恒空**(真工程不用 title) |


### C2. 梯形图/STL 逻辑读回 —— 穷举后全线不可用(P88–P97)

**这是本卡最贵的一条结论:反编译能把行写进内存,但没有任何 API 能把指令行取成文本。** 路线是 `?g_StlCompiler@@3VMW200StlCompiler@@A`(compilers.dll 的全局实例)+ `?ReverseCompileNetwork@MW200StlCompiler@@QAEJABVMW_ID@@GHHH@Z`(返 `0x0`)—— 之后 `TXT_GetLineCnt` 从 `0xA00007DD` 变成 `0x0` 且行数正确(q1 的 MAIN:net0=3 / net1=2 / net2=3 / net3=21 / net5=49 …),**证明行确实生成了**。但取回端全灭:

| 取回路线 | 符号 | 实测 |
|---|---|---|
| 逐行文本(store) | `?TXT_GetLine@MWStore@@QBEJABVMW_ID@@GHAAV?$CStringT…@@H@Z` | **0/3 行成功**;加 `SetViewReady(1)` / `TXT_Format` / `TXT_DivNetwork` / 重复 RCN / `OpenPou` 前置后仍 0/3 |
| 指令行元数据 | `?TXT_GetInstID@MWStore@@…` / `?TXT_IsOperand@@…` | 恒 `0x80010105`(`RPC_E_SERVERFAULT`),出参 `-1` / `0` |
| 整网文本 | `?TXT_GetLines@@YAJABVMW_ID@@GHAAVMWClrString@@@Z` | 构造好 `MWClrString` 后调用 → **进程直接退出**,无 stderr |
| 行渲染 | `?TXT_RdrLine@MWStore@@IBEJABVMW_ID@@ABVMWLineElement@@…@Z` | `0x80010105`,文本空 |
| 数据管理器 | `?g_TxtDataMgr@@3VMWTxtDataMgr@@A` + `?GetLine@MWTxtDataMgr@@QBEJABVMW_ID@@GHAAPBVMWLineElement@@@Z` | `0x0`,**能拿到真实 `MWLineElement` 指针**(如 `0x06BEE300`,vtbl `0x0F45DE1C`) |
| 行元素取值 | `?GetLine@MWLineElement@@QBEGXZ` / `GetLineOffset` / `GetIllegal` / `GetValid` / `GetStk0..3` / `GetNHxAscii` | 返回值是**垃圾**(`0x65F0000` 之类,不是指令号),其余全 0 |
| `MWString` 出参 | `?GetLine@MWTxtDataMgr@@QBEJABVMW_ID@@GHAAVMWString@@@Z` | **调用即崩进程** |
| 行校验 | `?ValidateLine@MWTxtDataMgr@@QBEJABVMW_ID@@GHAAVMWOutFlags@@@Z` | **调用即崩进程** |
| 编辑器态组合 | `LoadInstructionLibs` + `OpenPou` + `SetViewReady` + `PrepPouForEditor` / `PrepPousForEditor` / `SetProgramEditing(1)` | 前三档全 `0x80010105`;第四档**进程退出** |
| 网格 | `?LAD_OpenPOU@MWRetrieve@@QAEJVMW_ID@@G@Z` / `?LAD_GetPOUDimensions@MWRetrieve@@QBEJVMW_ID@@PAE@Z` | `0xA0130001` / `0xA00007D2`,缓冲不写 |

- `TREE_GetInstructionTooltip(instId)` 返 `0x0` 但两个出参串**全空**,救不了指令名。
- `SYS_SetMnemonic` 可设助记符风格,不改变上述任何结果。
- ⇒ **要读回逻辑,只能自建 STL 解析器,或走真实 MicroWIN。别再在 DLL 上投时间。**

### C2.1 结论落地:读回改走纯 Node 解析器 `lib/smart-read.mjs`(2026-12-10)

DLL 判死之后,读回能力落在**不依赖 DLL 的容器/字节解析器** `lib/smart-read.mjs`(434 行,解码算法改写自 dsh-plc-decode v0.3.2,MIT)上。它在 `SH3\0` 容器上 `inflateSync(raw.subarray(0x70))` 后直接扫 0x0D 名记录与指令盒头,**不需要任何 MicroWIN 进程**。

| 能力 | 实测结果 |
|---|---|
| 块清单 | 真实工艺工程 **12–26 块**全出(`MAIN`/`INPUT_TABLE`/`CUR_0..CUR_15`/`I_O`/`write_RTC`/`初始化` …);389 个 `.smart` 全库去重块名 37 个,无噪声、无重名 |
| 指令名 | **读不到** —— 字节流里不带指令名,盒名住在独立名字表(`MOV_W` @0x3664 前后全是 0、周边 300 字节无槽头)。旧版统计的「有名记录 骅国 128 / 天海 393」是名字表条目被当成了指令记录,`records[].instr` 恒 `?`(gotchas **G67**) |
| 子程序调用 | 内嵌块名可读(骅国 19 条 / 中央供料 18 条:`write_RTC, read_RTC, AUTO_RUN, INPUT_TABLE, CUR_0, CUR_1`) |
| 操作数 | 中央供料 1097 条记录里 888 条带操作数(区码 + 类型 + 地址);**常数(立即数)区 `0x400` 也解析**(`K0`/`K4` …),计入后未知区从 18.3% 降到 5.5–7.3%(gotchas **G61**);再补 blockStreams 的 AREA 白名单校验降到 1–3 条(**G62**),最后按「合法地址必落地址空间」加 `MAX_OP_VAL=0xFFFFF` 越界校验**清零**(**G65**);记录切分改按操作数槽头 `flag=0x07` 起一条、`0x0f` 归上一条,五样本 `records[].operands` 总量与 `blockStreams[].ops` **逐条相等**(gotchas **G67**) |
| 符号表 | `userSyms` / `sysSyms` 可读(`SYMS_START=0x64600` 一带,另有 `findSymRange` 动态兜底) |
| 数据块(DB) | `readSmartDataBlocks()` 读回**页名 / 地址 / 初值 / 注释**(§C2.2);五样本 124/124、268/268、208/208、208/208 全出,**注释 100% 覆盖**(编号页末条两位数的变长坑见 gotchas **G64**) |

首测踩的三个坑(块名只认中文 / 块区间被 `SYMS_START` 截断 / 中文兜底把符号名当指令名)与修法见 [gotchas.md](gotchas.md) **G60**;回归测试 `processes/中央供料/test/smart-read.test.mjs` 已补 2 条断言(块清单含 ASCII 块名、每块 ops 非空)。

### C2.2 数据块(DB)读回 —— 纯 Node 同样打通(2026-12-10)

DLL 侧的 `DB_GetLine`(P73)读得动的数据块,**纯 Node 也读得动**,而且比 DLL 更准(不需要 32 位宿主、不需要 `PRJ_Open`)。入口 `readSmartDataBlocks(input)` → `[{ name, values:[{ addr, type, value, comment, name }] }]`;CLI 是 `node tools/db-read.mjs <file.smart> [--all|--txt out.txt|--json]`。

字节判据(全部实测,别再猜):

| 结构 | 形态 | 要点 |
|---|---|---|
| 页名记录 | `05 00 <nameLen:u16LE> <名 GBK>` 后跟 ≥8 个 `00` | 每页值表区间 = **本页名起点 → 下一页名起点**(末页到文件尾)。**不要硬编码 `0x74000`** —— 换工程就失效 |
| 值条目 | `02 00 <type:1> 10 00 00 00 <addr:u32LE>` | 值在同条目后面**最近一个 `02 01`** 之后(向后搜 50 字节内) |
| 文本表(注释源 A) | `<id:u16LE> 02 02 <u32> 00 <len:u16LE> <text GBK>` | len 在 `i+9`、正文从 `i+11` 起;**两张页的 id 都从 7 起独立编号 ⇒ 必须按页分段建表**,全局一张会整页串号 |
| 定义行(注释源 B) | `02 00 <nameLen> <名> 00 01 02 00 <type> <area:u32> <addr:u32> <f13> <f17> 00 <cmtLen> <注释>` | 名字用 `subarray` 切(按 u8 会截断成「过渡�」);定义行常缺前缀,只作兜底 |
| 字节页(type=2) | `01 <ASCII 字符> <id+1:u16LE>` 紧贴 `02 01` 之前 | 值不是 u32 而是字符,靠这一条区分 |

**与 DLL 基准逐条比对(决定性)**：基准 `_sb/work/db_q1.txt`(P73 `DB_GetLine` 导出)对 `_sb/work/q1.smart` 共 117 行可解析 —— Node 侧**值不符 0 / 注释不符 0 / DLL 有 Node 无 0**,仅多出 7 条(DLL 正则漏掉的 `VB4090..VB4150`)。

**往返**：`--txt` 复用生成侧 `renderDataBlock` 出 MicroWIN 可导入 ASCII(**GBK + CRLF**,UTF-8 会乱码),再解析回来逐条比对 **124 条 0 不符**。

**注释 id 的四个坑**见 [gotchas.md](gotchas.md) **G63**(固定 +7 / 固定 -2 / 双候选 / 滑窗放宽各错一批)。

### C3. 新增「勿调」清单(本段实测,与 §5 C 合并看)

| 符号 | 症状 |
|---|---|
| `?TXT_GetLines@@YAJABVMW_ID@@GHAAVMWClrString@@@Z` | 进程直接退出 |
| `?GetLine@MWTxtDataMgr@@…AAVMWString@@@Z` | 进程直接退出 |
| `?ValidateLine@MWTxtDataMgr@@…` | 进程直接退出 |
| `POU_PrepPouForEditor` / `POU_PrepPousForEditor` 与 `SetProgramEditing(1)` 组合 | 进程退出 |

### C4. `COM_` 在线家族 —— 离线没有判别力(`0xA0188007`),另有一条会崩(P98)

| 符号 | 未 `PRJ_Open` | `PRJ_Open` 之后(无 PLC) | 说明 |
|---|---|---|---|
| `?COM_GetVMemoryLimits@@YGJAAH@Z` | `0xA00007DE` | `0xA0160005` | 两次都失败,出参不写(恒 `0`) |
| `?COM_IsConnected@@YGJAAH@Z` | **进程 AV,无异常可捕获** | `0x0` + `out=0` | 唯一「未连接也能安全调」的一条 |
| `?COM_GetOpMode@@YGJPAG@Z` | — | `0xA0188007` | 需连接 PLC |
| `?COM_GetConnectedPLCPort` / `?COM_GetTimeDate` / `?COM_GetScanTimes` / `?COM_GetPlcTimeStamps` | — | `0xA0188007` | 同上,出参全未写 |
| `?COM_GetNonFatalError@@YGJGGPADH@Z` | — | **进程直接退出** | 与 C3 «进程直接退出» 同类 |

⇒ `COM_`(101 条导出)里的在线读写/诊断类,在**没有 PLC 的环境下没有判别力** —— 只能确认「返回错误码而不是崩」。生成侧不需要它们;诊断侧要有真机才有意义。

### C5. `FBD_` 家族 —— 8 条全是编辑器交互入口,不投入

8 条导出的参数形态高度一致:全部 `VMW_ID@@`(按值传)+ `UGRID_CELL_LOCATION@@`(格子坐标)。没有 `Compile*` / `GetCount` / `GetId` / 文本读回任何入口 ⇒ 与「生成 LAD + 读回校验」的需求无交集。

按值传的 `MW_ID` 实参带着 `CDCDCDCD`(§6.1 已实测),而 `GRID_`/`LAD_` 同族「清零首 4 字节后照样返 `0x0` 且缓冲全 `CD`」的排除结论(P80 mode=grid_zero)直接适用 ⇒ **不再为这 8 条写探针**。

| 符号 |
|---|
| `?FBD_AddInputParameter@@YAJVMW_ID@@GUGRID_CELL_LOCATION@@PAU2@PAUGRID_RECTANGLE@@@Z` |
| `?FBD_RemoveInputParameter@@YAJVMW_ID@@GUGRID_CELL_LOCATION@@PAU2@PAUGRID_RECTANGLE@@@Z` |
| `?FBD_CanAddRemoveInputParameter@@YAJVMW_ID@@GUGRID_CELL_LOCATION@@AAH2@Z` |
| `?FBD_CanToggleTick@@YAJVMW_ID@@GUGRID_CELL_LOCATION@@W4GRID_ALIGN@@PAH3@Z` |
| `?FBD_IsModifiableTick@@YAJVMW_ID@@GUGRID_CELL_LOCATION@@W4GRID_ALIGN@@PAH@Z` |
| `?FBD_ToggleTick@@YAJVMW_ID@@GUGRID_CELL_LOCATION@@W4GRID_TICK_TYPE@@W4GRID_ALIGN@@@Z` |
| `?FBD_GetClosestInstTick@@YAJVMW_ID@@GUGRID_CELL_LOCATION@@PAU2@PAW4GRID_ALIGN@@@Z` |
| `?FBD_GetNextInstTick@@YAJVMW_ID@@GUGRID_CELL_LOCATION@@W4GRID_ALIGN@@PAU2@PAW43@@Z` |

---

## 6. `POU_GetCount` 的 type 码(实测)

`?POU_GetCount@@YGJW4MW_IDType@@AAG@Z` —— 第一个参数是**整数 type**,不是指针:

| type | 含义 | q1.smart 实测 |
|---|---|---|
| 1000 | 主程序 | 1(MAIN) |
| 1001 | 子程序 | 11 |
| 1002 | 中断程序 | 0 |
| 1003 | — | 12 |
| 1004 | — | 12 |
| 1005 | — | 0 |

⚠️ 同一个工程里 type=1003/1004 的数量与子程序数**不一致**,别把 1001 当唯一来源。id 是 16 字节 `MW_ID` 值类型,**必须传引用地址**,按值传会读到垃圾且可能崩。

### 6.1 `MW_ID` 的 16 字节实际布局(★ 多个家族的失败原因)

`POU_FindPouByName("MAIN", id)` / `TAB_GetId` 之后,id 原始字节都是同一形状:

```
CDCDCDCD  E8030000  0000CDCD  01000000
  [0..3]    [4..7]    [8..11]   [12..15]
```

| 偏移 | 值 | 含义 |
|---|---|---|
| 0–3 | `CDCDCDCD` | **未写入**(Debug 堆填充值)—— 这些导出从不初始化它 |
| 4–7 | `0x000003E8` = 1000 | `MW_IDType`(1000 = 主程序;DB 是 5000,CHT 是 4000) |
| 8–11 | 低 16 位 = 序号,高 16 位 = `CDCD` | 序号 |
| 12–15 | 1 | 有效标记 |

⇒ **把 `MW_ID` 按值传的导出(`GRID_` / `LAD_` 全家族)实参里都带着 `CDCDCDCD`**,这正是它们返 `0x0` 却不写输出的原因。把首 4 字节清零后重试(`P80` mode=grid_zero)`GRID_GetPOUDimensions` **仍然是 `0x0` + 缓冲全 `CD`** ⇒ 这个假设已排除,别再试。

### 6.2 单例指针 `MWRetrieve` / `MWStore` 怎么拿

`GetProcAddress(executive, "?MWRetrieve@@3PAV1@A")` **恒返 `00000000`**(那是对象指针变量的地址,不是对象)。正确做法是直接读模块基址:

```csharp
IntPtr mwRetrieve = Marshal.ReadIntPtr(hExec, 0x8A42C);  // 读侧:PRJ_SaveAs / POU_GetName / DB_GetName / LAD_*
IntPtr mwStore    = Marshal.ReadIntPtr(hExec, 0x8A430);  // 写侧:DB_SetLine / DB_InsLine / DB_Insert / TXT_OpenPou
```

两个偏移在 `PRJ_Open` 之后才有效,且每个进程都不同(实测 `056A93D8` / `061D93D0` / `05F793D0`),**必须每次运行时现读**。

---

## 7. 复用规则

1. **先 `PRJ_Open` 再碰任何 `DEV_`**,否则崩;不读工程就传一个不存在的路径做初始化。
2. **结果写 stdout**,别写 %TEMP% 与安装目录(见 §1 落盘陷阱)。
3. **`GetProcAddress` 结果一律判 NULL**:executive.dll 与 storeretrieveverify.dll 的家族名**同名但成员不同**,凭短名猜会拿到 NULL。
4. **不要注入 MicroWIN 主窗口**。自起宿主更简单,且对方那套命中率在我们这里复现不出来(见 §5 B1)。
5. **`DEV_` 是区容量的唯一真相源**;别在 `processes/中央供料/lib/specs.mjs` 里写死 6143/31 这类数字。
6. 修饰名里的 `?$CStringT@DV?$StrTraitMFC_DLL@DV?$ChTraitsCRT@D@ATL@@@@@ATL@@` 是 MFC `CString` —— 传之前必须手工构造 16 B 对象(MFC 序号 310),不能直接传 `string`。
7. **读工程对象一律先走 `TAB_`**(`GetCount` / `GetId` 拿 `MW_ID`),再按 type 分派到 `DB_` / `CHT_` / `SYM_`;`TAB_` 的 type 参数**按引用传指针**。
8. **写数据块只能走 `MWStore`(0x8A430) 的 `DB_SetLine` / `DB_InsLine` / `DB_Insert`,写完必须 `PRJ_SaveAs` 并用 `PRJ_Open` 重开回读验证** —— 内存里改成功不代表落盘。
9. **凡带 `SYM_ELEMENT` / `VAR_ELEMENT` / `CHT_ELEMENT` / `GRID_MATRIX_ELEMENT` 出参的导出,在本宿主里都取不到数据或直接崩**;别在它们上面继续投时间。**读回逻辑改走 `lib/smart-read.mjs`(纯 Node,不需要 MicroWIN 进程)**,见 §5 C2.1。
10. **`CString` 出参必须走指针读**:`Marshal.ReadIntPtr(cs,0)` 拿 `m_pszData` 再 `PtrToStringAnsi`。这些 DLL 填的 `CString` **`m_nLength` 恒 0**,按长度截取会全部读成空串(P83 的「注释全空」假阴性就是这么来的)。
11. **写网络文本只写 `POU_SetNetComment`,不碰 `POU_SetNetTitle`** —— 网络只有一个 comment 存储字段,title 存盘时被并进 comment 开头(§4 A4)。
12. **`MWLineElement` / `MWTxtDataMgr` 拿到指针 ≠ 拿到数据**:指针真实、vtbl 正确,但取值器返回垃圾。看到「`GetLine(ptr)` 返 `0x0` 且指针非空」不要以为打通了。
13. **`PRJ_LoadInstructionLibs` 返 0 只表示指令库已加载**,不是任何后续调用能成功的前提;它不改变 `TXT_`/`LAD_` 的任何结论。
10. **读 `CString` 出参必须走 `Marshal.PtrToStringAnsi(m_pszData)`,不能按 `m_nLength` 截**——这些 DLL 填的 `CString` 长度字段恒 0,按长度读会拿到空串(P83 假阴性的根因,见 §4 A4)。
11. **写网络注释只用 `POU_SetNetComment`,不要碰 `POU_SetNetTitle`**:MicroWIN 存储模型里网络只有一个 comment 字段,title 是运行时视图,`SaveAs` 时会被并进 comment(实测 `TT2` + `CC2` 重开后变成 `TT2\nCC2`)。
12. 探针源码全在 `_sb/P40.cs`–`_sb/P98.cs`,日志在 `_sb/work/p*.log`;**改结论必须附新日志**,不接受「我记得能跑」。

---

## 8. 相关

- `platform/device-caps.mjs` —— `DEV_` 的生产封装(`FALLBACK_CAPS` / `getDeviceCaps` / `vCeilFromCaps`)
- `platform/tools/P60.cs` —— `platform/dll/devicecaps.exe` 源码
- [gotchas.md](gotchas.md) **G52/G53/G54** —— 符号表路线七轮上机全败、`POU_IsValidNet` 的原始期望
- [smart200mcp-study-2026-12-09.md](smart200mcp-study-2026-12-09.md) —— 外部实现的「`IsValidNet` 权威判据」说法(本卡 §5 B1 已在我方宿主证伪)
- `plc-gen/lib/smart-read.mjs` —— **读回的落地实现**(纯 Node,§5 C2.1);坑与基线见 [gotchas.md](gotchas.md) **G60**
- [microWin-verified.md](microWin-verified.md) —— 主人实测事实
