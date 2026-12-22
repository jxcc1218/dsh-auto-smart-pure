// processes/registry.mjs
// ============================================================================
// 工艺插件宿主（通用本体，工艺无关）
//
// 插件安装 = 把一个符合契约的目录放进 processes/（无需改本文件、无需改引擎）；
// 插件移除 = 删除该目录。扫描每个 `processes/<目录>/index.mjs`，自动注册。
//
// 插件契约：
//   meta             { id, name, version, summary, blocks[] }
//   listBlocks()     返回该工艺产出的块清单
//   generateBlock()  生成单个块 → string[]
//
// 纯净项目里 processes/ 下可以没有任何插件目录（listProcesses() → []）；
// 其余核心功能照常工作。
//
// 直接运行本文件可列出当前已安装工艺：
//   node processes/registry.mjs
// ============================================================================
import { readdirSync, existsSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))

function validatePlugin(mod, from) {
  const id = mod?.meta?.id
  if (!id) throw new Error(`工艺插件 ${from} 缺少 meta.id`)
  for (const fn of ['listBlocks', 'generateBlock']) {
    if (typeof mod[fn] !== 'function') throw new Error(`工艺 ${id} 缺少导出函数 ${fn}()`)
  }
  return id
}

/**
 * 扫描一个目录下的全部工艺插件并返回注册表（供宿主与测试使用）。
 * 只看直接子目录里的 index.mjs；找不到目录/没有插件时返回空 Map，不报错。
 * @param {string} dir 插件根目录（默认 processes/）
 * @returns {Promise<Map<string, object>>}
 */
export async function discoverProcesses(dir = __dirname) {
  const processes = new Map()
  if (!existsSync(dir)) return processes
  const entries = readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && existsSync(join(dir, e.name, 'index.mjs')))
    .sort((a, b) => a.name.localeCompare(b.name))

  for (const e of entries) {
    const entry = join(dir, e.name, 'index.mjs')
    let mod
    try {
      mod = await import(pathToFileURL(entry).href)
    } catch (err) {
      throw new Error(`加载工艺插件 ${e.name} 失败: ${err.message}`)
    }
    const id = validatePlugin(mod, `processes/${e.name}`)
    if (processes.has(id)) {
      throw new Error(`工艺 id 重复: "${id}"（目录 ${e.name}）`)
    }
    processes.set(id, mod)
  }
  return processes
}

/** 宿主启动时发现已安装的工艺插件 */
const PROCESSES = await discoverProcesses(__dirname)

/** 列出全部已注册工艺（给 --list-processes 与错误提示用） */
export function listProcesses() {
  return [...PROCESSES.values()].map((m) => ({
    id: m.meta.id,
    name: m.meta.name,
    version: m.meta.version,
    summary: m.meta.summary,
    blocks: m.meta.blocks.length,
  }))
}

/** 按 id 取工艺模块；找不到时报错并列出可用工艺 */
export function getProcess(id) {
  const m = PROCESSES.get(id)
  if (!m) {
    const ids = [...PROCESSES.keys()].join(', ')
    const hint = ids
      ? `已安装: ${ids}`
      : '当前未安装任何工艺插件（把插件目录放进 processes/ 即可）'
    throw new Error(`未知工艺 "${id}";${hint}`)
  }
  return m
}

/** 是否已注册某工艺 */
export function hasProcess(id) {
  return PROCESSES.has(id)
}

// 直接运行：输出已安装工艺清单（供 processes/README.md 中的命令使用）
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  console.log(JSON.stringify(listProcesses(), null, 2))
}
