# 知识库更新日志

## 2026-11-30
* **Update**: 上机验证通过(主人 MicroWIN 截图):产物 SR60_五模块测试.smart 正常打开,系统块对话框五模块逐项正确(DR32 I8.0/Q8.0、DR32 I12.0/Q12.0、QR16 Q16.0、QR16 Q20.0、DR08 Q24.0),左侧 I/O 分段也正确。readModules 的 inStart/outStart 是槽位基址不是点数(QR16 inStart=16 但无输入点,界面显示 -)。 —— [sysblock-modules-write-2026-10-23](sysblock-modules-write-2026-10-23.md)
* **Update**: 上机验证失败并修复:容器头 0x6C(SH3)/0x40(DEM) 的 inflate 长度字段未同步 -> MicroWIN 报「无效项目文件」。已加 bodyLenOffset + writeBody 重写 + 3 条测试。另用主人给的示例系统块.smart(同配置)交叉验证:去掉工程名长度差后逐字节差 0.427%,全部是时间戳/哈希/堆指针/保持范围,无结构差异。 —— [sysblock-modules-write-2026-10-23](sysblock-modules-write-2026-10-23.md)
* **Update**: 新增扩展模块写入模块与 KB:按 ident 逐块扫描 donor(修复 QR16 被 DR32 填充),往返残差降到 12~19B(0.02~0.04%),长度 4/4 精确 —— [sysblock-modules-write-2026-10-23](sysblock-modules-write-2026-10-23.md)

## 2026-09-10
* **Initialization**: 知识库建成,采用 **Google OKF v0.2** 规范(`docs/kb/`)。
  结构:`manual/`(官方手册知识) + `project/`(主人实测知识),含渐进式披露入口 `index.md`。
  工具:`tools/kb.py`(find/show/toc/page/sec/validate/overview/log)。
* **Creation**: [manual/hardware.md](manual/hardware.md) —— CPU 型号点数表、扩展模块清单、存储器寻址范围。
* **Creation**: [manual/addressing.md](manual/addressing.md) —— I/O 地址分配规则(`human-reviewed`:含主人对"4 字节"的纠正)。
* **Creation**: [manual/toc.md](manual/toc.md) —— 系统手册完整目录索引(500 条,含页码)。
* **Creation**: [manual/instructions/](manual/instructions/) —— 19 个指令族概念文件(9.1 已填充,其余为骨架)。
* **Creation**: [project/microWin-verified.md](project/microWin-verified.md) —— 主人 MicroWIN 实测事实汇总。
* **Creation**: [project/gotchas.md](project/gotchas.md) —— 踩坑记录 G1–G8(含 agent 犯错记录,防重犯)。
