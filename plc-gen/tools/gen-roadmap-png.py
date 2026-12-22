# -*- coding: utf-8 -*-
"""把 L0–L3 WBS 画成 PNG（与 roadmap.xlsx 同构：宽度 = 子任务之和，每层 3 行合并）。"""
import os, sys
from PIL import Image, ImageDraw, ImageFont
sys.stdout.reconfigure(encoding="utf-8", errors="replace")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
from importlib.machinery import SourceFileLoader
mod = SourceFileLoader("genwbs", os.path.join(ROOT, "tools", "gen-roadmap-xlsx.py")).load_module()
TREE, L0_TEXT = mod.TREE, mod.L0_TEXT

CW = 64                    # 单列宽
BANDS = [100, 96, 96, 240]  # L0/L1/L2/L3 每层高（=3 行合并）
LBL = 44                   # 左侧层级列宽
TOP = 92                   # 标题区
BOT = 76                   # 图例区
PAD = 18

F = "C:/Windows/Fonts/msyh.ttc"
FB = "C:/Windows/Fonts/msyhbd.ttc"
def f(sz, bold=False): return ImageFont.truetype(FB if bold else F, sz)

E_FILL = {"E4": (198,224,180), "E3": (189,215,238), "E2": (255,230,153),
          "E1": (248,203,173), "E0": (244,182,182), "-": (217,217,217)}
L1F = [(222,235,247), (226,239,218), (255,242,204), (237,231,246)]
NAVY = (31,56,100); GREY = (120,120,120); LINE = (200,200,200)

def leaves(n):
    if len(n) == 3: yield n; return
    for c in n[3]: yield from leaves(c)
def lc(n): return 1 if len(n) == 3 else sum(lc(c) for c in n[3])

total = sum(lc(n) for n in TREE)
W = PAD*2 + LBL + total*CW
H = PAD*2 + TOP + sum(BANDS) + BOT
img = Image.new("RGB", (W, H), "white")
d = ImageDraw.Draw(img)

d.text((PAD, PAD), "plc-gen 项目 WBS 分级图  L0 → L3", font=f(22, True), fill=NAVY)
d.text((PAD, PAD+34), "宽度 = 子任务宽度之和   ·   每层 3 行合并（L0 1 块 / L1 4 块 / L2 26 块 / L3 55 块）   ·   底色 = 证据等级",
       font=f(13), fill=GREY)

y0 = PAD + TOP
def band_fill(y, h, color):
    d.rectangle([PAD, y, PAD+LBL+total*CW, y+h], fill=color, outline=LINE)

def fit(text, maxw, sizes, bold=False):
    """从大到小试字号，返回能放下的那个（放不下就用最小号）。"""
    for s in sizes:
        if d.textlength(text, font=f(s, bold)) <= maxw:
            return f(s, bold)
    return f(sizes[-1], bold)


def cell(x, y, w, h, color, text, font, tcolor, rot=False):
    d.rectangle([x, y, x+w, y+h], fill=color, outline=LINE)
    if not text: return
    if rot:
        tw = int(d.textlength(text, font=font))
        tmp = Image.new("RGBA", (max(tw+4,1), 18), (0,0,0,0))
        ImageDraw.Draw(tmp).text((2, 0), text, font=font, fill=tcolor)
        tmp = tmp.rotate(90, expand=True)
        img.paste(tmp, (int(x + w/2 - tmp.width/2), int(y + h/2 - tmp.height/2)), tmp)
    else:
        lines = text.split("\n")
        hs = [d.textbbox((0,0), ln, font=font)[3] for ln in lines]
        th = sum(hs) + (len(lines)-1)*4
        yy = y + (h-th)/2
        for ln, lh in zip(lines, hs):
            tw = d.textlength(ln, font=font)
            d.text((x + (w-tw)/2, yy), ln, font=font, fill=tcolor)
            yy += lh + 4

# 层级标签
yL = [y0 + sum(BANDS[:i]) for i in range(4)]
for i, nm in enumerate(["L0", "L1", "L2", "L3"]):
    y = yL[i]
    d.rectangle([PAD, y, PAD+LBL, y+BANDS[i]], fill=(214,220,228), outline=LINE)
    tw = d.textlength(nm, font=f(13, True))
    d.text((PAD+(LBL-tw)/2, y+BANDS[i]/2-9), nm, font=f(13, True), fill=NAVY)

x0 = PAD + LBL

# L0
cell(x0, yL[0], total*CW, BANDS[0], NAVY, L0_TEXT.replace("L0 ", ""), f(19, True), "white")

# L1
x = x0
for i, (code, name, e, kids) in enumerate(TREE):
    w = sum(lc(k) for k in kids)*CW
    _t = "%s  %s\n[%s]" % (code, name, e)
    _fw = max(d.textlength(s, font=f(17, True)) for s in _t.split("\n"))
    cell(x, yL[1], w, BANDS[1], L1F[i % 4], _t, fit(_t.split("\n")[0], w-10, [17,15,13,11], True) if _fw > w-10 else f(17, True), NAVY)
    x += w

# L2
x = x0
for i, (code, name, e, kids) in enumerate(TREE):
    for c2 in kids:
        w = sum(lc(k) for k in c2[3])*CW
        _t = "%s\n%s" % (c2[0], c2[1])
        _fw = max(d.textlength(s, font=f(12, True)) for s in _t.split("\n"))
        cell(x, yL[2], w, BANDS[2], L1F[i % 4], _t, fit(_t.split("\n")[1], w-8, [12,11,10,9], True) if _fw > w-8 else f(12, True), NAVY)
        x += w

# L3
x = x0
for n in TREE:
    for lf in leaves(n):
        cell(x, yL[3], CW, BANDS[3], E_FILL.get(lf[2], (255,255,255)),
             "%s  %s  %s" % (lf[0], lf[1], lf[2]),
             fit("%s  %s  %s" % (lf[0], lf[1], lf[2]), BANDS[3]-10, [12,11,10,9,8], lf[2] in ("E0","E1")),
             (45,45,45), rot=True)
        x += CW

# 图例
ly = y0 + sum(BANDS) + 26
d.text((PAD, ly), "证据等级：", font=f(13, True), fill=NAVY)
lx = PAD + int(d.textlength("证据等级：", font=f(13, True))) + 6
for k, desc in [("E4","上机验证"),("E3","引擎往返(当前不可得)"),("E2","静态对拍"),("E1","静态推理"),("E0","假说(不得作为修改依据)"),("-","不适用/未开始")]:
    txt = "%s %s" % (k, desc)
    tw = int(d.textlength(txt, font=f(12)))
    d.rectangle([lx, ly-2, lx+tw+12, ly+22], fill=E_FILL[k], outline=LINE)
    d.text((lx+6, ly+2), txt, font=f(12), fill=(50,50,50))
    lx += tw + 26

out = os.path.join(ROOT, "docs", "roadmap-wbs.png")
img.save(out)
print("已写入:", out, img.size)
# 溢出体检
bad = 0
for n in TREE:
    for lf in leaves(n):
        t = "%s  %s  %s" % (lf[0], lf[1], lf[2])
        wdt = d.textlength(t, font=fit(t, BANDS[3]-10, [12,11,10,9,8], lf[2] in ("E0","E1")))
        if wdt > BANDS[3]-10:
            bad += 1
            print("  超宽:", t, int(wdt))
print("L3 标签超宽数:", bad)
