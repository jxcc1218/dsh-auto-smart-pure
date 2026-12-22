"""把 Markdown 里用 ~ 表示"范围"的写法改为 en dash (–)

背景:
  Markdown 中 `~` 是删除线标记(`~~x~~`),成对出现时会把中间文字划掉,
  在聊天渲染里表现为"横线乱掉"(主人 2026-09-10 指出)。
  文档里也统一改为 `–`,保持一致性。

安全边界(不改的):
  - `~$`(Office 临时文件模式)
  - `~/.dsh`(路径)
  - `~~x~~`(真正的删除线)
  - 代码块内(``` ... ```)的内容不动
  - 正则/代码里的 `~`(如 `~^[0-9]`)

用法:
  python tools/fix_tilde_ranges.py --check     # 只预览
  python tools/fix_tilde_ranges.py --apply     # 执行
"""
import io
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')

# 目标: 字母/数字 ~ 字母/数字(中间无空格) → 用 – 替换
PAT = re.compile(r'(?<=[0-9A-Za-z])~(?=[0-9A-Za-z])')


def in_code_blocks(text):
    """返回每行是否在 ``` 代码块内"""
    flags = []
    inside = False
    for line in text.split('\n'):
        if line.strip().startswith('```'):
            flags.append(True)   # 围栏行本身也算
            inside = not inside
        else:
            flags.append(inside)
    return flags


def fix_file(path, apply=False):
    text = io.open(path, encoding='utf-8').read()
    lines = text.split('\n')
    codeflags = in_code_blocks(text)
    changed = 0
    newlines = []
    for i, line in enumerate(lines):
        if codeflags[i]:
            newlines.append(line)
            continue
        # 跳过 Office 临时文件模式与路径
        if '~$' in line:
            newlines.append(line)
            continue
        new, n = PAT.subn('\u2013', line)
        changed += n
        newlines.append(new)
    if changed and apply:
        io.open(path, 'w', encoding='utf-8', newline='\n').write('\n'.join(newlines))
    return changed


def main():
    apply = '--apply' in sys.argv
    targets = []
    for sub in ('docs', 'lib', 'tools'):
        base = os.path.join(ROOT, sub)
        for dirpath, dirnames, filenames in os.walk(base):
            dirnames[:] = [d for d in dirnames if not d.startswith('.') and d != 'node_modules']
            for fn in filenames:
                if fn.endswith('.md'):
                    targets.append(os.path.join(dirpath, fn))

    total = 0
    for p in sorted(targets):
        n = fix_file(p, apply)
        if n:
            total += n
            print('  %-64s %d 处' % (os.path.relpath(p, ROOT), n))
    print()
    print(('已修改' if apply else '待修改') + '共 %d 处(共 %d 个文件)' % (total, len(targets)))
    if not apply:
        print('\n预览模式。确认无误后加 --apply 执行。')


main()
