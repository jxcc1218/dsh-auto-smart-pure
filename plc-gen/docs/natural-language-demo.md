# 自然语言 → 梯形图程序 · 端到端演示(demo)

> 演示"一段自然语言 → MicroWIN 可打开、可编译、可渲染成梯形图的 .awl 程序"的完整链路。
> 底层文档:`docs/project-requirements.md`(目标)、`docs/awl-import-breakthrough.md`(格式与黄金法则)。

## 0. 输入(一段自然语言)
> "做一个电机控制系统:主程序每次扫描都调用电机运行子程序。
>  子程序里:启动按钮 I0.0 按下就把电机 Q0.0 置位并自锁;停止按钮 I0.1 按下复位电机。
>  电机一运行就启动一个 5 秒定时器 T37,到时把预热完成标志 M0.0 置位;
>  每次预热完成(M0.0 上升沿)就把累计运行次数 VW100 加一;运行次数达到 50 时点亮指示灯 Q0.1。"

## 1. 中间产物:声明式程序规格(spec)
自然语言由 LLM/agent 翻译成厂商无关的 JSON 规格(见 `examples/programs/motor_control.json`),
贴近梯形图直觉,由 lib/plc-builder 组装:
- 触点/常闭/线圈/置位/复位/边沿/盒(TON/INC_W/比较等);
- 块(OB/SBR)+ 网络 + 中文注释。

## 2. 生成 .awl
```bash
node tools/plc-program.mjs examples/programs/motor_control.json -o out.awl
# 或仅查看:
node tools/plc-program.mjs examples/programs/motor_control.json --inspect
```
产物是 GBK 编码、MicroWIN 认的 STL 文本(触点/线圈/置位复位/TON/INCW/比较/中文/多块)。

## 3. MicroWIN 验证(已实测)
`out.awl`(= samples/motor_from_spec.awl,与已验证的 gen_demo_motor_v4.awl 结构一致)经 MicroWIN 导入:
- **5 个网络全部渲染成梯形图**(置位/复位盒、TON 定时器、INCW、比较、触点、线圈);
- **中文块名/注释正常**(GBK);
- **程序可编译运行**。

## 4. 架构(可维护 / 可移植 / 可扩展)
```
自然语言 ──(LLM/agent)──> 声明式 spec(JSON) ──lib/plc-builder──> PlcProgram(厂商无关)
                                                                    │
                                        adapters/smart200-awl(.awl, MicroWIN 梯形图)
                                        adapters/tia1200(未来,TIA)
```
- **换 PLC 品牌**:只加一个新 adapter,spec/builder 层不变(可移植)。
- **加指令**:在 `lib/stl-dict.mjs` 加一条(kind/arity/constPref)+ `lib/lad2stl.mjs` 映射(可维护)。
- **加结构/块**:扩展 `lib/plc-builder.mjs` 的 helper + adapter 的 renderBlock(可扩展)。

## 5. 复用/扩展点一览
| 想改什么 | 改哪 | 例子 |
|---|---|---|
| 支持新指令 | `lib/stl-dict.mjs` + `lib/lad2stl.mjs` | 加 TOF、逻辑与或异或 |
| 支持新 PLC(如 TIA) | 新 adapter | `adapters/tia1200.mjs` |
| 更高层"从自然语言直出" | 接 LLM/DSH,产 spec JSON | 见 docs/dsh-wiring-plan.md |
| 增加网络/块形态 | `lib/plc-builder.mjs` + adapter | 多输出并联用 LPS/LRD/LPP |
| 换文件编码/方言 | adapter 层 | GBK→其它 |

## 6. 待办(如需更完整)
- 符号表在 MicroWIN 的表示(让梯形图显示符号名而非绝对地址);
- 补齐剩余指令族(TOF/TONR/块传送/逻辑位运算等,加 dict + MicroWIN 实测);
- LLM/DSH 插件正式接入(自然语言直产 spec → .awl)。
