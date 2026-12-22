# plc_program 插件"转正"可行性调研(不动环境 · 待审阅)

> ⚠️ **仅 DSH 平台适用**。非 DSH 平台没有 Cordis 插件机制 ⇒ 本文件与 `plugins/` 整节**可忽略**(见 `PORTING.md` §3);
> 生成 `.awl` 完全不依赖插件,命令行 `node tools/plc-program.mjs` 即为等价入口。

> 背景:本会话把 `plc_program` 做成 **DSH 动态 Cordis 插件**(`cordis_define` + `cordis_run`,当前 `plcg-1/pkg-2` running),
> 但动态插件有固有缺陷(进程内存、新会话即失、中途注册可能刷不进模型可调用清单)。
> 主人问:为什么用动态插件而非"打包好的"? 本文把查证到的**机制事实**与**转正路径/风险**写清,供主人审阅后再决定是否动手。
> ⚠️ 本文只做调研,**未改动**任何运行中的 harness 环境。

---

## 1. 已查证的机制事实(2026 会话,读了部署源码)

### 1.1 当前会话的预设
- `~/.dsh/settings.yaml`:`agent-presets.default = cordis` → 本会话挂的是**部署自带 `cordis` 预设**。
- 部署自带预设在 `C:\Program Files\nodejs\node_global\node_modules\@deepseek-ai\dsh\config\agent-presets\`:
  `code / cordis / standard / minimal`,各含 `agent.cordis.yml`(+`preset.yml`/skills)。
- **纪律:绝不可改部署自带 preset**(升级会覆盖;改坏 `cordis` 会连预设编辑能力一起禁用)。要改须**复制到用户根再改**。

### 1.2 预设 row 是什么
- `agent.cordis.yml` 里每行 `- id: X` + `name: '@deepseek-ai/dsh-...'` 都是 **npm 包名**,从
  `~/.dsh/profiles/node_modules/@deepseek-ai/*` 解析。**没有任何一行是本地手写 .mjs 路径**。
- 这些包是**静态编译**的:`type:module` + `lib/index.js`,peerDeps 在 `@deepseek-ai/dsh-agent`/`dsh-cordis-host-runner`/`dsh-tools`/`cordis`
  等核心包上,用 `defineTool` 注册工具。例 `@deepseek-ai/dsh-tool-cordis`(给我提供 `cordis_define` 等的那套)。

### 1.3 动态 Cordis 插件 = 官方为"临时自定义代码"开的机制
- `cordis_define`/`cordis_run`/`cordis_mount` 就是用来在**会话内临时求值 JS** 的。
- skill 原文:**`cordis_mount` "is for probing, not for shipping a capability: a capability belongs in a composition file."**
- 因此动态插件**本质不是"正式能力"**,只是脚手架。它有:进程内存、不落盘、新会话/重启即失、且本会话中途注册的
  `plcg-1` 始终没进入我实际可调用的工具清单(cordis_inspect 能看到、但我工具列表里没有)——机制层面如此。

### 1.4 "随时改源码"的真相
- `dsh plugin --profile <name> add <pkg>` **把参数原样转发给 pnpm**(在 profile 目录里跑)。
- pnpm 支持本地目录:`add <本地目录>` / `add file:<路径>` → **建立链接**,改源码后通常重启进程即生效(链接指向源目录)。
  ⇒ 只要包目录含 package.json + 正确导出,**"本地链接安装"确实能近似"源码即改即生效"**(改完重启),不必反复发布。
- 但这**未在本会话实测**;且装完后要**新会话/重启**才挂进 preset → 当前会话验证不了。

---

## 2. "转正"要做的步骤(若主人决定动手)

1. **复制 cordis 预设到用户根**:`~/.dsh/.agent-presets/<id>/`(skill 建议用 `agentPresets.copy(from,id,name)`)。
   - 不能改部署 `cordis` 本尊;复制本里加 row。
2. **把 `plc_program` 包成一个 npm 插件包**(新建目录,含):
   - `package.json`(`type:module`、`main:lib/index.js`、peerDependencies 对齐 dsh 核心包);
   - `lib/index.js` = 一个导出 Cordis 插件的模块(把现在 `plugins/plcg1.host.mjs` 里 `return {apply(ctx){...}}` 搬进去,
     并去掉对 `harness`/`sub` 全局的假设,改成从 peer 核心包 import/从 ctx.get 取)。
3. **装进当前 profile**:`dsh plugin --profile web add <本地目录或 file:路径>`(需先确认当前 profile 名/web)。
4. **在复制的 preset 里加一行**:`- id: tool-plc-program / name: <该包名>`(放对组/是否符合 realm 规则由 mount-validation 把关)。
5. **mount-validate**:用 `agentPresets.standingKeyFor(<id>)` 验证能挂载。
6. **重启/开新会话**:确认新会话工具清单里有 `plc_program`。

> 规模/风险:属**基础设施改造**,涉及 DSH 插件包格式细节(peerDeps 对齐、导出形态、bundle 装配)多处未 100% 验证,
> 有试错成本;**且只能在"新会话"验证**(当前会话改不动)。做完好处:跨会话持久、每次开会话自动有工具、无"刷不进清单"问题、本地链接改源码重启即用。

---

## 3. 备选(不打包也能用的务实路)

- **命令行**:`node tools/plc-program.mjs` 已实测可靠(spec→.awl+.xlsx 全通、测试全绿)。插件只是把同一件事包成工具;
  生成能力本身没问题。主人若不在乎"必须是模型可调工具",命令行够用。
- **动态插件 + 新会话重建**:保持现状,每新会话用 `cordis_define` 重建(成本:每会话一次;且可能刷不进清单)。

---

## 4. 建议

- 若主人**要"每次会话模型可直接调 plc_program、且改源码重启即用"**,值得走 §2 的正式打包(本地链接安装),但**应先做一次哑试点**
  (装一个不含 plc_program 的最小包,验证能被新会话识别),再投入真打包。
- 若只是**当下能用**,命令行已满足;不必为此改运行中 harness。

## 5. 产物位置(不动环境)
- 动态插件可移植源码:`plugins/plcg1.host.mjs`(含硬编码原机路径 `D:/DSH/西门子自动化/PLC项目/plc-gen`;换机须改,**且仅 DSH 需要**)
- 引擎入口:`tools/plc-program.mjs`(spec→.awl,spec 含 `symbols` 时同产 .xlsx)
