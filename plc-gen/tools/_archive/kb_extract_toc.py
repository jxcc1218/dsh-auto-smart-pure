"""提取《S7-200 SMART 系统手册》目录 → 结构化索引
用法: python tools/kb_extract_toc.py
产出: docs/official/kb/manual-index.md
"""
import io, re, sys, json
import pypdf

PDF = 'docs/official/s7-200_SMART_system_manual_zh-CHS.pdf'
OUT_MD = 'docs/official/kb/manual-index.md'
OUT_JSON = 'docs/official/kb/manual-index.json'

# 目录条目形如: "9.1.3 逻辑堆栈概述 ............224"  或  "6 编程概念 ......119"
ENTRY = re.compile(r'^\s*(\d+(?:\.\d+)*)\s+([^\.\n]{1,80}?)\s*\.{3,}\s*(\d+)\s*$')

def main():
    r = pypdf.PdfReader(PDF)
    entries = []
    # 目录在正文前(约 4~20 页)
    for i in range(3, 25):
        t = r.pages[i].extract_text() or ''
        for line in t.split('\n'):
            m = ENTRY.match(line.strip())
            if m:
                num, title, page = m.group(1), m.group(2).strip(), int(m.group(3))
                entries.append({'num': num, 'title': title, 'page': page})
    # 去重(同一目录可能跨页重复)
    seen = set(); uniq = []
    for e in entries:
        k = (e['num'], e['page'])
        if k in seen: continue
        seen.add(k); uniq.append(e)
    uniq.sort(key=lambda e: [int(x) for x in e['num'].split('.')])

    # 输出 JSON
    io.open(OUT_JSON, 'w', encoding='utf-8').write(json.dumps(uniq, ensure_ascii=False, indent=1))

    # 输出 Markdown(按顶级章节分组)
    lines = ['# 《S7-200 SMART 系统手册》V2.8 · 目录索引', '',
             '> 来源: `docs/official/s7-200_SMART_system_manual_zh-CHS.pdf`(1130 页, 文档号 109745610)',
             '> 用途: agent 查证时的**定位索引** —— 先在此找主题 → 再用 `tools/kb-read.py <页号>` 读原页。',
             '> 本文件由 `tools/kb_extract_toc.py` 自动生成,勿手改。', '',
             f'**共 {len(uniq)} 条目录项**', '']
    cur_top = None
    for e in uniq:
        top = e['num'].split('.')[0]
        if top != cur_top:
            cur_top = top
            lines.append(f'\n## {top} 章')
            lines.append('')
        indent = '  ' * (e['num'].count('.'))
        lines.append(f'{indent}- **{e["num"]}** {e["title"]} — `p{e["page"]}`')
    io.open(OUT_MD, 'w', encoding='utf-8').write('\n'.join(lines) + '\n')

    print(f'目录项: {len(uniq)} 条')
    print(f'已写出 {OUT_JSON} 与 {OUT_MD}')
    # 打印顶级章节概览
    print('\n顶级章节:')
    top = {}
    for e in uniq:
        t = e['num'].split('.')[0]
        if '.' not in e['num']:
            top[t] = (e['title'], e['page'])
    for k in sorted(top, key=int):
        print(f'  {k:>2}  {top[k][0]:<40} p{top[k][1]}')

main()
