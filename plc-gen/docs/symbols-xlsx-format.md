# 符号表 .xlsx 交付格式(权威 · 2025-06 会话定稿)

> 本文件固化"把 PLC 符号表交付给主人的 Excel 表格"的**最终格式与工作流**。
> 属于 `.awl` 生成主路线外的**配套符号交付能力**,供主人从 Excel 复制粘贴进 MicroWIN SMART 符号表。
> 相关代码:`lib/xlsx-write.mjs`(零依赖 .xlsx 写入器)、`tools/symbols-xlsx.mjs`(从符号 JSON 出 .xlsx)、
> 示例 `examples/symbols/pump_symbols.json`、产物 `samples/pump_symbols_符号表.xlsx`。

---

## 1. 为什么是这个载体(MicroWIN SMART 真况,勿再走歧路)

- **MicroWIN SMART 符号表不能单独导出成文件,只能随 .smart 工程保存**(主人实测)。
  因此早期"生成一份可被 MicroWIN 直接导入的符号文件(.sym/.csv)"的设想**作废**。
- 但符号表内容可通过 **Windows 剪贴板**复制/粘贴:
  - 把 Excel 里"符号名/地址/注释"几列内容**全选复制 → 粘贴进 MicroWIN 符号表**,可一行行填入。
  - MicroWIN 手册"剪切/复制/粘贴"章节确认符号表行/列可复制,粘贴为制表符分隔。
- 中文可直接作符号名(主人实测;约束:符号名不能以数字开头、不能与系统符号/地址重名)。

## 2. 交付格式(主人确认定稿)

一份 `.xlsx` 里,**所有符号表放在同一张 worksheet**,上下堆叠;每张符号表块 = 合并表名行 + 表头 + 数据;表间空 3 行。

```
Row 1   [输入输出符号]                 ← A:C 合并成一格,文字直接为符号表名(主人复制此格文字给 MicroWIN 新符号表重命名)
Row 2   符号名 | 地址 | 注释
Row 3   总启动 | I0.0  | 一键启动按钮
...     (数据行)
(空 3 行)                              ← 表与表之间间隔 3 行
Row 18  [内部中间位]                   ← A:C 合并
Row 19  符号名 | 地址 | 注释
...     (数据行)
(空 3 行)
...
```

- worksheet 底部标签名 = 工程 title(仅作文件级标签,非 MicroWIN 符号表名)。
- 每张符号表在 MicroWIN 里的名字,取自该块第一行合并文字(即该表的 name),**无"符号表名:"前缀**,主人新建符号表后手动重命名。
- **表名行(合并格)文字水平居中**(styles.xml 第 2 个 cellXfs,`horizontal="center"`)。已在 WPS 实测居中生效。
  ⚠️ **DSH 侧边栏预览该 .xlsx 显示不居中,是侧边栏预览渲染库未解析居中样式的兼容性问题,非文件格式错误**;
  **以 WPS/Excel 为准**(主人已确认),不必为侧边栏改格式。

## 3. 列与语法约束(生成时遵守)

| 列 | 说明 |
|---|---|
| 符号名 | 中文/字母/下划线/数字均可,**不能以数字开头**;不能是关键字;与系统符号/本表符号不可重名 |
| 地址 | MicroWIN 支持的区:`I Q M SM AI AQ V S C T HC`,如 `I0.0`/`Q0.2`/`VW100`;同一地址不可重复 |
| 注释 | 中文/说明均可,最长 79 字符 |

## 4. 代码与用法

- 写入器 `lib/xlsx-write.mjs`:
  - 纯 Node、**零第三方依赖**(自实现 ZIP STORE + `zlib.crc32` + OOXML 最小部件;字符串用 inlineStr,UTF-8 直接含中文)。
  - 行格式:`[c1,c2,c3]`(普通行)或 `{ cells:[...], merge:[from,to] }`(该行合并,1-based 列号)。
  - 合并渲染为 `<mergeCells><mergeCell ref="A1:C1"/>...`。
- 工具 `tools/symbols-xlsx.mjs`:
  ```bash
  node tools/symbols-xlsx.mjs examples/symbols/pump_symbols.json -o samples/pump_symbols_符号表.xlsx
  node tools/symbols-xlsx.mjs <spec>.json --inspect      # 打印结构摘要
  ```
- 输入 JSON:
  ```json
  {
    "title": "工程/文件标签",
    "tables": [
      { "name": "表名", "rows": [ ["符号名","地址","注释"], ... ] },
      ...
    ]
  }
  ```
  所有 `tables` 依序压进同一 worksheet,每张表空 3 行隔开。

## 5. 主人用法(复制粘贴进 MicroWIN)

1. 用 Excel/WPS 打开 .xlsx。
2. 选第一张表块:**复制 A 列(表名行)的文字(如"输入输出符号")** → 在 MicroWIN 项目树右键"插入 > 符号表"新建一张,重命名为该文字。
3. 回到 Excel 选中该表块数据区(符号名/地址/注释三列)**全选复制** → 粘进 MicroWIN 那张符号表。
4. 重复第 2、3 步处理其余表块。

## 6. 集成状态(已并入主规格)

- ✅ **符号表已并入主规格**:`spec.symbols = { title?, tables:[{name, rows}] }`。`tools/plc-program.mjs` 生成 .awl 时,
  若规格含 symbols,自动在**同目录写 `<名称>_符号表.xlsx`**(如 `pump_rotation.awl` ↔ `pump_rotation_符号表.xlsx`)。
- ✅ **已接进 DSH 插件 `plc_program`**:执行返回含 `xlsxPath/xlsxBytes`(规格含 symbols 时),渲染文本一并提示主人。
- ✅ 示例 `examples/programs/pump_rotation.json` 已带 symbols(3 张表)。
- 实现:`lib/symbols-xlsx.mjs`(共享布局)+ `lib/xlsx-write.mjs` + `tools/symbols-xlsx.mjs`(独立符号 JSON 入口)。
- ⚠️ 旧版 `samples/pump_symbols_v2.xlsx`(多 worksheet 方案)已被单 sheet 多表替代,已删。
