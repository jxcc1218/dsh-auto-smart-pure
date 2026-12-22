// adapters/index.js
// ============================================================================
// 后端适配器注册表 —— “可插拔”在这里落地。
//
// 每个适配器负责：把一份 PlcProgram（lib/model.js 的中性模型）落成
// 某一种具体、可被工具消费的产物。接口固定为：
//
//   target  : string              适配器标识（如 'smart200' | 'tia1200' | 'stl-text'）
//   describe(): string           人话说明它生成什么、需要哪些前置条件
//   generate(prog, opts): Promise<{ files: Array<{path, content|bytes}> , notes: string[] }>
//
// generate 返回“要写盘的文件清单”，由调用方决定写到哪、要不要真的落盘。
// 这样引擎本身不碰磁盘 —— 便于在 DSH 插件 / CLI / 测试中复用。
// ============================================================================

import { stlTextAdapter } from './stl-text.js'
import { smart200Adapter } from './smart200.js'
import { smart200AwlAdapter } from './smart200-awl.mjs'

const registry = new Map()

export function registerAdapter(adapter) {
  if (!adapter || typeof adapter.target !== 'string' || typeof adapter.generate !== 'function') {
    throw new Error('adapter must expose string target and generate(prog, opts)')
  }
  registry.set(adapter.target, adapter)
}

export function listAdapters() {
  return [...registry.values()].map((a) => ({ target: a.target, describe: a.describe() }))
}

export function getAdapter(target) {
  const a = registry.get(target)
  if (!a) throw new Error(`no adapter for target "${target}". Available: ${listAdapters().map((x) => x.target).join(', ')}`)
  return a
}

// 内置一个"STL 文本"适配器：证明整条流水线（模型→适配器→落盘）能端到端跑通，
// 且不依赖任何专有格式逆向。
registerAdapter(stlTextAdapter)
// 内置 MicroWIN SMART 编辑器适配器：编辑既有 .smart(符号表 + 网络操作数地址)。
registerAdapter(smart200Adapter)
// 内置 MicroWIN SMART .awl(STL)生成适配器：模型→.awl,MicroWIN 导入渲染成梯形图。
registerAdapter(smart200AwlAdapter)

export default { registerAdapter, listAdapters, getAdapter }
