---
type: Reference Note
title: 学习 xzcnmb/Smart200MCP v0.6.0 —— 可借的五样东西与我们的差距
description: 通读该仓库 README/ENGINE_INJECTION/FORMAT/AWL_FORMAT/V28_PORT 与 autoflow/stlcheck 源码后的吸收笔记。核心结论:①「COMPILE ret=0」不能当通过判据,唯一权威是引擎 POU_IsValidNet 逐网络 ②导入侧 ORGANIZATION_BLOCK、OB1 替换整个程序集、一个文件只能一个块、未定义符号会让整网无效 ③V2.8 符号表 V3 的 GLBVAR_ 已换成 SYM_,I/O 表懒加载 ④我们自己的 smart-engine.exe 只有 build/export/serve,且没有 IsValidNet 包装 ⑤不该照搬的:注入 MWSmart 的做法、UI 自动化、未经真机的在线类。
tags: [smart, mcp, engine, injection, validation, reference, absorb]
generated: { by: reference_agent/dsh, at: 2026-12-09T01:41:00Z }
verified: { by: reference_agent/dsh, at: 2026-12-09T01:41:00Z }
status: machine-confirmed
sources:
  - id: repo
    resource: https://github.com/xzcnmb/Smart200MCP
    title: xzcnmb/Smart200MCP v0.6.0 (42 个 MCP 工具)
  - id: upstream
    resource: https://github.com/bulaofen0036-coder/Smart200-MicroWIN-MCP
    title: 上游(移植到 V2.8.2 之前的原版)
---

# 学习 Smart200MCP:能借什么,不能借什么

> 说明:本文全部结论来自**读该仓库的文档与源码**,未经我们在本机复现。
> 凡标「他实测」的是对方文档写的实测结果,标「我们实测」的才是本机验证过的。

## 0. 一句话

他们解决的是**同一个问题的后半段**:用 DLL 驱动官方引擎把 STL 变成工程并**证明它真的能被 MicroWIN 接受**;
我们解决的是**前半段**:把需求变成不越界、能画成 LAD 的多回路程序。
⇒ **他们的「验证」比我们硬,我们的「生成」比他们全**。可借点集中在「验证」这一侧。

## 1. ★ 最值钱的一条:五关验证,以及「COMPILE ret=0 不算过」

他们的 `autoflow.deploy()` 一次跑五关,字段名固定,方便机器判读:

| 关 | 做什么 | 判据 |
|---|---|---|
| stage1_structure | 静态预检 `stlcheck.py` | 一个 Network 只能有一条独立 rung |
| stage2_compile | 导入 + 编译 | 编译返回码 |
| stage3_engine_validate | **引擎真值**:`POU_IsValidNet` 逐网络 | 每个网络 out≠0 |
| stage4_roundtrip | 往返导出,逐块比指令流 + 网络数 | 内容一致 |
| stage5_persisted | 落盘后比文件指纹 | 文件真的写进去了 |

### ★ 为什么第 3 关不能省(他实测,直接命中我们铁律 4)

> **软件的 COMPILE ret=0 不能当通过判据。**

依据:无效程序段会被 MicroWIN **标红并从编译中排除**,其余照常编译 ⇒ 返回成功。
也就是说「编译过了」和「能画成梯形图」之间**没有蕴含关系** —— 我们已经用铁律 4 写过这条,
但**我们至今没有机器判据**,只能靠主人逐块翻看。这一关是他们提供的唯一硬判据。

## 2. POU_IsValidNet:权威逐网络判据的用法

```
?POU_IsValidNet@MWRetrieve@@QBEJABVMW_ID@@GAAHW4LANGUAGE@@@Z
?POU_GetNetCnt@MWRetrieve@@QBEJABVMW_ID@@AAG@Z      // 网络总数(MW_ID 按引用传)
```

- **网络索引从 0 起**:i 对应 AWL 里的 `Network i+1`;
- 传 `i == cnt` 返 `0xA00007D3`(越界);
- **`out == 0` = 该网络无效**;`ret != 0` = 调用本身出错 —— 两者必须分开报,否则把「调用失败」误读成「网络无效」;
- **LANGUAGE 传 0(梯形图)**;传 1 会把所有网络判成无效(他踩过);
- 实测精度:坏样本精确命中 **9/9**,好样本 **0 误报**。

⚠️ 反面教材(同文档):**别用 `LAD_GetNetworkDimensions`** —— 恒返 `0xA00007D3`,
连调两三次进程直接死。区别在 MW_ID 的传递方式:能用的都**按引用**,它是**按值**。

### 这条对我们意味着什么(我们实测)

我们自己的 `dsh-plc-smart-0.1.1/engine/smart-engine.exe` 是 38912 B 的 **.NET 程序集**
(`mscoree.dll` + `BSJB` + `v4.0.30319`),CLI 只有三个子命令(直接运行 `usage:` 实测):

```
smart-engine build <in.awl> <out.smart> [result.json] | export <in.smart> <out.awl> | serve [port] [token]
```

扫它的字符串表(319 条 ≥4 字符的 ASCII),引擎包装层的方法名含
`pOpen` / `pImp` / `pSaveAs` / `pSave` / `pClose` / `pCreate` / `pFind` / **`pCompile`** / **`pNetCnt`** /
`Compile4` / `ThDbCompile` / `SymCreate` / `SymRowOp` / `SymSetStr` / `SymGetRow` / `SymNum` / `AwlSplit` / `Exp11`,
**但整份字符串表里没有 `IsValidNet` / `Valid` 相关符号** ⇒
**我们的引擎不暴露这个权威判据**。要用它必须自己往 32 位宿主里加一次 `GetProcAddress`,不是改个参数的事。

## 3. 导入侧的四个致命细节(全部与他实测一致地重要)

1. **主程序关键字是 `ORGANIZATION_BLOCK`,不是 `PROGRAM_BLOCK`**。写错 `IMPORTPOU` 照样 ret=0,**但什么都不导入**。
   ★ 我们实测:`_verify/s152fix/中央供料中央供料程序.awl` 第 1 行正是 `ORGANIZATION_BLOCK MAIN:OB1` —— **我们已经是对的**。
2. **导入 OB1 = 替换整个程序集** ⇒ 主程序必须**排最前**导入;否则先导的子程序被它抹掉,
   随后编译报 **`-1610612428`**(交叉引用),而四条 IMPORTPOU **全 ret=0**。
3. **一个 .awl 里含多个 BLOCK 时,导入只吃到一个** ⇒ 必须拆文件(他们用 `split_blocks`)。
   ★ 我们实测:**我们生成的正是「一个 .awl 12 个块」**(MAIN:OB1 / CUR_0:SBR2 … AUTO_RUN:SBR1),
   ⇒ **任何走 IMPORTPOU/PRJ_Import 逐块路线的方案,第一步都得先拆块**。我们现在的 `build` 走引擎一次性吃整文件,不受此限。
4. **未定义的符号名不会编译报错,而是让整个网络变成无效程序段**。
   ⇒ 这解释了历史上「编译通过但画不出」的一大类现象;也是第 3 关存在的理由。

## 4. 两条会直接改我们判断的指令事实

- **S7-200 SMART 没有 `NETR` / `NETW`**(那是 S7-200 的 PPI 指令)。以太网 S7 通信用 `GET VB780` / `PUT VB800`。
  写错的助记符**不报错**,而是被当成未定义符号 ⇒ 整段无效。他实测 22 条指令,**只有这两个不支持**。
- AWL 直接写 **UTF-8** 即可,引擎会规范化成 ANSI + CRLF;GBK 表示不了的字符会报**行号 + 具体字符**。
  (我们是自己先转 GB18030 —— 不是错,但少了一条引擎替我们兜底的路。)

## 5. V2.8 符号表:与 G52 的对照

| 项 | V3.2 | V2.8(我们在用的) |
|---|---|---|
| API 族 | `GLBVAR_*` | **`SYM_*`** |
| 行结构 | `VARIABLE_ELEMENT` | `SYM_ELEMENT` |
| 行号类型 | `int` | **`unsigned short`** |
| 表位置 | `0x0d80`–`0x0dd0` | **`0x0bb8`–`0x0bb9`** |

他们的关键发现(line 与 G52 完全对得上,可互相印证):

- **地址在 .smart 里是二进制存的**:名字之后 **+4 字节 = 区号**(I=0x01 / Q=0x02),**+8 字节 = 位偏移**;
- **V2.8 的 I/O 变量表是懒加载的**,要 `SYM_CreateIOSymbolTable` 显式创建才存在;
  行数 = CPU 的 DI+DO(ST40 = 40 行),**行序 = I 区(按位偏移 byte*8+bit)+ Q 区(DI 数 + 位偏移)**;
  ST 系列 DI:DO = **3:2**,DI 数 = 总行数 × 3/5;
- **V2.8 不需要 `GVTCOMPILE`** —— 符号表改完自动生效;
- 但:`SYM_GetRow` / `SYM_GetName` / `SYM_LoadSymbolTable` **卡死**,`PRJ_SaveAs` **崩**(需字符串管理器)
  —— 与我们 G52 实测的「`SYM_SaveSymbolTable` 弹另存为并挂起、`SYM_LoadSymbolTable` 挂死、`SYM_GetRow` 一调就崩」**完全同款**。

⇒ **两个独立团队、两套代码,踩到同一组坑** ⇒ G52「停在不知道」不是我们手法问题,是 API 本身就这么烂。这条可以加固 G52 的结论。

## 6. 他们把窗口只剩 V2.8 的那几处对我们有用

- V2.8 **落盘用 `PRJ_Save`,`PRJ_SaveAs` 会崩**(V3 才是 SAVEAS);
- V2.8 **无 `PRJ_ExportXML`**、**无 `PRJ_CompileAll`**(候选 `POU_CompilePous`)、**无文件级 IMPORTPOU**,只有 `PRJ_Import(CString, ushort&)`;
- 空白模板 `template.smart` 魔数是 **`DEM\0` + zlib@`0x44`**(不是 `SH3\0`)—— 与我们 G43 附近那批矩阵实验结果一致;
- 真实 V2.8 工程(`PLC.smart`)魔数 `SH3\0` + zlib@`0x70` —— 与我们产物一致;
- **V2.8 导出的指令行在行首,没有 Tab 缩进;V3 是 Tab 缩进** ⇒ 任何靠 `\t` 前缀认指令的解析器(包括他们的 `stlcheck.parse_networks`)必须适配。
  ★ 对我们的启示:**如果我们将来写 .awl 解析/自检,绝不能假设指令行带 Tab**。

## 7. 容器格式:他们的边界 = 我们的边界

他们能做到:解包 DEM/SH3、按 `[u16 长度][GBK]` 提字符串、**用 `系统符号` 的偏移做切分锚点**(9/9 命中)、
真实工程提 507 条 vs 同长度随机字节只 9 条 ⇒ **信噪比 56 倍**。

他们**也没做到**:
- 逐网络 LAD/STL 逻辑还原 —— 只观察到网络是**定长记录数组**(偏移步长恒定,如 `0x9cca → 0xa299 → 0xa868`,步长 `0x5cf`),**记录内部字段布局未逆向完成**;
- **离线 CPU 型号**:工程里存的是模块 ID,不是型号串。他实测某现场工程离线搜不到 `ST32`,只有硬件目录条目 `CPU ST20`,而真值是 ST32;
- 项目名 ≠ 文件名(内部名与文件名可完全不同,是另存改名后没同步,**不是 bug**)。

⇒ **我们不必再往「离线读程序逻辑」和「离线读 CPU 型号」这两条路投时间** —— 已经有人撞到同一堵墙并且记录了位置。
(CPU 型号我们走的是另一条路:改容器里的定长槽 `smart-cpu-patch.mjs`,长度必须等长 —— 这条我们比他们通。)

## 8. 可借优先级(我的判断)

| 优先级 | 借什么 | 成本 | 收益 |
|---|---|---|---|
| **A** | 把「五关验证」的**口径**写进交付纪律:任何产物在主人上机前,至少要有 ①结构自检 ②往返导出比对 —— 并且**明文写清第 2 关过了不等于能画** | 0(纯文档) | 立刻堵住「编译通过 = 能画」这个已经踩过很多次的误判 |
| **B** | `stlcheck` 的 rung 计数启发式(一个 Network 只能一条 rung)接进我们的自检 | 低,纯文本规则 | 我们铁律 5 现在只能靠「主人报无效程序段」后知后觉 |
| **C** | `POU_IsValidNet` 权威判据 | **高**:我们的引擎没包装,要改 32 位宿主 | 唯一能替代「主人逐块翻看」的机器判据 |
| D | 注入 MWSmart 实例做在线下载/上传/RUN-STOP | 高 | 与「生成正确性」正交,不在当前主线 |
| E | snap7 直连读 V 区 | 中 | 只对 commissioning 有用;**他标注「未经真机」** |

## 9. 明确**不**照搬的

- **注入 MWSmart 主窗口的做法**:他们是因为要驱动**已经安装的 GUI 程序**;我们是自己起 32 位宿主直接 `LoadLibraryEx` 调 DLL,
  不需要找窗口、不需要回主线程、不需要 `SendMessage` —— **架构上我们更简单,别倒退回注入路线**。
- **UI 自动化**:依赖界面语言为简体中文、依赖控件树;对「生成正确性」没有帮助。
- **在线类能力**(下载/上传/监控):他们自己标「未经真机」,我们不在这条线。
- **他们的工程解析结果**(字符串/端点清单):与我们 `lib/smart-read.mjs` 重叠,已对拍过,不重做。

## 10. 安全红线(他们有 9 条,其中 3 条对我们有直接意义)

1. **只操作自己起的实例**(`_OWN_PIDS`),不接管、不杀用户已打开的 `MWSmart.exe`;
2. **改已存在工程前自动备份** `<工程>.bak`;
3. **找不到控件 / 解不开文件就抛异常,不静默** —— 「没有结果」和「结果是失败」必须分开。

## 11. 取这个仓库的方法(踩过的坑,复用省时间)

- `github_api` 本会话 **401**(未授权)⇒ 不可用,别反复试;
- `web_fetch("https://github.com/<owner>/<repo>")` **超时 30 s**;
- `raw.githubusercontent.com` 偶发 **SSRF blocked … resolves to private address 127.0.0.1**(DNS 抖动),重试可能持续失败;
- ✅ 可用:`https://raw.githubusercontent.com/<owner>/<repo>/main/<path>` 取单文件;
  `https://api.github.com/repos/<owner>/<repo>/git/trees/main?recursive=1` **匿名可用**(返回全树);
  `https://api.github.com/repos/<owner>/<repo>/contents/<path>` 拿 base64;
- ❌ `cdn.jsdelivr.net` 对 `.py` 不返回内容(只给 `application/octet-stream`)。

## 12. 相关

- 我们自己的引擎路线:`plc-gen/platform/smart-engine.mjs`(只有 `build`/`export` 两个子命令)
- 符号表 API 实测:`gotchas.md` **G52**
- 「编译通过 ≠ 能画」铁律:`AGENTS.md` 铁律 4 / 铁律 5
- 「无效程序段」历史案例:`gotchas.md` G13 / G14 / G22
