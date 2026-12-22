# 台账数字（权威口径，由脚本从产物本身复算）

其它文档中的数字若与此不符，以此为准。

| 项 | 值 |
|---|---|
| raw_tok（pypdf 全 1,130 页） | 432,779 |
| clean_tok（剥页眉页脚/样板页/乱码行） | 421,747 |
| 剔除（前言/目录/索引/版权/法律资讯） | 17,001 tok / 47 页 |
| inscope_tok（实入提取器范围） | 404,746 |
| inscope_pages | 1,083 |
| slices | 5 |
| candidates | 471 |
| clusters | 60 |
| 簇级四态 | verified 42 / reference 12 / needs_review 6 / rejected 0 |
| cards | 56（42 个 verified 簇按结构建议拆分后实得） |
| also_read 边 | 236 |
| 评测用例 | 129 |
| 术语 | 143 |

说明：
- `raw_tok` 用 **pypdf** 计量。本机 poppler 缺 Adobe-GB1 CMap，整页丢中文（26 页近空白 vs pypdf 2 页），已弃用于正文抽取。
- 清洗剥除：页眉「S7-200 SMART」与章名 running head、页脚页码、以及缺 ToUnicode 的矢量图内文字与乱码行。
- 本册**未剔除指令章**（p221-460，用户决定）：横切规则可蒸馏，逐条参数表降级为参考层。
- 「42 个 verified 簇」与「56 张卡」不矛盾：42 是簇数，56 是按阶段 1.5 拆分建议落卡后的卡数。
