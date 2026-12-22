# edit-smart 示例规格(examples/edit-specs)

`tools/edit-smart.mjs` 的编辑规格(edit.json)。结构见工具头注释与 `adapters/smart200.js` 的 `changes`。

| 文件 | 演示的编辑 | 对应 MicroWIN 实测产物 |
|---|---|---|
| `base_i01.json` | 改 base 网络1 首触点 I0.0→I0.1(单改) | `samples/base_i01_edit.smart`(已实测可开) |
| `tmpl_remap.json` | 批量重映射 var_word 网络2 MOV VW100/VW200→VW300/VW400 | `samples/tmpl_vw_edit.smart`(已实测可开) |

用法:
```bash
node tools/edit-smart.mjs samples/base.smart examples/edit-specs/base_i01.json -o /tmp/base_i01_out.smart
node tools/edit-smart.mjs samples/var_word.smart examples/edit-specs/tmpl_remap.json -o /tmp/tmpl_out.smart
```
> 注意: `networkOperands`/`remaps` 里的 `regionStart`/`regionEnd` 需与源网络体 offset 匹配。
> 非 base 家族源先跑 `node tools/edit-smart.mjs <src>.smart --list-net` 看实际 operand offset 再设。
