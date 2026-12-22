#!/usr/bin/env python
"""把手册目录索引迁移为 OKF 概念文件(docs/kb/manual/toc.md)

用法: python tools/kb_migrate_toc.py
输入: docs/official/kb/manual-index.json (500 条目录)
输出: docs/kb/manual/toc.md (带 OKF frontmatter)
"""
import io, os, sys, json

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
SRC = os.path.join(ROOT, 'docs', 'official', 'kb', 'manual-index.json')
OUT = os.path.join(ROOT, 'docs', 'kb', 'manual', 'toc.md')

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')

def main():
    idx = json.loads(io.open(SRC, encoding='utf-8').read())
    # 顶级章节
    tops = {}
    for e in idx:
        if '.' not in e['num']:
            tops[e['num']] = (e['title'], e['page'])
    lines = []
    lines.append('---')
    lines.append('type: Manual Index')
    lines.append('title: 系统手册目录索引')
    lines.append(f'description: 《S7-200 SMART 系统手册》V2.8 完整目录({len(idx)} 条,含页码),用于快速定位主题到页。')
    lines.append('tags: [index, toc, manual, navigation]')
    lines.append('generated: { by: reference_agent/dsh, at: 2026-09-10T18:00:00Z }')
    lines.append('verified: { by: reference_agent/dsh, at: 2026-09-10T18:00:00Z }')
    lines.append('status: stable')
    lines.append('sources:')
    lines.append('  - id: manual')
    lines.append('    resource: ../../official/s7-200_SMART_system_manual_zh-CHS.pdf')
    lines.append('    title: 《S7-200 SMART 系统手册》V2.8 (文档号 109745610)')
    lines.append('    author: vendor:siemens')
    lines.append('---')
    lines.append('')
    lines.append('# 用法')
    lines.append('')
    lines.append('1. 在此找到主题 → 记下页码')
    lines.append('2. `python tools/kb.py page <页号>` 读原文')
    lines.append('3. `python tools/kb.py sec <章节号>` 读整节(如 `9.17`)')
    lines.append('4. `python tools/kb.py toc <关键词>` 也可直接搜本索引')
    lines.append('')
    lines.append('# 章节总览')
    lines.append('')
    lines.append('| 章 | 标题 | 起始页 |')
    lines.append('|---|---|---|')
    for k in sorted(tops, key=lambda x: int(x)):
        lines.append(f'| {k} | {tops[k][0]} | p{tops[k][1]} |')
    lines.append('')
    lines.append('# 完整目录')
    lines.append('')
    cur = None
    for e in idx:
        top = e['num'].split('.')[0]
        if top != cur:
            cur = top
            lines.append(f'\n## {top} 章\n')
        depth = e['num'].count('.')
        indent = '  ' * depth
        lines.append(f'{indent}- **{e["num"]}** {e["title"]} — `p{e["page"]}`')
    lines.append('')
    lines.append('# 相关概念')
    lines.append('')
    lines.append('- [index.md](index.md) —— 手册知识总入口')
    lines.append('- [instructions/](instructions/) —— 指令集(按族)')
    io.open(OUT, 'w', encoding='utf-8', newline='\n').write('\n'.join(lines) + '\n')
    print(f'已生成 {os.path.relpath(OUT, ROOT)} ({len(idx)} 条目录)')

main()
