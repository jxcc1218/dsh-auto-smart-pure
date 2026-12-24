# dsh-auto-smart-pure — General-Purpose PLC Program Toolchain

Turn natural-language or structured requirements into `.awl` programs that can be imported into **STEP 7-Micro/WIN SMART** and rendered as Ladder Diagram (LAD); with the official engine wrapper, you can further generate `.smart` projects.

This is an independently published general-purpose PLC program toolchain. It provides a process-independent **generic declarative route**, core algorithm libraries, rules, and a knowledge base, with a **generic ontology + pluggable process plugin** architecture: the plugin host `plc-gen/processes/registry.mjs` and contract documentation are built in. Any process can be expressed with your own JSON spec, script, or plugin without changing the core code; this project does not include any concrete or example process plugins, preset specs, or process sample generators.

## What this project can do

- **Declarative generation**: Describe contacts, coils, timers, counters, comparisons, arithmetic, subroutines, and networks in JSON, and generate `.awl` (GBK/CRLF, Chinese comments) in one command, plus optional symbol table `<name>_符号表.xlsx`, data block `.txt`, system block checklist `.md`, and `<name>_README.md`. The README explains the role of each file and makes clear that JSON is the generation source, not a MicroWIN import file.
- **`.smart` generation (required deliverable)**: The same declarative spec can be used with `tools/gen-smart.mjs` to generate `.smart` directly (automatically handling OB1=MAIN, data blocks, 3-column symbol table, and separate I/O symbol tables; optional CPU model); the `platform/` container read/write/rewrite capability remains underneath.
- **STL reverse inference and on-demand visualization**: Parse `.awl` statement lists into a LAD structure tree for logic review; **the default deliverable contains no HTML ladder diagram**. Only when there is a block that cannot be generated and the user explicitly chooses it, use `tools/awl2html.mjs` to render a single-file HTML ladder diagram as a fallback.
- **Symbol tables and data blocks**: Declarative symbol JSON → multi-column `.xlsx`; data block JSON → ASCII text (GBK/CRLF).
- **`.smart` platform capabilities**: engine build/export wrapper, SH3 container read-only inspection, CPU model rewriting, retentive range read/write, I/O symbol table, system block read-only parsing, etc. (see `plc-gen/platform/` and the boundary notes).
- **Rule self-check and knowledge base**: `tools/rulecheck.py` 10 assertions; 56 S7-200 SMART official skill cards; `docs/kb/` knowledge base and measured pitfall records.
- **Full test suite**: `node --test` automatically discovers 223 tests covering instruction lists, STL↔LAD, SVG, encoding, declarative generation, `.smart` generation/read/write, and error paths.

## Repository structure

| Path | Description |
|---|---|
| `plc-gen/` | Main project: generic ontology (`core/`, `lib/`, `platform/`, `tools/`), samples, tests, and project documentation |
| `plc-gen/processes/` | Pluggable process plugin layer: host `registry.mjs` and contract documentation; installing a plugin is just copying a directory |
| `S7-200-SMART蒸馏技能/` | 56 capability cards / 17 capability domains; runtime dependency of `plc-gen/tools/kb-200smart.mjs` |
| `dsh-plc-smart-0.1.1/` | Engine wrapper plugin: calls the locally installed STEP 7-Micro/WIN SMART engine to generate/export `.smart` (MIT; dependency for `.smart` generation) |
| `文件夹地图.md` | Positioning and directory conventions of the whole project |
| `AI使用说明.md` | Full operating manual for AI/automation agents |

## What's in the project

```text
dsh-auto-smart-pure/
├── README.md                 Chinese README (this file's Chinese counterpart)
├── README.en.md              This English README
├── 文件夹地图.md              What each directory contains
├── AI使用说明.md              Full operating manual for AI/automation agents (commands, contracts, rules, boundaries)
├── S7-200-SMART蒸馏技能/      56 capability cards / 17 capability domains (official manual summaries with page anchors)
├── dsh-plc-smart-0.1.1/      Official `.smart` engine wrapper (smart-engine.exe, etc.)
└── plc-gen/                  Core code, tools, tests, documentation
    ├── processes/            Pluggable process plugin layer (host and contract; install your process plugin)
    ├── tools/                Command-line entry points and maintenance tools
    ├── lib/ core/ adapters/  Neutral model, builders, instruction lists, STL↔LAD, SVG, encoding, XLSX, platform read/write
    ├── examples/             Declarative spec, symbol, and data block examples
    ├── test/                 223 automated tests
    ├── docs/                 Specifications, deliverable definitions, file map, knowledge base, roadmap
    └── samples/              Generic samples and `.smart` test fixtures
```

## Quick start

### Send the prompt to an AI agent (recommended)

You do not need to download the project manually first. Copy the prompt below and send it to the AI agent you use (DSH, Claude Code, Codex, Cursor, etc.). The agent will download the project from GitHub, enter the project root, read the documentation, check the environment, and report capabilities and limitations. If the current network does not allow the agent to download, clone or download/extract the project yourself and send the prompt with it.

```text
You are taking over an S7-200 SMART PLC program generation project (dsh-auto-smart-pure).
Complete the handover checks in order; do not generate or modify any files before the checks:

1. If you are not yet in the project root, download or clone the project from https://github.com/jxcc1218/dsh-auto-smart-pure and enter the root where README.md and plc-gen/ are visible; if you are already in the project root, continue. After downloading, do not modify, delete, or rename files in the package.
2. Read the root README.md and 文件夹地图.md; if this is not a DSH environment, you must explicitly read the full plc-gen/AGENTS.md and plc-gen/PORTING.md.
3. Read AI使用说明.md to learn the tools, deliverable contracts, and limitations; all commands are run from plc-gen/.
4. Use the current project root for all paths; do not use the original machine's D:\DSH paths from AGENTS.md.
5. Check the environment: node --version, python --version (Python is optional but recommended). After entering plc-gen/, run node --test and expect all 223 tests to pass; then run python tools/rulecheck.py --skip R7 and expect 10 checks to pass. If either fails, report it first and do not continue.
6. Tell me: what this package can do; which capabilities require Windows + STEP 7-Micro/WIN SMART; whether the current machine can generate .smart. Do not claim "already compiled / already tested on hardware" unless it was really verified in MicroWIN.
7. Wait for my requirements. Then work in the order: confirm I/O and process requirements → write spec → generate .awl, symbol table, data block, system block checklist, .smart → check → deliver.
8. Do not generate an HTML ladder diagram by default; only when a block cannot be generated, first explain the reason and impact, then ask me to choose between a "text logic structure diagram" and an "HTML ladder diagram".
```

**Pure package workflow:**

1. **Send the prompt**: send the prompt above to the agent; it downloads/enters the project root and completes the handover checks.
2. **Describe requirements**: tell the agent the equipment actions, I/O points, interlocks, delays, and alarms; if unclear, let it draft them first.
3. **Confirm and generate**: proceed in the order "confirm I/O and process requirements → write spec → generate .awl, symbol table, data block, system block checklist, .smart → check → deliver"; the generated `<name>_README.md` explains how to use each file.
4. **Verify on the target**: open the `.smart` in MicroWIN (or import `.awl` and the accompanying data blocks/symbol table per the delivery notes), compile it, and inspect each block; configure system blocks and expansion modules manually according to the checklist.
5. **Site acceptance**: run no-load/jog first, then automatic and loaded operation; safety circuits are independent, and the site is the final authority.
6. **Reuse**: organize a mature process into your own spec or plugin; placing a plugin in `plc-gen/processes/` installs it, and deleting it uninstalls it.

> By default no HTML ladder diagram is delivered; only when a block cannot be generated will the agent first explain the reason and impact, then ask you to choose between a "text logic structure diagram" and an "HTML ladder diagram".

### Manual verification (optional)

Environment requirements:

- **Node.js ≥ 18** (core generator and tests; the `dsh-plc-smart` plugin requires Node `^22.19.0` or `≥24`)
- **Python 3** (optional but recommended: knowledge-base validation and rule self-check; reading official PDFs also needs `pypdf`)
- **STEP 7-Micro/WIN SMART** (needed only for `.smart` generation; by default probes `D:\smart200`, or specify with `PLC_SMART_INSTALL_DIR`)

```bash
cd plc-gen
node --test                            # automatically discovers test/ and processes/*/test/ (currently 223)
python tools/rulecheck.py --skip R7    # rule self-check (10 items)
python tools/kb.py validate            # knowledge-base validation (currently 39 concepts)

node tools/plc-program.mjs examples/programs/motor_control.json --inspect
node tools/plc-program.mjs examples/programs/pump_rotation.json -o samples/pump_rotation.awl
node tools/gen-smart.mjs examples/programs/pump_rotation.json -o samples/pump_rotation.smart  # spec→.smart

# Optional fallback (not delivered by default; only when a block cannot be generated and the user explicitly chooses it)
# node tools/awl2html.mjs samples/pump_rotation.awl --out samples/pump_rotation.html

# Show installed process plugins (currently none; listed after installation)
node processes/registry.mjs
```

> Use relative paths inside the project for generated artifacts; outputs under `samples/` whose names start with an underscore are ignored by `.gitignore` by default and can be deleted after use.

## Process plugins (pluggable)

- The host `processes/registry.mjs` scans `processes/<directory>/index.mjs` at startup and registers plugins automatically. Installing means copying the plugin directory; uninstalling means deleting the directory; the host is not changed.
- List installed processes: `node processes/registry.mjs`.
- Interface contract, directory conventions, and minimal code templates: `plc-gen/processes/README.md` and `plc-gen/docs/arch-process-plugin.md`.
- This project does not include any concrete or example process plugins; add your plugin directory according to the contract.

## Skill card library

`S7-200-SMART蒸馏技能/` is distilled from the *S7-200 SMART System Manual* V2.8. Always consult it first for hard constraints, number ranges, capacities, and properties:

```bash
cd plc-gen
node tools/kb-200smart.mjs list
node tools/kb-200smart.mjs find 定时器 号段
node tools/kb-200smart.mjs show cards/c024-memory-addressing-pointer-io-plan.md
```

## Engine plugin (generates `.smart`)

`dsh-plc-smart-0.1.1/` is an MIT-licensed wrapper plugin that calls the **locally installed** STEP 7-Micro/WIN SMART engine components (the project does not include Siemens DLLs). Failure to generate `.smart` does not affect `.awl` + data blocks and other deliverables.

The generic declarative route can directly generate `.smart` with `node tools/gen-smart.mjs <spec.json> -o out.smart` without a process plugin.

## Project documentation

- `plc-gen/AGENTS.md`: main entry for project rules (15 iron rules, fixed actions, prohibition list)
- `plc-gen/processes/README.md`: process plugin contract, install/remove, and listing installed plugins
- `plc-gen/docs/arch-process-plugin.md`: ontology and plugin layered architecture
- `plc-gen/HANDOFF.md`: handoff and task board
- `plc-gen/PORTING.md`: migration notes for a different machine or AI platform
- `plc-gen/docs/`: specifications, deliverable definitions, knowledge base, roadmap

## Documentation for users and AI

- **First contact**: read the "Quick start" above, hand the project to an AI agent with the prompt; then browse "What this project can do" and the "Pure package workflow".
- **Before acting**: read the pitfall list and minimal onboarding in `AI使用说明.md`; all commands, spec fields, deliverable contracts, and known boundaries are there.
- **Rules and history**: `plc-gen/AGENTS.md` is the main rule entry; `plc-gen/docs/deliverables-definition.md` is the single source of truth for deliverable contracts; `plc-gen/docs/generation-norms.md` is the authoritative specification; `plc-gen/docs/kb/` is the measured fact base.

## Important boundaries

- System blocks (CPU/firmware, expansion modules, retentive ranges, communication, library memory) are not automatically configured by the generic `.smart` capability; configure them in MicroWIN according to the checklist; add expansion modules manually.
- `MBUS_CTRL` / `MBUS_MSG` are protected library blocks and cannot have `CALL` generated out of thin air; reserve addresses and create symbols in the program, and insert the instructions manually in MicroWIN.
- See `AI使用说明.md`, `plc-gen/AGENTS.md`, and `plc-gen/docs/deliverables-definition.md` for details.

## License and notes

- Self-developed code is under the MIT `LICENSE` in the root directory.
- `S7-200-SMART蒸馏技能/` content is distilled from Siemens official manuals; the original documents and trademark rights belong to their respective owners.
- This project is not distributed as a Siemens official product; `.smart` generation depends on a legally installed local copy of STEP 7-Micro/WIN SMART.
