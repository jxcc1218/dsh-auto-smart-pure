# .AWL 导入路线(重大突破)—— 文本→MicroWIN 梯形图

> **日期**:本会话。**性质**:战略转折 —— 找到一条绕开 .smart 逆向、能直接产出梯形图程序的路。
> **关键证据**:`demo_lad.awl` 经 MicroWIN 导入 **成功渲染成梯形图(LAD)、逻辑正确**。

## 0. 一句话结论
MicroWIN SMART 支持导入特定格式的 **.awl 文本**,并把其中 LAD 可映射的指令 **渲染成梯形图**。
→ "生成梯形图程序"不再需要逆向 .smart 的"创建/插入"字节层,只需**生成 MicroWIN 认的 .awl 文本**。
→ 路线从"逆向攻坚"转向"文本生成"(LLM/编程擅长),剩余工作量**大幅缩短**。

## 0b. ★ 端到端已通(本会话最终确认)
- **`adapters/smart200-awl.mjs`**:PlcProgram → 正确 .awl(GBK 编码支持中文)。
- **中文编码**:`lib/gbk-encode.mjs`(纯 Node 查表,零依赖,码表 `lib/data/gbk_table.txt` 23940 字)。
- **MicroWIN 实测**:`gen_motor_cn.awl`(块名"程序块"+中文注释 + 触点启保停网络 + TON 定时器网络)
  导入后:**①中文正常 ②触点逻辑转梯形图 ③TON 转梯形图**,全部通过。
- **方案 B(LAD名→STL 翻译)实测**:`gen_math.awl`(LAD 名 MOV_W/ADD_I/MUL_I + 比较,经 `lib/lad2stl.mjs`
  翻成 STL MOVW/+I/*I)导入后 **各网络转梯形图,MOV 传送盒 + 加法盒 + 乘法盒语义正常**。
- **移位/自增/转换实测**:`gen_ops.awl`(SHL_W→SLW / INC_W→INCW / B_I→BTI + 比较)导入后全部转梯形图。
- **格式坑(MicroWIN 实测抓出并修)**:移位类(SLW/SRW/RL*/RR*)的移位计数 N **立即数不加 '+' 前缀**
  (`SLW VW100, 2`,不是 `SLW VW100, +2`);数学/传送/比较立即数**要 '+'**(`+I VW100`/`MOVW +0`/`LDW>= VW, +100`)。
  → dict 加 `constPref:'none'`(移位/递增递减族) vs 默认 `'+'`。
- → **"自然语言 → 模型 → .awl → MicroWIN"端到端可用(程序逻辑正确、STL 视图可编译运行)**。
  支持触点/线圈/TON/计数器/MOV/比较/数学/移位/自增/转换/置位复位。
- **★ LAD 渲染黄金法则(经多轮 MicroWIN 实测确认)**:
  - **置位/复位(S/R)、定时器(TON)等盒指令,在"一根主线逻辑链"上 MicroWIN 一定能画成 LAD**:
    `LD 触点 → TON → A T37 → 动作`(触点驱动盒,盒输出用 A 串联再接动作),**不要**把盒用 LPS/LRD/LPP
    隔离成并行支路。
  - 主线式/无栈写法是"能否画 LAD"的关键:**`gen_demo_motor_v4.awl` 全部 5 网络(触点/置位/复位/TON/INCW/比较)
    MicroWIN LAD 全画,STL 也正常**。
  - **MicroWIN 真实 LAD→STL 参考**(主人提供):LPS/LRD/LPP 用于表达多输出支路,且每个支路是
    "触点链→一个盒"的完整逻辑,不是孤立指令。手写 STL 若不在 MicroWIN 可逆画 LAD 的形态内,会降级显示"无效程序段"
    (仅图形化限制,STL 仍可编译运行)。

## 0c. ★ 网络/程序段如何分(主人确认的建模原则 2025-06)
- **分段依据 = 业务功能语义,不是语法**。例:电机"启保停"一段、"报警"一段、"数据处理/逻辑运算"一段;各自成网或按需分。
- **同功能、共用同一使能链的多个盒/动作可放同一 Network**:MicroWIN 真实 smart 的做法就是
  `Network 1: LD SM0.0` 一次,下面连续跟多个盒(`MOVW/ANDW/ORW/XORW/INVW/BMW...`),各自消耗当前 RLO=EN,
  MicroWIN 渲染成"SM0.0 触点 + 多个并联盒",**能编译、能画 LAD、自上而下顺序执行**。
  - 例(实测样本):`测试补全.awl` OB1 Network 1 = `LD SM0.0` + `MOVW VW0,VW4 / ANDW VW2,VW4 / MOVW VW10,VW14 /
    ORW VW12,VW14 / MOVW VW20,VW24 / XORW VW22,VW24 / MOVW VW30,VW32 / INVW VW32 / BMW VW40,VW100,10`。
- **语法正确性是硬底线,只在必要处约束分组**(不是分段依据):
  - 一个 Network 内**不要出现第二个裸 `LD`** 重新装载(会判无效程序段)。要另起独立逻辑 → 分到新 Network。
  - **置位 `S`/复位 `R` 建议独立 Network**、网内 `LD/A/S` 形式(勿 `LD/LD/S`,会"无效程序段")。
  - 需要条件分支/多输出支路时用 LPS/LRD/LPP 或分网。
- ⇒ **生成原则:spec 的 network 按"功能段"组织;同功能段若共用单使能且顺序正确,就放同一网**;
  不同功能/需重新装载/需独立置位复位的,分到不同网。由建模层(spec/LLM)按语义决定,adapter 照排。

## 0d. 已有验证样本映射
- `examples/programs/logic_xor_blkmov.json` → 演示"同功能多逻辑盒共用 SM0.0 单网"(= 主人 `测试补全` smart/awl 形态)。
- `examples/programs/motor_control.json` → 启保停/定时/计数等**分功能**各成网络的形态。

## 0e. ★ 块尾空程序段规则(主人确认+实测纠偏 2025-06)
- **每个程序块(OB/SBR/INT)写完后,`END_*` 之前追加 5 个空白程序段**,供主人在 MicroWIN 里后续手动填梯形图。
- ⚠️ **关键纠偏(MicroWIN 实测,主人给 `加5空程序段.awl`)**:
  **MicroWIN 的 .awl 无法表达"纯空"程序段** —— 若某段只是 `Network N ` 一行、无任何内容,MicroWIN 导入时会把它丢弃
  (导回也只有真段,空段"消失")。要让空段**能被导入并作为可用空白段存在**,每段必须**至少带一行注释**,
  如 `// 预留`(MicroWIN 会把它当作"内容仅注释"的程序段,能导出/导入/后续填)。
- 实现(`adapters/smart200-awl.mjs`):`DEFAULT_TRAILING_EMPTY_SEGMENTS = 5` + 占位注释 `// 预留`;
  每块真网之后、END 之前自动追加 N 段,每段 = `Network <n> ` + `// 预留`。可用
  `generate(prog, { trailingEmptySegments: N })` 覆盖(0=不留)。**默认所有 .awl 都带 5 个带注释空段**。
- 空段编号接块内真网往后顺延。例:OB1 有 25 真网 → Network 26..30,各带一行 `// 预留` 后 `END_ORGANIZATION_BLOCK`。
- 样例对照:`samples/加5空程序段.awl`(主人手动,空段注释 `//1..//5`)vs 生成的 `samples/logic_xor_blkmov.awl`(`// 预留`)。

- **端到端 DEMO**:`gen_demo_motor_v4.awl`(电机运行控制,OB1 + SBR0,5 网络覆盖触点/置位复位/TON/INCW/比较/
  中文/多块)MicroWIN **LAD 全画 + STL 正常**,作为验收样本。
- 注:简单 `LD / TON` 在 OB1 可渲染成 LAD(此前 demo_boxes 失败疑为其它结构问题,非 TON 本身)。

## 1. 权威格式参考(来自主人 MicroWIN 导出的真实文件 `refbase.awl`)
`refbase.awl` = `塞浦路斯A.smart`(真实大工程,46 子程序 + OB1)经 MicroWIN 导出。格式要点:
- **编码**:GB18030(中文 `程序块` = `b3 cc d0 f2 bf e9`);**行结束 CRLF**。
- **块结构**(多个块依序,每块独立):
  ```
  ORGANIZATION_BLOCK 名:OB1          // 或 SUBROUTINE_BLOCK 名:SBR<编号>
  TITLE=<标题>                       // 空或文字
  // 注释行...
  [VAR_INPUT ... VAR_OUTPUT ...]     // 子程序接口变量(可选)
  BEGIN
  Network <N>                        // 注意尾随空格 "Network 1 "
  <指令>                             // 助记符列对齐,如 "LD     I0.0"
  ...
  END_ORGANIZATION_BLOCK / END_SUBROUTINE_BLOCK
  ```
- **指令**是真实 S7-200 STL:`LD/O/AN/=(触点/线圈)`,`LPS/LRD/LPP`(栈,分支),
  `AD=/AW<>/MOVW/FILL/FIFO/CALL`(功能/子程序调用)等。
- **符号表不在 AWL 里**:导出文件只含块(OB/SBR);用户符号表是 MicroWIN 另一层,不随 .awl 文本走。

## 2. 已实测(决定性)
- 主人用与导 refbase.awl 相同的导入入口,导入 `demo_lad.awl`(纯 ASCII,OB1 含 2 网络:
  `LD I0.0 / O Q0.0 / AN I0.1 / = Q0.0` 启保停 + `LD Q0.0 / = M0.0`)→ **成功 + 显示梯形图 + 逻辑对**。
- 结论:含触点(LD/O/AN)+线圈(=)的简单 LAD 语义可直接从 .awl 进 MicroWIN 梯形图。

## 3. 关键边界 / 待确认(勿臆断)
- **符号表**:AWL 不带用户符号表;若要"梯形图里显示符号名而非绝对地址",需 MicroWIN 里另行导入符号表,
  或先只用绝对地址(梯形图可显示地址)。符号表的 AWL 表示/独立符号表文件格式**待查**。
- **中文**:demo_lad.awl 是纯 ASCII 才成功;要中文注释/块名,文件须 **GB18030 编码**(refbase.awl 印证)。
  Node 无内置 utf8→gb18030 编码器,需自带映射或小库。
- **更多指令语义**:仅实测触点+线圈。定时器/计数器/比较/MOV/CALL 等在 MicroWIN 里是否全部可渲染成 LAD
  (部分指令是 STL-only,如 AD=/FIFO)→ 每类需实测。

## 4. 新路线图(替代旧的"从零合成 .smart 逆向")
1. **产正式 .awl 适配器** `adapters/smart200-awl.js`:PlcProgram 模型 → 正确格式 .awl(GB18030/CRLF/
   块结构/助记符对齐)。改造 `stl-text.js` 或新建。
2. **支持真实指令集**到 LAD:触点族/线圈族(已通)→ 定时器(TON/TOF)/计数器(CTU)/比较/传送/自锁置位等。
3. **中文 + 符号名**:解决 gb18030 编码;搞清 MicroWIN 符号表在 AWL/独立文件的表示。
4. **自然语言→模型层**(LLM)+ DSH 插件(dsh-wiring-plan):agent 产 PlcProgram → smart200-awl → .awl → 用户 MicroWIN 导入。
5. 每加一类指令,MicroWIN 实测确认能渲染成 LAD。

## 5. 对旧结论的影响
- 旧的"梯形图必须 .smart 生成、须逆向 add 网络位移层"的判断**被推翻**(此前 offline 无法证实 MicroWIN 有
  文本→LAD;现实测成立)。→ 主线 C 的"从零合成 .smart"攻坚**不再是唯一/必需路径**,可暂停。
- 已实测的"改既有 .smart(符号/操作数/批量)"能力仍有效、可复用(编辑既有工程),但与 .awl 生成是两条独立路线。
- 关键新资产:`samples/refbase.awl`(权威格式参考)、`samples/demo_lad.awl`(已实测可导成 LAD 的最小例)。
