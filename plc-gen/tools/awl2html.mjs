#!/usr/bin/env node
/**
 * .awl(STL 文本) → 单文件 HTML 梯形图
 *
 * 用途:不开 MicroWin 也能审程序 —— 触点/线圈/盒按梯形图画,地址标在元件下,网络注释在段前。
 * 输入 .awl 一律按 GB18030 解码(项目产物都是 GBK)。
 *
 * 用法: node tools/awl2html.mjs <file.awl> [--out x.html]
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { basename, join, dirname } from 'node:path'
import { parseAwl } from '../lib/stl2lad.mjs'
import { renderNetworkSvg } from '../lib/lad-svg.mjs'

const CSS = [
  ':root{--ink:#111;--lbl:#5b6770;--box:#1f6feb;--bg:#fff;--line:#dfe3e8}',
  '*{box-sizing:border-box}',
  'body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.6 "Segoe UI","Microsoft YaHei",sans-serif}',
  'header{position:sticky;top:0;z-index:9;background:rgba(255,255,255,.96);border-bottom:1px solid var(--line);padding:14px 22px}',
  'header h1{margin:0 0 4px;font-size:19px;font-weight:650}',
  'header .meta{color:var(--lbl);font-size:12.5px}',
  'nav{padding:10px 22px;border-bottom:1px solid var(--line);font-size:13px}',
  'nav a{display:inline-block;margin:2px 10px 2px 0;color:#1f6feb;text-decoration:none}',
  'nav a:hover{text-decoration:underline}',
  'main{padding:8px 22px 60px}',
  'section{margin:22px 0 30px}',
  'h2{font-size:16px;margin:0 0 8px;padding:6px 0;border-bottom:2px solid var(--ink);display:flex;gap:10px;align-items:baseline}',
  'h2 small{color:var(--lbl);font-weight:400;font-size:12px}',
  '.net{border:1px solid var(--line);border-radius:6px;margin:10px 0;padding:10px 12px;break-inside:avoid}',
  '.nh{display:flex;gap:10px;align-items:baseline;margin-bottom:4px}',
  '.nn{font-weight:650;font-size:13px;color:#1f6feb;white-space:nowrap}',
  '.nc{font-size:13px;color:#333;white-space:pre-wrap}',
  '.nt{font-size:11.5px;color:#aab2ba;font-weight:400}',
  '.rung{display:block;max-width:100%;height:auto;margin:2px 0}',
  '.w{stroke:#1a1a1a;stroke-width:1.5;fill:none}',
  '.lbl{font:12.5px "Microsoft YaHei",SimSun,serif;fill:#1a1a1a;text-anchor:middle}',
  '.box{stroke:#1a1a1a;stroke-width:1.5;fill:none}',
  '.boxt{font:13px "Consolas",monospace;fill:#12457f}',
  '.bop{font:11.5px "Consolas",monospace;fill:#3a5c80}',
  '.cmp{stroke:var(--ink);stroke-width:1.6;fill:none}',
  '.cmpt{font:12px "Consolas",monospace;fill:var(--ink);text-anchor:middle}',
  '.tag{font:12px "Consolas",monospace;fill:var(--ink);text-anchor:middle}',
  // ── 下面这批类是 renderNetworkSvg(lib/lad-svg.mjs) 用的,尺寸/字号已与主人 MicroWin 截图逐项对齐 ──
  '.bus{stroke:#6e6e6e;stroke-width:4;fill:none}',
  '.pin{font:13px "Microsoft YaHei",SimSun,serif;fill:#1a1a1a;text-anchor:start}',
  '.pinr{font:13px "Microsoft YaHei",SimSun,serif;fill:#1a1a1a;text-anchor:end}',
  '.bname{font:13px "Microsoft YaHei",SimSun,serif;fill:#333;text-anchor:middle}',
  '.toplbl{font:12px "Microsoft YaHei",SimSun,serif;fill:#1a1a1a;text-anchor:middle}',
  '.val{font:12.5px "Microsoft YaHei",SimSun,serif;fill:#1a1a1a;text-anchor:end}',
  '.valL{font:12.5px "Microsoft YaHei",SimSun,serif;fill:#1a1a1a;text-anchor:start}',
  '.knum{font:12.5px "Microsoft YaHei",SimSun,serif;fill:#b8860b;text-anchor:end}',
  '.knumL{font:12.5px "Microsoft YaHei",SimSun,serif;fill:#b8860b;text-anchor:start}',
  '.knumM{font:12.5px "Microsoft YaHei",SimSun,serif;fill:#b8860b;text-anchor:middle}',
  '.sig{font:12px "Microsoft YaHei",SimSun,serif;fill:#1a1a1a;text-anchor:middle}',
  '.cmps{font:12px "Microsoft YaHei",SimSun,serif;fill:#1a1a1a;text-anchor:middle}',
  'svg.net{display:block;max-width:100%;height:auto}',
  '.empty{color:var(--lbl);font-size:13px;padding:6px 2px}',
  '@media print{header,nav{position:static}.net{break-inside:avoid}body{font-size:12px}}',
].join('\n')

function esc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function renderNetwork(net, id) {
  const o = []
  o.push('<div class="net" id="' + id + '">')
  o.push('<div class="nh"><span class="nn">Network ' + net.no + '</span>')
  if (net.comment && net.comment.length) o.push('<span class="nc">' + esc(net.comment.join('\n')) + '</span>')
  o.push('</div>')
  if (!net.rungs.length) {
    o.push('<div class="empty">(空网络 —— 预留位置)</div>')
  } else {
    o.push(renderNetworkSvg(net))
  }
  o.push('</div>')
  return o.join('')
}

function renderBlock(b, bi) {
  const o = []
  const nr = b.networks.reduce((s, n) => s + n.rungs.length, 0)
  o.push('<section id="blk' + bi + '">')
  o.push('<h2>' + esc(b.name) + ' <small>' + esc(b.kind + (b.type ? ' ' + b.type : '')) + ' · ' +
    b.networks.length + ' 网 / ' + nr + ' 行</small></h2>')
  if (b.title) o.push('<div class="meta">' + esc(b.title) + '</div>')
  b.networks.forEach((n, ni) => o.push(renderNetwork(n, 'blk' + bi + 'n' + ni)))
  o.push('</section>')
  return o.join('')
}

export function awlToHtml(awlText, title, opts) {
  // opts.callMap: 把 CALL SBR26 渲染成库块盒(如 { SBR26: 'MBUS_CTRL' })
  const blocks = parseAwl(awlText, { callMap: (opts && opts.callMap) || null })
  const nets = blocks.reduce((s, b) => s + b.networks.length, 0)
  const rungs = blocks.reduce((s, b) => s + b.networks.reduce((t, n) => t + n.rungs.length, 0), 0)
  const o = []
  o.push('<!DOCTYPE html>')
  o.push('<html lang="zh-CN"><head><meta charset="utf-8">')
  o.push('<meta name="viewport" content="width=device-width,initial-scale=1">')
  o.push('<title>' + esc(title) + ' · 梯形图</title>')
  o.push('<style>' + CSS + '</style></head><body>')
  o.push('<header><h1>' + esc(title) + '</h1>')
  o.push('<div class="meta">' + blocks.length + ' 个程序块 · ' + nets + ' 个网络 · ' + rungs + ' 行梯形图 · 由 .awl 反推(未上机验证)</div></header>')
  o.push('<nav>')
  blocks.forEach((b, i) => o.push('<a href="#blk' + i + '">' + esc(b.name) + '</a>'))
  o.push('</nav>')
  o.push('<main>')
  blocks.forEach((b, i) => o.push(renderBlock(b, i)))
  o.push('</main></body></html>')
  return o.join('\n')
}

const args = process.argv.slice(2)
if (args.length === 0) {
  console.error('用法: node tools/awl2html.mjs <file.awl> [--out x.html] [--call-map SBR26=MBUS_CTRL,SBR27=MBUS_MSG]')
  process.exit(2)
}
const src = args[0]
let out = null
const oi = args.indexOf('--out')
if (oi >= 0) out = args[oi + 1]
if (!out) out = join(dirname(src), basename(src).replace(/\.awl$/i, '') + '.html')
const text = new TextDecoder('gb18030').decode(readFileSync(src))
// --call-map SBR26=MBUS_CTRL,SBR27=MBUS_MSG:库块(CALL SBRxx)渲染成对应盒名
let callMap = null
const ci = args.indexOf('--call-map')
if (ci >= 0 && args[ci + 1]) {
  callMap = {}
  for (const pair of args[ci + 1].split(',')) {
    const [k, v] = pair.split('=')
    if (k && v) callMap[k.trim()] = v.trim()
  }
}
const html = awlToHtml(text, basename(src).replace(/\.awl$/i, ''), { callMap })
writeFileSync(out, html, 'utf8')
console.log('已写出 ' + out + ' (' + Buffer.byteLength(html, 'utf8') + ' B)')

export default { awlToHtml }