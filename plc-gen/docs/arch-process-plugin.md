# 架构：通用本体 + 可插拔工艺插件

> 状态：2026-12-22 纯净项目保留插件宿主与契约说明，不附带任何具体工艺插件。
> 设计目标：通用能力留在本体；具体工艺像插件一样放进 `processes/` 即用、删掉即卸载。

## 一、分层

```text
plc-gen/
├── core/          工艺无关内核（STL、拆网、审计）
├── lib/           通用库（GBK 编码、符号/数据块、STL↔LAD、注释、.smart 读写等）
├── platform/      平台适配与 .smart 容器工具
├── tools/         通用 CLI（声明式生成、awl2html、xlsx、系统块/模块等）
├── processes/     工艺插件层
│   ├── registry.mjs   插件宿主：启动时扫描 processes/*/index.mjs
│   ├── README.md      插件安装/卸载与契约
│   └── <工艺>/        使用者安装的工艺插件（自带 blocks/lib/tools/docs/samples/test）
└── test/          宿主与通用能力测试
```

- 宿主 `registry.mjs` 只做动态发现：遍历 `processes/` 下直接子目录，读取 `index.mjs`，校验 `meta.id` 唯一。
- 通用本体不 import 任何具体工艺；删除插件目录后，宿主照常启动，声明式路线照常可用。
- 插件可以 import 本体的 `core/`、`lib/`、`platform/`、`tools/`，反向依赖不允许。
- 本项目不附带任何具体工艺或示例插件；文档与测试按“未安装插件 / 已安装插件”两种状态工作。

## 二、插件契约

入口：`processes/<目录>/index.mjs`。至少导出：

| 导出 | 说明 |
|---|---|
| `meta` | `{ id, name, version, summary, specFields, blocks[] }`；`id` 唯一，`blocks` 顺序即生成顺序 |
| `listBlocks()` | 返回块清单 `[{ id, type, desc }]` |
| `generateBlock(plan, blockId, opts)` | 生成单个块，返回 STL 行数组 `string[]` |

约定：

- 插件只产“中立的行数组”，文件与编码交给本体的适配层。
- 地址规划、规格参数、工艺模板等工艺专属知识都放在插件自己的目录里。
- 插件可自带 `tools/` CLI、`docs/` 文档、`samples/` 样本与 `test/` 测试。

## 三、安装、卸载与查看

```text
# 安装：把插件目录复制到 processes/ 下（目录名不限，id 由 meta.id 决定）
processes/<插件目录>/index.mjs

# 查看已安装工艺
node processes/registry.mjs

# 卸载：删除该插件目录；不需要修改 registry.mjs 或任何宿主文件
```

## 四、测试与自检

- 全部测试：`node --test`（自动发现 `test/` 与 `processes/*/test/`，每个文件独立进程）。
- 铁律自检：`python tools/rulecheck.py --skip R7`；R2 在含地址规划插件时检查越界测试，无相关规划器时明确跳过；R4 通过 `node --test` 实测测试条数。
- 知识库校验：`python tools/kb.py validate`。
- 宿主测试：`test/process-registry.test.mjs` 覆盖自动发现、空目录、坏插件与重复 id 报错；安装真实插件后应补该插件的生成测试（放在 `processes/<工艺>/test/`）。

## 五、已知边界

1. 插件化只降低增删工艺的成本，不会让新工艺自动出现：工艺知识仍需使用者提供并沉淀规范、样例与测试。
2. 当前 `generateBlock` 产出的仍是 S7-200 SMART 的 STL 行；换平台时工艺层大概率需要重写，不能假定平台无关。
3. 插件之间不共享状态；每个插件对自己的规格、地址规划与文档负责。
4. 插件自由命名目录，但 `meta.id` 必须唯一；宿主会在启动时校验并报错。

## 六、相关文档

- 插件宿主说明：`processes/README.md`
- 最小插件形态：`processes/README.md`（契约与代码模板）
- 项目规则总入口：`AGENTS.md`
- 交付物合同：`docs/deliverables-definition.md`
