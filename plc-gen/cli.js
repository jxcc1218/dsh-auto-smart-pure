#!/usr/bin/env node
// cli.js — 临时命令行入口，便于在拿到 .smart 样例前手动验证流水线。
// 用法: node cli.js <adaptor-target> [path-to-json-model]
import { readFileSync } from 'node:fs'
import { listAdapters, getAdapter } from './adapters/index.js'

const [target, modelPath] = process.argv.slice(2)
if (!target) {
  console.log('adapters:')
  for (const a of listAdapters()) console.log(`  - ${a.target}: ${a.describe}`)
  process.exit(0)
}

const adapter = getAdapter(target)
let prog
if (modelPath) {
  prog = JSON.parse(readFileSync(modelPath, 'utf8'))
} else {
  // 用内置 demo 程序
  prog = {
    title: 'Motor_Start_Stop',
    description: 'demo: start/stop latching a motor with running indicator',
    symbols: [
      { name: 'StartBtn', area: 'i', offset: 0, bit: 0, type: 'bool' },
      { name: 'StopBtn', area: 'i', offset: 0, bit: 1, type: 'bool' },
      { name: 'MotorRun', area: 'q', offset: 0, bit: 0, type: 'bool' },
    ],
    blocks: [
      {
        kind: 'OB', name: 'Main', number: '1',
        networks: [
          {
            name: 'Latch', comment: 'seal-in contact',
            insns: [
              { mnemonic: 'LD', operands: [{ kind: 'point', point: { area: 'i', offset: 0, bit: 0, type: 'bool' } }] },
              { mnemonic: 'O', operands: [{ kind: 'point', point: { area: 'q', offset: 0, bit: 0, type: 'bool' } }] },
              { mnemonic: 'AN', operands: [{ kind: 'point', point: { area: 'i', offset: 0, bit: 1, type: 'bool' } }] },
              { mnemonic: '=', operands: [{ kind: 'point', point: { area: 'q', offset: 0, bit: 0, type: 'bool' } }] },
            ],
          },
        ],
      },
    ],
  }
}

const result = await adapter.generate(prog)
for (const f of result.files) {
  console.log(`\n===== ${f.path} =====\n${f.content}`)
}
if (result.notes) for (const n of result.notes) console.log(`[note] ${n}`)
