// 用现有移植功能：把 示例系统块.smart 的系统块搬进空模板 => 「仅系统块有内容」的 .smart
import { transplantSystemBlock, describeSystemBlock } from './platform/smart-sysblock.mjs'
import { join } from 'node:path'

const donor = 'samples/_sbprobe/示例系统块.smart'
const out   = 'samples/_sbprobe/out_仅系统块.smart'
const tpl   = 'D:/smart200/template.smart'

const d = describeSystemBlock(donor)
console.log('donor :', JSON.stringify(d))
const r = transplantSystemBlock(tpl, donor, out)
console.log('移植  :', JSON.stringify(r))
console.log('产物  :', JSON.stringify(describeSystemBlock(out)))
