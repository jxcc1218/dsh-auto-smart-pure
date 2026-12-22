# PORTING.md — 把本项目交给「另一个 AI / 另一台机器」时的开工说明

> **本文件的用途**：本项目原本运行在 DSH harness 上（那里 `AGENTS.md` 会被**自动注入**为指令）。
> **换到别的 AI 平台/工作区后，那个自动注入不存在** —— 所以必须由**人**把本文件（或 `AGENTS.md`）
> 明确交给对方 AI，或让 AI 主动先读。
>
> **给接手 AI 的第一条指令**：读完本文件 → 再读 `AGENTS.md`（规则总入口）→ 再读 `HANDOFF.md §9`（任务板）。
> **不要跳过 `AGENTS.md`** —— 15 条铁律全在里面，跳过会重犯已踩过的坑。

---

## 1. 复制过去之后，先做什么（自检清单）

```bash
# ① 确认你在项目根目录(能看到 AGENTS.md/HANDOFF.md/core/ 的这层)
pwd

# ② 运行时依赖探测
node --version          # 需要 Node ≥ 18(本项目用 node:test / ESM)
python --version        # 知识库与对照工具用 Python 3

# ③ 跑测试(唯一硬指标 —— 必须 0 fail;条数见 AGENTS.md §2,别照抄旧快照)
node --test

# ④ 知识库校验(必须 0 问题;概念数见 AGENTS.md §2)
python tools/kb.py validate
#    若报 ModuleNotFoundError: No module named 'pypdf'
#    → pip install pypdf      (kb.py 读取官方手册 PDF 时需要;不装则跳过此步)

# ⑤ 核心能力冒烟测试(应写出 .awl + 配套数据块)
node processes/中央供料/tools/gen-multicircuit.mjs --spec 骅国 --out samples/_smoke.awl
#    期望输出两行「已写出」:一份 _smoke.awl、一份 _smoke_数据块.txt
#    ⚠️ Windows 上没有 /tmp —— 输出路径请用项目内的相对路径(如上面这条),
#       或你自己平台的临时目录。用完把 samples/_smoke* 删掉即可。
#    若报"参数区 V110 – V890 / 回路 3 个…"后仍写出文件,即为成功。

# ⑥ 语义对照(抓错第一手段,应输出 3 处「完全一致」)
python tools/compare-manual.py
```

**全部通过 ⇒ 环境就绪，可以干活。**
任一项失败 ⇒ 先解决环境，**不要**在环境不完整时改代码。

---

## 2. 本项目的运行时依赖（极少）

| 依赖 | 必需? | 说明 |
|---|---|---|
| **Node.js ≥ 18** | **必需** | 生成器/测试全用 Node。**零第三方 npm 包**（无 `node_modules`、无依赖安装步骤）|
| **Python 3** | 可选 | 仅用于 `tools/kb.py`（知识库）与 `tools/compare-manual.py`（语义对照）|
| **`pypdf`** | 可选 | `kb.py` 读官方 PDF 时用。不装则 kb 的部分命令不可用，**但不影响生成 .awl** |
| **git** | 建议 | 项目含完整历史（66 提交）。对方平台若不认 git，直接用文件也完全可用 |

---

## 3. 换机后**必须知道**的路径/平台差异

| 项 | 说明 |
|---|---|
| **文档里的绝对路径会失效** | 多处文档写作 `D:\DSH\西门子自动化\PLC项目\plc-gen`（原机器路径）。**读到就当它是"本项目根目录"**，自行替换为你的实际路径。这些只影响阅读，**不影响运行**（代码内部全用相对路径）。 |
| **`plugins/plcg1.host.mjs` 可忽略** | 那是 **DSH harness 专有**的动态插件源码（内含原机绝对路径）。换平台后没有 DSH 插件机制 ⇒ 用不到，**不要试图运行它**。生成 `.awl` 完全不依赖它。 |
| **`AGENTS.md` 不会自动生效** | 在 DSH 里它被自动注入；**在别处必须显式读**。这是最容易漏的一件事。 |
| **`lingshu_cg`（灵枢）记忆** | 原环境用"灵枢"存过 6 条铁律。换平台后该记忆不可用 ⇒ **以 `AGENTS.md` + `docs/generation-norms.md` 为准**（文本文件是唯一权威）。 |

---

## 4. 文件编码 —— ⚠️ 复制/传输过程中最容易坏的地方

| 文件类型 | 要求 | 谁保证 |
|---|---|---|
| **产物 `.awl` / 数据块 `.txt`** | **GB18030/GBK + CRLF** | 代码保证（`lib/gbk-encode.mjs` + `platform/200smart-awl.mjs`），`.gitattributes` 里 `*.awl -text` / `*.txt -text` 防止 git 转码 |
| **源码/文档 `.mjs` `.md` `.py`** | UTF-8 | — |

**风险**：用某些工具（含 PowerShell `Set-Content`）批量改中文文件会**损坏编码**。
- `AGENTS.md` 禁止清单里明确写了：**❌ 用 PowerShell `Set-Content` 批量改 UTF-8 中文文件**
- 复制文件夹时用**二进制复制**（`tar`/`robocopy`/普通拷贝），**不要**用会"智能转码"的工具。

---

## 5. 这个项目是干什么的（30 秒版）

**分层**：通用本体（`core/lib/platform/tools`）+ 可插拔工艺插件（`processes/<工艺>/`）。本仓库附带 `processes/中央供料/` 插件；插件接口见 `processes/README.md`，删除插件目录不影响通用声明式路线。

**把自然语言/结构化需求 → 变成 STEP 7-MicroWIN SMART 能导入并渲染成梯形图(LAD) 的 `.awl` 程序。**

- 主战场：`processes/中央供料/samples/中央供料/骅国/`（3 回路 11/12/17 斗，共用截料阀）
- 验证场：`processes/中央供料/samples/中央供料/中央供料系统基础工艺/`（2 回路 8+8 斗，主人实测的权威语料）
- **骅国程序已真机验证通过**（2026-09-12）
- 交付纪律：**`.awl` 必须同时给配套数据块**，否则导入后参数全 0、程序"没反应"（G15 教训）

**人机分工**：AI 负责生成 + 自检；**人在 MicroWIN 里导入、编译、逐块翻看验证**。
⚠️ 关键：**"编译通过" ≠ "能画成梯形图"** —— "无效程序段"不报编译错，**必须**在 MicroWIN 里逐块翻看。

---

## 6. 规矩从哪来（别问"为什么这么怪"，每条都有出处）

本项目规则**不是先验设计的，是从实测里长出来的**：几乎每条铁律都对应一次
"AI 犯错 → 主人 MicroWIN 截图/指正 → 才立规"。查证顺序：

1. `AGENTS.md`（15 条铁律速览 + 禁止清单 + 固定动作）
2. `docs/generation-norms.md`（**权威条文**，冲突时以它为准）
3. `docs/kb/project/gotchas.md`（G1–G18 踩坑全文，带出处）
4. `docs/kb/index.md`（知识库入口，`python tools/kb.py find <词>`）
5. `docs/kb/project/microWin-verified.md`（MicroWIN 实测事实）

**「搜不到」≠「不存在」** —— 官方手册 PDF 在 `docs/official/`（若被 .gitignore 排除，从"完整包"或原机取）。
