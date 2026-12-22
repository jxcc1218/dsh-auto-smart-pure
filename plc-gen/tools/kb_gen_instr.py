#!/usr/bin/env python
"""从手册目录批量生成指令族概念文件骨架(OKF v0.2)

用法:
  python tools/kb_gen_instr.py <族号> [<族号> ...]     # 如 9.17 9.16
  python tools/kb_gen_instr.py --all                   # 全部 19 族

生成 docs/kb/manual/instructions/<族号>-<英文名>.md,含:
  - OKF frontmatter(type/manual_page/sources)
  - 该族的三级目录(小节 → 页码)
  - 引擎现状占位(需人工/agent 对照 lib/stl-dict.mjs 填写)

⚠️ 生成的是**骨架**:小节内容需 agent 读原页后填充。
"""
import io, os, re, sys, json

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
TOC = os.path.join(ROOT, 'docs', 'official', 'kb', 'manual-index.json')
OUTDIR = os.path.join(ROOT, 'docs', 'kb', 'manual', 'instructions')

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')

# 族号 → (英文名, 中文标题)
FAMS = {
    '9.1':  ('bit-logic',        '位逻辑'),
    '9.2':  ('clock',            '时钟'),
    '9.3':  ('communication',    '通信'),
    '9.4':  ('compare',          '比较'),
    '9.5':  ('convert',          '转换'),
    '9.6':  ('counter',          '计数器'),
    '9.7':  ('pulse',            '脉冲输出'),
    '9.8':  ('math',             '数学'),
    '9.9':  ('pid',              'PID 回路控制'),
    '9.10': ('interrupt',        '中断'),
    '9.11': ('logic',            '逻辑运算'),
    '9.12': ('move',             '传送'),
    '9.13': ('program-control',  '程序控制'),
    '9.14': ('shift',            '移位与循环移位'),
    '9.15': ('string',           '字符串'),
    '9.16': ('table',            '表'),
    '9.17': ('timer',            '定时器'),
    '9.18': ('subroutine',       '子例程'),
    '9.19': ('profinet',         'PROFINET'),
}

def md(txt):
    return txt

def gen(fam, idx):
    en, zh = FAMS[fam]
    subs = [e for e in idx if e['num'].startswith(fam + '.') and e['num'].count('.') == 2]
    top = [e for e in idx if e['num'] == fam]
    page = top[0]['page'] if top else 0
    lines = []
    lines.append('---')
    lines.append('type: Instruction Family')
    lines.append(f'title: {zh}指令({fam})')
    lines.append(f'description: {zh}(手册 {fam} 节),含 {len(subs)} 个子节。**骨架待填充**:小节内容需读原页后补。')
    lines.append(f'tags: [instruction, family]')
    lines.append(f'manual_page: {page}')
    lines.append('generated: { by: reference_agent/dsh, at: 2026-09-10T18:00:00Z }')
    lines.append('status: draft')
    lines.append('sources:')
    lines.append('  - id: manual')
    lines.append('    resource: ../../../official/s7-200_SMART_system_manual_zh-CHS.pdf')
    lines.append(f'    title: 《S7-200 SMART 系统手册》V2.8 · {fam} {zh}(p{page} 起)')
    lines.append('    author: vendor:siemens')
    lines.append('---')
    lines.append('')
    lines.append(f'# {zh}({fam})')
    lines.append('')
    lines.append(f'> 手册 p{page} 起。读原页:`python tools/kb.py sec {fam}`')
    lines.append('> ⚠️ 本文件为**骨架**(status: draft),小节内容需 agent 读原页后填充。')
    lines.append('')
    lines.append('## 小节清单')
    lines.append('')
    lines.append('| 章节 | 标题 | 手册页 |')
    lines.append('|---|---|---|')
    for e in subs:
        lines.append(f"| {e['num']} | {e['title']} | p{e['page']} |")
    lines.append('')
    lines.append('## 指令清单(待填充)')
    lines.append('')
    lines.append('> 逐个读原页,登记:STL 形式 / LAD 视图 / 操作数 / 引擎现状 / 实测状态')
    lines.append('')
    for e in subs:
        lines.append(f"### {e['num']} {e['title']} (p{e['page']})")
        lines.append('')
        lines.append('| 指令 | STL 形式 | 操作数 | 引擎 | 实测 |')
        lines.append('|---|---|---|---|---|')
        lines.append('| (待填) | | | ⬜ | — |')
        lines.append('')
    lines.append('# 引擎实现位置')
    lines.append('')
    lines.append('- `lib/stl-dict.mjs` —— 指令元数据(kind/arity/constPref)')
    lines.append('- `lib/lad2stl.mjs` —— LAD 名 ↔ STL 名映射')
    lines.append('')
    lines.append('# 相关概念')
    lines.append('')
    lines.append('- [index.md](index.md) —— 全部指令族')
    lines.append('- `docs/generation-norms.md` —— 渲染规范')
    lines.append('')
    lines.append('[^manual]: 《S7-200 SMART 系统手册》V2.8')
    out = os.path.join(OUTDIR, f'{fam}-{en}.md')
    # 保护:已存在且非骨架(status: draft 且有"待填")的文件不覆盖
    if os.path.exists(out):
        content = io.open(out, encoding='utf-8').read()
        if 'status: draft' not in content or '| (待填) |' not in content:
            return out, len(subs), 'SKIP(已有实质内容)'
    with io.open(out, 'w', encoding='utf-8', newline='\n') as f:
        f.write('\n'.join(lines))
    return out, len(subs), 'OK'

def main():
    idx = json.loads(io.open(TOC, encoding='utf-8').read())
    args = sys.argv[1:]
    if not args:
        print(__doc__); return
    fams = list(FAMS) if args[0] == '--all' else args
    os.makedirs(OUTDIR, exist_ok=True)
    for fam in fams:
        if fam not in FAMS:
            print(f'未知族号 {fam}'); continue
        p, n, st = gen(fam, idx)
        print(f'{st:<22} {os.path.relpath(p, ROOT)}  ({n} 个小节)')

main()
