// ============================================================================
// plcg-1 · plc_program 动态插件 —— Host 源码(可移植副本)
// ============================================================================
// 这是 DSH 动态插件 plcg-1 的 host half 源码(可移植副本)。
// 用途:注册模型可调用的工具 plc_program —— 把一个声明式 PLC 程序规格(JSON)
//       生成 MicroWIN SMART 的 .awl 文本文件(可导入成梯形图);并依规格可选产出
//       · 符号表 .xlsx(spec.symbols,Excel 剪贴板粘贴进 MicroWIN)
//       · 数据块 .txt(spec.dataBlock,MicroWIN 文件导入 DB;未声明则给"不生成理由")
//       · 系统块配置核对单 .md(spec.systemBlock,参考性;无 MicroWIN 导入通道,人照填)
//       · 项目 README <名称>_README.md(汇总，含 .smart 与 JSON 生成源定位)
//       对齐交付物合同 docs/deliverables-definition.md。
//
// ⚠️ 动态插件只存在于进程内,不落盘、不会随文件夹拷贝。要在另一台 DSH 恢复,
//    用下方说明通过 cordis_define 重建本插件(把本文件的 return {...} 内容填入 host 代码)。
//
// ⚠️ 移植必改:下方两行绝对路径必须改成目标机的实际 plc-gen 路径,否则在别处运行找不到目录:
//     const PLCSYS = '<目标机 plc-gen 绝对路径>'     // 例如 'E:/DSH_work/plc-gen'
//     const outDir = '<目标机 plc-gen 绝对路径>/samples'
//     (路径用正斜杠 / 或转义 \\,字符串里别用未转义反斜杠。)
// ============================================================================

return {
  apply(ctx) {
    const sub = ctx.get('subprocess')
    // ★ 移植时改成目标机实际路径(正斜杠):
    const PLCSYS = 'D:/DSH/西门子自动化/PLC项目/plc-gen'
    const outDir = 'D:/DSH/西门子自动化/PLC项目/plc-gen/samples'

    // 依据 spec 内容推算 plc-program 会产出哪些文件,并核对存在;未产出的给理由。
    async function collectDeliverables(fsSvc, base, spec) {
      const files = []
      const suffixes = []
      // plc-program 固定产出: 主 .awl + <名称>_README.md
      suffixes.push({ kind: 'awl', suffix: '.awl', desc: '梯形图程序' })
      const hasSymbols = spec.symbols && Array.isArray(spec.symbols.tables) && spec.symbols.tables.length
      if (hasSymbols) suffixes.push({ kind: 'symbols', suffix: '_符号表.xlsx', desc: '符号表' })
      const hasDb = spec.dataBlock && Array.isArray(spec.dataBlock.pages) && spec.dataBlock.pages.length
      if (hasDb) suffixes.push({ kind: 'dataBlock', suffix: '_db.txt', desc: '数据块' })
      if (spec.systemBlock && typeof spec.systemBlock === 'object') {
        suffixes.push({ kind: 'systemBlock', suffix: '_system_block.md', desc: '系统块核对单' })
      }
      suffixes.push({ kind: 'delivery', suffix: '_README.md', desc: '项目 README' })
      for (const s of suffixes) {
        const p = base + s.suffix
        const r = await fsSvc.resolve(p).catch(() => null)
        if (r == null) continue
        const st = await fsSvc.stat(r).catch(() => null)
        if (st) files.push({ kind: s.kind, path: p, bytes: st.size, desc: s.desc })
      }
      return files
    }

    const tool = harness.defineTool({
      name: 'plc_program',
      description: '把一个声明式 PLC 程序规格(JSON)生成 MicroWIN SMART 的一套交付物。规格结构: title, description, blocks[{type:"OB"|"SBR", name, number, networks[{comment, rungs[{kind,...}]}]}], 及可选: symbols{tables:[{name,rows:[[符号名,地址,注释]]}]}(配套符号表 .xlsx), dataBlock{pages:[{name,comment,values:[[地址,初值,...]]}]}(配套数据块 .txt;MicroWIN 可导入 DB), systemBlock{cpu,digitalInputs,digitalOutputs,retentive,security}(配套系统块配置核对单 .md,参考性、人照填)。rung.kind ∈ contact|nc|coil|set|reset|and|or|rise|fall|alwaysOn|firstScan|box(mnemonic+operands)。返回生成的各文件{kind,path,bytes,desc}数组 + dataBlockReason(为何不生成数据块) + deliveryMarkdown(交付说明全文)。',
      parameters: {
        type: 'object',
        additionalProperties: true,
        properties: {
          spec: { type: 'object', additionalProperties: true, description: '声明式程序规格 JSON(可含 symbols/dataBlock/systemBlock)' },
          outName: { type: 'string', description: '可选输出文件名(不含扩展名)' }
        },
        required: ['spec']
      },
      output: {
        schema: { type: 'object', additionalProperties: true },
        render(args, value) {
          const f = (k) => (value.files || []).find((x) => x.kind === k)
          let txt = ''
          const awl = f('awl'); const xl = f('symbols'); const db = f('dataBlock'); const sb = f('systemBlock')
          if (awl) txt += '梯形图程序 .awl: ' + awl.path + ' (' + awl.bytes + ' 字节)。用 MicroWIN SMART 文件→导入→POU 即可渲染成梯形图。'
          if (xl) txt += ' 符号表 _符号表.xlsx: ' + xl.path + ' (' + xl.bytes + ' 字节)，用 Excel 打开复制粘贴进 MicroWIN 符号表。'
          if (db) txt += ' 数据块 .txt: ' + db.path + '，MicroWIN 文件→导入→DB。'
          if (value.dataBlockReason) txt += ' 数据块未生成：' + value.dataBlockReason + '。'
          if (sb) txt += ' 系统块核对单 .md: ' + sb.path + '（参考性，在 MicroWIN 系统块对话框照填后下载到 CPU）。'
          if (!txt) txt = '已生成，但未识别到产物。'
          return [{ type: 'text', text: txt }]
        }
      },
      execute: async (args) => {
        if (!sub) throw new Error('subprocess service unavailable')
        if (!args || !args.spec || typeof args.spec !== 'object') throw new Error('spec 缺失')
        const fsSvc = ctx.get('fs')
        if (!fsSvc) throw new Error('fs service unavailable')
        const name = (args.outName || args.spec.title || 'program').replace(/[^\w\u4e00-\u9fa5-]+/g, '_')
        const specPath = outDir + '/' + name + '_spec.json'
        const base = outDir + '/' + name
        const outPath = base + '.awl'
        const st = await fsSvc.resolve(specPath)
        await fsSvc.writeText(st, JSON.stringify(args.spec))
        const nodePath = await sub.resolveExecutable('node')
        const proc = sub.spawn({
          argv: [nodePath, PLCSYS + '/tools/plc-program.mjs', specPath, '-o', outPath],
          cwd: PLCSYS,
          graceMs: 20000,
          stdio: { stdin: 'ignore', stdout: { maxBytes: 131072 }, stderr: { maxBytes: 131072 } }
        })
        const outcome = await proc.done
        let errTxt = ''
        try { const r = proc.collected.stderr && proc.collected.stderr.readFrom(0); errTxt = r ? r.text : '' } catch {}
        if (outcome.exitCode !== 0) throw new Error('生成失败 exit=' + outcome.exitCode + (errTxt ? ' stderr=' + errTxt : ''))

        // 依据 spec 计算"数据块为何不生成"的理由(与 plc-program.mjs 判定一致)
        const hasDb = args.spec.dataBlock && Array.isArray(args.spec.dataBlock.pages) && args.spec.dataBlock.pages.length
        let dataBlockReason = null
        if (!hasDb) {
          const usesV = JSON.stringify(args.spec.blocks || []).toUpperCase().includes('V')
          dataBlockReason = usesV
            ? '程序用到 V 区但未声明 dataBlock(未需下载初值);如要预置请在 MicroWIN 数据块手填'
            : '本程序未使用需预置初值的工作存储区(V),故不生成数据块'
        }

        const files = await collectDeliverables(fsSvc, base, args.spec)
        let deliveryMarkdown = null
        const del = files.find((x) => x.kind === 'delivery')
        if (del) {
          const dr = await fsSvc.resolve(del.path).catch(() => null)
          if (dr) deliveryMarkdown = await fsSvc.readText(dr).catch(() => null)
        }
        return { files, dataBlockReason, deliveryMarkdown }
      }
    })
    const disposer = harness.registerTool(ctx, tool)
    ctx.effect(() => disposer)
  }
}
