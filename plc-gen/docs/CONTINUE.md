# CONTINUE.md —— 给续接会话的开工指引

> ⚠️ **本文件已过时(2026-10-14 文档一致性核查)** —— 它描述的是**旧 `.smart` 逆向路线**(主人已决定主路线不再逆向 `.smart`,该线**冻结**)。
> **续接请以 `AGENTS.md`(规则总入口)+ `HANDOFF.md`(唯一权威续接入口)+ `PORTING.md`(换机自检)为准**;
> `HANDOFF.md` §6「过时清单」与 `docs/files-map.md` §3 均已列出本文件。本文保留作历史背景。

> 你是来接续一个"自动编写 PLC 项目工具"项目的 agent。请在**动手前通读本文件**,
> 再读同目录 `delivery-summary.md`(交付总结)与 `smart200-format-plan.md`(逆向细节)。
> 工作目录: **本项目根目录**(本文原写死原机路径 `D:\DSH\plc-gen\`,换机后一律按"本项目根目录"理解,见 `PORTING.md` §3)。

## 1. 这个项目是干什么的(一句话)
主人要一个**能自动编写/生成 STEP 7-MicroWIN SMART PLC 项目(.smart)**的工具。
技术核心是**逆向 .smart 专有格式**,做出"读符号表/写符号表(乃至以后写梯形图程序)"的库,
再包成 DSH 里的工具/插件,让 agent 把需求转成可被 MicroWIN 打开的文件。
**编译/下载由人用 MicroWIN 完成**,本工具负责"生成内容并落盘"。

## 2. 已经做到哪、硬成果是什么(可复现、已实测)
- `.smart` = SH3 头 + `R02.04.00.00` + 0x6C(uint32 LE = 解压长度) + 0x70 起 zlib 流。
- 符号表记录已能**读 + 写**:名字(GB18030 + 2B 长度前缀)、区域(V=0x10 / M=0x20)、位地址(字节×8+bit)。
- **写入闭环经 MicroWIN 实测**:`samples/edited_M3p5.smart`(T1b 改写为 S1→M3.5)可正常打开、符号正确。
- 测试必须全绿(`node --test`;条数以 `AGENTS.md` §2 为准,2026-10-14 当时是 168)。
- 关键库:
  - `lib/smart200-container.mjs` — 容器 读/写(readSmart/writeSmart)
  - `lib/parse-smart-symbols.mjs` — 符号只读解析(GB18030)
  - `lib/model.js` — 中性程序表示(PlcProgram,JSON、可校验)
  - `tools/unpack-smart.mjs` / `tools/diff-smart.mjs` / `tools/make-edit-sample.mjs`
- 验证用真实 MicroWIN 样例在 `samples/*.smart`(含真实大工程 `塞浦路斯A.smart`,已解析出 46 个库符号)。

## 3. 还没做 / 卡在哪(续接真正要啃的)
- **非 BOOL 符号**(VW/MW/VD)记录 layout 未测;符号记录中 5268-5272(`00 01 02 00 01`)等常量字节含义未定。
- **用户程序/梯形图网络段 未完成**(最核心、最难)。已摸清难点:
  - 加网络触发**大范围 offset/长度字段联动重编码**,不是"单点插入"式 diff。
  - MAIN 块名后有 4 字节**随内容变化的块校验/ID**,机制未破解(改了内容必须重算它)。
  - "空程序 vs 一个网络"不是好起点(OB 表示差异巨大)。现实需用**两份都含若干已知网络、
    仅差一个触点/网络**的受控对照去 diff,多轮推进。
- ~~本 DSH 宿主**未装 MicroWIN**~~ → **已纠正**:本机即装 MicroWIN(`D:\smart200\MWSmart.exe`);每步改动仍由主人在 MicroWIN 里**实测打开/编译**。

## 4. 主人(续接时的对话对象)是谁、工作方式
- 会用 MicroWIN SMART 手工建/存 `.smart` 样例并放进 `samples/`,能配合"你改一处→另存为新文件"的受控实验。
- 机器往返方便(同机/局域网),适合"一次一批"的小步快跑;但**应避免一次要求太多文件**。
- 符号名有约束:不能单字符 `A`;`I0.0/Q0.0` 系统已占用,用户符号测试用 **V/M 区**(如 M0.0、M100.0)。
- 中途倾向**适时收尾整理、分批推进**,不喜欢无限度硬啃十六进制。

## 5. 续接的第一步(别直接开工)
**先和主人对齐两件事**,确认无误再动手:
1. 确认续接目标:是 **a) 把现有符号读写固化成正式写入器 `adapters/smart200.js`**(把中性模型 PlcProgram
   的符号表写成 .smart),还是 **b) 直接开攻梯形图网络段**?(主人此前倾向 先 a 后 b)
2. 若走 b:请主人产"两份非空、仅差一个网络/触点"的受控样例(具体操作见 delivery-summary.md 的难点与
   smart200-format-plan.md 的实验说明),避免空程序模板。
> 对齐后再动;若主人没提,就默认从 1a(正式符号写入器)开始,因为它能立刻变成可用的生成能力。

## 6. 技术自查清单(动手前先跑)
```bash
cd <本项目根目录>
node --test          # 应 168 passed
node tools/unpack-smart.mjs samples/T1b.smart --out samples   # 解包应 OK
node lib/parse-smart-symbols.mjs samples/edited_M3p5.smart    # 应解出 S1 M3.5
```
若任一失败,先修库再继续。不要臆测格式字段;逆向一律用"主人另存的受控样例 diff",并在 MicroWIN 实测验证。
