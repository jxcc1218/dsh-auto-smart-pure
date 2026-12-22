# 网络段攻坚 · 阶段二记录(受控样例突破)

> 本阶段(续接会话)新增成果。配套读 `delivery-summary.md` / `CONTINUE.md` / `smart200-format-plan.md`。
> 关键转折:本机**装有 MicroWIN**(`D:\smart200\`),且主人产出了多份**非空、仅差一个触点/网络/地址**
> 的受控样例 —— 让文档判为"最难的梯形图网络段"从"不可解"进入"可解、需多轮",并**已破解网络 BOOL
> 操作数的地址/区域编码**(见 §9,阶段三)。

## 9c.【阶段三·续】操作数类型/宽度字节体系完整确认:bit=01 byte=02 word=04 dword=08
由 var_dword(MOV_DW VD)确认 dword=`08`,再由主人产出 `var_byte.smart`(第二网络 **MOV_B**,`VB100→VB200`)
确认 **byte=`02`**。三份 MOV_B/W/DW 与 BOOL 触点同构对照(同为 V 区、纯字节偏移,只变宽度):
| 样例 | 指令 | 操作数 | 类型字节 | 区域 | 偏移 |
|---|---|---|---|---|---|
| base/var_addr | BOOL 触点 | I0.0/M0.0/Q0.0 | `01`(bit) | I=01… | byte*8+bit |
| var_byte | MOV_B | VB100/VB200 | `02`(byte) | V=10 | 纯字节偏移 `64 00`/`c8 00` |
| var_word | MOV_W | VW100/VW200 | `04`(word) | V=10 | 纯字节偏移 `64 00`/`c8 00` |
| var_dword | MOV_DW | VD100/VD200 | `08`(dword) | V=10 | 纯字节偏移 `64 00`/`c8 00` |
- **结论**: 操作数记录 `02 00 <type> <area> 00 00 00 <offlo> <offhi> …`;
  type = bit`01`/byte`02`/word`04`/dword`08`(= 2^0..2^3, 2^k 型枚举,bit 为位、B/W/DW 为 1/2/4 字节);
  area: I=01 Q=02 V=10 M=20;bit 用 byte*8+bit,B/W/DW 用纯字节偏移。
- 实测: MOV_B VB100/VB200 记录 `02 00 02 10 … 64 00/c8 00`(var_byte @3798/@3825 等);
  MOV_W/W var_word、MOV_DW var_dword 同构,仅 type 字节 02/04/08 不同。
- 遗留: 立即数操作数、M/SM 区之外区域、网络逻辑连线(`ea 07`/midline)语义、块头 4 字节校验。
  (符号名操作数已在 §9d 澄清 = 仍存绝对地址。)

## 9d.【阶段三·续】符号名操作数 = 仍存绝对地址(负结果,已澄清)
由主人产出 `var_sym.smart`(符号表加 `阀门1→M0.0`、`阀门2→M0.1`,网络第二个触点即 M0.0):
- 符号表出现两条新记录 `阀门1`/`阀门2`(M 区,rec@5959/@6000,名字 GBK)。
- **但网络操作数仍存绝对地址**: var_sym 第二个触点 @2452 仍是 `M0.0`(area=0x20,bit=0),
  与 base 的 M0.0 一致;base vs var_sym 网络体经 +3 位移对齐后 **0 字节差异**。
- **结论**: MicroWIN SMART 网络操作数**始终存绝对地址**(area+offset),符号名只是符号表/显示层
  的语义标签,**不改变网络操作数编码**。因此本套绝对地址操作数解码已覆盖"带符号名"的引用,
  无需另解一种"符号引用"编码。
- 意义: 写网络操作数时,即使上层用符号名,落盘仍是绝对地址 → 简化写入器(只需把符号名解析成地址)。

## 9e.【阶段三·续】立即数/常量操作数:存字面数值(LE),非 area+offset
由主人产出 `var_imm.smart`(第二个网络 MOV_W,**源 = 立即数 500**,目的 = VW200),与
var_word(MOV_W 源 = 地址 VW100)对照,观察源操作数记录的差异:
- **地址源**(var_word, VW100): `02 00 04 10 00 00 00 64 00` → marker `02 00`,type`04`,area`10`,off`64 00`
- **立即数源**(var_imm, 500): `01 01 04 01 f4 01 00 00 00` → 开头 `01 01`(异于地址的 `02 00`),
  type 仍 `04`(word),area 位换成指示符 `01`,随后 **`f4 01` = 500 (uint16 LE 字面数值)** + 填充 `00 00 00`。
- **结论**: 立即数操作数存**字面数值本身(uint LE)**,不存 area+byte-offset;用与前导 marker(`01 01`
  对 `02 00`)与 area 位的"立即数指示符"与地址操作数区分。数值 500(`f4 01`)实测确认。
- ⚠️ 说明: `01 01` marker 与 area 位指示符的确切语义只观察了一例(500),换不同值/不同指令(MOV_DW
  立即数、不同常量)可进一步确认。但"立即数存字面值"这一核心已确立。
- 意义: 至此操作数类型覆盖 = 地址(bit/byte/word/dword + 符号名)+ 立即数/常量;`PlcPoint` 与常量
  均可表达为网络操作数。

## 9b.【阶段三·续】字操作数(词)记录已解码(MOV_W 含 VW100/VW200)
由主人产出 `var_word.smart`(base + 第二个网络: 常开触点 I0.1 驱动一条 **MOV_W**,`VW100→VW200`),
观察到:
- **指令助记符与引脚为明文 ASCII**: `MOV_W`、`EN`、`ENO`、`IN`、`OUT` 在解包流里直接可见
  (印证 smart200-format-plan 早期"助记符全明文"观察),指令元素以 `02 03 01` 之类引导。
- **字操作数记录**(MOV_W 的源/目的)形如:
  ```
  02 00 04 10 00 00 00 <offlo> <offhi> 00 00 <tag>
  ```
  - 与 BOOL 位操作数 `02 00 01 <area> 00 00 00 <byte*8+bit>` 对照,可见:
  - **第 3 字节为"类型/宽度"**: BOOL=`01`,MOV_W 字操作数=`04`(byte/dword 的码待补)。
  - **第 4 字节 = 区域**(不变): V=`10`(两个操作数都是 `04 10`)。
  - **偏移字段**: 字操作数直接存**字节偏移**(VW100→`64 00`=100,VW200→`c8 00`=200),
    不乘 8、无 bit(词无位)。→ 与 BOOL 的 byte*8+bit 是两类不同偏移编码。
- **实测**: MOV_W 源 VW100 编码 `64 00`,目的 VW200 编码 `c8 00` ✓(见 var_word @~3695/@~3730)。
- 说明: `04` 是否为"word=2字节"通用码、VD 双字/VDW 的码,仍需"VD 操作数"样例确认。
  网络/块校验 4 字节仍未破解。

## 9. 【阶段三·重大突破】网络 BOOL 操作数记录已解码并实测验证
由主人产出 `var_addr.smart`(base 的 I0.0 改为 **V100.7**,跨区+大跨度字节偏移+高位 bit),
跨区大跨度变化让"操作数池"浮现 → 直接解出网络操作数记录:
```
02 00 01           记录标记
<area 字节>         区域: I=01 Q=02 V=10 M=20 (SM 疑 40)  ← 与符号表区域码一致
00 00 00           3 字节常量/填充
<addr lo><addr hi> uint16 LE = 字节偏移×8 + bit(与符号表位地址公式一致)
00 00 …            余下填充
```
**实测验证**(`tools/net-operands.mjs`):
- base(`I0.0--[ ]--M0.0--[ ]--( )--Q0.0`): 解出 `I0.0`、`M0.0`、`Q0.0`,三处 `addr=0` ✓
- var_addr(首触点 I0.0→V100.7): 解出 `V100.7`(`27 03`=807=100*8+7)、`M0.0`、`Q0.0` ✓
- 三个操作数记录在 base@2414/2449/2484,var_addr@2418/2453/2488(+4 位移)。
- **区域码 + 位地址公式与符号表完全一致** → 地址可在符号表与网络操作数间统一表达。
- 说明: 该记录编码的是**操作数地址/区域**;每操作数前有 `... 00 02 00 01` 等上下文,网络里
  三个操作数(首触点/次触点/线圈)皆同构。触点/线圈的"角色"、连线/逻辑(`ea 07 …` 描述符、
  midline `01 03 01` 数据)尚未映射到语义,待续。
- **尚未验证**: VD/VW 双字与 dword/byte 类型码、M/SM 之外区域、带符号名操作数、立即数(注: VW
  字操作数已在 §9b 由 var_word 验证)。

## 10. 网络段攻坚(供续接)
- 下一步: 用"仅改网络里某触点为 VD/VW 字操作数"等新对照,补全非 BOOL/字操作数记录格式;
  再解 `ea 07 …` 描述符与 midline 连线数据的语义,才能写出完整梯形图网络。
- 终目标仍是 `adapters/smart200.js` 正式写入器(符号已能写,BOOL 位操作数地址已能解)。

## 0. 本机 MicroWIN(推翻文档"未安装"假设)
- 主程序 `D:\smart200\MWSmart.exe`,配套 `compilers.dll`/`objectmanagers.dll`/`datamanagers.dll`/
  `storeretrieveverify.dll`/`MWSmart404.dll`/`MWSmart804.dll`/`executive.dll`/`systemdata.dll`。
- 数据/样例 `C:\Users\Public\Documents\Siemens\STEP 7-MicroWIN SMART\`(含真实 sample.smart 与
  11KB `TD400C_V2_*_Faceplate.smart`)。
- `D:\smart200\template.smart` 是**另一容器族**(魔数 `DEM`/`R01.00`,非 `SH3`/`R02.04`),暂不混用。
- `D:\smart200\Xsd\` 全是 GSDML 设备描述,**与梯形图格式无关**。

## 1. 从 DLL 挖到的内部对象模型词表(全新证据)
几个 DLL 抽出 MicroWIN 内部对象类型 ID 与生命周期,证实网络段存储模型是"格子/行/网络/块":
- 操作数: `g_mwBase/Lit/Addr/VarOpID`(字面量/地址/变量三类 operand)
- 元素(网络格子): `g_mwBaseElemID`/`g_mwCellElemID`/`g_mwLineElemID`,+`CellElemMap`/`LineElemList`
- 网络: `g_mwCellNetID`/`g_mwLineNetID`/`g_mwNetListID`
- 块/目录: `g_mwPouID`/`g_mwBlkFolderID`/`g_mwGlbSymTblID`/`g_mwDataBlockID`
- 块编译: `CompileProgramBlock`/`ReverseCompileProgramBlock`/`DownloadOB/UploadOB`(皆 decode↔encode)
- 校验关键词(每个二进制都有): `SFCRC16`、`F_IO_StructureDescCRC`、`OutputFingerprint`、`CRCPoint`、`MWMidline`
- `storeretrieveverify.dll`(store-retrieve-verify): 块类型标签 `ORGANIZATION_BLOCK`/`SUBROUTINE_BLOCK`/
  `Network N`/`POU Symbols`,错误 `invalid stored block lengths`/`invalid code -- missing end-of-block`/
  `header crc mismatch` → **块是长度定界的,配块头校验(疑 CRC16 族)。**
- **解读**: LAD 程序本质是格子图(grid/cell/line),元素对象带 CRC 指纹 —— 与 .smart 里"网络描述符 +
  midline 连接数据"的形态吻合。

## 2. 受控样例(主人产出,已编译)
`<本项目根目录>\samples\{base,var_contact,var_network}.smart`(+ `.inflated.bin`),皆 SH3/R02.04:
- **base**: MAIN 内一个网络 `I0.0--[ ]--M0.0--[ ]--( )--Q0.0`(双常开触点串联驱动线圈)。
- **var_contact**: 复制 base,仅改一个触点地址(如 I0.0→I0.1),余不变。
- **var_network**: 复制 base,在下面加第二个同型网络。
> ⚠️ 工程名嵌入头部且随文件名长度变化(base=4 vs var_*=11 → 全局 +7 位移)。对比前需按"锚点偏移对"
> 消除(见 `tools/shift-diff.mjs`)。

## 3. 关键突破:非空对照收敛差异窗口
用"尾部回比公共后缀"量化(旧 `p1a` 空 vs `p1b` 一网络 曾让差异散布 41909B/85% 用户区):
| 对照 | Δlen | 公共后缀起点 | 差异窗口 |
|---|---|---|---|
| base vs var_network | +698 | 3145(A)/3843(B) | **~3KB**(收敛,可解) |
| base vs var_contact  | +7   | 全文件 shift | 极小局部编辑 |
| 旧 p1a vs p1b        | +385 | 41959/42344 | 41909B(不可解) |
→ **证实文档判断**: 两份"非空、仅差一个触点/网络"才是钥匙。有了受控样例,网络段可逐步解码。

## 4. 触点变更(base vs var_contact): 局部编辑 + 校验字节
经 +7 位移对齐后,网络体 A[2220..3110) 仅 **49 个差异字节/11 组**,集中在:
- **MAIN 块头后 4 字节**(base `17 24 d6 f8` → var_contact `1e 5f 94 16`)随触点变 —— 内容相关指纹。
- 一组网络元素描述符 `ea 07 09 00 01 00 07 00 0f 00 <4字节变>`(多处重复)疑为触点/线圈/连线编码。
- 少量 midline/连接数据字节(如 `00 00 00 02 00 01 01 ... 01 00` vs `...01 00 00 00 01 00`)。

## 5. 加网络(base vs var_network): 仅 17 差异字节 + 槽位填/空
- 整个 3KB 窗口**只有 17 字节差**;第二网络的 ~700 字节插入区在 base 尾部空槽(≈3135)处。
- **架构洞察**: MAIN 程序 = **固定长度的网络槽位数组**。空槽是紧凑记录(~44B,每槽带序号);
  填一个真实网络把该槽替换成 ~740B 的格子数据并顺移后续空槽 → 文件变大 ≈ 网络体 − 空槽。
- 所以**网络总数不变更槽位数**;真实网络只是"填充"预留空槽。这解释了为何加网络要重排 offset/长度表。

## 6. 4 字节块校验的重要修正(待续解)
| 文件 | 内容 | MAIN 块头后 4B |
|---|---|---|
| base | 1 网络 | `17 24 d6 f8` |
| var_network | 1+2 网络 | `17 24 d6 f8`(与 base 同!) |
| var_contact | 1 网络改一触点 | `1e 5f 94 16`(不同) |
| p1a | 空 MAIN | `26 f5 ed a4` |
| p1b | 1 网络 | `f5 6b 64 b5` |
- **观察**: 加一个网络(base→var_network)**没改**这 4B;但改一个触点(base→var_contact)**改了**。
  → 这 4B **并非覆盖整个 MAIN 块的全局校验**(否则加网络也会变)。更像覆盖"某段/某子结构"
  (可能只含第一网络所在的前段元素,或与该块的身份 UUID 联动)。**机制仍未破解,须继续。**

## 6b. 触点 I0.0→I0.1 的精确字节追踪(阶段二补充)
- 网络体正确对齐(消 +7 位移)后,base 与 var_contact 仅差少量字节,不含干净的"单字节 0→1 地址位"
  (符号表 V0.0→V0.1 是一字节翻位,但**网络触点不是**)。
- 变化集中在: (1) 块头后 4 字节校验 `17 24 d6 f8`→`1e 5f 94 16`; (2) 网络描述符 payload。
- 关键: 描述符 `ea 07 09 00 01 00 07 00 0f 00` 后接 3-4 字节(`1f 00 25 00 be 01` 或 `20 00 04 00 89 02`)
  **出现在多个位置**(offset ~1350、~2120 的引用/目录区,及 MAIN 块体 ~2327),改一个触点会让多处这类
  payload 同步变(`1f 00 25 00 be 01`→`20 00 1b 00 5a 01`、`20 00 04 00 89 02`→`20 00 27 00 48 00`)。
- 推断: 这些 payload 非原始地址,更像**指向共享操作数池/字符串池的偏移或索引**;改地址使相关引用重排。
  触点地址本体在别处(操作数池),网络描述符仅引用 → **操作数池位置待定位**。
- 结论: 网络触点非符号表式的线性编码,需先找操作数池。下一步建议定位该池(见 §8)。

## 7. 新工具与库(本阶段新增)
- **`lib/smart200-network-operands.mjs`**(正式库) — 扫描/解析网络操作数记录;CLI:
  `node lib/smart200-network-operands.mjs <file.inflated> [regionStart]`
- `test/smart200-network-operands.test.mjs` — 5 例回归测试(base/var_addr/byte/word/dword),全绿(共 19 例)。
- `tools/network-delta.mjs` — 尾部回比,算公共前后缀与差异窗口(量化"重编码范围")。
- `tools/shift-diff.mjs` — 带局部位移对齐的逐字节差异(处理工程名长度差)。用法:
  `node tools/shift-diff.mjs A B <anchorInA> <anchorInB> <start> <end>`
- `tools/net-operands.mjs` / `tools/find-typebytes.mjs` / `tools/rows.mjs` / `tools/dump-region.mjs`
  / `tools/probe-tags.mjs` / `tools/inspect-smart.mjs` / `tools/movw-analyze.mjs` — 专项分析辅助。

## 8. 下一步建议(§9/9b/9c 已闭合操作数编码,更新)
1. ✅(已解) §6b 推断的"操作数池"即 §9 的 `02 00 01` 记录区;bit/byte/word/dword 类型码与区域/偏移
   已全部解码并入库+回归测试(base/var_addr/var_byte/var_word/var_dword)。
2. 补带**符号名**操作数、**立即数**操作数(尚未覆盖)。
3. 解 `ea 07 …` 描述符与 midline(`01 03 01`)连线数据语义 → 写"逻辑连线",而不只改地址。
4. 破解 MAIN 块头后 4 字节(已知:不随加网络变,随改触点变,覆盖范围待定)。
5. **写回难点**: 同一操作数有主块体 + usage 区 + POU 目录区多份副本,且 4 字节校验随内容变。
   写"改已有网络操作数地址"的最小闭环前,先解决副本同步 + 校验重算。
6. 终局写 `adapters/smart200.js` 正式写入器(符号能写 + 网络操作数地址能解 → 可开始搭框架)。
7. 全程需在装有 MicroWIN 的机器(MicroWIN 就在本机 `D:\smart200`)实测打开/编译。
