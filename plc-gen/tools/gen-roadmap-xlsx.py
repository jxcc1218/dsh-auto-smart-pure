# -*- coding: utf-8 -*-
"""生成 docs/roadmap.xlsx —— L0–L3 自上而下的 WBS 冰柱图（合并单元格）。

规则（主人 2026-12-04 定）：
  1. 最顶上 L0，向下 L1 → L2 → L3；
  2. 每个层级占用的行数 = 3 行（用合并单元格，纵向跨 3 行）；
  3. 每个任务的宽度 = 它所有子任务宽度之和（横向合并）。
     ⇒ L3 叶子各占 1 列，L2 = 其 L3 叶子数，L1 = 其 L2 之和，L0 = 全部 = 55 列。

数据来源：docs/roadmap.md（唯一权威）。改任务先改 md，再改本脚本的 TREE。
用法：<python> tools/gen-roadmap-xlsx.py
"""
import os
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter

# ---------------------------------------------------------------- 数据
# (编号, 短名, E)   E: E4/E3/E2/E1/E0/'-'
TREE = [
    ("S1", "程序生成", "E4", [
        ("S1.1", "spec 与校验", "E4", [
            ("S1.1.1", "规模参数单一源", "E4"),
            ("S1.1.2", "自然语言→spec", "E1"),
        ]),
        ("S1.2", "地址规划", "E4", [
            ("S1.2.1", "planner 三视图", "E4"),
            ("S1.2.2", "规模感知 >8 回路", "E2"),
            ("S1.2.3", "区域审计拒绝生成", "E4"),
        ]),
        ("S1.3", "渲染 .awl", "E4", [
            ("S1.3.1", "已验证指令族", "E4"),
            ("S1.3.2", "主线式黄金法则", "E4"),
            ("S1.3.3", "未会指令族", "-"),
        ]),
        ("S1.4", "多回路与拆网", "E4", [
            ("S1.4.1", "16 支/32 行拆网", "E4"),
            ("S1.4.2", "不等长回路", "E4"),
            ("S1.4.3", "双布局模式", "E4"),
        ]),
        ("S1.5", "IO 表驱动", "E2", [
            ("S1.5.1", "表→spec→awl", "E2"),
            ("S1.5.2", "perCircuit 命名", "E1"),
        ]),
        ("S1.6", "符号表交付", "E4", [
            ("S1.6.1", "xlsx 堆叠多表", "E4"),
        ]),
        ("S1.7", "注释注入", "E4", [
            ("S1.7.1", "生成器自带注释", "E4"),
        ]),
        ("S1.8", "生成前审计", "E4", [
            ("S1.8.1", "双线圈拒绝", "E4"),
        ]),
    ]),
    ("S2", "工程封装", "E4", [
        ("S2.1", "引擎驱动", "E4", [
            ("S2.1.1", "gen-smart 驱动", "E4"),
            ("S2.1.2", "引擎目录探测", "E4"),
        ]),
        ("S2.2", ".awl 导入", "E4", [
            ("S2.2.1", "PRJ_Import 出 LAD", "E4"),
        ]),
        ("S2.3", "符号表写入", "E4", [
            ("S2.3.1", "每行只能 3 列", "E4"),
            ("S2.3.2", "V 上限 6143", "E4"),
            ("S2.3.3", "FIFO 不命名", "E4"),
        ]),
        ("S2.4", "数据块", "E4", [
            ("S2.4.1", "随 .awl 编入", "E4"),
        ]),
        ("S2.5", "容器校验", "E2", [
            ("S2.5.1", "smartcheck 静态校验", "E2"),
        ]),
        ("S2.6", "★ 符号表嫁接", "E1", [
            ("S2.6.1", "确认缺 IO 表", "E2"),
            ("S2.6.2", "真机基座当底", "E4"),
            ("S2.6.3", "Z0/Z1 空槽假说", "E1"),
            ("S2.6.4", "纯 Node 造槽数组", "E0"),
            ("S2.6.5", "失败即固化结论", "-"),
        ]),
    ]),
    ("S3", "系统块自动化", "E2", [
        ("S3.1", "CPU 型号", "E4", [
            ("S3.1.1", "改容器 CPU 串", "E4"),
            ("S3.1.2", "R/V 标记都处理", "E2"),
        ]),
        ("S3.2", "保持范围", "E4", [
            ("S3.2.1", "唯一定位", "E4"),
            ("S3.2.2", "count = 元素个数", "E2"),
        ]),
        ("S3.3", "通信口", "E4", [
            ("S3.3.1", "相对定位", "E4"),
            ("S3.3.2", "波特率映射", "E4"),
            ("S3.3.3", "addr 可写", "E0"),
        ]),
        ("S3.4", "启动模式", "E0", [
            ("S3.4.1", "cpumode 可写", "E0"),
        ]),
        ("S3.5", "扩展模块清单", "E2", [
            ("S3.5.1", "41B 记录布局", "E4"),
            ("S3.5.2", "标识码映射表", "E4"),
            ("S3.5.3", "体积成本三档", "E2"),
            ("S3.5.4", "segA 锚点现算", "E2"),
            ("S3.5.5", "inflate 长度同步", "E4"),
            ("S3.5.6", "donor 逐块扫描", "E4"),
            ("S3.5.7", "模块地址推算", "E4"),
            ("S3.5.8", "长工程名复验", "E0"),
        ]),
        ("S3.6", "系统块移植", "E2", [
            ("S3.6.1", "212B 整块移植", "E2"),
            ("S3.6.2", "donor 须实测过", "E4"),
        ]),
    ]),
    ("S4", "知识资产与闸门", "E4", [
        ("S4.1", "KB 概念库", "E4", [
            ("S4.1.1", "36 概念 0 问题", "E4"),
        ]),
        ("S4.2", "技能卡库", "E4", [
            ("S4.2.1", "56 卡 17 域", "E4"),
        ]),
        ("S4.3", "铁律自检器", "E4", [
            ("S4.3.1", "rulecheck 7 项", "E4"),
            ("S4.3.2", "pre-commit 强制", "E4"),
        ]),
        ("S4.4", "回归测试", "E4", [
            ("S4.4.1", "282 条全绿", "E4"),
        ]),
        ("S4.5", "文档体系", "E4", [
            ("S4.5.1", "files-map 索引", "E4"),
            ("S4.5.2", "HANDOFF/PORTING", "E4"),
        ]),
        ("S4.6", "可移植 skill", "E4", [
            ("S4.6.1", "smart200-plc", "E4"),
        ]),
    ]),
]

L0_TEXT = "L0 总目标：自然语言需求 → 可编译 / 可画 LAD / 可上机的完整 S7-200 SMART 工程"

# ---------------------------------------------------------------- 样式
E_FILL = {
    "E4": "C6E0B4",   # 绿：上机验证
    "E3": "BDD7EE",   # 蓝：引擎往返（当前不可得）
    "E2": "FFE699",   # 黄：静态对拍
    "E1": "F8CBAD",   # 橙：静态推理
    "E0": "F4B6B6",   # 红：假说
    "-":  "D9D9D9",   # 灰：不适用 / 未开始
}
L1_FILL = ["DEEBF7", "E2EFDA", "FFF2CC", "EDE7F6"]
THIN = Side(style="thin", color="BFBFBF")
BORDER = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)
HDR_FONT = Font(name="Microsoft YaHei", size=9, bold=True, color="1F3864")
LEAF_FONT = Font(name="Microsoft YaHei", size=7)
LEAF_FONT_B = Font(name="Microsoft YaHei", size=7, bold=True)
CENTER = Alignment(horizontal="center", vertical="center", wrap_text=True)


def leaf_count(node):
    if len(node) == 3:
        return 1
    return sum(leaf_count(c) for c in node[3])


def leaves(node):
    if len(node) == 3:
        yield node
        return
    for c in node[3]:
        yield from leaves(c)


def style_range(ws, r1, c1, r2, c2, fill, font, text=None, align=CENTER):
    if r2 > r1 or c2 > c1:
        ws.merge_cells(start_row=r1, start_column=c1, end_row=r2, end_column=c2)
    cell = ws.cell(row=r1, column=c1)
    if text is not None:
        cell.value = text
    cell.font = font
    cell.alignment = align
    for r in range(r1, r2 + 1):
        for c in range(c1, c2 + 1):
            cc = ws.cell(row=r, column=c)
            cc.border = BORDER
            cc.fill = PatternFill("solid", fgColor=fill)


def main():
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    out = os.path.join(root, "docs", "roadmap.xlsx")

    wb = Workbook()
    ws = wb.active
    ws.title = "WBS 分级图"

    total = sum(leaf_count(n) for n in TREE)
    first_col = 2                      # B 列起放图表
    last_col = first_col + total - 1

    # 列宽
    ws.column_dimensions["A"].width = 5
    for c in range(first_col, last_col + 1):
        ws.column_dimensions[get_column_letter(c)].width = 5.4

    # 行高：每层 3 行
    bands = [(1, 1, 30), (2, 4, 30), (5, 7, 34), (8, 10, 34), (11, 13, 40)]
    for r1, r2, h in bands:
        for r in range(r1, r2 + 1):
            ws.row_dimensions[r].height = h

    # 标题
    ws.merge_cells(start_row=1, start_column=1, end_row=1, end_column=last_col)
    t = ws.cell(row=1, column=1)
    t.value = "plc-gen 项目 WBS 分级图（L0 → L3 · 宽度 = 子任务宽度之和）"
    t.font = Font(name="Microsoft YaHei", size=14, bold=True, color="1F3864")
    t.alignment = Alignment(horizontal="left", vertical="center")
    ws.row_dimensions[1].height = 30

    # 表头行：层级
    for r, name in ((2, "L0"), (5, "L1"), (8, "L2"), (11, "L3")):
        c = ws.cell(row=r, column=1)
        c.value = name
        c.font = HDR_FONT
        c.alignment = CENTER
        c.fill = PatternFill("solid", fgColor="D6DCE4")
        c.border = BORDER
        for rr in range(r, r + 3):
            ws.cell(row=rr, column=1).border = BORDER
            ws.cell(row=rr, column=1).fill = PatternFill("solid", fgColor="D6DCE4")

    # L0：横跨全部 55 列，纵跨 3 行
    style_range(ws, 2, first_col, 4, last_col, "1F3864", 
                Font(name="Microsoft YaHei", size=11, bold=True, color="FFFFFF"), L0_TEXT)

    # L1
    col = first_col
    for i, (code, name, e, kids) in enumerate(TREE):
        w = sum(leaf_count(k) for k in kids)
        fill = L1_FILL[i % len(L1_FILL)]
        style_range(ws, 5, col, 7, col + w - 1, fill, HDR_FONT,
                    "%s %s\n[%s]" % (code, name, e))
        col += w

    # L2
    col = first_col
    for i, (code, name, e, kids) in enumerate(TREE):
        for j, (c2code, c2name, c2e, leaves2) in enumerate(kids):
            w = sum(leaf_count(x) for x in leaves2)
            fill = L1_FILL[i % len(L1_FILL)]
            style_range(ws, 8, col, 10, col + w - 1, fill,
                        Font(name="Microsoft YaHei", size=8, bold=True, color="1F3864"),
                        "%s\n%s" % (c2code, c2name))
            col += w

    # L3：每叶子 1 列
    col = first_col
    for code, name, e, kids in TREE:
        for lf in leaves((code, name, e, kids)):
            lcode, lname, le = lf
            style_range(ws, 11, col, 13, col, E_FILL.get(le, "FFFFFF"),
                        LEAF_FONT_B if le in ("E0", "E1") else LEAF_FONT,
                        "%s\n%s\n[%s]" % (lcode, lname, le))
            col += 1

    ws.freeze_panes = "B11"

    # ---------------- 明细表
    ws2 = wb.create_sheet("明细表")
    hdr = ["编号", "层级", "名称", "父节点", "流水线段", "证据等级", "估算", "状态"]
    for i, h in enumerate(hdr, 1):
        c = ws2.cell(row=1, column=i, value=h)
        c.font = HDR_FONT
        c.fill = PatternFill("solid", fgColor="D6DCE4")
        c.alignment = CENTER
        c.border = BORDER
    for w, c in zip([10, 6, 22, 10, 10, 10, 8, 10], "ABCDEFGH"):
        ws2.column_dimensions[c].width = w

    rows = []
    for code, name, e, kids in TREE:
        rows.append((code, "L1", name, "L0", "", e, "", ""))
        for c2code, c2name, c2e, leaves2 in kids:
            rows.append((c2code, "L2", c2name, code, "", c2e, "", ""))
            for lcode, lname, le in leaves((c2code, c2name, c2e, leaves2)):
                rows.append((lcode, "L3", lname, c2code, "", le, "", ""))
    for r, row in enumerate(rows, 2):
        for i, v in enumerate(row, 1):
            c = ws2.cell(row=r, column=i, value=v)
            c.font = Font(name="Microsoft YaHei", size=9)
            c.border = BORDER
            if i == 6:
                c.fill = PatternFill("solid", fgColor=E_FILL.get(v, "FFFFFF"))
                c.alignment = CENTER
    ws2.freeze_panes = "A2"
    ws2.auto_filter.ref = "A1:H%d" % (len(rows) + 1)

    # ---------------- 统计表
    ws3 = wb.create_sheet("证据分布")
    ws3.column_dimensions["A"].width = 14
    for c in "BCDEFG":
        ws3.column_dimensions[c].width = 8
    heads = ["阶段", "E4", "E2", "E1", "E0", "-", "叶子合计"]
    for i, h in enumerate(heads, 1):
        c = ws3.cell(row=1, column=i, value=h)
        c.font = HDR_FONT
        c.fill = PatternFill("solid", fgColor="D6DCE4")
        c.alignment = CENTER
        c.border = BORDER
    order = ["E4", "E2", "E1", "E0", "-"]
    for r, (code, name, e, kids) in enumerate(TREE, 2):
        lv = [lf[2] for k in kids for lf in leaves(k)]
        ws3.cell(row=r, column=1, value="%s %s" % (code, name)).font = Font(name="Microsoft YaHei", size=9)
        for i, lvl in enumerate(order, 2):
            ws3.cell(row=r, column=i, value=lv.count(lvl)).alignment = CENTER
        ws3.cell(row=r, column=7, value=len(lv)).alignment = CENTER
        for i in range(1, 8):
            ws3.cell(row=r, column=i).border = BORDER
    tr = len(TREE) + 2
    allv = [lf[2] for n in TREE for lf in leaves(n)]
    ws3.cell(row=tr, column=1, value="合计").font = Font(name="Microsoft YaHei", size=9, bold=True)
    for i, lvl in enumerate(order, 2):
        c = ws3.cell(row=tr, column=i, value=allv.count(lvl))
        c.alignment = CENTER
        c.font = Font(name="Microsoft YaHei", size=9, bold=True)
    c = ws3.cell(row=tr, column=7, value=len(allv))
    c.alignment = CENTER
    c.font = Font(name="Microsoft YaHei", size=9, bold=True)
    for i in range(1, 8):
        ws3.cell(row=tr, column=i).border = BORDER
        ws3.cell(row=tr, column=i).fill = PatternFill("solid", fgColor="EDEDED")

    # 图例
    lr = tr + 2
    ws3.cell(row=lr, column=1, value="证据等级图例").font = HDR_FONT
    legend = [("E4", "上机验证（主人 MicroWIN 实测）"), ("E2", "静态对拍（与真机样本逐字节一致）"),
              ("E1", "静态推理（自洽但无外部样本）"), ("E0", "假说（不得作为修改依据，铁律 13）"),
              ("-", "不适用 / 未开始")]
    for i, (k, d) in enumerate(legend):
        c = ws3.cell(row=lr + 1 + i, column=1, value=k)
        c.fill = PatternFill("solid", fgColor=E_FILL[k])
        c.alignment = CENTER
        c.border = BORDER
        c.font = Font(name="Microsoft YaHei", size=9, bold=True)
        ws3.merge_cells(start_row=lr + 1 + i, start_column=2, end_row=lr + 1 + i, end_column=7)
        d2 = ws3.cell(row=lr + 1 + i, column=2, value=d)
        d2.font = Font(name="Microsoft YaHei", size=9)
        d2.alignment = Alignment(horizontal="left", vertical="center")

    wb.save(out)
    print("已写入:", out)
    print("L3 叶子列数:", total, " 图表列范围: B –", get_column_letter(last_col))
    print("统计:", {k: allv.count(k) for k in order}, "合计", len(allv))


if __name__ == "__main__":
    main()
