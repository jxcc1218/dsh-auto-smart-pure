# examples/programs — 声明式程序规格(可扩展)

每个 `.json` 是一份"程序规格",由 `tools/plc-program.mjs` 生成 MicroWIN SMART 的 .awl。
规格层厂商无关、贴近梯形图直觉,便于 LLM/agent 从自然语言直接产出,也便于手写扩展。

## 生成
```bash
node tools/plc-program.mjs examples/programs/motor_control.json -o /tmp/out.awl
node tools/plc-program.mjs examples/programs/motor_control.json --inspect   # 仅查看文本
```

## 规格结构
```jsonc
{
  "title": "工程名", "description": "说明",
  "blocks": [
    { "type": "OB|SBR", "name": "程序块|电机运行", "number": "1|0", "networks": [
      { "comment": "网络注释(中文可)", "rungs": [ /* 见下 */ ] }
    ]}
  ]
}
```

## rung(kind)种类
| kind | 含义 | 字段 |
|---|---|---|
| `contact` | 常开触点 | addr:"I0.0" |
| `nc` | 常闭触点(AN) | addr |
| `coil` | 输出线圈(=) | addr |
| `set` / `reset` | 置位/复位(放独立网或主线链末) | addr, n |
| `and` / `or` | 串联(A)/并联(O) | addr |
| `rise` / `fall` | 上升沿(EU)/下降沿(ED) | — |
| `alwaysOn` / `firstScan` | SM0.0 常ON / SM0.1 首扫 | — |
| `box` | 盒(定时/计数/MOV/数学/比较) | mnemonic, operands:["T37",500] 或 ["VW100","VW200"] 或 ["C0",5] |
| `insn` | 原始 STL 指令(高级) | mnemonic, operands |

## LAD 渲染黄金法则(务必遵守,否则 MicroWIN 画不出 LAD)
- 盒指令放"主线链":`contact → box → and → 动作`(触点驱动盒,盒输出用 A 串联再接动作);
- **置位/复位拆到独立网络**(不要在一条链里背靠背多个 S/R + 其它 LD);
- 少用 LPS/LRD/LPP(只有真要画"多输出并联支路"才用)。

## 想新增程序
复制 motor_control.json 改内容即可;新指令需先在 `lib/stl-dict.mjs` + `lib/lad2stl.mjs` 登记(见
`docs/natural-language-demo.md` §5 扩展点)。
