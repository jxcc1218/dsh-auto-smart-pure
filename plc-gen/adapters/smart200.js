// adapters/smart200.js
// ============================================================================
// STEP 7-MicroWIN SMART 适配器 —— 本期形态:【改既有 .smart】的编辑器。
//
// 背景: 从零"合成"一份含 MAIN/网络的完整 .smart 尚未可行(网络记录/块校验未全解,见
// docs/ladder-network-stage*.md)。因此本适配器不强撑从零生成,而是提供对既有 .smart 的
// 就地编辑: 符号表改写 + 网络操作数地址改写(基于 lib/smart200-edit.mjs,格式偏移均经受控
// diff + MicroWIN 实测复刻)。
//
// 接口(在标准 generate 之上新增 edit):
//   target   : 'smart200'
//   describe(): 说明它"编辑既有 .smart"而非从零生成。
//   generate(prog): 抛错 —— 从零合成未支持(清晰失败,而非产出损坏文件)。
//   edit({ source, changes }): 
//     source   = 原 .smart 的 Buffer
//     changes  = {
//       symbols:  Array<{index|matcher, name?, area?, byteOffset?, bit?}>,   // 见 editSymbolRecords
//       networkOperands: Array<{from, to, regionStart?, regionEnd?}>,        // 见 editNetworkOperand(单改)
//       remaps:    Array<{mappings, regionStart?, regionEnd?}>,              // 见 remapNetworkOperands(批量)
//     }
//     返回 { files:[{path, bytes}], notes }
// ============================================================================

import { readSmart, writeSmart } from '../lib/smart200-container.mjs'
import { editSymbolRecords, editNetworkOperand, remapNetworkOperands } from '../lib/smart200-edit.mjs'

function defaultName(base) {
  // .smart 内部工程名 = 文件名去扩展名(微会写进头部);没有真文件名时给个占位,不强依赖。
  return 'edit'
}

export const smart200Adapter = {
  target: 'smart200',
  describe: () =>
    '编辑既有 MicroWIN SMART .smart:改符号表记录 + 改已有网络操作数地址(均已 MicroWIN 实测可打开)。' +
    '(从零合成含 MAIN/网络的 .smart 尚未支持,勿调用 generate。)',

  async generate() {
    throw new Error(
      'smart200 generate(从零合成 .smart)尚未实现:MAIN/网络记录 + 块校验格式未全解。' +
      '请改用 edit({ source, changes }) 编辑一份既有 .smart。'
    )
  },

  /**
   * 编辑既有 .smart。
   * @param {Object} opts { source: Buffer, changes: {symbols, networkOperands}, outName? }
   * @returns {{ files:[{path, bytes:Buffer}], notes:string[] }}
   */
  async edit(opts) {
    if (!opts || !opts.source) throw new Error('edit: opts.source (.smart Buffer) required')
    const changes = opts.changes || {}
    const outName = opts.outName || defaultName()

    const out = writeSmart(opts.source, (inflated) => {
      let buf = Buffer.from(inflated)
      if (changes.symbols && changes.symbols.length) {
        buf = editSymbolRecords(buf, changes.symbols)
      }
      if (changes.networkOperands && changes.networkOperands.length) {
        for (const s of changes.networkOperands) {
          const r = editNetworkOperand(buf, s)
          buf = r.buffer
        }
      }
      if (changes.remaps && changes.remaps.length) {
        for (const s of changes.remaps) {
          const r = remapNetworkOperands(buf, s)
          buf = r.buffer
        }
      }
      return buf
    })

    const notes = []
    if ((changes.networkOperands && changes.networkOperands.length) || (changes.remaps && changes.remaps.length)) {
      notes.push(
        '改网络操作数地址只同步 主块体+usage 两副本(目录区不动)。' +
        '已 MicroWIN 实测(产物 base_i01_edit.smart):MicroWIN 打开时会自行重算块头校验与 ea07 引用,故可正常打开。'
      )
    }
    if (changes.symbols && changes.symbols.length) {
      notes.push('符号改写为"等长/缩短名补空格"式,名不变长则不会整体位移(已被 edited_M3p5.smart 实测)。')
    }

    return { files: [{ path: `${outName}.smart`, bytes: out }], notes }
  },
}

export default smart200Adapter
