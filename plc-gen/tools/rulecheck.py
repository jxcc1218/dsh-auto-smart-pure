#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""铁律自检器 —— 把 AGENTS.md 里「可以机器检查」的铁律做成断言。

为什么需要它：AGENTS.md 是**注入给 agent 读的散文**，读完不一定遵守。
2026-10-23 主人问「你还记得并且能时刻遵守吗」，自查立刻抓出三处违规：
  ① 铁律 13（假说不得作为修改依据）—— 把「输入比输出贵 1.9 倍」这个
     未验证推算写进注释和文档，还编了理由圆它；
  ② §5.3 知识库回写 —— 一直手改 md，从未用 `kb.py log`；
  ③ 7 份 sysblock 文档从未登记进 index.md。
所以规则必须变成**可执行断言**，而且默认挂在提交前。

用法：
    python tools/rulecheck.py            # 全检查，违规则退出码 1
    python tools/rulecheck.py --list     # 列出检查项
    python tools/rulecheck.py --only 14  # 只跑某条
    python tools/rulecheck.py --skip R7  # 跳过某条（可逗号分隔）

⚠️ `--skip R7` 是给 pre-commit 钩子用的：提交前工作区必然有改动，
   R7（工作区干净）此时必然失败，但那条的意义是「提交之后」，不是提交之前。
   钩子会自动跳过 R7；手动全检时 R7 会如实报告。

对应关系（每条都指向 AGENTS.md 的具体条款，不凭印象加规则）：
  R1  铁律 14 —— 范围一律用 –(en dash)，不许用 ~
  R2  铁律 1  —— 生成器不许自己拼 byte.bit（地址只从 planner 出）
  R3  §3      —— 铁律条数与 AGENTS.md 标题必须一致
  R4  §2      —— AGENTS.md 里写死的测试数/概念数必须与实测一致
  R5  §5.3    —— 每份 KB 概念必须在同级 index.md 里登记
  R6  §5.3    —— 每份 KB 概念必须有 frontmatter 的 type/status
  R7  §5.4    —— 工作区必须干净（无未提交改动）
  R8  §5      —— 改了二进制改写代码必须同时动 test/（见 roadmap §13.4）
  R9  §2b     —— 文档里不得残留已迁入 processes/中央供料/ 的旧路径
  R10 §2b     —— 不得残留旧交付命名（旧交付说明文件名 / 旧符号表 xlsx 名）
"""

import io
import os
import re
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KB = os.path.join(ROOT, 'docs', 'kb')

# Windows 控制台默认 GBK，输出 ✓/✗ 会 UnicodeEncodeError。
# 统一改成 UTF-8 且不因个别字符失败（2026-10-23 首次运行就踩到）。
for _s in (sys.stdout, sys.stderr):
    try:
        _s.reconfigure(encoding='utf-8', errors='replace')
    except Exception:
        pass

CHECKS = []


def check(num, title):
    def deco(fn):
        CHECKS.append((num, title, fn))
        return fn
    return deco


def _read(p):
    return io.open(p, encoding='utf-8').read()


def _rel(p):
    return os.path.relpath(p, ROOT).replace('\\', '/')


def _concepts():
    """遍历 KB 下所有概念文件（排除 index.md / log.md）。"""
    for dirpath, dirnames, filenames in os.walk(KB):
        for fn in sorted(filenames):
            if not fn.endswith('.md'):
                continue
            if fn in ('index.md', 'log.md'):
                continue
            yield os.path.join(dirpath, fn)


@check('R1', '铁律 14:范围用 –(en dash),不许用 ~')
def r1():
    bad = []
    # 只抓「真当范围用」的裸 ~：两侧是数字或字母数字组合。
    # 排除：Markdown 删除线说明（含 ~~）、以及被 <!-- rulecheck:allow --> 标注的规则原文行。
    # 两侧允许空格：`VB0 ~ VB4561` 与 `VB0~VB4561` 都是违规写法（铁律 14）。
    # 但 `~~删除线~~` 不算，故先排除含连续两个 ~ 的片段。
    pat = re.compile(r'[0-9A-Za-z]+[ 	]*~[ 	]*[0-9A-Za-z]+')
    targets = [os.path.join(ROOT, 'AGENTS.md'),
               os.path.join(ROOT, 'docs', 'generation-norms.md')]
    targets += list(_concepts())
    for p in targets:
        if not os.path.exists(p):
            continue
        lines = _read(p).split('\n')
        for i, line in enumerate(lines, 1):
            if 'rulecheck:allow' in line or '~~' in line:
                continue
            if pat.search(line):
                bad.append(f'{_rel(p)}:{i}: {line.strip()[:70]}')
    return bad


@check('R2', '铁律 1:地址审计接入生成路径 + 有越界拒绝的测试')
def r2():
    """不用正则猜「谁拼了地址」—— 误报会把检查器变成噪音（本人已踩两次）。

    铁律 1 的实际防线是两个审计函数，所以检查三件事：
      ① 两个审计函数都存在（auditRegions 在 planner 内，auditOperandRange 在 core/audit）；
      ② 生成路径确实调用它们；
      ③ 有「越界必须被拦下」的测试盯着。
    """
    bad = []
    planner = os.path.join(ROOT, 'processes', '中央供料', 'lib', 'address-planner.mjs')
    audit = os.path.join(ROOT, 'core', 'audit.mjs')
    if not os.path.exists(planner):
        # 通用声明式路线不附多回路地址规划器，本项不适用；明确打印跳过，不做假绿。
        print('  [R2] 本包未附多回路地址规划器（processes/中央供料/lib/address-planner.mjs），跳过')
        return []
    if 'function auditRegions' not in _read(planner):
        bad.append('processes/中央供料/lib/address-planner.mjs: 缺 auditRegions()')
    if not os.path.exists(audit) or 'export function auditOperandRange' not in _read(audit):
        bad.append('core/audit.mjs: 缺 auditOperandRange()')

    # 生成路径必须真的调用审计
    called = []
    for sub in ('tools', 'processes', 'lib', 'core'):
        d = os.path.join(ROOT, sub)
        if not os.path.isdir(d):
            continue
        for dirpath, _, filenames in os.walk(d):
            for fn in filenames:
                if not fn.endswith('.mjs') or fn in ('address-planner.mjs', 'audit.mjs'):
                    continue
                p = os.path.join(dirpath, fn)
                t = _read(p)
                if re.search(r'auditRegions\(|auditOperandRange\(', t):
                    called.append(_rel(p))
    if not called:
        bad.append('生成路径没有任何一处调用审计函数 —— 审计形同虚设')

    # 越界必须被拦下，且要有测试盯着（实际在插件 processes/中央供料/test/scale-multicircuit）
    found = False
    for test_root in [os.path.join(ROOT, 'test'),
                      *[os.path.join(ROOT, 'processes', d, 'test')
                        for d in sorted(os.listdir(os.path.join(ROOT, 'processes')))
                        if os.path.isdir(os.path.join(ROOT, 'processes', d, 'test'))]]:
        for dirpath, _, filenames in os.walk(test_root):
            for p in sorted(filenames):
                if not p.endswith('.test.mjs'):
                    continue
                t = _read(os.path.join(dirpath, p))
                if 'auditOperandRange' in t and re.search(r'越界|拒绝|寻址范围', t):
                    found = True
                    break
            if found:
                break
        if found:
            break
    if not found:
        bad.append('test/ 或 processes/*/test/: 没有「操作数越界被拦下」的断言')
    return bad


@check('R3', '§3:铁律条数与 AGENTS.md 标题声明一致')
def r3():
    p = os.path.join(ROOT, 'AGENTS.md')
    t = _read(p)
    m = re.search(r'##\s*3\.\s*铁律\((\d+)\s*条', t)
    if not m:
        return ['AGENTS.md: 找不到「## 3. 铁律(N 条)」标题']
    declared = int(m.group(1))
    # 统计 §3 段落里的编号条目（形如 "N. " 或 "Nb. "）
    sec = t.split('## 3. 铁律')[1].split('## 4.')[0]
    nums = set()
    for mm in re.finditer(r'^(\d+)[a-z]?\.\s', sec, re.M):
        nums.add(int(mm.group(1)))
    actual = max(nums) if nums else 0
    if declared != actual:
        return [f'AGENTS.md: 标题声明 {declared} 条，实际最大编号 {actual}']
    return []


@check('R4', '§2:AGENTS.md 的测试数/概念数与实测一致')
def r4():
    bad = []
    t = _read(os.path.join(ROOT, 'AGENTS.md'))
    # 测试数
    m = re.search(r'全套测试\(当前\s*(\d+)\s*条', t)
    if m:
        declared = int(m.group(1))
        try:
            proc = subprocess.run(
                ['node', '--test'],
                cwd=ROOT, capture_output=True, text=True,
                encoding='utf-8', errors='replace', timeout=300, shell=False,
            )
        except Exception as e:
            return [f'跑测试失败，无法核对: {e}']
        if proc.returncode != 0:
            bad.append(f'node --test 失败（exit {proc.returncode}），自检不通过')
        out = proc.stdout
        mm = re.search(r'^ℹ tests (\d+)$', out, re.M)
        if mm and int(mm.group(1)) != declared:
            bad.append(f'AGENTS.md: 声明测试 {declared} 条，实测 {mm.group(1)} 条')
    # 概念数
    m = re.search(r'知识库校验\(OKF v0\.2,当前\s*(\d+)\s*概念', t)
    if m:
        declared = int(m.group(1))
        n = sum(1 for _ in _concepts())
        if n != declared:
            bad.append(f'AGENTS.md: 声明概念 {declared} 个，实测 {n} 个')
    return bad


@check('R5', '§5.3:index.md 与概念文件双向一致')
def r5():
    """两个方向都要查。

    只查「概念 → index」会漏掉「index → 死链接」。
    2026-10-23 实例：index.md 登记了 conventions.md，但那个文件**从未存在**，
    而旧版 R5 只往一个方向看 ⇒ 漏报。
    """
    bad = []
    by_dir = {}
    for p in _concepts():
        by_dir.setdefault(os.path.dirname(p), []).append(os.path.basename(p))
    for d, files in by_dir.items():
        idx = os.path.join(d, 'index.md')
        if not os.path.exists(idx):
            bad.append(f'{_rel(d)}: 缺 index.md（含 {len(files)} 个概念）')
            continue
        t = _read(idx)
        # 方向 1：每个概念都要登记
        for fn in files:
            if f']({fn})' not in t:
                bad.append(f'{_rel(idx)}: 未登记 {fn}')
        # 方向 2：每个链接都要指向真实存在的文件
        for mm in re.finditer(r'\]\(([^)]+\.md)\)', t):
            target = mm.group(1)
            if target in ('index.md', 'log.md'):
                continue
            if not os.path.exists(os.path.join(d, target)):
                bad.append(f'{_rel(idx)}: 死链接 → {target}（文件不存在）')
    return bad


@check('R6', '§5.3:每份 KB 概念有 type/status frontmatter')
def r6():
    bad = []
    for p in _concepts():
        t = _read(p)
        if not t.startswith('---'):
            bad.append(f'{_rel(p)}: 缺 frontmatter')
            continue
        fm = t.split('---')[1] if t.count('---') >= 2 else ''
        for key in ('type', 'status'):
            if not re.search(rf'^{key}:\s*\S', fm, re.M):
                bad.append(f'{_rel(p)}: frontmatter 缺 {key}')
    return bad


@check('R7', '§5.4:Git 工作区干净（无未提交改动）')
def r7():
    try:
        out = subprocess.run(['git', 'status', '--porcelain'], cwd=ROOT,
                             capture_output=True, text=True,
                             encoding='utf-8', errors='replace').stdout
    except Exception as e:
        return [f'git status 失败: {e}']
    lines = [ln for ln in out.split('\n') if ln.strip()]
    return [f'未提交: {ln}' for ln in lines]


# ★ R8 守的是 roadmap §13.4 那条「改二进制改写代码必须同时动测试」。
# 为什么这条能机器守：.smart 是二进制容器，改错一个偏移常量**不会抛异常**，
# 只会产出"能打开但内容错"的文件 —— 这类错误只有测试能拦。
# 反面证据：SEG_A_AT = 0x7EF 写死时 282 条测试全绿，
# 因为测试用的样本恰好全是"2 字节工程名"（见 roadmap §12 第一条）。
# ⚠️ 本检查是保守的：改注释也会触发。宁可多写一行测试，也不让偏移改动悄悄进去。
# ⚠️ 判据用**规则**而不是白名单：第一版写成固定名单，新增 smart-comm-startup.mjs
#    这种文件就漏网了（反例 G 实测放行）—— 与 R1 第一版"假绿"同一个错误形态。
# 覆盖范围：所有直接改 .smart 容器字节的模块。
#   · platform/smart-*.mjs —— 除 smart-engine.mjs（它只驱动外部 exe，不含字节偏移）
#   · lib/smart200-*.mjs   —— 容器读写与操作数解析
def _is_binary_writer(path):
    if path.startswith('platform/smart-') and path.endswith('.mjs'):
        return not path.endswith('platform/smart-engine.mjs')
    if path.startswith('lib/smart200-') and path.endswith('.mjs'):
        return True
    return False


@check('R8', '§5:改二进制改写代码必须同时动 test/')
def r8():
    """只看「本次改动集」，不看历史。提交前与本地自查都能跑。"""
    try:
        out = subprocess.run(['git', 'status', '--porcelain'], cwd=ROOT,
                             capture_output=True, text=True,
                             encoding='utf-8', errors='replace').stdout
    except Exception as e:
        return [f'git status 失败: {e}']
    changed = []
    for ln in out.split('\n'):
        if len(ln) < 4:
            continue
        path = ln[3:].strip().strip('"').replace('\\', '/')
        if ' -> ' in path:          # 重命名取新名
            path = path.split(' -> ')[-1]
        changed.append(path)
    touched = [p for p in changed if _is_binary_writer(p)]
    if not touched:
        return []
    if any((p.startswith('test/') or (p.startswith('processes/') and '/test/' in p))
           and p.endswith('.test.mjs') for p in changed):
        return []
    return [f'{p}: 改了二进制改写代码，但没有任何 test/ 或 processes/*/test/ 的测试变更'
            f'（roadmap §13.4：偏移错了不会抛异常，只有测试能拦）'
            for p in touched]


# ★ R9 守的是「迁移后的旧路径不得在文档里复活」。
# 2026-12-21 主人要求：陈旧路径自动检查，别再靠人工 grep。
# 旧路径清单 = 从 plc-gen 根迁入 processes/中央供料/ 的资产。
# 只有「相对 plc-gen 根的旧路径且没有 processes/<工艺>/ 前缀」才算违规；
# 插件目录内的文档按插件根写相对路径，合法，不扫描。
STALE_DOC_PATHS = [
    'docs/process-norms/',
    'docs/specs/',
    'docs/交付样板/',
    'docs/培训/',
    'docs/kb/project/io-sheet-driven.md',
    'docs/kb/project/modbus-polling.md',
    'docs/kb/project/multi-circuit-arch.md',
    'samples/中央供料/',
    'samples/modbus/',
    'lib/address-planner.mjs',
    'lib/data-block-from-plan.mjs',
    'lib/io-sheet-from-plan.mjs',
    'lib/io-sheet-reader.mjs',
    'lib/specs.mjs',
    'lib/symbols-from-plan.mjs',
    'lib/symbols-spec.mjs',
    'lib/comments-rules.json',
    'tools/gen-multicircuit.mjs',
    'tools/gen-deliverables.mjs',
    'tools/io-sheet.mjs',
    'tools/read-io-sheet.mjs',
    'tools/symbols-spec.mjs',
    'tools/gen-meter-formula.mjs',
    'tools/gen-meter-symbols.mjs',
    'test/address-planner.test.mjs',
    'test/data-block-from-plan.test.mjs',
    'test/double-coil.test.mjs',
    'test/gen-layout.test.mjs',
    'test/io-sheet-reader.test.mjs',
    'test/lad-budget-cli.test.mjs',
    'test/multicircuit-gen.test.mjs',
    'test/process-registry.test.mjs',
    'test/scale-multicircuit.test.mjs',
    'test/signal-modules-plan.test.mjs',
    'test/symbol-table-text.test.mjs',
    'test/symbols-from-plan.test.mjs',
]

# 不扫描的目录：历史归档/备份/探针/本机验证/构建残留。
_SKIP_DOC_DIRS = {
    '.git', 'node_modules', '_archive', '_backup', '_p', '_verify',
    '_sb', '_engprobe', '__pycache__',
}


def _doc_files():
    """遍历应受 R9 约束的 Markdown 文档。

    工艺插件目录（processes/<工艺>/）内的文档以插件根为基准书写相对路径，
    与本体文档的根基准不同，因此跳过；processes/README.md 仍扫描。
    仓库/发布包根目录的一层 Markdown 也会扫描。
    """
    for dirpath, dirnames, filenames in os.walk(ROOT):
        dirnames[:] = [d for d in sorted(dirnames) if d not in _SKIP_DOC_DIRS]
        for fn in sorted(filenames):
            if not fn.endswith('.md'):
                continue
            p = os.path.join(dirpath, fn)
            rel = _rel(p)
            parts = rel.split('/')
            if len(parts) > 2 and parts[0] == 'processes':
                continue
            yield p, rel
    top = os.path.dirname(ROOT)
    if os.path.isdir(top):
        for fn in sorted(os.listdir(top)):
            p2 = os.path.join(top, fn)
            if fn.endswith('.md') and os.path.isfile(p2):
                yield p2, os.path.relpath(p2, ROOT).replace('\\', '/')


@check('R9', '§2b:文档不得残留迁移前旧路径')
def r9():
    bad = []
    for p, rel in _doc_files():
        for i, line in enumerate(_read(p).split('\n'), 1):
            if 'rulecheck:allow' in line:
                continue
            for old in STALE_DOC_PATHS:
                start = 0
                while True:
                    idx = line.find(old, start)
                    if idx < 0:
                        break
                    start = idx + 1
                    # 前一个字符是字母数字下划线时，只是更长名字的一部分
                    if idx > 0 and (line[idx - 1].isalnum() or line[idx - 1] == '_'):
                        continue
                    # 已写到新位置（processes/<工艺>/<old>）是合法的；也放行迁移文档中的 <工艺> 模板路径
                    if re.search(r'processes/[^/\s`]+/$', line[:idx]):
                        continue
                    bad.append(
                        f'{rel}:{i}: 旧路径 `{old}`'
                        f'（应为 processes/中央供料/{old}，或插件内文档写相对插件根路径）'
                    )
                    break
    return bad


# ★ R10 守的是「旧交付命名不得复活」。
# 2026-12-22 主人确认：把漏扫固化成机器检查，旧交付说明与旧符号表文件名
# 不许再出现在文件名或文本内容里（支持 UTF-8 / GBK，避免漏掉历史 GBK 样例）。
OLD_DELIVERY_NAMES = [
    '_DELIVERY.md',
    'pump_rotation.xlsx',
    'pump_symbols.xlsx',
]

_R10_TEXT_EXTS = {
    '.md', '.mjs', '.js', '.json', '.txt', '.py', '.html', '.template',
    '.yml', '.yaml', '.sh', '.ps1', '.css', '.tsv', '.csv',
}


def _read_text_any(p):
    """读文本：先 UTF-8，失败再按 GB18030/GBK 解码；二进制返回 None。"""
    data = io.open(p, 'rb').read()
    if b'\x00' in data:
        return None
    try:
        return data.decode('utf-8')
    except UnicodeDecodeError:
        try:
            return data.decode('gb18030')
        except UnicodeDecodeError:
            return None


def _r10_files():
    """遍历本体/插件与仓库顶层文件；跳过历史归档与构建残留。"""
    for dirpath, dirnames, filenames in os.walk(ROOT):
        dirnames[:] = [
            d for d in sorted(dirnames)
            if d not in _SKIP_DOC_DIRS and not d.startswith('.build-')
        ]
        for fn in sorted(filenames):
            p = os.path.join(dirpath, fn)
            yield p, _rel(p)
    top = os.path.dirname(ROOT)
    if os.path.isdir(top):
        for fn in sorted(os.listdir(top)):
            p2 = os.path.join(top, fn)
            if os.path.isfile(p2) and not fn.startswith('.build-'):
                yield p2, os.path.relpath(p2, ROOT).replace('\\', '/')


@check('R10', '§2b:不得残留旧交付命名（_DELIVERY.md / 旧 xlsx 名）')
def r10():
    bad = []
    for p, rel in _r10_files():
        base = os.path.basename(p)
        fn_hit = False
        for old in OLD_DELIVERY_NAMES:
            if old in base:
                bad.append(
                    f'{rel}: 文件名残留旧交付名 `{old}`'
                    f'（现命名为 <名称>_符号表.xlsx / <名称>_README.md）'
                )
                fn_hit = True
                break
        if fn_hit:
            continue
        # 检查器自身必须包含旧名清单，不扫描自身内容。
        if rel == 'tools/rulecheck.py':
            continue
        ext = os.path.splitext(base)[1].lower()
        if ext not in _R10_TEXT_EXTS:
            continue
        text = _read_text_any(p)
        if text is None:
            continue
        for i, line in enumerate(text.split('\n'), 1):
            if 'rulecheck:allow R10' in line:
                continue
            for old in OLD_DELIVERY_NAMES:
                if old in line:
                    bad.append(
                        f'{rel}:{i}: 旧交付名 `{old}`'
                        f'（现命名为 <名称>_符号表.xlsx / <名称>_README.md）'
                    )
                    break
    return bad


def main():
    args = sys.argv[1:]
    if '--list' in args:
        for n, t, _ in CHECKS:
            print(f'{n}  {t}')
        return 0
    only = None
    if '--only' in args:
        only = args[args.index('--only') + 1].upper()
    skip = set()
    if '--skip' in args:
        skip = {s.strip().upper() for s in args[args.index('--skip') + 1].split(',') if s.strip()}

    total_bad = 0
    for num, title, fn in CHECKS:
        if only and num != only:
            continue
        if num in skip:
            print(f'[{num}] {title}  (skipped)')
            continue
        print(f'[{num}] {title}')
        try:
            bad = fn()
        except Exception as e:
            bad = [f'检查自身抛异常: {type(e).__name__}: {e}']
        if bad:
            total_bad += len(bad)
            for b in bad[:20]:
                print(f'    ✗ {b}')
            if len(bad) > 20:
                print(f'    … 另有 {len(bad) - 20} 条')
        else:
            print('    ✓')
    print()
    if total_bad:
        print(f'共 {total_bad} 处违规 —— 先修完再提交（AGENTS.md §5 固定动作）')
        return 1
    print('全部通过')
    return 0


if __name__ == '__main__':
    sys.exit(main())
