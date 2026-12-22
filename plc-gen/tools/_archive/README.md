# tools/_archive/ —— 已完成使命的工具(保留供追溯)

> 这些脚本**不是废弃代码,是"跑完即弃"的一次性工具**:它们已完成各自的历史任务,
> 但保留下来,方便追溯"当时是怎么做的"(项目规矩:每条结论都要有出处)。
>
> ⚠️ **不要在这里加新工具**;新工具放 `tools/`。这里只进"使命已结束"的脚本。
> 归档日期:**2026-09-11**(任务6 老工具清理,主人拍板 A 方案:归档不删除)。

| 文件 | 当年的使命 | 为什么可以归档 | 若将来要复跑 |
|---|---|---|---|
| `kb_extract_toc.py` | 从《S7-200 SMART 系统手册》PDF 提取目录 → 结构化索引 | 目录已提取完毕,产物在 `docs/official/kb/manual-index.json` + `docs/kb/manual/toc.md` | `python tools/_archive/kb_extract_toc.py`(需 PDF 在位) |
| `kb_migrate_toc.py` | 把手册目录索引迁移为 OKF v0.2 概念文件 | KB 已建成并校验通过(26 概念 / 0 问题),迁移是一次性的 | 一般不需要;KB 结构若再变才用 |
| `fix_tilde_ranges.py` | 把 Markdown 里用 `~` 表示"范围"的写法改成 en dash `–` | 全库已改完;该规则现已是铁律(AGENTS.md 第 14 条),由人/agent 遵守 | `python tools/_archive/fix_tilde_ranges.py <文件>` |
| `gen-variant-1f6h4c.mjs` | 生成"1 机 6 斗 4 截料"变体程序(规模变化的最早验证) | 已被 `processes/中央供料/tools/gen-multicircuit.mjs` 完全取代(改 spec 即可出任意规模) | 仅作**对照参考**;产物见 `processes/中央供料/samples/中央供料/中央供料系统基础工艺/变体_1机6斗4截.awl` |

## 归档原则

1. **归档 ≠ 删除**:文件仍在,git 仍可追溯,文档引用改为指向本目录;
2. 只归档"**使命已结束**"的:一次性迁移/提取/批量修正脚本,以及被取代的旧生成器;
3. **不归档**仍在用的东西 —— 尤其是开发对照工具(`_diff_block.mjs` / `_diff_manual.mjs`):
   它们是"改生成器前先跑"的**抓错第一手段**(见 `HANDOFF.md` §9.4),必须留在 `tools/`。
