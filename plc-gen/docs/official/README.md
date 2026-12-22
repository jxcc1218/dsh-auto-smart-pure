# 官方资料目录(official)

本目录存放西门子官方原始资料,供 plc_program 引擎"指令规范 / LAD↔STL 可画判断 / 编程规范"的离线权威参考。
来源一律为 Siemens 官方,非臆测。所有引擎改指令前应以此 + 主人 MicroWIN 实测为准。

## 文件
| 文件 | 来源 URL(官方 cache.industry.siemens.com) | 说明 |
|---|---|---|
| `s7-200_SMART_system_manual_zh-CHS.pdf` (~30MB, %PDF-1.5, 2025-09 下载) | https://cache.industry.siemens.com/dl/files/610/109745610/att_1154701/v1/s7-200_SMART_system_manual_zh-CHS.pdf | **S7-200 SMART 系统手册(中文)**。含:指令集逐条说明、LAD↔STL 对应、操作数/立即数规则、梯形图元素、编程规范/最佳实践、程序结构。 |

## 已内嵌的其它官方/实测参考(不在本目录)
- MicroWIN 帮助手册反编译:`samples/_chm_out2/`(922 html + 1366 png;源 chm 在 `D:\smart200\help\S7MicroWinSmart_804.chm`)
- 真实工程导出:`samples/refbase.awl`(塞浦路斯A)
- 主人 MicroWIN 实测样例:`samples/测试补全.awl|.smart`、`samples/加5空程序段.awl|.smart` 等

## 用途(给续接 agent)
- 新增指令族 / 判断"能否画成 LAD" / 查操作数排布 / 立即数 +/- 规则 → 先查本 PDF 对应指令章节(逐条有 LAD 图 + STL),
  再让主人在 MicroWIN 实测确认,勿只凭网页/记忆臆测。
- PDF 较大,离线用可只定位所需章节(如想省内存,可据 `samples/_chm_out2` 对应 html 查单条指令)。
