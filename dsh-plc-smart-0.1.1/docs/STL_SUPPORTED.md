# S7-200 SMART STL 指令支持矩阵（本机 V2.8.2.1 实测）

> 全部结论来自 `smart-engine.exe build` 的真实编译结果（`errorCount=0` 才算通过），
> CPU = CPU ST40，语言 = STL，工程模板 = `D:\smart200\template.smart`。
> 测试脚本：`_instr.py` / `_instr4.py` / `_instr5.py` / `_instr6.py`

## 结论

**90 条候选中 86 条可用**。以下为可直接交给 AI 使用的助记符清单。

## 位逻辑

| 指令 | 说明 | 示例 |
|---|---|---|
| `LD` | 装载 | `LD     SM0.0` |
| `LDN` | 装载取反 | `LDN    I0.0` |
| `A` / `AN` | 与 / 与非 | `A      I0.1` |
| `O` / `ON` | 或 / 或非 | `O      I0.1` |
| `NOT` | 取反 | `NOT` |
| `EU` / `ED` | 上升沿 / 下降沿 | `EU` |
| `=` | 赋值 | `=      Q0.0` |
| `S` / `R` | 置位 / 复位（**必须带计数**） | `S      Q0.0, 1` |
| `ALD` / `OLD` | 串联块与 / 并联块或 | `ALD` |

> ⚠️ `S` / `R` 第二操作数是计数，**不能省略**。`R Q0.0` 会直接崩（0xC0000005），`R Q0.0, 1` 正常。

## 定时器 / 计数器

| 指令 | 示例 |
|---|---|
| `TON` | `LD SM0.0` / `TON    T37, 100` |
| `TOF` | `TOF    T37, 100` |
| `CTU` / `CTD` / `CTUD` | `LD SM0.0` / `CTU    C30, 100` |

> `TONR` 在 ST40 上不可用（错误 37 存储器寻址范围无效）。

## 数据传送

| 指令 | 示例 |
|---|---|
| `MOVB` | `MOVB   1, QB0` |
| `MOVW` | `MOVW   100, VW0` |
| `MOVD` | `MOVD   1000, VD10` |
| `MOVR` | `MOVR   3.14, VD20` |
| `FILL` | `FILL   VW0, VW10, 10`（源, 目标, 个数）|
| `SWAP` | `SWAP   VW0` |

> ⚠️ `FILL_N` / `BLKMOV_B` / `BLKMOV_W` / `BLKMOV` 在本机 **不可用**（错误 2700）。
> 用 `FILL` 代替 `FILL_N`；块移动请改用多条 `MOVW`/`MOVD`。

## 算术（S7-200 经典紧凑写法，非 IEC 风格）

| 类型 | 加 | 减 | 乘 | 除 |
|---|---|---|---|---|
| INT | `+I` | `-I` | `*I` | `/I` |
| DINT | `+D` | `-D` | `*D` | `/D` |
| REAL | `+R` | `-R` | `*R` | `/R` |

```
+I     VW0, VW4        // VW0 + VW4 -> VW4（二操作数，非三操作数）
+D     VD0, VD8
+R     VD0, VD8
```

> ⚠️ `ADD_I` / `SUB_I` / `MUL_I` / `DIV_I` / `ADD_DI` / `ADD_R` 等 IEC 风格写法
> **虽然存在于 `s7200.sig` 签名库里，但 STL 编译器不认**（错误 2700）。必须用 `+I` 这种紧凑写法。

## 自增 / 自减

| 指令 | 示例 |
|---|---|
| `INCB` / `INCW` / `INCD` | `INCW   VW0` |
| `DECB` / `DECW` / `DECD` | `DECW   VW0` |

> `INC_W` / `DEC_W` 不可用。

## 逻辑运算与移位

| 指令 | 示例 |
|---|---|
| `ANDW` / `ORW` / `XORW` | `ANDW   VW0, VW2` |
| `INVW` | `INVW   VW0` |
| `SLB` / `SRB` | `SLB    VB0, 2` |
| `SLW` / `SRW` | `SLW    VW0, 2` |
| `SLD` / `SRD` | `SLD    VD0, 2` |
| `RRW` / `RLD` / `RRD` | `RRW    VW0, 2` |

> `WAND_W` / `WOR_W` / `SHL_W` / `SHR_W` / `ROL_W` / `ROR_W` / `NEG_I` / `NEGW` 不可用。
> `RLW` 会让编译器崩溃（0xC0000005），**禁止使用**。

## 类型转换

| 指令 | 示例 | 说明 |
|---|---|---|
| `BTI` | `BTI    VB0, VW10` | BYTE→INT |
| `ITB` | `ITB    VW0, VB10` | INT→BYTE |
| `ITD` | `ITD    VW0, VD10` | INT→DINT |
| `DTI` | `DTI    VD0, VW10` | DINT→INT |
| `DTR` | `DTR    VD0, VD10` | DINT→REAL |
| `ROUND` | `ROUND  VD0, VD8` | REAL→DINT（四舍五入）|
| `TRUNC` | `TRUNC  VD0, VD8` | REAL→DINT（截断）|
| `BCDI` | `BCDI   VW0` | BCD→INT |
| `IBCD` | `IBCD   VW0` | INT→BCD |

> `B_I` / `I_B` / `B_TO_I` / `I_TO_B` / `BCD_I` / `I_BCD` 均不可用。

## 比较

```
LD     SM0.0
LDW=   VW0, 100       // 字比较：LDW= LDW> LDW< LDW<> LDW>= LDW<=
LDD=   VD0, 100       // 双字：LDD= ...
LDR=   VD0, 1.5       // 实数：LDR= ...
```

> `CMP_I` / `CMP_D` / `CMP_R` 写法不可用，必须用 `LDW=` / `LDD=` / `LDR=` 形式。

## 实数数学

`SIN` `COS` `TAN` `LN` `EXP` `SQRT` —— 均为 `指令 源, 目标` 两操作数。

> `ASIN` / `ACOS` / `ATAN` 不可用（错误 2700）。

## 控制流

| 指令 | 示例 |
|---|---|
| `FOR` | `FOR    VW0, 1, 10` |
| `JMP` / `LBL` | `JMP    1` / `LBL    1` |
| `END` / `STOP` | `END` |
| `LSCR` / `SCRT` / `CRET` | `LD SM0.0` / `LSCR   S0.0` |

> `SCRE` 语法不稳定（配合 LSCR 时错误 67），建议改用 `CRET`。

## 时钟 / 通信 / 高速

| 指令 | 示例 |
|---|---|
| `TODR` | `TODR   VB0`（读时钟到 VB0..VB7）|
| `TODW` | `TODW   VB0`（写时钟）|
| `XMT` / `RCV` | `XMT    VB100, 10` / `RCV    VB100, 10` |
| `HSC` / `PLS` | `HSC    0` / `PLS    0` |

> `READ_RTC` / `SET_RTC` 不可用，**用 `TODR` / `TODW` 代替**。

## 绝对禁用清单（会导致编译器崩溃或静默失败）

| 指令 | 后果 |
|---|---|
| `RLW` | 编译器 AccessViolation（rc=3221225477）|
| `R` / `S` 不带计数 | AccessViolation |
| `BIR VB0, 4, VD100` | AccessViolation |
| `TONR` | 错误 37 |
| `SCR` / `GET_ERROR` / `SET_ERROR` | 错误 2700 |

## 标准库指令（MBUS_* / USS_* / SINA_* / TCP_* / RDREC / WRREC 等）

**当前不可用。** 已实测三条路径全部失败：
1. `PRJ_LoadInstructionLibs` / `PRJ_ReloadInstructionLibs` → 0xC0000409（/GS fastfail，根因在 systemdata.dll+0x533A4 的版本门限检查）
2. `MWPrjDataMgr::LoadLibrariesFromFolder` → 10 个库里 6 个 fastfail、4 个返回 hr=0 但 `NumLibsInUse` 恒 0 且指令仍不被识别
3. 用具名 `SUBROUTINE_BLOCK MBUS_CTRL:SBR0` 冒充 → `CALL MBUS_CTRL, ...` 仍错误 67

**替代方案**：让 AI 直接用上面 86 条原生 STL 指令实现等价逻辑（Modbus CRC、串口收发等都可以用 STL 写出来）。

## 语法要点（易错）

1. **子程序块**：`SUBROUTINE_BLOCK SBR_0:SBR0`，只有 `SBR_n` / `INT_n` 这种系统命名能被 `CALL`，自定义名不行。
2. **VAR_INPUT 每行必须分号结尾**：`IN1 : INT ;`（无分号 → 错误 67）。
3. **`CALL SBR_0, VW10, VW12`** 的操作数个数必须与被调 SBR 的 VAR_INPUT 声明个数一致。
4. **数据块**：`DATA_BLOCK DB1` / `TITLE=` / `BEGIN` / `VW0 1234` / `END_DATA_BLOCK`。
5. **DB 寻址**：`DB1.DBW0`（配 MOVW）/ `DB1.DBB0`（配 MOVB）/ `DB1.DBD0`（配 MOVD）。`DB1.VW0` 是语法错误。
6. **所有 DB 共用同一片扁平 V 地址空间**，多个 DB 不能都从 VW0 开始（会报错误 2770 地址已分配）。
7. **编译器不校验 DB 是否存在**（`DB3.DBW0` 在只有 DB1 时也能通过）—— 必须由调用方或校验器补查。

## 相关文件

- 引擎：`_spike/smart-engine.exe`（`build` / `export` / `serve`）
- 校验器：`smartcheck.py`（纯 Python，无需装 MWSmart）
- 本表：`STL_SUPPORTED.md`