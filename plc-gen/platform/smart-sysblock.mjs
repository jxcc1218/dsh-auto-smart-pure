// platform/smart-sysblock.mjs
// ============================================================================
// 🔴🔴 2026-12-08 主人上机实测:**自动移植 donor 系统块已判失败,默认不要用**。🔴🔴
//
//   单变量对照(同一程序体,只换系统块;五份样本在 _verify\exp-abc\):
//     E0 天海合聚 + 模板系统块(载荷 'R' 未初始化) → ✅ 能打开且编译
//     E4 天海合聚 + 移植 donor 系统块(V2.05.01) → ❌ **打开无响应**
//     E1 中央供料 + 模板系统块                  → ✅ 能打开且编译
//     E3 中央供料 + 移植 donor 系统块            → ❌ **打开无响应**
//     E2 中央供料 + 只把载荷 [0..3] 改成 V2.05.01 → ✅ 能打开且编译
//   ⇒ **罪魁不是程序体、也不是固件版本那 4 个字节**,而是 donor 载荷里其余配置项
//     (E1↔E3 共 47 处差异,含 [18] 1→40、[24] 1→40、[28] 48→64、[32]/[34] 32→40 …)。
//   ⇒ 现在 `gen-smart` **默认不移植**(spec 的 sysBlockDonor 已全部摘除),
//     只有显式 `--sysblock <文件>` 才会走本文件;扩展模块按核对单在 MicroWIN 手工加。
//   ⇒ 本文件与 `tools/sysblock.mjs` 保留未删(只读定位/描述能力仍有用),
//     但**任何"把真机载荷搬进我们产物"的做法,未经主人上机验证不得再进默认路径**。
//
// ============================================================================
// 把「一套已验证的系统块」整体移植进生成的 .smart
//
// 为什么需要:引擎吃 `template.smart`(CPU 型号对、但**扩展模块/输入输出点数/固件版本
// 全是模板默认值**)。而主人真实上机的工程里,系统块是配好且验证过的。
//
// 实测发现(2026-10-21):
//   `.smart`(DEM/SH3 容器)zlib 解压后,系统块是一段**自包含、定长**的记录:
//     [定长槽 16 字节: "CPU SR60" + 空格填充]      ← 槽前 2 字节 = 载荷长度(LE u16)
//     [载荷 N 字节: 固件版本 + 输入输出点数 + 保持范围 + 通信口 + 端口参数 …]
//   实测两套工程的载荷长度**都是 212**,且整块可以**原地覆盖**(不改变容器结构)。
//
//   对比示例(SR60):
//     主人实测  V02.05.01  输入 0x28(40) 输出 0x40(64) …
//     模板默认  V01.00.00  输入 0x01      输出 0x30(48) …
//   ⇒ 差异正是"扩展模块怎么配"。所以移植=把实测工程那段字节搬过来。
//
// 安全约束:
//   · **只搬定长槽 + 载荷**(长度由槽前 u16 给出),不碰其它区域;
//   · 载荷长度必须一致,否则**拒绝**(重新计算容器结构风险太高,不冒险);
//   · 移植后必须用 `smartcheck.py info` 复核 CPU 型号未变。
// ============================================================================
import { inflateSync, deflateSync } from 'node:zlib'
import { readFileSync, writeFileSync } from 'node:fs'

function container(buf) {
  const tag = buf.subarray(0, 4).toString('latin1')
  if (tag === 'DEM\0') return 0x44
  if (buf.readUInt32BE(0) === 0x53483300) return 0x70   // "SH3\0"
  throw new Error('不认识的 .smart 容器头: ' + JSON.stringify(tag))
}

/** 定位系统块:{ slot, payloadLen, total }(slot 指向 16 字节定长槽起点) */
export function locateSystemBlock(inf) {
  const s = inf.toString('latin1')
  const m = /CPU[ \t]+[A-Z]{1,3}\d{2}[a-z]? {2,}/.exec(s)
  if (!m) throw new Error('容器里找不到 CPU 定长槽,拒绝处理')
  const slot = m.index
  if (slot < 2) throw new Error('CPU 定长槽位置异常(前面没有长度字段)')
  const payloadLen = inf.readUInt16LE(slot - 2)
  if (payloadLen <= 0 || payloadLen > 65535) throw new Error('系统块载荷长度异常: ' + payloadLen)
  if (slot + 16 + payloadLen > inf.length) throw new Error('系统块超出容器边界,拒绝处理')
  return { slot, payloadLen, total: 16 + payloadLen }
}

/** 读出系统块摘要(用于核对/日志)
 *  ⚠️ 固件版本就在载荷**开头**,且以 'V' + 3 字节二进制(02 05 01) + '_' + 版本串 的形式出现;
 *     纯文本正则只能抓到 `V02.05.01_00.00.01.00` 这种形态,模板的载荷可能是
 *     `R` + `01 00 00 08 37` 这种**未初始化**形态 ⇒ 读不到属正常,不能当成失败。 */
export function describeSystemBlock(smartPath) {
  const buf = readFileSync(smartPath)
  const inf = inflateSync(buf.subarray(container(buf)))
  const { slot, payloadLen, total } = locateSystemBlock(inf)
  const slotText = inf.subarray(slot, slot + 16).toString('latin1').replace(/\0/g, '').trimEnd()
  const payload = inf.subarray(slot + 16, slot + 16 + payloadLen)
  const ver = /V\d\d\.\d\d\.\d\d[_\d.]*/.exec(payload.toString('latin1'))
  // 版本字节(载荷 [0..5]):首字节 'V'(0x56) 或 'R'(0x52),后接主/次/补丁
  const vb = payload.subarray(0, 6)
  const verBytes = vb[0] === 0x56
    ? `V${vb[1]}.${vb[2].toString().padStart(2, '0')}.${vb[3].toString().padStart(2, '0')}`
    : null
  return {
    slot, payloadLen, total,
    cpu: slotText.trim(),
    firmware: ver ? ver[0] : verBytes,
    /** 系统块指纹:载荷前 16 字节 hex,用于判断"是否真的换了" */
    fingerprint: Array.from(payload.subarray(0, 16)).map((x) => x.toString(16).padStart(2, '0')).join(' '),
  }
}

/**
 * 把一个已验证工程(如主人实测)的系统块移植到目标 .smart。
 * @param {string} targetPath 要修补的 .smart(通常是刚生成的产物)
 * @param {string} donorPath  系统块来源(主人实测/已验证工程)
 * @param {string} [outPath]  输出;省略则原地改 targetPath
 * @returns {{ok:boolean, from:object, to:object, outPath:string, bytes:number}}
 */
export function transplantSystemBlock(targetPath, donorPath, outPath) {
  const tBuf = readFileSync(targetPath)
  const dBuf = readFileSync(donorPath)
  const tOff = container(tBuf)
  const dOff = container(dBuf)
  const tInf = inflateSync(tBuf.subarray(tOff))
  const dInf = inflateSync(dBuf.subarray(dOff))

  const T = locateSystemBlock(tInf)
  const D = locateSystemBlock(dInf)

  if (T.payloadLen !== D.payloadLen) {
    throw new Error(`系统块载荷长度不一致(目标 ${T.payloadLen} / 来源 ${D.payloadLen}),`
      + '原地覆盖会破坏容器结构 ⇒ 拒绝。请用相同 CPU 型号的工程作来源。')
  }

  const before = describeSystemBlock(targetPath)
  const out = Buffer.from(tInf)
  // 只搬「定长槽 + 载荷」,定长槽前 2 字节长度字段两边相同(已校验),不动
  dInf.copy(out, T.slot, D.slot, D.slot + D.total)

  const rebuilt = Buffer.concat([tBuf.subarray(0, tOff), deflateSync(out, { level: 9 })])
  const dest = outPath || targetPath
  writeFileSync(dest, rebuilt)

  const after = describeSystemBlock(dest)
  return {
    ok: true,
    from: { cpu: D.cpu, payloadLen: D.payloadLen },
    to: { cpu: after.cpu, payloadLen: after.payloadLen },
    changed: before.cpu + '/' + before.firmware !== after.cpu + '/' + after.firmware
      || before.firmware !== after.firmware,
    outPath: dest,
    bytes: rebuilt.length,
  }
}
