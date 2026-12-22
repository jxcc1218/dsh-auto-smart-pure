---
type: Hardware Reference
title: S7-200 SMART 硬件规格
description: CPU 型号与点数、扩展模块清单、信号板、存储器寻址范围。
tags: [hardware, cpu, module, addressing, spec]
generated: { by: reference_agent/dsh, at: 2026-09-10T18:00:00Z }
verified: { by: reference_agent/dsh, at: 2026-09-10T18:00:00Z }
status: stable
sources:
  - id: manual
    resource: ../official/s7-200_SMART_system_manual_zh-CHS.pdf
    title: 《S7-200 SMART 系统手册》V2.8 (文档号 109745610)
    author: vendor:siemens
    last_modified: 2023-08-01
---

# CPU 型号与点数

| CPU 型号 | 数字量输入 | 数字量输出 | 输入地址范围 | 输出地址范围 |
|---|---|---|---|---|
| CPU CR20s | 12 | 8 | I0.0–I1.3 | Q0.0–Q0.7 |
| CPU CR30s | 18 | 12 | I0.0–I2.1 | Q0.0–Q1.3 |
| CPU CR40s | 24 | 16 | I0.0–I2.7 | Q0.0–Q1.7 |
| CPU CR60s | 36 | 24 | I0.0–I4.3 | Q0.0–Q2.7 |
| CPU SR20 / ST20 | 12 | 8 | I0.0–I1.3 | Q0.0–Q0.7 |
| CPU SR30 / ST30 | 18 | 12 | I0.0–I2.1 | Q0.0–Q1.3 |
| CPU SR40 / ST40 | 24 | 16 | I0.0–I2.7 | Q0.0–Q1.7 |
| **CPU SR60 / ST60** | **36** | **24** | **I0.0–I4.3** | **Q0.0–Q2.7** |

- **SR** = 继电器输出;**ST** = 晶体管输出(源型);**CR** = 经济型
- ⚠️ **CPU CR20s/CR30s/CR40s/CR60s 不支持扩展模块与信号板**;CR 系列无以太网端口
- 出处:手册技术规范章(p906 SR20 输入 12 / p908 输出 8 / p949 SR60 输入 36 / p951 输出 24)[^manual]

# 扩展模块清单

## 数字量扩展模块(EM)

| 类型 | 型号 | 点数 |
|---|---|---|
| 仅输入 | EM DE08 | 8 点直流输入 |
| 仅输入 | EM DE16 | 16 点直流输入 |
| 仅输出 | EM DR08 | 8 点继电器输出 |
| 仅输出 | EM QR16 | 16 点继电器输出 |
| 组合 | EM DT16 / DR16 | 8 点直流输入 + 8 点输出 |
| 组合 | EM DT32 / DR32 | 16 点直流输入 + 16 点输出(**最大数字量模块**) |

## 模拟量扩展模块

- 仅输入:`EM AE04`(4 路)、`EM AE08`(8 路)、`EM AR02`(2 路 RTD)、`EM AR04`(4 路 RTD)、`EM AT04`(4 路热电偶)
- 仅输出:`EM AQ02`(2 路)、`EM AQ04`(4 路)
- 组合:`EM AM06`(4 输入/2 输出)、`EM AM03`(2 输入/1 输出)

## 信号板(SB)

1 路模拟量输入 / 1 路模拟量输出 / **2 点直流输入 + 2 点直流输出** / RS485-RS232(CM01) / 电池(BA01)

## 通信扩展模块

**EM DP01**(PROFIBUS DP)

出处:手册 p33 表格 1-9「扩展模块和信号板」[^manual]

# 存储器寻址范围

| 类型 | 范围 |
|---|---|
| I / Q / M / S | `0.0 – 31.7`(字节 0–31) |
| SM | `0.0 – 2047.7`(字节 0–2047) |
| T / C | `0 – 255` |
| V | CR20s/CR30s `0–8191`;CR40s/SR40 `0–12287`;SR60/ST60 `0–20479` |
| AIW / AQW | `0 – 110`(CR20s 不适用) |
| HC | `0 – 3` |

出处:手册「CPU 存储器地址范围」p99 [^manual]

# 相关概念

- [I/O 地址分配规则](addressing.md) —— 本地/扩展槽位起始地址怎么算
- [存储器与寻址](memory.md) —— 数据类型、间接寻址

[^manual]: 《S7-200 SMART 系统手册》V2.8,文档号 109745610
