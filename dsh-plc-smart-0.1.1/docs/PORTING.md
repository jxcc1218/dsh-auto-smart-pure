# 移植说明

## 需要带走什么

整个 `dsh-plc-smart/` 目录（约 100 KB，压缩后 45 KB）：

```
dsh-plc-smart/
├── package.json          # 插件清单（dsh.bundle.patch 指向 cordis.patch.yml）
├── cordis.patch.yml      # 插入配置
├── lib/
│   ├── index.js          # 插件入口 apply()，暴露 ctx.plcSmart
│   ├── engine.js         # 引擎子进程封装 + Python 自动探测
│   ├── tools.js          # 三个模型工具 plc_build / plc_check / plc_export
│   └── smartcheck.py     # 纯 Python 只读校验器
├── engine/
│   └── smart-engine.exe  # 32 位引擎宿主（已编译好，无需 VS）
├── docs/
│   ├── STL_SUPPORTED.md  # 86 条可用 STL 指令
│   └── LAD_FINDINGS.md   # LAD 路线结论
├── install.ps1           # 一键安装
├── README.md
└── LICENSE
```

## 换机器要做什么

### 1. 目标机器先装 STEP 7-Micro/WIN SMART

没有它就跑不了——插件的本质是**驱动官方引擎**，不是重新实现格式。

装好后确认这两个文件在：
```
<安装目录>\executive.dll
<安装目录>\template.smart
```

默认找 `D:\smart200`，也会探测 `C:\Program Files (x86)\Siemens\STEP 7-MicroWIN SMART`。

### 2. 装插件

```powershell
.\install.ps1                                   # 自动找 profile
.\install.ps1 -Profile web                      # 指定 profile
.\install.ps1 -InstallDir 'E:\Siemens\MWSmart'  # 装在别处
```

脚本只做三件事：复制目录、备份 patch、加一条 insert。不联网、不 npm install。

### 3. 重启 DSH

插件加载后模型侧会多出：

- `plc_build` — STL 文本 → `.smart`
- `plc_check` — 校验 `.smart` 里是否真有某个 POU / DB
- `plc_export` — `.smart` → STL 文本（改已有工程的入口）

## 为什么 `smart-engine.exe` 已经编译好了

它是个 **32 位** .NET Framework 程序（`csc /platform:x86` 编出来），只依赖系统自带的 .NET Framework 4.x 与 MWSmart 的 DLL。**不需要装 Visual Studio**。

为什么必须 32 位：MWSmart 的 `executive.dll` / `storeretrieveverify.dll` / `datamanagers.dll` 全是 x86 + MFC 共享库，64 位进程根本加载不了。

## 跨机器可能遇到的问题

| 现象 | 原因 | 处理 |
|---|---|---|
| `LoadLibrary executive.dll failed` | 安装目录不对，或 MWSmart 版本不兼容 | 改 `installDir` |
| `plc_check` 报找不到 Python | 目标机没装 Python 3 | 装一个，或在配置里写 `python: 'C:\...\python.exe'` |
| `plc_build` 超时 | 引擎首次加载较慢，或被杀软拦截 | 调大 `timeoutMs`；把 MWSmart 目录加进杀软白名单 |
| 编译报错误 67 | STL 助记符写法不对 | 查 `docs/STL_SUPPORTED.md`，注意是紧凑写法 `+I` 不是 `ADD_I` |
| 符号表没出现 | 用了 `PRJ_Save` 原地保存 | 本插件走 `PRJ_SaveAs`，正常会有 |

## 版本边界

这套东西是对 **STEP 7-Micro/WIN SMART V2.8.2.1** 逆向出来的。换 MWSmart 大版本（V2.9 / V3.x）时，DLL 导出表可能变，`smart-engine.exe` 里的硬编码偏移（如 `datamanagers+0x1D8584` 取单例）需要重新核对。

对比方法：`docs\` 里记录了全部已核对的 RVA，升级后用 `dumpbin /exports` 或本项目用过的 `_pe.py` 重新比对即可。
