import sys
sys.stdout.reconfigure(encoding='utf-8')

f = 'HANDOFF.md'
c = open(f, encoding='utf-8').read()
lines = c.split('\n')

# 历史条目保留原样,只在末尾加"现位于 _archive"的追溯脚注(2026-09-11 归档)
note = '【2026-09-11 归档说明:该脚本已移到 `tools/_archive/gen-variant-1f6h4c.mjs`(使命结束,保留供追溯)——历史记录保留原文】'
for idx in (206, 216):   # 0-based → L207 / L217
    if 'tools/gen-variant-1f6h4c.mjs' in lines[idx] and note not in lines[idx]:
        lines[idx] = lines[idx].rstrip() + ' ' + note

c = '\n'.join(lines)
open(f, 'w', encoding='utf-8', newline='').write(c)
print('历史条目已加归档脚注')
