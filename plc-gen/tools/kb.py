#!/usr/bin/env python
"""kb.py —— plc-gen 知识库(OKF v0.2)工具

用法:
  python tools/kb.py overview              # 生成/刷新各级 index.md 的条目(渐进式披露)
  python tools/kb.py validate              # 按 OKF v0.2 §11 校验(每个概念必有 type)
  python tools/kb.py find <关键词>          # 在知识库中搜索(frontmatter title/description/tags + 正文)
  python tools/kb.py show <concept-id>     # 读概念全文(如 manual/hardware)
  python tools/kb.py log <concept-id> "说明"  # 往最近目录的 log.md 追加一条变更(OKF §9)

  # 读官方手册原文(与知识库配合)
  python tools/kb.py page <页号> [末页]
  python tools/kb.py sec <章节号>            # 如 9.17
  python tools/kb.py toc <关键词>            # 搜手册目录(500 条)

知识库根: docs/kb/
"""
import io
import os
import re
import sys
import json
import datetime

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
KB = os.path.join(ROOT, 'docs', 'kb')
PDF = os.path.join(ROOT, 'docs', 'official', 's7-200_SMART_system_manual_zh-CHS.pdf')
TOC = os.path.join(ROOT, 'docs', 'official', 'kb', 'manual-index.json')  # 旧索引(保留)

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')


# ---------------- frontmatter 解析(极简 YAML 子集,足够 OKF) ----------------
def parse_front(text):
    """返回 (frontmatter dict, body)。无 frontmatter 时 fm={}。"""
    if not text.startswith('---'):
        return {}, text
    end = text.find('\n---', 3)
    if end < 0:
        return {}, text
    fm_raw = text[3:end].strip('\n')
    body = text[end + 4:]
    fm = {}
    for line in fm_raw.split('\n'):
        line = line.rstrip()
        if not line.strip() or line.lstrip().startswith('#'):
            continue
        m = re.match(r'^([A-Za-z_][\w-]*)\s*:\s*(.*)$', line)
        if not m:
            continue
        k, v = m.group(1), m.group(2).strip()
        if v.startswith('[') and v.endswith(']'):
            fm[k] = [x.strip().strip('"\'') for x in v[1:-1].split(',') if x.strip()]
        elif v.startswith('{') and v.endswith('}'):
            inner = {}
            for part in re.findall(r'([\w.]+)\s*:\s*([^,}]+)', v[1:-1]):
                inner[part[0]] = part[1].strip().strip('"\'')
            fm[k] = inner
        else:
            fm[k] = v.strip('"\'')
    return fm, body


def iter_concepts():
    """遍历知识库所有概念文件(排除 index.md / log.md)。"""
    for dirpath, dirnames, filenames in os.walk(KB):
        dirnames[:] = [d for d in dirnames if not d.startswith('.')]
        for fn in sorted(filenames):
            if not fn.endswith('.md'):
                continue
            if fn in ('index.md', 'log.md'):
                continue
            full = os.path.join(dirpath, fn)
            rel = os.path.relpath(full, KB).replace('\\', '/')
            cid = rel[:-3]
            with io.open(full, encoding='utf-8') as f:
                text = f.read()
            fm, body = parse_front(text)
            yield cid, rel, fm, body, text


def trust_tier(fm):
    v = fm.get('verified')
    if not v:
        return 'unverified'
    s = json.dumps(v, ensure_ascii=False) if not isinstance(v, str) else v
    if 'human:' in s:
        return 'human-reviewed'
    return 'machine-confirmed'


# ---------------- overview: 生成各级 index.md 的条目 ----------------
def cmd_overview(apply=False):
    # 收集每个目录下的概念
    by_dir = {}
    for cid, rel, fm, body, text in iter_concepts():
        d = os.path.dirname(cid)
        by_dir.setdefault(d, []).append((cid, fm))
    printed = 0
    for d in sorted(by_dir):
        idx = os.path.join(KB, d, 'index.md')
        if not os.path.exists(idx):
            print(f'[缺 index.md] {d or "(根)"}  含 {len(by_dir[d])} 个概念')
            printed += 1
        else:
            print(f'{d or "(根)"}: {len(by_dir[d])} 个概念')
        for cid, fm in sorted(by_dir[d]):
            t = fm.get('title', os.path.basename(cid))
            desc = fm.get('description', '')
            tier = trust_tier(fm)
            print(f'    - {os.path.basename(cid):<28} [{fm.get("type","?")}] ({tier}) {desc[:52]}')
    if printed:
        print(f'\n有 {printed} 个目录缺 index.md')


# ---------------- validate: OKF v0.2 §11 ----------------
def cmd_validate():
    bad = 0
    n = 0
    for cid, rel, fm, body, text in iter_concepts():
        n += 1
        if not fm:
            print(f'✗ {rel}: 缺 YAML frontmatter(OKF §4)')
            bad += 1
            continue
        if not fm.get('type'):
            print(f'✗ {rel}: 缺必填字段 type(OKF §4.1)')
            bad += 1
    # index.md / log.md 检查
    for dirpath, dirnames, filenames in os.walk(KB):
        for fn in filenames:
            if fn == 'log.md':
                p = os.path.join(dirpath, fn)
                t = io.open(p, encoding='utf-8').read()
                for m in re.finditer(r'^## (.+)$', t, re.M):
                    d = m.group(1).strip()
                    if not re.match(r'^\d{4}-\d{2}-\d{2}$', d):
                        print(f'✗ {os.path.relpath(p, KB)}: 日志日期 "{d}" 非 ISO 8601(OKF §9)')
                        bad += 1
    print(f'\n校验 {n} 个概念,问题 {bad} 个' + ('(符合 OKF v0.2)' if bad == 0 else ''))
    return bad


# ---------------- find: 全文搜索 ----------------
def cmd_find(kw):
    kws = [k.lower() for k in kw]
    hits = []
    for cid, rel, fm, body, text in iter_concepts():
        hay = ' '.join([
            str(fm.get('title', '')), str(fm.get('description', '')),
            ' '.join(fm.get('tags', []) if isinstance(fm.get('tags'), list) else []),
            body,
        ]).lower()
        score = sum(hay.count(k) for k in kws)
        if score:
            hits.append((score, cid, fm, body))
    hits.sort(key=lambda x: -x[0])
    print(f'命中 {len(hits)} 个概念:')
    for score, cid, fm, body in hits[:25]:
        tier = trust_tier(fm)
        print(f"  [{score:>3}] {cid}  ({fm.get('type','?')} / {tier})")
        print(f"        {fm.get('title','')} — {str(fm.get('description',''))[:70]}")
        # 命中的正文片段
        for k in kws:
            i = body.lower().find(k)
            if i >= 0:
                s = max(0, i - 40)
                snippet = body[s:i + 70].replace('\n', ' ')
                print(f'        …{snippet}…')
                break


# ---------------- show: 读概念 ----------------
def cmd_show(cid):
    cid = cid.strip('/').replace('\\', '/')
    for c, rel, fm, body, text in iter_concepts():
        if c == cid or c.endswith('/' + cid) or os.path.basename(c) == cid:
            print(text)
            return
    print(f'未找到概念: {cid}')

def cmd_log(cid, msg):
    """往概念的最近目录 log.md 追加(OKF §9:日期分组,最新在上)。"""
    d = os.path.dirname(cid.strip('/'))
    logp = os.path.join(KB, d, 'log.md') if d else os.path.join(KB, 'log.md')
    today = datetime.date.today().isoformat()
    entry = f'* **Update**: {msg} —— [{cid}]({os.path.basename(cid)}.md)'
    if os.path.exists(logp):
        t = io.open(logp, encoding='utf-8').read()
    else:
        t = '# 更新日志\n'
    hdr = f'## {today}'
    if hdr in t:
        t = t.replace(hdr, hdr + '\n' + entry, 1)
    else:
        # 插到标题后
        lines = t.split('\n')
        pos = 1 if lines and lines[0].startswith('#') else 0
        lines.insert(pos, '\n' + hdr + '\n' + entry)
        t = '\n'.join(lines)
    io.open(logp, 'w', encoding='utf-8', newline='\n').write(t)
    print(f'已写入 {os.path.relpath(logp, ROOT)}')


# ---------------- 手册原文 ----------------
def _pdf():
    import pypdf
    return pypdf.PdfReader(PDF)

def cmd_page(a, b=None):
    r = _pdf()
    lo, hi = int(a), int(b) if b else int(a)
    for n in range(lo, hi + 1):
        if 1 <= n <= len(r.pages):
            print(f'===== PAGE {n} =====')
            print(r.pages[n - 1].extract_text() or '(无文本)')
            print()

def cmd_sec(num):
    idx = json.loads(io.open(TOC, encoding='utf-8').read())
    ex = [e for e in idx if e['num'] == num]
    if not ex:
        print(f'未找到章节 {num}'); return
    depth = num.count('.'); end = None; seen = False
    for e in idx:
        if e['num'] == num:
            seen = True; continue
        if seen and e['num'].count('.') <= depth:
            end = e['page']; break
    cmd_page(ex[0]['page'], max(ex[0]['page'], (end or 99999) - 1))

def cmd_toc(kw=None):
    idx = json.loads(io.open(TOC, encoding='utf-8').read())
    hits = [e for e in idx if (not kw) or any(k.lower() in e['title'].lower() for k in kw)]
    print(f'匹配 {len(hits)} 条:')
    for e in hits[:60]:
        print(f"  {e['num']:<10} {e['title']:<44} p{e['page']}")


def main():
    if len(sys.argv) < 2:
        print(__doc__); return
    c = sys.argv[1]
    if c == 'overview': cmd_overview()
    elif c == 'validate': sys.exit(1 if cmd_validate() else 0)
    elif c == 'find': cmd_find(sys.argv[2:])
    elif c == 'show': cmd_show(sys.argv[2])
    elif c == 'log': cmd_log(sys.argv[2], sys.argv[3])
    elif c == 'page': cmd_page(*sys.argv[2:4])
    elif c == 'sec': cmd_sec(sys.argv[2])
    elif c == 'toc': cmd_toc(sys.argv[2:])
    else: print(__doc__)

main()
