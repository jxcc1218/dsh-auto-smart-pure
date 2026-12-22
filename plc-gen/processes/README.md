# processes/ — 工艺插件目录

这里是 plc-gen 的**工艺插件层**。通用本体只负责声明式程序生成、STL↔LAD、`.smart` 容器与通用工具；具体工艺以插件目录的形式放在这里，按需安装、随时移除。

本项目不附带任何具体工艺插件；按下面的契约编写插件目录即可，**不需要改宿主**。

## 插件怎么工作

- 宿主 `registry.mjs` 启动时扫描本目录下的直接子目录；只要目录里有 `index.mjs`，就自动注册（不需要改宿主，也不需要手工登记）。
- 插件可以通过 `import` 使用通用本体的 `core/`、`lib/`、`platform/`、`tools/`；通用本体不反向依赖任何插件。
- 删除某个插件目录即完成卸载；没有插件时 `listProcesses()` 返回空数组，通用声明式路线照常工作。

## 查看已安装工艺

```bash
node processes/registry.mjs
```

（插件也可以自带 CLI，自行调用宿主。）

## 安装 / 移除

```text
# 安装：把插件目录复制到 processes/ 下（目录名不限，id 由插件 meta.id 决定）
processes/<插件目录>/index.mjs

# 移除：直接删除该插件目录；不要改 registry.mjs
```

## 插件契约

每个 `index.mjs` 必须导出：

| 导出 | 说明 |
|---|---|
| `meta` | `{ id, name, version, summary, specFields, blocks[] }`；`id` 是唯一工艺标识 |
| `listBlocks()` | 返回该工艺产出的块清单（顺序即生成顺序） |
| `generateBlock(plan, blockId, opts)` | 生成单个块，返回 STL 行数组 `string[]` |

`meta.blocks` 至少包含 `{ id, type, desc }`。`generateBlock` 可按 `opts` 接收 `spec` / `circuit` / `layout` 等参数，具体由插件自行约定。

## 目录建议

```text
processes/<插件目录>/
  index.mjs          插件入口（必须）
  blocks/            块生成器（插件自行组织）
  lib/               地址规划/规格/表生成等（插件自行组织）
  tools/             该工艺的 CLI 与交付工具（可选）
  docs/              该工艺的规范、样板与知识（可选）
  samples/           该工艺的样本（可选）
  test/              该工艺的测试（可选；`node --test` 会自动发现）
  README.md          插件说明（可选）
```

## 最小插件形态

在自己的插件目录里创建 `index.mjs`（下面只是接口形态，需按你的工艺实现）：

```js
export const meta = {
  id: '我的工艺',
  name: '我的工艺',
  version: '0.1.0',
  summary: '一句话说明',
  specFields: {},
  blocks: [{ id: 'MAIN', type: 'OB', desc: '主块' }],
}

export function listBlocks() { return meta.blocks }

export function generateBlock(plan, blockId, opts) {
  // 返回 S7-200 SMART STL 行数组
  return ['ORGANIZATION_BLOCK MAIN:OB1', 'BEGIN', 'Network 1 ', 'LD SM0.0', '= M0.0', 'END_ORGANIZATION_BLOCK']
}
```

- 把目录放进 `processes/` 后运行 `node processes/registry.mjs`，能看到 `我的工艺` 即安装成功。
- 架构、测试与自检说明见 `docs/arch-process-plugin.md`。
