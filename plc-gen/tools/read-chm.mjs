// tools/read-chm.mjs
// ============================================================================
// 读取 MicroWIN 官方帮助手册反编译页(_chm_out2,GB18030 编码 html)为纯文本。
//
// 背景:MicroWIN SMART 帮助手册解包在 samples/_chm_out2/29039463947/*.htm,
//   全部为 GB18030/GBK 编码(含中文)。直接按 UTF-8 读会乱码;本工具按 GB18030 解码并去 HTML 标签。
// 用途:新增指令/判断"能否画 LAD"/查操作数排布时,先读对应官方帮助页(勿臆测格式)。
//
// 用法:
//   node tools/read-chm.mjs <文件名>.htm [<文件名2>.htm ...]
//   例: node tools/read-chm.mjs 34771126795.htm 31936976523.htm
// 单个页面对应关系:按页面标题搜 `samples/_chm_out2/S7MicroWinSmart_804.hhk` 或现成文档。
// ============================================================================
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const HELP_ROOT = join(__dirname, '..', 'samples', '_chm_out2', '29039463947')

function decode(raw) {
  try { return new TextDecoder('gb18030').decode(raw) } catch { return raw.toString('utf8') }
}
function strip(raw) {
  let s = raw
  s = s.replace(/<script[\s\S]*?<\/script>/gi, ' ')
  s = s.replace(/<style[\s\S]*?<\/style>/gi, ' ')
  s = s.replace(/<[^>]+>/g, ' ')
  s = s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#160;/g, ' ')
  s = s.replace(/\s+/g, ' ')
  return s
}

const targets = process.argv.slice(2)
if (!targets.length) { console.error('usage: node tools/read-chm.mjs <file>.htm [...]'); process.exit(1) }
for (const f of targets) {
  const p = join(HELP_ROOT, f)
  if (!readFileSync) { /* noop */ }
  let buf
  try { buf = readFileSync(p) } catch (e) { console.error(`无法读取 ${p}: ${e.message}`); continue }
  console.log('\n########## ' + f + ' ##########')
  console.log(strip(decode(buf)).slice(0, 4000))
}
