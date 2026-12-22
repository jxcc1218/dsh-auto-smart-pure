# GUI 自动驱动 MicroWIN 的验证备忘(2026-09)

> 背景:评估"让 agent 自动导入 .awl + 编译"来省去主人手动导入编译的痛点。
> 考察对象:第三方 skill `haoyuesheng1688/llmwiki` 的 `s7-200smart`(MicroWIN V2.8 UI 自动化脚本)。
> 结论状态:**机制部分可行,但全流程未跑通,暂不追(主人拍板存档)**。

## 已验证 / 进展
- **探测可行**:我的沙箱 pwsh 能看到 MicroWIN 进程/主窗口(FullLanguage、Add-Type 可用)。
- **前台锁突破**:`AttachThreadInput(当前线程, 前台线程) + SetForegroundWindow + BringWindowToTop` 能**把 MicroWIN 置为前台**(纯 SetForegroundWindow 会被 Windows 前台锁挡,不可靠)。← 关键修复点。
- **快捷键绑定**:主人把"导入POU"绑到 Ctrl+Shift+G、"导入DB"绑到 Ctrl+Shift+H;**但重启 MicroWIN 后绑定可能丢失/变化**(曾出现 Ctrl+Shift+G 弹"自定义"而非"导入程序块")。
- **关键洞察(主人)**:快捷键要生效,常需**先在目标窗口点击交键盘焦点**;且要**活动页是"主程序/Main"tab**(我点到数据块时无效)。

## 已改造脚本(在项目外,第三方代码不入项目)
- 位置:`<原机>\西门子自动化\mwsmart-v28-adapt\`(第三方脚本,**在项目外,不入项目**;换机后此目录不存在属正常)
  - `mwsmart_v28_common.ps1` — 顶部 **`$script:MWSmartShortcuts` 可配置快捷键表**(插口);`Invoke-MWSmartShortcut` 配置驱动;`Set-MWSmartForeground` 加了 最小化/恢复。
  - `import_active_block_and_compile_200smart_v28.ps1` — `-ImportKind POU|DB` 选导入类型;调用配置化快捷键。
  - 注:含中文注释,须存 **UTF-8+BOM**(否则 Windows PowerShell 5.1 解析乱码)。

## 待解(若要续,需先攻)
1. **可靠置前台 + 切到"主程序/Main"活动 tab**(而非数据块)后再发导入快捷键。
2. **快捷键绑定持久性**:确认 Ctrl+Shift+G 在重启后是否保留;不稳则改**菜单路径驱动**(文件→导入)。
3. 导入后**读输出窗口**(UIAutomation id `20260`)判编译结果是否可靠。

## 诚实边界
- GUI 自动化**依赖具体窗口状态/焦点/活动 tab**,脆弱;且只能做"有文本导入路径的组件"(程序/数据块),
  **符号表/系统块 MicroWIN 无文本导入,UI 自动化也救不了**。
- 全流程(导入+编译+读输出)上次跑到**超时/悬停**,未定位到卡点即暂停。

## 相关
- 主项目路径:**本项目根目录**(原机为 `D:\DSH\西门子自动化\PLC项目\plc-gen\`;本项目未污染;第三方脚本在项目外)。
