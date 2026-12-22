---
okf_version: "0.2"
---

# plc-gen 知识库

本知识库收录 **S7-200 SMART / STEP 7-MicroWIN SMART** 的工程知识,供 AI agent 生成与审查 `.awl`(STL/LAD)程序时查证。

## 怎么用(agent 必读)

1. **先读本文件**(index.md)——了解有什么知识、在哪。
2. **按需深入**:读对应子目录的 `index.md`,再打开具体概念文件。
3. **查证顺序**:`manual/`(官方手册) → `project/`(主人实测) → `samples/`(真实工程)。
4. **冲突时以 `project/` 为准**——官方手册是理论,`project/` 是主人 MicroWIN 实测事实。
5. **不得凭印象**:凡硬件/地址/指令相关决定,必须先在此查证(见 `docs/generation-norms.md` §10.3b)。

## 信任层级(OKF trust tier)

本库用 OKF 的 `verified` 字段区分信任层级:

| 层级 | 判据 | 含义 |
|---|---|---|
| **human-reviewed** | `verified.by: human:owner` | **主人 MicroWIN 实测确认** —— 最高权威,生成逻辑必须遵守 |
| **machine-confirmed** | `verified.by: <agent>/<model>` | agent 从官方手册提炼,未实测 |
| unverified | 无 `verified` | 草稿/待验证 |

⚠️ **生成代码时**:`human-reviewed` 的规则可直接用;`machine-confirmed` 的须谨慎,涉及"能否画成 LAD"等渲染问题**必须主人实测**。

## 目录

* [manual/](manual/) - **官方手册知识**:源自《S7-200 SMART 系统手册》V2.8(1130 页),按主题提炼
* [project/](project/) - **项目实测知识**:主人 MicroWIN 实测事实、踩坑记录、生成规范要点

## 相关资源(库外)

* [官方手册 PDF](../official/s7-200_SMART_system_manual_zh-CHS.pdf) - 一手资料原文(1130 页),查页工具 `python tools/kb.py page N`
* [生成规范](../../generation-norms.md) - `.awl` 生成的唯一权威规范
* [I/O 地址分配规则](../../io-addressing-rules.md) - 硬件地址规则(官方 + 主人纠正)
* 工艺规范库 - 本项目不预置具体工艺规范；工艺知识可随你的插件放在 `processes/<工艺>/docs/`，或在自己的项目 `docs/` 中按需沉淀
* [交付物定义](../../deliverables-definition.md) - 一个项目该交付什么
