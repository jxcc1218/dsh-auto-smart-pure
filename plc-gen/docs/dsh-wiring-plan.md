# 把生成器暴露成 DSH 里的"工具插件"——接线方案

> ⚠️ **仅 DSH 平台适用**;非 DSH 平台没有 Cordis 插件机制 ⇒ 本文件可忽略(见 `PORTING.md` §3)。
> 生成 `.awl` 完全不依赖插件:命令行 `node tools/plc-program.mjs` 即等价入口。

> 目标：让 agent 在对话里就能"把需求转成 PLC 程序并落成文件"。
> 本文件只讲 **DSH 这一侧的接线**；生成器本体在 `plc-gen/`，两者解耦。

## 决策：放在哪个 plane？

依据 editing-cordis-compositions 的 plane 规则，这个能力是 **agent preset 层的
工具**（"这一个会话贡献给 tools 注册表的工具"），不是 host 共享服务：

- 它不发布任何被跨会话消费的服务 —— 只是加一两个 model Tool，让本会话的 agent 调用生成逻辑。
- 生成逻辑本身是 `plc-gen/` 里的普通 Node/JS 文件（不是 Cordis 插件），
  作为进程内能力被工具 execute 复用；tools 注册表在 host，工具定义在 preset。
- 无需改 host composition，也无需 `isolate` realm（没有 preset 自持服务）。

## 两种可行的挂法

### 方案 A：动态 Cordis 插件（临时、进程内，最快验证）
用 `cordis_define` 建一个只含 Host 半边的插件，`harness.defineTool` 注册工具：
- 工具名如 `plc_gen`：参数接收 target(`smart200`|`stl-text`|…)、模型 JSON 或自由描述；
- execute 内 `import('<本项目根>/adapters/index.js')` → `getAdapter(target).generate(prog)` → 把 files 写到工作区 → 返回路径。
- 生命周期归 Fiber，stop/undefine 即移除。

适合"先让 AI 真能在对话里生成 STL/核对模型"，不依赖本机装 MicroWIN。

### 方案 B：authoring 一个 agent preset（长效、随会话卸载）
若要正式变成"每个用这个预设的会话都有 PLC 生成工具"，则把方案 A 的插件代码固化为 preset 内一个 tool 插件行。
从 shipped `standard` `copy()` 出一个本地 preset，在其中加工具行；`standingKeyFor(id)` 做 mount 校验。

> 现阶段推荐先 **方案 A 做通**（不必为尚在逆向的格式维护一套 preset），
> 待 smart200 适配器真的能产出 `.smart` 后再固化成 preset。

## 模型数据从哪来

两个互补入口，建议都用：
1. **自由描述 → 结构化**：agent 读一段自然语言（"我要一个电机起保停，I0.0 启动 I0.1 停止 Q0.0 输出"）→ 在 prompt/工具内转成 PlcProgram JSON。这部分正是大模型价值所在。
2. **结构化编辑**：直接给出/修改 PlcProgram JSON 或 CSV 符号表（可复用你 `siemens-plc-hmi` 的 tags.csv 约定），工具做校验与落盘。

## 写文件的沙箱注意

- 本会话 file 策略为 `danger-full-access`，工具 execute 写 `<本项目根>\out\` 应无障碍。
- 若固化为 preset 并换到受限策略，写工作区之外需走一次 `sandbox_permissions` 审批。
  建议工具默认输出到 session 工作区（workspace 内无需审批）。

## 下一步（端到端最小闭环）

1. 先在动态插件里把 `plc_gen`(仅 `stl-text`)接通，让 AI 生成一个能读的 STL 文件 → 证明"对话→落盘"链路。
2. 拿到 `.smart` 样例 → 逆向 → 写 `adapters/smart200.js` → 同一工具切换 `target='smart200'`。
3. 需要时装 TIA Openness 适配器（官方 API），同样挂 `target='tia1200'`。

> 采用哪个方案请在本轮沟通确认后再执行 —— 当前尚未 define/运行任何 Cordis 插件，
> 也没有改动任何 host/preset 组合文件。
