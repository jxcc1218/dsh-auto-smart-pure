---
type: Reference Note
title: STL→LAD 反推与 HTML 梯形图 —— 语义规则 + 指令模块表(单一真相源)
description: 把 .awl 的 STL 指令流反推成 LAD 结构树(lib/stl2lad.mjs)并渲染成 SVG(lib/lad-svg.mjs)的实测语义:共享 EN 的连续盒是并联、AENO 才是串联、MUL_R = MOVR+*R 合回、LEN 缓存位 L60/L63 不出 rung、比较符带宽度后缀、转换盒显示 I_DI/DI_R、TON 编号在盒顶;以及指令模块表 lib/instructions.mjs(一条指令一条定义,生成/反推/画图三处同源)。
tags: [lad, stl, 反推, 渲染, svg, 指令表, 模块化, 电表]
generated: { by: reference_agent/dsh, at: 2026-12-16T01:10:00Z }
verified: { by: reference_agent/dsh, at: 2026-12-16T01:10:00Z }
status: stable
sources:
  - id: master
    resource: session:m17221
    title: 主人 2026-12-16 建议「指令和指令块做成模块,变量地址做成可填的数据框」
    author: 主人
  - id: awl
    resource: file:_verify/电表.awl
    title: 主人 MicroWIN 导出的 电表.awl(SUBROUTINE_BLOCK 电表:SBR25,27 个网络)
    author: 主人
  - id: manual
    resource: manual:9.8-math
    title: S7-200 SMART 系统手册 V2.8 §9.8 数学 —— LAD 与 STL 操作数顺序相反(SUB/DIV)
    author: 西门子
  - id: manual2
    resource: manual:9.17-timer
    title: S7-200 SMART 系统手册 V2.8 §9.17 定时器 —— 时基由编号决定
    author: 西门子
---

# STL→LAD 反推与 HTML 梯形图

**用途(主人原话)**:「当你无法生成某些指令块的时候,利用这个东西来直观的告诉我应该怎么手动去写梯形图」⇒ 图形必须和 MicroWin 里**一模一样**,不许自己合并/简化。

## 1. 指令模块表(单一真相源)= `lib/instructions.mjs`

**一条梯形图指令 = 一条定义**;不是把几条指令绑在一起。连接方式由程序里实际的指令序列决定。

```js
MUL_R: { stl: '*R', pins: { in: ['EN','IN1','IN2'], out: ['ENO','OUT'] }, kind: 'box', arith: true, slots: ['IN1','IN2','OUT'] }
TON:   { stl: 'TON', pins: { in: ['IN','PT'], out: [] }, kind: 'box', timer: true, slots: ['PT'] }
```

- 三处原来各写一份、迟早打架的表已合并到这里:
  `lib/lad-svg.mjs` 的 `BOX_PINS`(画图)、`lib/stl2lad.mjs` 的 `STL_TO_LAD / ARITH_FROM_STL / CALL_PIN_NAMES / timerMs`(反推)、`lib/lad2stl.mjs` 的 `LAD2STL`(正向生成)。
- 派生视图:`STL_TO_LAD`(STL→LAD 显示名)、`ARITH_FROM_STL`(累加器式 STL→LAD 名)、`LAD2STL`(LAD→STL)、`LIBRARY_BLOCKS`(库块引脚)、`pinsOfMnemonic`、`callPinNames`、`timerMs`。
- **数据框**:`boxOf(name, { IN1:'VD7424', IN2:'0.1', OUT:'VD7424' })` 按**引脚名**填值,自动排成 operands 顺序;拼错引脚名抛错(不静默丢弃);EN/ENO 与库块条件型引脚(如 `First`)不许填数据。
- 加新指令 = 加**一条**定义,连接逻辑不动;未登记的指令渲染器按操作数个数回退。

## 2. STL→LAD 四条语义(全部用主人 `_verify/电表.awl` + MicroWin 截图双向核对)

1. **共享 EN 的连续盒 = 并联支路**。同一条 `LD` 之后、中间**没有 AENO** 的连续盒,在 LAD 里是一个触点分叉到几个盒(电表 N6 的 4 个 I_DI/DI_R、N8 的 3 个 MUL_R)。
2. **AENO 才是串联**:下一盒挂在前一盒的 ENO 上(电表 N8 的第 3、4 个 MUL_R)。
3. **`= L60.0` / `= L63.7` 是 MicroWIN 自动插入的 EN 缓存位**,LAD 里看不见 ⇒ 反推只记进 `enCache`,不出 rung;`LD L60.0` 取回条件树;CALL 参数里出现该位 ⇒ 变成该引脚的独立条件树(`pinTrees`,如 MBUS_MSG 的 `First`)。
4. **`MUL_R` 在 .awl 里是两条**:`MOVR IN1,OUT` + `*R IN2,OUT` ⇒ 反推按条件合回一个三引脚盒。**条件**:前一条是 MOVR、后一条是算术助记符、目标同址。只有 MOVR ⇒ `MOV_R`;MOVR + `/R` ⇒ `DIV_R`;单独 `+R IN1,OUT` ⇒ `ADD_R(IN1,OUT,OUT)`。⚠️ 判断必须用**原始** STL 助记符(`box._stl`),先把 `*R` 改成 `MUL_R` 就永远合不上。

## 3. 显示口径(按主人 9 张 MicroWin 截图逐项对齐)

| 项 | MicroWin 显示 | 说明 |
|---|---|---|
| 比较触点 | `>=I` / `<I` | 宽度后缀映射 `B→B, W→I, D→D, R→R`;常量画在触点下方 |
| 转换盒 | `I_DI` / `DI_R` | 不是 STL 的 `ITD`/`DTR`;`MOVR→MOV_R` |
| 定时器 | `TON` 盒 + 编号在**盒正上方** + 脚注 `100 ms` | 时基由编号决定:T37–T63/T101–T255=100 ms,T33–T36/T97–T100=10 ms,T32/T96=1 ms;TONR 分组不同 |
| 未接 ENO | `→|`(箭头末端短竖线) | **只有带 ENO 输出引脚的盒**才画;TON/CTU 与 MBUS_* 都不画 |
| EN 与 Mode | **两个独立 SM0.0 触点**(不合并成竖线分叉) | AWL 里本来就是两条独立 `LD SM0.0` |
| 串联中间变量 | 两侧**都显示**(如 N8 的 `VD7440`) | 不要隐藏 |
| 引脚 | 每个输入引脚都有盒外线头(12 px),值在盒外左侧 | 行距统一 56 px(2026-12-16 主人指出 46 时上下两行触点贴得太紧)(要容得下引脚上方的触点标签) |

## 4. 渲染器结构(`lib/lad-svg.mjs`)

- 输入是 `stl2lad` 产出的 rung 树:`{ branches, output, pinTrees }`;节点 `contact / edge / cmp / series / parallel / coil / box`。
- 盒几何:`boxGeom` 算宽(左引脚名+右引脚名+34,最小 124;参数值不占盒宽)与高;`boxInsYs`/`boxOutYs` 等距排引脚;`boxSvg` 画盒与引脚。
- 母线:粗灰线 `BUS=6`,每个 rung 入口 + 盒带能流的引脚行 + 引脚条件树行都接一条横线(`collectEntries`)。
- 箭头:支路以带 ENO 的盒结尾时画 `→|`;并联分支只对 box 项画(series 项在它自己的 draw 里画,避免重复)。
- `renderNetworkSvg(net)` 按**网络**渲染(共享母线/并联才正确);`renderRungSvg(rung)` 只给单行预览用。

## 5. 工具

`node tools/awl2html.mjs <file.awl> [--out x.html] [--call-map SBR26=MBUS_CTRL,SBR27=MBUS_MSG]`

- `--call-map`:把 `CALL SBRxx` 渲染成库块盒(电表块的 `SBR26`/`SBR27` = MBUS_CTRL/MBUS_MSG)。
- 输入 .awl 一律按 GB18030 解码(项目产物都是 GBK)。

## 6. 验证口径

- 电表 27 网 + 一份**结构完全不同**的组合测试(`_sb/work/combo.awl`,8 网:单独 MOVR / MOVR+*R / MOVR+/R / 单独 +R / TON T33 / 两条独立支路 / AENO 串联)⇒ 渲染结果与指令表合并**前**逐字节相同。
- 27 网 SVG 自检:无文本越界、无同坐标重影、无 `undefined/NaN`。
- **2026-12-16 主人复验通过**:电表块 27 网 HTML 梯形图验证通过(当前渲染器产出的 27 个 SVG 与桌面交付产物 `电表_完整梯形图.html` 逐字一致)。

## 7. 生成侧:`boxStl` 发射器(`lib/box-stl.mjs`,2026-12-16)

生成器不再手拼盒指令的 STL 操作数顺序,统一用数据框(与渲染侧 `boxOf` 同一张指令表):

```js
boxStl('TON',   { topLabel: 'T37', PT: 'VW2102' })          // ['TON    T37, VW2102']
boxStl('SUB_I', { IN1: 'VW2', IN2: 'VW6', OUT: 'VW20' })    // ['MOVW   VW2, VW20', '-I     VW6, VW20']
boxStl('FILL_B',{ IN: '+0', OUT: 'VW2100', N: 10 })         // ['FILL   +0, VW2100, 10']
```

- 返回**行数组**(算术族可能要两条);生成器用 `L.push(...boxStl(...))` 或数组内 `...boxStl(...)`。
- **定时器/计数器**:编号走 `topLabel`,单操作数 PT/PV ⇒ `TON T37, PT` / `CTU C0, PV`;缺编号直接抛错。
- **算术/字逻辑**(arith):LAD 三引脚 IN1/IN2/OUT,STL 是两操作数 `op IN2, OUT`(= OUT op IN2)。发射规则:
  - IN1 与 OUT 同址 ⇒ 单条 `op IN2, OUT`;
  - IN2 与 OUT 同址:对称运算(ADD/MUL/AND/OR/XOR)⇒ 单条 `op IN1, OUT`;**SUB/DIV ⇒ 抛错**(两条 STL 无法表示 IN1−IN2 写入 IN2);
  - 都不同址 ⇒ 先 `MOV IN1, OUT`(I→MOVW、DI→MOVDW、R→MOVR)再 `op IN2, OUT`(SUB/DIV 此时即 IN1−IN2 / IN1÷IN2)。
- **就地转换** `I_BCD`/`BCD_I`:STL 只写一个操作数,要求 IN 与 OUT 同址,否则抛错。
- **其余盒**:slots 按 **STL 参数顺序**填:BLKMOV_B/W/D、FILL_B = `IN, OUT, N`;ATT = `DATA, TBL`;FIFO/LIFO = `TBL, DATA`;READ_RTC/SET_RTC(TODR/TODW)= `T`。缺值抛错,不生成残缺 STL。
- **接入范围**:`processes/中央供料/blocks/` 全部 6 个块的盒指令已改走 `boxStl`,文件内不再有手拼盒 STL;AENO 与空行位置保持原样(算术两行之间原来有 AENO 的地方拆成两个单行盒调用,不改变字节)。
- **验证**:中央供料/骅国/考题6路/天海合聚 四份规格改造前后 `.awl` + `_数据块.txt` 逐字节相同;新增 `test/box-stl.test.mjs` 8 例;全量测试 372→380 全绿。
- **边界**:FILL/BLKMOV/ATT/FIFO/TODR/TODW/I_BCD/BCD_I 只补了 slots、**未加 pins**(渲染仍走操作数个数回退,LAD 引脚显示未经 MicroWIN 截图核对);ROUND/TRUNC/SEG 等仍未定义 slots,`boxOf` 尚不可用。
