import { pinsOfMnemonic } from './instructions.mjs'

/**
 * LAD 结构树 → SVG 梯形图(对齐 MicroWin 观感)
 *
 * 尺寸按主人「电表」块截图实测反推(MicroWin 窗口像素):
 *  - 盒顶到第一个引脚 约 40px(其中 26px 是指令名区),带能流的引脚行 60px,纯参数引脚行 26px
 *  - 盒宽 = 左侧最长引脚名 + 右侧最长引脚名 + 40(参数值画在盒**外**,不占盒宽)
 *  - 输出引脚从第 3 个输入引脚那一行开始对齐(Done→Baud、Error→Parity)
 *    —— 实测 MBUS_CTRL 是 Done 对齐 Baud、MBUS_MSG 是 Done 对齐 Slave,两个都对上
 *  - 指令名画在**盒内顶部居中**;左侧母线为粗灰线,每条能流支路都从母线接出
 */

const ROW = 62
const BASE = 34
const NAME_H = 26
const CONTACT_W = 66
const COIL_W = 54
const EDGE_W = 28
const GAP = 20
const PIN_ROW = 56  // 引脚行距:要容得下引脚上方的触点标签(T160)+ 两行触点之间留白;46 时上下两行 SM0.0 贴在一起(主人 2026-12-16 指出)
const ARROW_LEN = 44
const PIN_TAIL = 12
const FEED_ROW = 60
const FEED_GAP = 14

function tw(s) {
  let n = 0
  for (const ch of String(s == null ? '' : s)) n += /[\u4e00-\u9fa5\uff01-\uff5e]/.test(ch) ? 2 : 1
  return n
}

function esc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

const isConst = (s) => /^[+-]?\d+(\.\d+)?$/.test(String(s == null ? '' : s).trim())

export function pinsOf(n) {
  if (n.pinNames) return n.pinNames
  // 引脚名统一来自 lib/instructions.mjs 的指令模块表(一条指令一条定义)
  const fromTable = pinsOfMnemonic(n.mnemonic)
  if (fromTable) return fromTable
  const ops = n.operands || []
  if (ops.length >= 3) return { in: ['EN', 'IN1', 'IN2'], out: ['ENO', 'OUT'] }
  return { in: ['EN', 'IN'], out: ['ENO', 'OUT'] }
}

/** operands 补齐到引脚槽位:STL 的 *R IN1, OUT 只有两个操作数(IN2 与 OUT 同址) */
function valsOf(n, p) {
  const raw = n.operands || []
  const need = p.in.length + p.out.length
  if (raw.length >= need) return raw
  // 少一个操作数(定时器盒把编号摘到 topLabel 后只剩 PT)⇒ 补首个空槽
  if (raw.length === need - 1) return [''].concat(raw)
  // operands 不含 EN 槽:三输入两输出的盒(MUL_R/ADD_R...)给 [A,B,O] ⇒ 补成 [EN,A,B,ENO,O]
  if (p.in.length === 3 && p.out.length >= 2 && raw.length === 3) return ['', raw[0], raw[1], '', raw[2]]
  // STL 累加器式两操作数(*R IN1,OUT)⇒ IN2 就是 OUT 自己
  if (p.in.length === 3 && p.out.length >= 2 && raw.length === 2) return ['', raw[0], raw[1], '', raw[1]]
  if (p.in.length === 2 && p.out.length >= 2 && raw.length === 2) return ['', raw[0], '', raw[1]]
  return raw
}

function hasFeed(n, pin) {
  const f = (n.feeds || {})[pin]
  if (f && f.length) return true
  // 只有 EN 由前驱能流驱动(不是 feeds 里的触点链);IN 是数据脚,
  // 若把 IN 也算成『已接能流』,boxGeom 会跳过它的参数宽度 ⇒ 值文本压到左边的竖线上
  if (pin === 'EN' && n._enLive) return true
  return !!((n.pinTrees || {})[pin])
}

function boxGeom(n) {
  const p = pinsOf(n)
  const feeds = n.feeds || {}
  // 每行引脚等距:盒内行高不进高度差,能流/条件树占的是盒**左边**的宽度,不是行高。
  // (曾经让带能流的行 =77/50、纯参数行 =26,结果 MBUS_CTRL 的 EN 与 Mode 隔出 94px,看着全错位)
  const hs = p.in.map(() => PIN_ROW)
  const insH = hs.reduce((a, b) => a + b, 0)
  const outsH = Math.max(p.out.length, 1) * PIN_ROW
  const bodyH = Math.max(insH, outsH) + 12
  let fw = 0
  for (const k in feeds) fw = Math.max(fw, chainMeasure(feeds[k]))
  const lw = Math.max.apply(null, p.in.map((s) => tw(s) * 7.2).concat([0])) + 10
  const rw = Math.max.apply(null, p.out.map((s) => tw(s) * 7.2).concat([0])) + 10
  const bw = Math.max(124, lw + rw + 34)
  const vals = valsOf(n, p)
  const outVals = vals.slice(p.in.length).filter((v) => v != null && v !== '')
  const outW = outVals.length ? Math.max.apply(null, outVals.map((s) => tw(s) * 7.4)) + PIN_TAIL + 12 : PIN_TAIL + 4
  let lwv = 0
  for (let i = 0; i < p.in.length; i++) {
    if (hasFeed(n, p.in[i]) || (n.pinTrees || {})[p.in[i]]) continue
    const v = vals[i]
    if (v != null && v !== '') lwv = Math.max(lwv, tw(v) * 7.4 + 10)
  }
  // 引脚自带条件树(MBUS_MSG 的 First 接比较链)要占盒左边的宽度
  let pw = 0
  for (const pk in (n.pinTrees || {})) {
    if (n.pinSame && n.pinSame[pk]) continue
    pw = Math.max(pw, measure(n.pinTrees[pk]).w)
  }
  const pre = fw > 0 ? fw + FEED_GAP : Math.max(lwv, pw > 0 ? pw + 10 : 0)
  return { bw, bodyH, hs, p, fw, pre, w: pre + bw + outW, h: BASE + 26 + bodyH + 6 }
}

function chainMeasure(items) {
  let w = 0
  for (const it of items) w += measure(it).w
  return w
}

export function measure(n) {
  if (!n) return { w: 0, h: ROW }
  if (n.kind === 'series') {
    let w = 0, h = ROW
    for (const it of n.items) { const m = measure(it); w += m.w; h = Math.max(h, m.h) }
    return { w, h }
  }
  if (n.kind === 'parallel') {
    let w = 0, h = 0
    for (const it of n.items) { const m = measure(it); w = Math.max(w, m.w); h += Math.max(m.h, ROW) }
    return { w: w + 2 * GAP + (n._tail ? ARROW_LEN + 8 : 0), h: Math.max(h, ROW) }
  }
  if (n.kind === 'edge') return { w: EDGE_W + 14, h: ROW }
  if (n.kind === 'not') return measure(n.inner)
  if (n.kind === 'box') { const g = boxGeom(n); return { w: g.w, h: g.h } }
  if (n.kind === 'coil') return { w: COIL_W, h: ROW }
  if (n.cmp) return { w: cmpGeom(n).w, h: ROW }
  return { w: CONTACT_W, h: ROW }
}

function hl(a, b, c, d, cls) {
  return '<line x1="' + a + '" y1="' + b + '" x2="' + c + '" y2="' + d + '" class="' + (cls || 'w') + '"/>'
}

function tag(cx, y, txt, cls) {
  return '<text x="' + cx + '" y="' + y + '" class="' + cls + '">' + esc(txt) + '</text>'
}

function contactSvg(n, x, cy) {
  const w = CONTACT_W
  const gx = x + w / 2
  const o = []
  o.push(hl(x, cy, gx - 12, cy))
  o.push(hl(gx + 12, cy, x + w, cy))
  o.push(hl(gx - 12, cy - 13, gx - 12, cy + 13))
  o.push(hl(gx + 12, cy - 13, gx + 12, cy + 13))
  if (n.neg) o.push(hl(gx - 12, cy + 13, gx + 12, cy - 13))
  o.push(tag(gx, cy - 20, n.addr, 'lbl'))
  return o.join('')
}

function cmpGeom(n) {
  const txtW = tw(n.cmp) * 7.4
  const half = Math.max(11, txtW / 2 + 5)
  return { half, w: half * 2 + 34 }
}

function cmpSvg(n, x, cy) {
  const parts = String(n.addr || '').split(',')
  const left = (parts[0] || '').trim()
  const right = (parts[1] || '').trim()
  const g = cmpGeom(n)
  const half = g.half
  const w = g.w
  const gx = x + w / 2
  const o = []
  o.push(hl(x, cy, gx - half, cy))
  o.push(hl(gx + half, cy, x + w, cy))
  o.push(hl(gx - half, cy - 13, gx - half, cy + 13))
  o.push(hl(gx + half, cy - 13, gx + half, cy + 13))
  o.push(tag(gx, cy + 5, n.cmp, 'cmps'))
  o.push(tag(gx, cy - 20, left, 'lbl'))
  if (right) o.push(tag(gx, cy + 30, right, 'knumM'))
  return o.join('')
}

function coilSvg(n, x, cy) {
  const w = COIL_W
  const gx = x + w / 2
  const o = []
  o.push(hl(x, cy, gx - 14, cy))
  o.push(hl(gx + 14, cy, x + w, cy))
  o.push('<path d="M ' + (gx - 13) + ' ' + (cy - 13) + ' Q ' + (gx + 3) + ' ' + cy + ' ' + (gx - 13) + ' ' + (cy + 13) + '" class="w"/>')
  o.push('<path d="M ' + (gx + 13) + ' ' + (cy - 13) + ' Q ' + (gx - 3) + ' ' + cy + ' ' + (gx + 13) + ' ' + (cy + 13) + '" class="w"/>')
  if (n.form === 'S' || n.form === 'R') o.push(tag(gx, cy + 5, n.form, 'sig'))
  o.push(tag(gx, cy - 20, n.addr, 'lbl'))
  return o.join('')
}

function edgeSvg(x, cy) {
  const w = EDGE_W + 14
  const gx = x + w / 2
  const o = []
  o.push(hl(x, cy, gx - 10, cy))
  o.push(hl(gx + 10, cy, x + w, cy))
  o.push(hl(gx - 10, cy - 13, gx - 10, cy + 13))
  o.push(hl(gx + 10, cy - 13, gx + 10, cy + 13))
  o.push(tag(gx, cy + 5, 'P', 'sig'))
  return o.join('')
}

function boxInsYs(n, top) {
  const g = boxGeom(n)
  const ys = []
  let yy = top + NAME_H
  for (let i = 0; i < g.p.in.length; i++) {
    const feed = hasFeed(n, g.p.in[i])
    ys.push(yy + PIN_ROW / 2)
    yy += g.hs[i]
  }
  return ys
}

function boxOutYs(n, top) {
  const g = boxGeom(n)
  const ys = boxInsYs(n, top)
  const out = []
  // ENO 是使能输出,与首个输入(EN)同高;其余输出错开一行,与 IN1/IN2 对齐。
  // 没有 ENO 的库块(MBUS_CTRL/MBUS_MSG)沿用『Done 对齐 Baud/Slave』的实测排法。
  if (g.p.out[0] === 'ENO') {
    out.push(ys[0])
    for (let j = 1; j < g.p.out.length; j++) {
      out.push(ys[j] !== undefined ? ys[j] : top + NAME_H + 13 + (j - 1) * PIN_ROW)
    }
    return out
  }
  for (let j = 0; j < g.p.out.length; j++) {
    out.push(ys[2 + j] !== undefined ? ys[2 + j] : top + NAME_H + 13 + j * PIN_ROW)
  }
  return out
}

function boxSvg(n, x, cy) {
  const g = boxGeom(n)
  // 让首个输入引脚正落在基线上(否则 EN 的引线与引脚名差半行,看着就是错位)
  const top = cy - NAME_H - PIN_ROW / 2
  const bx = x + g.pre
  // 引脚条件树的起点(见 draw 里 _pinOffset 的说明)
  const px0 = n._pinOffset ? x - n._pinOffset : x
  const vals = valsOf(n, g.p)
  const feeds = n.feeds || {}
  const pts = n.pinTrees || {}
  const ys = boxInsYs(n, top)
  const o = []
  if (n.topLabel) o.push(tag(bx + g.bw / 2, top - 7, n.topLabel, 'toplbl'))
  o.push('<rect x="' + bx + '" y="' + top + '" width="' + g.bw + '" height="' + (NAME_H + g.bodyH) + '" class="box"/>')
  o.push(tag(bx + g.bw / 2, top + 18, n.mnemonic, 'bname'))
  for (let i = 0; i < g.p.in.length; i++) {
    const py = ys[i]
    const pin = g.p.in[i]
    const feed = feeds[pin]
    const pt = pts[pin]
    if (feed && feed.length) {
      let cx = x
      for (const it of feed) { draw(it, cx, py - BASE, o); cx += measure(it).w }
      o.push(hl(cx, py, bx, py))
    } else if (pt) {
      if (n.pinSame && n.pinSame[pin]) {
        // 与 EN 同一个触点:LAD 里是一个触点分叉,不是两个触点
        o.push(hl(x, ys[0], x, py))
        o.push(hl(x, py, bx, py))
      } else {
        draw(pt, px0, py - BASE, o)
        o.push(hl(px0 + measure(pt).w, py, bx, py))
      }
    } else {
      if (i === 0) o.push(hl(x, py, bx, py))
      // 没接条件的引脚也要画盒左缘那一小段线头(MicroWin 每个引脚都有)
      else o.push(hl(bx - PIN_TAIL, py, bx, py))
      const v = vals[i]
      if (v != null && v !== '') o.push(tag(bx - PIN_TAIL - 3, py + 5, v, isConst(v) ? 'knum' : 'val'))
    }
    o.push(tag(bx + 14, py + 5, pin, 'pin'))
  }
  const oys = boxOutYs(n, top)
  for (let j = 0; j < g.p.out.length; j++) {
    const py = oys[j]
    o.push(hl(bx + g.bw, py, bx + g.bw + PIN_TAIL, py))
    o.push(tag(bx + g.bw - 14, py + 5, g.p.out[j], 'pinr'))
    const v = vals[g.p.in.length + j]
    if (v != null && v !== '') o.push(tag(bx + g.bw + PIN_TAIL + 6, py + 5, v, isConst(v) ? 'knumL' : 'valL'))
  }
  if (n.footLabel) o.push(tag(bx + g.bw - 8, top + NAME_H + g.bodyH - 4, n.footLabel, 'pinr'))
  return o.join('')
}

function ser(a, b) {
  if (!a) return b
  if (!b) return a
  // 必须平铺:嵌套 series 会让『串联盒之间中间变量不显示』的判据看不到相邻盒
  // (rungs 的 branches 本身是 series,再 ser(branches, output) 就会套两层)
  const items = []
  if (a.kind === 'series') for (const x of a.items) items.push(x)
  else items.push(a)
  if (b.kind === 'series') for (const x of b.items) items.push(x)
  else items.push(b)
  return { kind: 'series', items }
}

function draw(n, x, y, out) {
  if (!n) return
  const cy = y + BASE
  if (n.kind === 'series') {
    const x0 = x
    let cx = x
    let prevEno = null
    for (let i = 0; i < n.items.length; i++) {
      const it = n.items[i]
      const nxt = n.items[i + 1]
      // 参数引脚的条件树从本行起点(母线后)开始画,不是从盒左缘 ——
      // MicroWin 里 EN 与 First 是两条各自从母线引出的并联支路。
      if (it && it.kind === 'box' && it.pinTrees) it._pinOffset = cx - x0
      if (it && it.kind === 'box') {
        const gcur = boxGeom(it)
        // 串联:AENO 把下一盒挂在本盒 ENO 上 —— 补上两盒之间那段横线
        if (prevEno != null) out.push(hl(prevEno, cy, cx + gcur.pre, cy))
        draw(it, cx, y, out)
        prevEno = cx + gcur.pre + gcur.bw + PIN_TAIL
      } else {
        draw(it, cx, y, out)
        prevEno = null
      }
      cx += measure(it).w
    }
    // 整条支路到这里就结束了(后面没接线圈或别的盒)⇒ 盒的 ENO 后画箭头,与 MicroWin 一致
    if (n._tail && prevEno != null) {
      // 箭头落在盒的**首个输入引脚行**(= ENO 行),不是 series 的基线 —— 盒顶比基线高 NAME_H+PIN_ROW/2
      const lb = n.items[n.items.length - 1]
      // 只有『有 ENO 输出引脚』的盒才画箭头 —— TON/CTU 没有 ENO,MBUS_CTRL/MSG 的输出是 Done/Error 也没有 ENO,
      // 主人截图里这两种盒的右侧都没有箭头
      const hasOut = !(lb && lb.kind === 'box') || boxGeom(lb).p.out[0] === 'ENO'
      if (hasOut) {
        const ay = lb && lb.kind === 'box' ? entryY(lb, y) : cy
        out.push(hl(prevEno, ay, prevEno + ARROW_LEN, ay))
        out.push(hl(prevEno + ARROW_LEN, ay, prevEno + ARROW_LEN - 9, ay - 6))
        out.push(hl(prevEno + ARROW_LEN, ay, prevEno + ARROW_LEN - 9, ay + 6))
        // MicroWin 的『未接 ENO』箭头末端还有一条短竖线(→|)
        out.push(hl(prevEno + ARROW_LEN, ay - 6, prevEno + ARROW_LEN, ay + 6))
      }
    }
    return
  }
  if (n.kind === 'parallel') {
    const m = measure(n)
    const inner = m.w - 2 * GAP
    const px = x + GAP / 2
    const qx = x + GAP + inner + GAP / 2
    const cys = []
    let yy = y
    for (const it of n.items) {
      const mm = measure(it)
      const bcy = entryY(it, yy)
      cys.push(bcy)
      out.push(hl(x, bcy, x + GAP, bcy))
      draw(it, x + GAP, yy, out)
      const gx0 = x + GAP
      const ex = gx0 + (it.kind === 'box' ? boxGeom(it).pre + boxGeom(it).bw : mm.w)
      if (n._tail) {
        // 箭头必须落在输出引脚(ENO)那一行,不是入口行
        // 只有 box 项在这里画(series 项在它自己的 draw 里画,避免重复箭头);
        // 没有输出引脚的盒(TON/CTU)不画
        if (it.kind === 'box' && boxGeom(it).p.out[0] === 'ENO') {
          const ay = boxOutYs(it, bcy - NAME_H - PIN_ROW / 2)[0] || bcy
          out.push(hl(ex, ay, ex + ARROW_LEN, ay))
          out.push(hl(ex + ARROW_LEN, ay, ex + ARROW_LEN - 9, ay - 6))
          out.push(hl(ex + ARROW_LEN, ay, ex + ARROW_LEN - 9, ay + 6))
          out.push(hl(ex + ARROW_LEN, ay - 6, ex + ARROW_LEN, ay + 6))
        }
      } else {
        out.push(hl(ex, bcy, qx, bcy))
      }
      yy += Math.max(mm.h, ROW)
    }
    out.push(hl(x, cys[0], x, cys[cys.length - 1]))
    if (!n._tail) out.push(hl(qx, cys[0], qx, cys[cys.length - 1]))
    return
  }
  if (n.kind === 'edge') { out.push(edgeSvg(x, cy)); return }
  if (n.kind === 'not') { draw(n.inner, x, y, out); return }
  if (n.kind === 'box') { out.push(boxSvg(n, x, cy)); return }
  if (n.kind === 'coil') { out.push(coilSvg(n, x, cy)); return }
  if (n.cmp) { out.push(cmpSvg(n, x, cy)); return }
  out.push(contactSvg(n, x, cy))
}

/** 子树接线的入口 y(盒带能流时是 EN 引脚行,不是行中心) */
export function entryY(n, y) {
  const cy = y + BASE
  if (!n) return cy
  if (n.kind === 'series') return entryY(n.items[0], y)
  if (n.kind === 'parallel') return entryY(n.items[0], y)
  if (n.kind === 'not') return entryY(n.inner, y)
  if (n.kind === 'box') {
    const g = boxGeom(n)
    if (hasFeed(n, g.p.in[0])) return boxInsYs(n, cy - NAME_H - PIN_ROW / 2)[0]
    return cy
  }
  return cy
}

/** 收集所有需要接母线的 y(rung 入口 + 盒每个带能流引脚的入口) */
function collectEntries(n, y, acc) {
  if (!n) return
  if (n.kind === 'series') {
    collectEntries(n.items[0], y, acc)
    // 串联链里出现的盒:它的引脚条件树(pinTrees)是从本行起点(母线后)画过来的,
    // 所以那个引脚行也要有母线接线 —— 只处理 pinTrees(EN 的能流是前驱,不在母线这一层)
    let cx = y
    for (const it of n.items) {
      if (it && it.kind === 'box') {
        const g = boxGeom(it)
        const ys = boxInsYs(it, y + BASE - NAME_H - PIN_ROW / 2)
        for (let i = 0; i < g.p.in.length; i++) {
          const pin = g.p.in[i]
          if (!(it.pinTrees || {})[pin]) continue
          if (it.pinSame && it.pinSame[pin]) continue
          acc.push(ys[i])
        }
      }
      cx += measure(it).w
    }
    return
  }
  if (n.kind === 'parallel') {
    let yy = y
    for (const it of n.items) { collectEntries(it, yy, acc); yy += Math.max(measure(it).h, ROW) }
    return
  }
  if (n.kind === 'not') { collectEntries(n.inner, y, acc); return }
  if (n.kind === 'box') {
    const g = boxGeom(n)
    const ys = boxInsYs(n, y + BASE - NAME_H - PIN_ROW / 2)
    for (let i = 0; i < g.p.in.length; i++) {
      const pin = g.p.in[i]
      if (!hasFeed(n, pin)) continue
      acc.push(ys[i])
      // 自带条件树的引脚(pinTrees)只有一根从母线接过来的线,没有 feeds 触点链要递归
      const fd = (n.feeds || {})[pin]
      if (fd && fd.length) collectEntries(fd[0], ys[i] - BASE, acc)
    }
    return
  }
  acc.push(y + BASE)
}

function markTail(n, tail) {
  if (!n) return
  if (n.kind === 'series') {
    // series 自己也要记:末尾是盒时,箭头由 series 分支画(盒自己不会画)
    n._tail = tail
    for (let i = 0; i < n.items.length; i++) markTail(n.items[i], tail && i === n.items.length - 1)
    return
  }
  if (n.kind === 'parallel') {
    n._tail = tail
    for (const it of n.items) markTail(it, n._tail)
    return
  }
  // 支路尾部就是盒(后面没接线圈)⇒ ENO 后画箭头
  if (n.kind === 'box') n._tail = tail
}

export function renderNetworkSvg(net) {
  const BUS = 6
  const trees = net.rungs.map((r) => (r.output ? ser(r.branches, r.output) : r.branches)).filter(Boolean)
  if (!trees.length) return '<div class="ph">(本网络留空 —— 待手工插入受保护库块)</div>'
  for (const t of trees) markTail(t, true)
  const ms = trees.map((t) => measure(t))
  const maxW = Math.max.apply(null, ms.map((m) => m.w))
  let H = 40
  for (const m of ms) H += m.h + 8
  const W = BUS + 26 + maxW + 40
  const out = []
  const entries = []
  // 起点下移:盒的 topLabel(T160)画在盒顶上方 7px,起点太小会被 viewBox 裁掉
  let y = 32
  for (let i = 0; i < trees.length; i++) {
    draw(trees[i], BUS + 26, y, out)
    collectEntries(trees[i], y, entries)
    y += ms[i].h + 8
  }
  const uniq = Array.from(new Set(entries.map((v) => Math.round(v)))).sort((a, b) => a - b)
  out.unshift(hl(BUS, 2, BUS, H - 2, 'bus'))
  for (const ey of uniq) out.push(hl(BUS, ey, BUS + 26, ey))
  return '<svg viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" class="net">' + out.join('') + '</svg>'
}

export function renderRungSvg(rung) {
  const tree = rung.output ? ser(rung.branches, rung.output) : rung.branches
  const m = measure(tree)
  const out = []
  draw(tree, 10, 6, out)
  return '<svg viewBox="0 0 ' + (m.w + 26) + ' ' + (m.h + 14) + '" width="' + (m.w + 26) + '" height="' + (m.h + 14) + '">' + out.join('') + '</svg>'
}

export default { measure, entryY, renderNetworkSvg, renderRungSvg }