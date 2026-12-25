/**
 * 闲置回收器（Phase2）确定性回归自测：node scripts/selftest-idle.mjs
 *
 * 覆盖：
 *  1) noteMounted（启动 mount-all 探活挂载的记账钩子）→ 未调用过的 server 也进入候选并按 keepAliveMs 被卸载；
 *  2) 被卸载后再次 ensureEnabled（dsh_mcp_call 每次调用都会走这里）→ 重新 mountServer 重挂并刷新 lastUsed；
 *  3) 重挂后再次空闲 → 第二轮 reap（卸载→重挂→再卸载闭环）；
 *  4) reaperDiagnostics/counters 读数与新语义一致。
 * 不依赖真实宿主/mcpManager：控制层用 fake control，真实挂载由 mcpcall 的 gateway 路径与隔离实例 soak 另行验证。
 */
import { readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { installHostClosure } from './lib/host-closure.mjs'

const { loadHostDependent } = await installHostClosure()
const root = dirname(dirname(fileURLToPath(import.meta.url)))
const lib = join(root, 'lib')
const chunks = readdirSync(lib).filter((name) => /^mcpcall-.*\.mjs$/.test(name))
if (chunks.length !== 1) { console.error('FAIL selftest-idle: expected exactly one mcpcall-*.mjs chunk, found ' + chunks.length); process.exit(1) }
const mod = await loadHostDependent(pathToFileURL(join(lib, chunks[0])).href, 'lib/' + chunks[0])
const ns = Object.values(mod).find((v) => v && typeof v === 'object' && typeof v.createMcpCallController === 'function')
if (!ns) { console.error('FAIL selftest-idle: mcpcall namespace not found in built chunk'); process.exit(1) }
const { createMcpCallController, reaperDiagnostics, controllerCounters } = ns

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let tick = null
let tickInterval = 0
let stopped = false
const ctx = { interval: (cb, ms) => { tick = cb; tickInterval = ms; return () => { stopped = true; tick = null } }, logger: {} }
const mounts = []
const unmounts = []
const mounted = new Set()
const control = {
  keepAliveMs: 30,
  resolveEntry: (name) => ({ id: 'mcp-' + name, options: { id: 'mcp-' + name }, disabled: false }),
  mountServer: async (name) => { mounts.push(name); mounted.add(name) },
  unmountServer: async (name) => { unmounts.push(name); mounted.delete(name) },
  clearAiOwner: async () => {},
}
let failed = 0
const check = (label, ok, detail) => { if (!ok) failed += 1; console.log((ok ? 'ok   ' : 'FAIL ') + label + (detail ? ' — ' + detail : '')) }
try {
  const controller = createMcpCallController(ctx, control)
  const beforeCounters = controllerCounters()
  // 1) 启动探活：只 noteMounted（从未 dsh_mcp_call 过）也要能空闲卸载
  controller.noteMounted('alpha')
  const stop = controller.startIdleReaper()
  check('startIdleReaper 经 ctx.interval 注册 10s 周期', typeof tick === 'function' && tickInterval === 10000, 'interval=' + tickInterval)
  await sleep(45) // > keepAliveMs(30)
  tick()
  await sleep(40)
  check('未调用过的 server 经 noteMounted 进入候选并在 keepAliveMs 后被卸载（reap）', unmounts.length === 1 && unmounts[0] === 'alpha', 'unmounts=' + JSON.stringify(unmounts))
  const d1 = reaperDiagnostics()
  check('reaper 诊断可见候选与决策', !!d1.lastRound && d1.lastRound.candidates.includes('alpha') && d1.lastRound.decisions.some((x) => x.server === 'alpha' && x.action === 'reap'), JSON.stringify(d1.lastRound && d1.lastRound.decisions))
  check('counters.reaped 递增', controllerCounters().reaped === (beforeCounters.reaped || 0) + 1, 'reaped=' + controllerCounters().reaped)
  // 2) 被卸载后，dsh_mcp_call 每次调用前的 ensureEnabled 必须重新 mountServer
  await controller.ensureEnabled('alpha')
  check('卸载后 ensureEnabled 重新 mountServer（调用前重挂）', mounts.length === 1 && mounts[0] === 'alpha', 'mounts=' + JSON.stringify(mounts))
  check('ensureEnabled 刷新 lastUsed：立刻跑回收器不会回收（未到 keepAliveMs）', tick() === undefined && (await sleep(5), true) && unmounts.length === 1, 'unmountsAfterImmediateTick=' + unmounts.length)
  // 3) 重挂后再次空闲 → 第二轮 reap（卸载→重挂→再卸载闭环）
  await sleep(50)
  tick()
  await sleep(40)
  check('重挂后再次空闲被第二轮 reap（闭环）', unmounts.length === 2 && unmounts[1] === 'alpha', 'unmounts=' + JSON.stringify(unmounts))
  const d2 = reaperDiagnostics()
  check('第二轮后 rounds 递增且 reaped=2', d2.rounds >= 2 && controllerCounters().reaped === (beforeCounters.reaped || 0) + 2, 'rounds=' + d2.rounds + ' reaped=' + controllerCounters().reaped)
  stop()
  check('disposer 停止回收器', stopped === true && tick === null)
} catch (error) { failed += 1; console.log('FAIL selftest-idle threw: ' + (error && error.stack ? error.stack : String(error))) }
if (failed > 0) { console.log('\nselftest-idle: FAILED'); process.exit(1) }
console.log('\nselftest-idle: all checks passed')
