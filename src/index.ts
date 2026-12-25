/**
 * dsh-mcp-skill-panel — Host 半区入口
 *
 * 设置页「MCP 与技能管理面板」的数据与控制面：
 * - MCP 页：枚举 loader 预设子树中的 mcp-* 行 + tools.schemas(scope) 聚合工具数/token，
 *   启停 = loader entry.update({disabled})（实时生效）。
 * - Skill 页：skills.snapshot/get 枚举目录，启停 = SKILL.md frontmatter
 *   `disable-model-invocation: true` 注入/移除（watcher 实时失效 catalog）。
 *
 * 本文件只保留：Config / catalog 采集 / 中间层装配 / 生命周期。数据收集与路由见
 * collect.ts / routes.ts，状态持久化见 state.ts / preset.ts，控制层见 mcpcall.ts。
 *
 * Phase A 实测结论（2026-08-15，动态探针验证）：
 * - ctx.loader.entries() 枚举全部行（含嵌套预设行，id 如 agent-preset-registry:mcp-cheatengine）
 * - loader.resolve() 需要完整嵌套 id；entry.update({disabled}) 实时 dispose/restart
 * - 预设树（PresetTree）write() 是 no-op → loader.update 不写盘
 * - tools.schemas(scope) 必须传 scopeOf(agent.ctx)（agent 对象/standingKey 会落回全局视图）
 * - skill 文件经 skills.get(name, {scope, cwd}).path 定位；改 frontmatter 由
 *   dsh-skill-filesystem 的 chokidar watcher 实时失效
 *
 * 0.1.7 修正（2026-09-24）：**preset 行不再出现在 `ctx.loader.entries()`**——
 * 声明式预设的行挂在注册表私有的内存 Loader 树（PresetTree）上，只能经
 * `livePresetMounts()` / `standingMountFor()` 拿句柄（见 standing-rows.ts），
 * 且 `entry.id` 是绝对 id、组合清单给的是相对 id（两形态都按 id 匹配）。
 *
 * MCP 持久化（0.1.7 起，2026-09-24）：
 * 运行期**不直接写 profile patch**（也不再有预设组合文件可写）—— 声明式预设的
 * 启停/配置意图一律经官方写入面 `ctx.configEditor.edit` 物化（config-editor 自带
 * 文件锁 + 原子写 + reconcileProfilePatches 热重载，官方 settings 即此法）。
 * 历史理由（已失效，仅存档）：旧包用 `{mtimeMs,size}` stamp 检测预设文件变化，变化时
 * 删除 standing 记录并重挂，但旧 standing 的 fiber/scope 不 dispose → 旧 mcp-client
 * 实例的 serverName 仍占用 → 新挂载全部 "already in use" → 会话创建/resume 失败。
 * 持久化链路：toggle 只写插件状态文件（~/.dsh/dsh-mcp-skill-panel/state.json），
 * 下次启动 apply 早期由 syncPresetFiles() 经 configEditor 物化到 profile patch。
 */
import Schema from '@deepseek-ai/schemastery'
import type { Context } from '@deepseek-ai/cordis'
import { interpolate, type Entry } from '@deepseek-ai/cordis-plugin-loader'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { Catalog, CatalogEntry } from './catalog'
import { snapshotFromSchemas, serverOfMcp, loadCatalog, saveCatalog } from './catalog'
import { hiddenForAssembly, type AssemblyGate } from './filter'
import { installAgentRestrictHide } from './agent-hide'
import type { McpControlCtx } from './mcpcall'
import { createMcpCallController, installMcpControlTools, inventoryTraceDiag, type McpCallController } from './mcpcall'
import { isMcpEntry, isOfficialManagerServerEntry, serverNameOf, mcpEntryConfig } from './mcp-entry'
import { standingMcpEntries, findStandingEntryByServer, installedMcpRows, bindAgentPresetRegistry, presetScopeKeys } from './standing-rows'
import { createGatewayState, disposeGatewayStateSync, ensureOpenMounts } from './gateway'
import { mountOneServer, managedEntryFromConfig } from './middleware-mount'

export { normalizeToolName, normalizeArguments, msgOf, gatewayCall } from './mcpcall'
export { hiddenForAssembly } from './filter'
export { isOfficialManagerServerEntry } from './mcp-entry'
export type { GatewayCallOpts, GatewayCallState } from './mcpcall'
// 中间层控制工具名（命名前缀铁律见 mcpcall.ts：不得以 mcp_ 开头）
export { MCP_SEARCH_TOOL, MCP_CALL_TOOL, CONTROL_TOOL_NAMES } from './mcpcall'
// 空查能力摘要表的口径文案（selftest 回归护栏：G3 —— hideAll 下不得宣称「对模型可见」）
export { buildSummaryHeader } from './mcpcall'
import type { McpView, SkillsView, ToolSchema } from './shared-types'
import { createDomainCaches, getSchemasView, resolveCollectScopeKey, disposeCollectScope, type DomainCaches } from './collect'
import { findPresetRowByServerName, type PresetMcpRow } from './preset-mcp'
import { makeRoutes, setRowConfigApplyHook } from './routes'
import { readState, setStateAiOwner, clearStateAiOwner, stateAutoManageByRoute, stateIdleUnload, STATE_DIR } from './state'
import { installRouteServices, resolveRoute, routeDecision, type RouteDecision, type RouteServices } from './model-route'
import { syncPresetFiles } from './preset'
import { applyPendingMcp } from './pending'
import { installProjectMcp, rebuildOwnersFromState } from './project-mcp'
import { loadDisabledTools, installToolDisableFilter } from './tool-disable'
import { agentRoots, messageOf, rootContext } from './util'

export type { McpView, SkillsView, McpRow, SkillRow } from './shared-types'
export type { DomainCaches } from './collect'
// schemas 视图合并 + 状态徽标判定（selftest 回归护栏）
export { mergeSchemas, computeStatus, rowDisplay } from './collect'
// 预设文件文本操作（selftest 回归护栏 + 潜在外部复用）
export { setRowFlag, setSkillFlag, rowDisabledState, syncPresetFiles, isValidSkillName, buildSkillMd } from './preset'
// 项目 MCP 扫描（selftest 回归护栏：根目录先读、子目录覆盖的去重规则）
export { scanWorkspaceMcp } from './project-mcp'
// 项目 MCP 运行时装配（外部复用/端到端验证：手动安装、按工作空间重扫、owner 查询）
export { installProjectMcp, remountWorkspace, projectServerOwner, projectServerName } from './project-mcp'
// P4 网关常驻态（自测回归护栏：挂载决策/视野隔离/自检断言纯逻辑）
export { createGatewayState, isolateChildScope, decideMount, checkChildVisible, disposeGatewayState, disposeGatewayStateSync, ensureOpenMounts, gatewayEntryId, gatewayServerOfEntryId, GATEWAY_ENTRY_PREFIX } from './gateway'
export type { GatewayState, EnsureOpenMountsResult } from './gateway'

/** P5（D5）：/debug 只读网关挂载面（无 secrets）。模块级单例由 apply 赋值。 */
import type { GatewayState as GatewayStateType } from './gateway'

let debugGatewayState: GatewayStateType | null = null

export function gatewayStateForDebug(): { mounted: string[]; lastCheck: GatewayStateType['lastCheck'] } {
  if (!debugGatewayState) return { mounted: [], lastCheck: null }
  return { mounted: [...debugGatewayState.mounts.keys()].sort(), lastCheck: debugGatewayState.lastCheck }
}

/**
 * 0.5.8：/debug 只读曝光「临时启用控制器」的内部状态。
 *
 * 取证教训（0.5.7 首次实测「拉起后是否自动回收」）：当时只有「最终没关」这一个
 * 事实，看不到 aiEnabled 集合是否真的收下了这个 server，也看不到回收器每轮的
 * 判定输入，导致一轮实验不可判。此函数与 `reaperDiagnostics()` 一起把那条链
 * 全部落成读数：`aiOwned`（回收器唯一作用域）+ 每轮 keepAliveMs/候选/跳过原因。
 */
let debugControllerStatus: (() => Array<{ server: string; refCount: number; lastUsed: number }>) | null = null

export function controllerStatusForDebug(): {
  aiOwned: Array<{ server: string; refCount: number; lastUsed: number; idleMs: number }>
} {
  if (!debugControllerStatus) return { aiOwned: [] }
  const now = Date.now()
  return { aiOwned: debugControllerStatus().map((row) => ({ ...row, idleMs: now - row.lastUsed })) }
}

/** 0.6.3：能力表采集的逐阶段痕迹（/debug 的 inventoryTrace）。 */
export function inventoryTraceForDebug(): unknown {
  return inventoryTraceDiag()
}

/** P5（W3）：/debug/collect 先挂载后快照的挂载入口（无 control 闭包时 no-op）。 */
let debugEnsureOpenMounts: (() => Promise<unknown>) | null = null
export function ensureOpenMountsForDebug(): Promise<unknown> {
  if (!debugEnsureOpenMounts) return Promise.resolve(undefined)
  return debugEnsureOpenMounts()
}
export { readState, writeState, stateAutoManageByRoute, stateMiddleLayerHides, stateToolBudget, stateIdleUnload } from './state'
// P1 会话边界：待生效队列与边界应用入口（selftest 直接测构建产物行为）
export { applyPendingMcp, pendingMcp, pendingMcpCount, type PendingMcpEntry } from './pending'
// 工具级禁用作用域（selftest 回归护栏：全局 vs 项目工作区隔离）
export { loadDisabledTools, setToolDisabled, setToolsDisabledBulk, isToolDisabled, disabledToolsOf, resolveToolBulkTargets } from './tool-disable'
export type { ToolBulkTargets } from './tool-disable'
// rc.1 standing 组合 preset 行解析（selftest 回归护栏：parsePresetMcpText 文本抽取 + mcp-anki 例外）
export { parsePresetMcpText, findPresetRowByServerName, presetConfigOf } from './preset-mcp'
export type { PresetMcpRow, PresetMcpClientConfig, PresetMcpParsed } from './preset-mcp'
// 按模型分流（selftest 回归护栏：三级回退 + 查表优先级）
export { resolveRoute, routeDecision, routeKey, type ModelRoute, type RouteDecision } from './model-route'
// 面板 /models 数据源的纯逻辑（selftest 护栏：TTL 判定 + 三条降级路径）与
// /state、/models 共用的判定投影。导出理由同 model-route：routes.ts 被 tsdown
// 打进 index 的 bundle，selftest 只能经构建产物 index 取用。
export { activeRouteView, fetchProviderCatalog, modelsCacheFresh, type ActiveRouteView, type ProviderCatalogEntry } from './model-route'
// /models 的目录缓存实现（TTL + 单飞）在 routes.ts（与端点同文件、与 MODELS_TTL_MS
// 同处）；导出它纯粹是为了 selftest 能断言「并发共享同一次抓取」——缓存是模块级
// 状态，没有 Node 侧的第二个入口。__resetModelsCache 是它的失效出口（自测专用）。
export { modelsCatalog, __resetModelsCache } from './routes'
// 装配可见性过滤（selftest 回归护栏：G1 控制工具只投放给 gate 打开的模型 + G3 hideAll 语义）。
// 导出理由：filter.ts 被 tsdown 打进带哈希的 chunk（lib/mcpcall-*.mjs），selftest 无法按路径 import，
// 只能经构建产物 index 取用 —— 与 model-route 的导出同法。
export { type AssemblyGate } from './filter'

export const name = 'runtime-inventory'

export const inject = ['fs', 'skills', 'tools', 'agents', 'agentPresets', 'loader', 'systemPrompt', 'timer']

export interface Config {
  /**
   * 形态 2（中间层代理）：停用的 MCP 对模型隐藏、经 mcp_search/mcp_call 按需调用；
   * 用户打开的 MCP 保持模型可见。默认 false（现状，纯面板）。
   */
  autoManage?: boolean
  /** 保活回收窗口（ms）。默认 30_000。 */
  keepAliveMs?: number
  /** 语义甲 Phase2：闲置卸载（opt-in）。true 时 idle>keepAliveMs 的 server 从 mcpManager 卸载，调用时重挂。默认 false（常驻）。 */
  idleUnload?: boolean
  /** mcp_search 缺省 top-K。默认 8（P3 网关定稿；线3 bench 平均 tok 最小拐点）。 */
  searchLimitDefault?: number
  /** mcp_search top-K 上限。默认 10。 */
  searchLimitMax?: number
  /** 能力摘要表（mcp_search 空查询时返回）。 */
  serverSummary?: Record<string, string>
}

export const Config: Schema<Config> = Schema.object({
  autoManage: Schema.boolean().description('兼容旧配置：语义甲中间层由产品固定启用，运行时忽略 false').default(true),
  keepAliveMs: Schema.number().min(1000).description('MCP 保活空闲回收窗口（ms）').default(30_000),
  idleUnload: Schema.boolean().description('语义甲 Phase2：闲置卸载（opt-in；默认 false 常驻）').default(false),
  searchLimitDefault: Schema.number().min(1).description('dsh_mcp_search 缺省 top-K').default(8),
  searchLimitMax: Schema.number().min(1).description('dsh_mcp_search top-K 上限').default(10),
  serverSummary: Schema.dict(Schema.string()).description('MCP 能力摘要表（serverName → 一句话）'),
})

/** 私有 catalog 持久化目录（与 state.ts 同目录 ~/.dsh/dsh-mcp-skill-panel）。 */
const CATALOG_DIR = STATE_DIR
/** mcp_call 注册/调用的默认超时（读 entry config toolCallTimeoutMs，缺省回退）。 */
const DEFAULT_TOOL_TIMEOUT_MS = 60_000
/** tools/change 后增量快照的去抖窗口。 */
const CATALOG_SNAPSHOT_DEBOUNCE_MS = 150
/** catalog 持久化写盘防抖（P1-3）：tools/change 风暴期合并写盘。 */
const CATALOG_PERSIST_DEBOUNCE_MS = 300
/** 语义甲 Phase2（opt-in 闲置卸载）运行时表：config 供重挂、mounted 供卸载、mountCtx 带 mcpManager。 */
const phase2Configs = new Map<string, Record<string, unknown>>()
const phase2Mounted = new Map<string, () => unknown>()
/** 在途挂载：同一个 server 的并发 reconcile / 按需重挂只 register 一次。 */
const phase2Pending = new Map<string, Promise<void>>()
/**
 * 被闲置回收器主动卸载的 server（parked，审查 B1）：mount-all 的退避重试 / agent/created 对账
 * 不得再把它们自动重挂，否则「空闲回收」会在每次新会话或下一次 driver tick 被撤销。
 * 解除时机：按需调用（ensureEnabled→mountServer）成功重挂时，或用户关闭 idleUnload 恢复常驻时。
 */
const phase2Parked = new Set<string>()
/** 在途卸载（审查 W1）：按需重挂前先等旧 dispose 完成，避免新旧两代 register/unregister 交错。 */
const phase2Unmounting = new Map<string, Promise<void>>()
let phase2MountCtx: Context | null = null
/** 生命周期代次：teardown 后迟到的 mount Promise 只能自毁，不得把 disposer 塞回新代。 */
let phase2Epoch = 0
/**
 * 新挂载成功回调（由 createAutoManageApplier 接到 controller.noteMounted）：给每个新挂载的
 * server 记一次「活动时间」起点，使启动 mount-all 连上的 server 也进入闲置回收候选
 * （Phase2 开启时：启动全部连接探活 → keepAliveMs 后集体闲置卸载）。
 */
let onPhase2Mounted: ((serverName: string) => void) | undefined

/** 幂等挂起单个 server（Phase2 重挂与启动 reconcile 共用）。调用方负责 catch。 */
async function phase2MountServer(serverName: string): Promise<void> {
  // 审查 W1：若该 server 正在卸载，先等旧 dispose 完成再决定是否 register（避免新旧两代交错）。
  const unmounting = phase2Unmounting.get(serverName)
  if (unmounting !== undefined) await unmounting.catch(() => undefined)
  if (phase2Mounted.has(serverName)) return
  const inflight = phase2Pending.get(serverName)
  if (inflight !== undefined) return inflight
  const entry = phase2Configs.get(serverName)
  const mountCtx = phase2MountCtx
  if (entry === undefined || mountCtx === null) return
  const epoch = phase2Epoch
  const pending = mountOneServer(mountCtx, serverName, entry).then((dispose) => {
    if (epoch !== phase2Epoch || phase2MountCtx !== mountCtx) {
      try { void dispose() } catch { /* ignore */ }
      return
    }
    phase2Mounted.set(serverName, dispose)
    // 成功挂上 = 从 parked 解除（按需重挂 / 关闭闲置卸载后的恢复走这里）。
    phase2Parked.delete(serverName)
    try { onPhase2Mounted?.(serverName) } catch { /* 记账失败不影响挂载 */ }
  }).finally(() => {
    if (phase2Pending.get(serverName) === pending) phase2Pending.delete(serverName)
  })
  phase2Pending.set(serverName, pending)
  return pending
}

async function phase2UnmountServer(serverName: string): Promise<void> {
  const inflight = phase2Pending.get(serverName)
  if (inflight !== undefined) await inflight.catch(() => undefined)
  const existing = phase2Unmounting.get(serverName)
  if (existing !== undefined) return existing
  const dispose = phase2Mounted.get(serverName)
  if (dispose === undefined) return
  const epoch = phase2Epoch
  phase2Mounted.delete(serverName)
  // 复审 WARN：dispose 一开始就 park —— 卸载窗口内 driver 退避 tick / agent/created 的 mountAll 不得重挂它；
  // dispose 失败则撤销 park，让对账继续重试。迟到的旧代卸载不标记新代（phase2Clear 已清 parked）。
  phase2Parked.add(serverName)
  const task: Promise<void> = (async () => {
    try {
      await dispose()
    } catch (error) {
      if (epoch === phase2Epoch) phase2Parked.delete(serverName)
      throw error
    } finally {
      // 卸载期间同一 server 的新卸载请求直接复用本 task（见上 existing 分支），故这里可无条件删自己的登记。
      phase2Unmounting.delete(serverName)
    }
  })()
  phase2Unmounting.set(serverName, task)
  return task
}

/** 释放本代全部挂载；先作废代次，在途 Promise 完成后自行 dispose，不复活已清除的表。 */
function phase2Clear(): void {
  phase2Epoch += 1
  phase2MountCtx = null
  phase2Configs.clear()
  phase2Pending.clear()
  phase2Parked.clear()
  const owned = [...phase2Mounted.values()]
  phase2Mounted.clear()
  for (const dispose of owned) { try { void dispose() } catch { /* ignore */ } }
}

/**
 * 读当前所有 MCP server 的真实运行态。mcpManager 的 statuses 是官方连接真值；
 * 原生 loader 行（若仍启用）不在 manager 中，则以当前工具表实际注册的工具数为准，
 * 不再让旧 catalog 快照或 fiber 状态伪装成可用。纯读，不触发连接或注册。
 */
export function readMcpRuntimeStatus(ctx: Context): Record<string, LiveMcpRuntime> {
  const out: Record<string, LiveMcpRuntime> = {}
  const actual = new Map<string, number>()
  try {
    for (const tool of ctx.tools.getAll()) {
      const owner = serverOfMcp(String(tool.name ?? ''))
      if (owner !== null) actual.set(owner, (actual.get(owner) ?? 0) + 1)
    }
  } catch { /* 工具表暂不可读：仍返回 manager 状态 */ }
  try {
    const mgr = (phase2MountCtx as unknown as { mcpManager?: { list?: () => Array<{ name?: unknown; configured?: unknown; status?: Record<string, unknown> }>; config?: { servers?: Record<string, { transport?: unknown; enabled?: unknown }> } } } | null)?.mcpManager
    const configuredServers = mgr?.config?.servers ?? {}
    for (const view of mgr?.list?.() ?? []) {
      const name = typeof view?.name === 'string' ? view.name : ''
      if (!name) continue
      const status = view.status ?? {}
      const registered = actual.get(name) ?? 0
      const state = typeof status.state === 'string' ? status.state : 'unknown'
      const reported = typeof status.toolCount === 'number' ? status.toolCount : undefined
      const toolCount = registered > 0 ? registered : reported
      const cfg = configuredServers[name]
      out[name] = {
        // manager 报告 failed 但工具实际已由原生行注册时，以可用事实为准。
        state: registered > 0 ? 'connected' : state,
        ...(toolCount === undefined ? {} : { toolCount }),
        ...(typeof status.lastError === 'string' && status.lastError.length > 0 ? { lastError: status.lastError.slice(0, 240) } : {}),
        configured: view.configured !== false,
        origin: cfg === undefined ? 'registered' : 'configured',
        ...(typeof cfg?.transport === 'string' ? { transport: cfg.transport } : {}),
        ...(cfg?.enabled === false ? { enabled: false } : { enabled: true }),
      }
    }
  } catch { /* manager 未就绪 */ }
  for (const [name, count] of actual) {
    if (out[name] === undefined) out[name] = { state: 'connected', toolCount: count, configured: true, enabled: true, origin: 'registered' }
  }
  return out
}

/** part=all（缺省）时的完整响应 */
export type RuntimeState = McpView & SkillsView

/* ── catalog 采集（P1） ───────────────────────────────────────────────── */

/** 官方 mcpManager 报告的单 server 运行时快照（面向前端只读，不含配置/凭据）。 */
export interface LiveMcpRuntime {
  state: string
  toolCount?: number
  lastError?: string
  /** 官方 manager 条目是否仍存在（registered/configured=true；清理失败的幽灵为 false）。 */
  configured?: boolean
  /** 官方 manager.config.servers 中的传输类型（仅 config 来源可得）。 */
  transport?: string | null
  /** 官方持久 enabled 意图；plugin register 默认启用。 */
  enabled?: boolean
  /** configured = manager.config.servers 条目；registered = 插件/原生工具侧登记。 */
  origin?: 'configured' | 'registered'
}

/** 私有 catalog 内存态 + 持久化。 */
export interface CatalogRuntime {
  catalog: Catalog
  dirty: boolean
  persisting: boolean
  /** 磁盘加载是否已完成（完成前跳过采集，防止空快照覆盖磁盘 last-good）。 */
  loaded: boolean
  /** 实时 MCP 托管状态：由官方 mcpManager.list() 读取，原生行以实际工具注册为准。 */
  runtimeStatus: () => Record<string, LiveMcpRuntime>
  /** AI 中间层总开关当前值（面板可动态切换）。 */
  autoManage: boolean
  /** 按模型覆盖表当前值（键为 provider 或 provider/model；P3b）。 */
  autoManageByRoute: Record<string, boolean>
  /** 中间层生效时隐藏哪些 server：'disabled'=仅手动停用的（默认）；'all'=全部 MCP。 */
  middleLayerHides: 'disabled' | 'all'
  /**
   * 中间层是否**已实际挂载**（过滤 + 控制工具 + 回收器装上了）。
   *
   * 与 autoManage 总开关不是一回事：总开关关但覆盖表里有 true 项时仍会挂载
   * （见 {@link autoManageNeeded}）。G2 的不变量：任一会话 `decisionFor(agent).on`
   * 为真 ⇒ 本字段必为真；挂载失败时会被强制回落（见 applyAutoManage 的 catch）。
   */
  autoManageMounted: boolean
  /** 语义甲 Phase2：闲置卸载当前生效开关（启动取 state/config，面板 /config 可热切）。 */
  idleUnload: boolean
  /** 闲置回收阈值（ms；来自 cordis config.keepAliveMs，供 UI 文案与 /config 回显）。 */
  keepAliveMs: number
  /** 运行期热切闲置卸载（只启停 reaper，不重挂中间层；catalogRuntime.idleUnload 同步更新）。 */
  setIdleUnload: (enabled: boolean) => void
  /**
   * 动态应用 AI 中间层配置（过滤 + 控制工具 + 回收器）。
   *
   * 挂载条件 = 总开关 on **或**覆盖表里存在 true 项（{@link autoManageNeeded}）；
   * 具体某次装配是否生效由 {@link CatalogRuntime.decisionFor} 按模型路由决定。
   * 省略 byRoute/hides 时沿用当前值（`/config` 部分字段更新用）。
   */
  applyAutoManage: (on: boolean, byRoute?: Record<string, boolean>, hides?: 'disabled' | 'all') => void
  /**
   * 某 agent（缺省=当前解析不到）当前的中间层判定，面板与诊断共用。
   *
   * P3b：`routeDecision(resolveRoute(routeServices, agent), autoManage, autoManageByRoute)`
   * —— 三级回退解析出的模型（provider/model）先查精确项、再查 provider 项、最后回退总开关。
   * 服务缺失/诊断装配（无 agent）时静默降级，只走总开关（到位情况见 diag.routeServices）。
   */
  decisionFor: (agent: Agent | undefined) => RouteDecision
  /**
   * 可选服务 holder（sessionProjections / agentDefaultModel / llm），路由解析用。
   * 漏掉任一服务时 resolveRoute 静默降级（只走剩下的回退级），故到位情况必须
   * 可见 —— 见 diag.routeServices（/debug 原样回显）。
   */
  routeServices: RouteServices
  /** 最近一次成功写盘时间（防抖合并用）。 */
  lastPersistAt: number | null
  /** 防抖挂起的写盘 timer（ctx.timeout 创建，ctx 销毁自动清理）。 */
  persistTimer: (() => void) | undefined
  /** 停用态 token 估算缓存（P2-6）：fetchedAt 不变则复用。 */
  tokenCache: Map<string, { fetchedAt: number; tokens: number }>
  /** 诊断计数（debug 端点输出，定位采集链路问题用）。 */
  diag: {
    toolsChangeEvents: number
    snapshots: number
    lastError: string | null
    lastAt: number | null
    lastMcpTools: number | null
    lastSchemasTotal: number | null
    lastScope: boolean | null
    lastAgentRoots: number | null
    lastAgentList: number | null
    loadedAt: number | null
    loadedServers: number | null
    /**
     * C1（评审风险 1）：路由服务（sessionProjections / agentDefaultModel / llm）
     * 是否**已到位**。三者任一缺失时按模型分流会静默降级为只看总开关（无报错），
     * 所以必须在 /debug 的返回里显式回显（/debug 的 `diag` 段原样回传本对象）。
     */
    routeServices: { projections: boolean; defaultModel: boolean; llm: boolean }
    /**
     * P3b（评审 §6 风险 5 / G2）：中间层挂载态与路由配置的**当下**读数。
     * getter 而非快照 —— applyAutoManage 可被 /config 动态调用，/debug 每次读到的
     * 必须是当时的值。与 /debug 里并列的 `gateway.mounted`（网关实际拉起的行）配合，
     * 即可核对「needed 与网关挂载态一致」：mounted=true 时 gateway.mounted 才有意义。
     */
    middleware: { mounted: boolean; master: boolean; byRoute: Record<string, boolean>; hides: 'disabled' | 'all' }
  }
}

/** 从 loader entries 反查某 serverName 对应的 mcp 行（serverName 取自 config）。 */
function findMcpEntry(ctx: Context, serverName: string): Entry | undefined {
  for (const entry of ctx.loader.entries()) {
    if (!isMcpEntry(entry)) continue
    if (serverNameOf(entry) === serverName) return entry
  }
  // 0.5.7：preset 行的真句柄来源（dsh 0.1.2-rc.1 起 preset 行不在 loader 可达域）。
  // 这一处兜底同时救活三条通路：面板 toggle 的 entry.update、mcp_call 的
  // ensureEnabled（临时拉起关着的行）、startIdleReaper（用完即关）。
  return findStandingEntryByServer(serverName)
}

/** server 自己的注册/调用超时阈值。 */
function serverTimeoutMs(ctx: Context, serverName: string): number {
  const entry = findMcpEntry(ctx, serverName)
  if (!entry) return DEFAULT_TOOL_TIMEOUT_MS
  const t = mcpEntryConfig(entry)?.toolCallTimeoutMs
  return typeof t === 'number' && Number.isFinite(t) && t > 0 ? t : DEFAULT_TOOL_TIMEOUT_MS
}

function sameToolList(a: CatalogEntry[], b: CatalogEntry[]): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i += 1) {
    if (a[i].name !== b[i].name || a[i].description !== b[i].description) return false
  }
  return true
}

/** 原子写回 catalog.json；失败保留 dirty 标记以在下次重试。
 * P1-3：写盘后 CATALOG_PERSIST_DEBOUNCE_MS 内的新变更延迟合并（ctx.timeout 绑 ctx，
 * 卸载自动清理）；正在写盘时置 dirty 排队（finally 补一次）。 */
async function persistCatalog(next: () => Context, runtime: CatalogRuntime): Promise<void> {
  if (runtime.persisting) {
    // 正在写盘中：置 dirty 排队（finally 会补一次），而不是丢弃本次变更。
    runtime.dirty = true
    return
  }
  if (!runtime.dirty) return
  const ctx = next()
  if (runtime.lastPersistAt !== null && Date.now() - runtime.lastPersistAt < CATALOG_PERSIST_DEBOUNCE_MS) {
    runtime.persistTimer?.()
    runtime.persistTimer = ctx.timeout(() => {
      runtime.persistTimer = undefined
      void persistCatalog(next, runtime)
    }, CATALOG_PERSIST_DEBOUNCE_MS)
    return
  }
  runtime.persisting = true
  try {
    await saveCatalog(CATALOG_DIR, runtime.catalog)
    runtime.dirty = false
    runtime.lastPersistAt = Date.now()
  } catch (error) {
    ctx.logger.warn(`mcp-skill-panel: catalog persist failed: ${messageOf(error)}`)
  } finally {
    runtime.persisting = false
    if (runtime.dirty) void persistCatalog(next, runtime)
  }
}

/**
 * 解析 scope 并取 schema 视图（preset 层共享，任一 standing 即可）。
 *
 * 关键坑（v0.4.1 + 2026-08-27）：HTTP/apply ctx 下 agents 与 standing 层服务的视图
 * 受限（roots/list 空或服务不可解析）。统一走 collect.resolveCollectScopeKey 的
 * 进程级缓存：apply 早期预热一次，快照与面板路径共用同一 standing scope key
 *（0.1.7 该 key 是 acquireScope 的**租约**，卸载时由 ctx.effect 归还，见下）。
 */

/**
 * catalog 的采集口径：**未受限的根/预设根视图并集**，绝不借用某个 agent 的 scope。
 * 语义甲下每个 agent 都被 restrict deny 全部 mcp__（包括已恢复的旧会话）；
 * getSchemasView(agentScopeKey) 只会得到 0 条 mcp，按它快照会把 catalog 采空。
 * - 无参 getAll：全局注册（mcpManager 常驻 server 落在这里）；
 * - 各 generation 的 scopeKey：官方预设行自己的注册（如仍在运行的 mcp-client）。
 * 去重后返回；老宿主拿不到 generation key 时回退旧的 standing 租约。
 */
async function resolveScopeSchemas(ctx: Context, caches: DomainCaches): Promise<ToolSchema[]> {
  const merged = new Map<string, ToolSchema>()
  const add = (list: ReadonlyArray<ToolSchema>): void => {
    for (const schema of list) {
      const name = String(schema?.name ?? '')
      if (name.length > 0 && !merged.has(name)) merged.set(name, schema)
    }
  }
  add(getSchemasView(ctx, caches, undefined, 500))
  const keys = presetScopeKeys()
  for (const key of keys) {
    try { add(getSchemasView(ctx, caches, key, 500)) } catch { /* 某代际正在卸载：其余视图照采 */ }
  }
  if (keys.length === 0) {
    try {
      const scopeKey = await resolveCollectScopeKey(ctx, undefined)
      if (scopeKey !== undefined) add(getSchemasView(ctx, caches, scopeKey, 500))
    } catch { /* 无 standing 租约：只保留全局视图 */ }
  }
  return [...merged.values()]
}

/** 对所有当前 enabled 的 mcp server 重新快照。 */
async function snapshotEnabled(ctx: Context, runtime: CatalogRuntime, caches: DomainCaches): Promise<void> {
  runtime.diag.snapshots += 1
  // 磁盘 last-good 尚未加载完成：跳过采集，避免空快照覆盖磁盘好数据。
  if (!runtime.loaded) {
    runtime.diag.lastAt = Date.now()
    runtime.diag.lastError = 'skipped: catalog not loaded yet'
    return
  }
  try {
    const next = { ...runtime.catalog }
    let changed = false
    // 诊断：记录 apply ctx 下 agents/standing 的解析现场
    let rootsCount = 0
    let listCount = 0
    try {
      rootsCount = agentRoots(ctx).length
      listCount = ctx.agents.list().length
    } catch {
      rootsCount = -1
      listCount = -1
    }
    runtime.diag.lastAgentRoots = rootsCount
    runtime.diag.lastAgentList = listCount
    const schemas = await resolveScopeSchemas(ctx, caches)
    runtime.diag.lastSchemasTotal = schemas.length
    let mcpTools = 0
    const activeServers = new Set<string>()
    for (const schema of schemas) {
      const name = String(schema?.name ?? '')
      if (name.startsWith('mcp__')) mcpTools += 1
      const serverName = serverOfMcp(name)
      if (serverName !== null) activeServers.add(serverName)
    }
    runtime.diag.lastMcpTools = mcpTools
    runtime.diag.lastScope = mcpTools > 0
    // 0.6.5：采集循环同样要覆盖 preset 行。原实现只见 loader 行（`ctx.loader.entries()`），
    // 而 preset 行挂在 standing 组合 → 永远采不到 → 面板上"关掉的 server"在 catalog 里
    // 没有快照（实测：snapshotEnabled 能看到 57 个 MCP 工具，却从不为 calcmcp 写一条）。
    // 先合并两侧行、按 serverName 去重，再对**运行中的行**采快照（行级 enabled 语义不变）。
    // 语义甲：catalog 只认真实注册出来的工具，不再用「行是否 disabled」决定采不采。
    // 已挂载 server 的工具名是命名空间的唯一可靠事实源；disabled 行由 mount-all 常驻后
    // 同样会出现在 schemas 中。按 mcp__<server>__ 前缀反推 server，避免行枚举不完整时漏采。
    for (const serverName of activeServers) {
      let tools: CatalogEntry[]
      try {
        tools = snapshotFromSchemas(schemas, serverName)
      } catch {
        continue // 采集失败：last-good，保留旧快照
      }
      const prev = next[serverName]
      if (prev && prev.source === 'live' && sameToolList(prev.tools, tools)) continue
      // last-good（v0.4.6 加强）：空采集（tools 为空）一律不写盘 —— 无论 prev 是否存在。
      // 原守卫只在 prev 有数据时保留，但 prev 因外部清空/时序丢失后，空快照会续写污染
      // last-good（0.4.5 实测：某次快照 loader 视图为空 → prune 清空 → 空快照续写）。
      if (tools.length === 0) continue
      next[serverName] = { tools, fetchedAt: Date.now(), source: 'live' }
      changed = true
    }
    // 失效清理（v0.4.5 → v0.4.6 修复）：
    // 保护：loader 视图为空（组合未挂载 / 启动时序 / realm 隔离异常）时跳过 prune，
    // 绝不删除 last-good —— 0.4.5 曾因 alive 集合为空把 catalog 全部清空并写盘。
    //
    // 0.6.0 修复：「alive」从 loader 行扩到**已安装行（loader ∪ standing）**。
    // 原实现只看 loader，而 preset 行不在 loader 里 → 用户关掉一行后它立刻掉出
    // alive → 快照被 prune 删掉 → mcp_search 再也搜不到（P1 实验失败的直接机制）。
    // 现在只要配置里还有这一行就保留快照，关掉只是"不运行"，不代表"没安装"。
    const loaderRows = [...ctx.loader.entries()].filter(isMcpEntry)
    const standingRows = standingMcpEntries().filter(isMcpEntry)
    const alive = new Set<string>([...activeServers, ...phase2Configs.keys(), ...phase2Mounted.keys()])
    for (const entry of [...loaderRows, ...standingRows]) alive.add(serverNameOf(entry))
    // 官方 mcpManager.config.servers 条目不在 loader/preset 行：连接中或暂时失败时
    // 仍属已配置，必须保留 last-good catalog；真正移除/禁用后 configured 消失或 false 才 prune。
    const runtimeNow = readMcpRuntimeStatus(ctx)
    for (const [name, rt] of Object.entries(runtimeNow)) if (rt.configured !== false) alive.add(name)
    const hasOfficialManaged = Object.values(runtimeNow).some((rt) => rt.configured !== false && rt.origin === 'configured')
    // 启动早于 preset registry 挂载完成时，standingRows=[] 是「尚未发现」不是「已卸载」。
    // 旧实现在此时用 host 的 sandboxie 撑起 alive 并 prune 掉其余 last-good —— catalog
    // 只剩 sandboxie 的来源之一。只有预设行确实已枚举出来后才允许清理失效条目。
    if (standingRows.length > 0 || hasOfficialManaged) {
      for (const key of Object.keys(next)) {
        if (!alive.has(key)) {
          delete next[key]
          changed = true
        }
      }
    }
    runtime.catalog = next
    if (changed) {
      runtime.dirty = true
      void persistCatalog(() => ctx, runtime)
    }
    runtime.diag.lastAt = Date.now()
    runtime.diag.lastError = null
  } catch (error) {
    runtime.diag.lastError = messageOf(error)
    runtime.diag.lastAt = Date.now()
  }
}

/** preset 行解析缓存（presetId+serverName → standing 行，有效 60s）；见下方 WARN-2 失效口径说明。 */
function createCachedPresetRow(
  ctx: Context,
): (agent: Agent | undefined, serverName: string) => Promise<PresetMcpRow | undefined> {
  // preset 行缓存（presetId+serverName → standing 行，有效 60s）：inventory+
  // resolve+read 每次 mcp_call 都做太重，key 含 presetId（切 preset 即换 key，
  // 天然失效）。resolvePresetRow 与 presetTimeoutMs 共用同一缓存条目。
  // 注意（WARN-2）：disabled/running 快照最长过期 60s；面板开关后同会话重试
  // 可能仍按旧快照放行/拒绝（fail-closed 方向：开→关走超时失败，关→开被误拒），
  // 下次会话/60s 后收敛。上限 500 条防异常 server 名撑大（含 ghost 负缓存）。
  const presetRowCache = new Map<string, { at: number; row: PresetMcpRow | undefined }>()
  return async (agent: Agent | undefined, serverName: string): Promise<PresetMcpRow | undefined> => {
    try {
      const live = agent ?? agentRoots(ctx)[0] ?? ctx.agents.list()[0]
      const presetId = live ? (ctx.agentPresets.composedPreset(live.ctx) ?? null) : null
      if (!presetId) return undefined
      const key = `${presetId}\0${serverName}`
      const hit = presetRowCache.get(key)
      if (hit && Date.now() - hit.at < 60_000) return hit.row
      const row = await findPresetRowByServerName(ctx, presetId, serverName)
      presetRowCache.set(key, { at: Date.now(), row })
      // 有界：异常 server 名高频 miss 时 ghost 负缓存不无限膨胀
      if (presetRowCache.size > 500) {
        const oldest = presetRowCache.keys().next()
        if (!oldest.done) presetRowCache.delete(oldest.value)
      }
      return row
    } catch {
      return undefined
    }
  }
}

/** 构建控制层依赖（McpControlCtx）：封闭 catalog/loader/state 的 IO。 */
function buildMcpControl(ctx: Context, runtime: CatalogRuntime, config: Config, caches: DomainCaches): McpControlCtx {
  // 默认值与 Config schema 的 .default() 一致：schema 生效后 config 必有值，
  // ?? 是「config 未经 schema 直接传入」时的防御性兜底（P2-10 收敛说明）。
  const cachedPresetRow = createCachedPresetRow(ctx)
  const commitSnapshot = (serverName: string, tools: CatalogEntry[]): { tools: number; joined: boolean } => {
    runtime.catalog = { ...runtime.catalog, [serverName]: { tools, fetchedAt: Date.now(), source: 'live' as const } }
    runtime.dirty = true
    void persistCatalog(() => ctx, runtime)
    return { tools: tools.length, joined: false }
  }
  runtime.runtimeStatus = () => readMcpRuntimeStatus(ctx)
  return {
    keepAliveMs: config.keepAliveMs ?? 30_000,
    // P3 定稿：searchLimitDefault=8/searchLimitMax=10（与 Config schema .default() 一致）。
    searchLimitDefault: config.searchLimitDefault ?? 8,
    searchLimitMax: config.searchLimitMax ?? 10,
    serverSummary: config.serverSummary ?? {},
    getCatalog: () => runtime.catalog,
    setCatalog: (catalog) => {
      runtime.catalog = catalog
    },
    persistCatalog: () => persistCatalog(() => ctx, runtime),
    resolveEntry: (serverName) => findMcpEntry(ctx, serverName),
    // 语义甲 Phase2（opt-in 闲置卸载）：调用时若已卸载则从缓存的 config 重挂；卸载即 dispose。
    mountServer: async (serverName: string) => {
      // 已常驻则 no-op；闲置卸载后按缓存配置重挂；与启动 reconcile 共用 pending 去重。
      try { await phase2MountServer(serverName) } catch { /* 调用方走原有错误路径 */ }
    },
    unmountServer: async (serverName: string) => {
      try { await phase2UnmountServer(serverName) } catch { /* ignore */ }
    },
    serverTimeoutMs: (serverName) => serverTimeoutMs(ctx, serverName),
    // 0.5.6 预设行直通：call() 在 loader miss 时按 serverName 找当前会话
    // preset 的 standing 行（调用方 agent 优先，无则 roots[0]/list[0]，
    // 与 collect.ts:127-136 resolveAgent 同规则；差异：collect 侧 agent 缺席
    // 时 presetId 直接 null，本处回落 roots[0]/list[0] 的 agent）。禁用的预设行由调用方拒绝，
    // 这里只做定位（返回 disabled/running 快照供调用方判定）。
    resolvePresetRow: async (serverName, agent) => cachedPresetRow(agent, serverName),
    // P1 直读：同一缓存条目透出全量挂载 config（网关 P4 重建 client 行用）。
    // D-obs6：cachedPresetRow（createCachedPresetRow）自身已 try/catch 永不抛，
    // 旧实现外层的 try/catch 是不可达的防御分支（删掉不改变任何可观察行为）。
    resolvePresetConfig: async (serverName, agent) => (await cachedPresetRow(agent, serverName))?.config,
    // rc.1 standing 组合兜底：loader 有行但缺 toolCallTimeoutMs 时补读；
    // loader 无行的已启用预设行由 call() 预设直通分支处理（含超时直取），
    // 这里保留作 loader 行的超时补读（与 resolvePresetRow 共行来源）。
    presetTimeoutMs: async (serverName) => (await cachedPresetRow(undefined, serverName))?.toolCallTimeoutMs,
    setAiOwner: (entryId, at) => setStateAiOwner(entryId, at),
    clearAiOwner: (entryId) => clearStateAiOwner(entryId),
    snapshotEnabled: () => snapshotEnabled(ctx, runtime, caches),
    requestSnapshot: () => snapshotEnabled(ctx, runtime, caches),

    /**
     * 0.6.0：按需采集能力表（mcp_search 命中「已安装但无快照」的关闭行时）。
     * 行此刻已被调用方临时拉起，这里只负责采 schema 快照 + 落 catalog.json。
     */
    collectInventory: async (serverName) => {
      const schemas = await resolveScopeSchemas(ctx, caches)
      const tools = snapshotFromSchemas(schemas, serverName)
      if (tools.length === 0) return null
      return commitSnapshot(serverName, tools)
    },

    /** 已安装 MCP server 清单（preset standing ∪ host loader）：enabled=配置开关，open=真实常驻挂载态。 */
    installedInventory: () => {
      const runtime = readMcpRuntimeStatus(ctx)
      const rows = new Map<string, { enabled: boolean }>()
      for (const row of installedMcpRows()) rows.set(row.serverName, { enabled: row.open })
      for (const entry of ctx.loader.entries()) {
        if (!isMcpEntry(entry)) continue
        if (String((entry.options as { id?: string } | undefined)?.id ?? '').startsWith('projmcp-')) continue
        rows.set(serverNameOf(entry), { enabled: entry.disabled !== true })
      }
      // 官方 Settings 的 mcpManager.config.servers / 官方连接器行 / 其它插件 register 的 server：
      // 不在 loader/preset 行里也要进入摘要清单与顶部指标，否则会被误判“没安装”。
      for (const [name, rt] of Object.entries(runtime)) {
        if (rows.has(name)) continue
        if (rt.configured === false) continue
        rows.set(name, { enabled: rt.enabled !== false })
      }
      const UP = new Set(['connected', 'connecting', 'reconnecting'])
      return [...rows].map(([server, row]) => {
        const rt = runtime[server]
        // 有官方 manager 状态时以它为准：disabled/failed/waiting 都不算运行中；
        // 无论来源是官方 config.servers、manager/server 行还是插件注册，口径一致。
        const mounted = rt === undefined ? phase2Mounted.has(server) : UP.has(rt.state)
        return { server, open: mounted, enabled: row.enabled, mounted }
      })
    },
    /**
     * P3b（G3 / 评审风险 7）：中间层隐藏范围的**当下值**（函数式读取，非快照 ——
     * /config 可动态切换）。能力摘要表按它换口径，否则摘要会宣称 server
     * 「已打开并对模型可见」，与 hideAll 下本次装配的实际可见性直接矛盾。
     */
    middleLayerHides: () => runtime.middleLayerHides,

    /**
     * 0.6.2：由调用方（命中视图）采到的 schema 落 catalog —— **首选**采集路径。
     * 0.6.1 的采空 bug 正是口径不一致所致（见 mcpcall.ts collectInventory 注释），
     * 这里只做过滤与落盘，采集口径由调用方给定。
     */
    storeInventory: async (serverName, schemas) => {
      const tools = snapshotFromSchemas(schemas, serverName)
      if (tools.length === 0) return null
      return commitSnapshot(serverName, tools)
    },
  }
}

/* ── 插件主体 ──────────────────────────────────────────────────────────── */

/**
 * 中间层是否需要挂载（P3b；评审 §3-G 第 5 条 / §3-I）。
 *
 * 挂载条件不是「总开关 on」而是「有任何模型可能用到」：总开关关 + `grok: true`
 * 也必须挂 —— 控制工具注册表是进程级的一份，不挂的话覆盖项永远无法生效
 * （被覆盖的模型会看到 dsh_mcp_search，但 preset 关态行拉不起来）。
 *
 * G2 一致性不变量（由 selftest 穷举 master × 覆盖表 × 模型验证）：
 * 任一会话 `routeDecision(...).on === true` ⇒ 本函数必为 true。
 * 两者读的是同一份输入（master + 覆盖表），所以只要挂载不失败就不会出现
 * 「gate 打开但网关没挂」；挂载失败时 applyAutoManage 会把覆盖表清空兜住。
 * @param master - 总开关（state.json 的 config.autoManage）。
 * @param byRoute - 覆盖表（键为 provider 或 provider/model）。
 * @returns 是否需要挂载中间层。
 */
export function autoManageNeeded(master: boolean, byRoute: Readonly<Record<string, boolean>>): boolean {
  return master || Object.values(byRoute).some((value) => value === true)
}

/**
 * 一次幂等对账：只负责「把当前发现的、尚未挂载的 server 交给 mcpManager.register」。
 * - 不要求一次看全：启动时 preset registry 的 generation 往往晚于本插件 apply 完成，
 *   因此由 inject 回调里的有限退避重试 + agent/created 唤醒反复调用本函数；
 * - 已挂载/在途不重复 register；官方 mcpManager 原本已配置的同名 server 直接复用不抢注；
 * - 失败必须逐 server 告警（旧实现 catch 完全静默，线上无法区分未发现 vs register 失败）。
 */
function mountAllManagedServers(ctx: Context, mountCtx: Context, onError?: (name: string, error: unknown) => void): void {
  const specs = new Map<string, Record<string, unknown>>()
  const reportError = (name: string, error: unknown): void => {
    if (onError) onError(name, error)
    else ctx.logger.warn?.(`mcp-skill-panel: mount "${name}" failed: ${messageOf(error)}`)
  }
  const consider = (e: Entry): void => {
    if (!isMcpEntry(e)) return
    // 官方 manager/server 行：它是官方 mcpManager.register 的声明句柄，enabled 或 disabled 都只由官方管理。
    // 特别是官方显式 disabled 的行，本插件绝不能把它当旧 dsh-mcp-client 配置载体重新拉起。
    if (isOfficialManagerServerEntry(e)) return
    // 项目行（projmcp-*）由 project-mcp 经 loader.create 常驻管理 → 跳过，避免与 mcpManager 双挂。
    if (String((e.options as { id?: string } | undefined)?.id ?? '').startsWith('projmcp-')) return
    const serverName = serverNameOf(e)
    if (specs.has(serverName)) return
    // 关键：registry 树里 disabled 行的 config 保留原始 !!js 包装（如 exa.headers.Authorization、
    // mimo-image.env.MIMO_API_KEY 是 {__jsExpr} 而非 string）。官方 mcpManager 的 schema 只收
    // 已求值字符串；整份交给 loader 的 interpolate（递归求值）再走白名单映射，否则这两类行
    // register 会在校验阶段被拒绝且旧实现静默吞掉。求值失败按 server 记录，不阻断其它行。
    let evaluated: unknown
    try { evaluated = interpolate(e.ctx, mcpEntryConfig(e)) } catch (error) { reportError(serverName, new Error(`config expression: ${messageOf(error)}`)); return }
    const managed = managedEntryFromConfig(evaluated)
    if (!managed) return
    // loader 行优先于 standing 行；同名只取第一份，避免双挂。
    specs.set(serverName, managed)
  }
  // 仍处于启用态、由官方 loader 自己启动的 mcp-client（当前仅 host 行 mcp-sandboxie）已经在跑：
  // 其工具已注册到全局；再 register 同名只会得到 "already in use by another mcp-client"
  // 并生成一条 failed 状态。只接管 disabled 的配置载体行，以及 registry 的 preset 行。
  for (const e of ctx.loader.entries()) {
    if (isMcpEntry(e) && e.disabled !== true) continue
    consider(e)
  }
  for (const e of standingMcpEntries()) consider(e)
  if (specs.size === 0) return
  const managedByOther = new Set<string>()
  try {
    const mgr = (mountCtx as unknown as { mcpManager?: { list?: () => Array<{ name?: unknown; configured?: unknown }> } }).mcpManager
    for (const view of mgr?.list?.() ?? []) {
      if (view?.configured === true && typeof view.name === 'string') managedByOther.add(view.name)
    }
  } catch { /* list 不可用：按普通注册路径走，重名由 register 报错 */ }
  for (const [name, entry] of specs) {
    if (managedByOther.has(name)) continue
    // 复审 WARN：先刷新挂载配置缓存 —— parked 期间 mount-all 跳过重挂，但配置改动仍应进入缓存，
    // 供下次按需重挂/关闭开关恢复时使用（旧顺序把 set 放在 skip 之后会一直用旧 config）。
    phase2Configs.set(name, entry)
    // 审查 B1：闲置回收器 park 掉的 server 不再由对账/新 agent 自动重挂（等按需调用或关闭开关）。
    if (phase2Mounted.has(name) || phase2Pending.has(name) || phase2Parked.has(name)) continue
    void phase2MountServer(name).catch((error) => reportError(name, error))
  }
}

/**
 * mcpManager 对账驱动：有限退避重试 + agent/created 唤醒；start 从 tick(0) 起跑，
 * stop 停定时器并解绑监听。isStopped 是挂载世代已停止的只读探针。
 */
function createMountDriver(
  ctx: Context,
  mountCtx: Context,
  isStopped: () => boolean,
): { start: () => void; stop: () => void } {
  let timer: ReturnType<typeof setTimeout> | undefined
  let driverStopped = false
  const reported = new Set<string>()
  const stop = (): void => { driverStopped = true; if (timer !== undefined) { clearTimeout(timer); timer = undefined } }
  const run = (): void => {
    if (driverStopped || isStopped()) return
    try { mountAllManagedServers(ctx, mountCtx, (name, error) => {
      if (reported.has(name)) return
      reported.add(name)
      ctx.logger.warn?.(`mcp-skill-panel: mount "${name}" failed: ${messageOf(error)}`)
    }) } catch (error) { ctx.logger.warn?.(`mcp-skill-panel: mount-all reconcile failed: ${messageOf(error)}`) }
  }
  // 总等待约 20.8s：registry 里的 preset 定义异步 mount（含 MCP 子行审计）通常远早于此完成。
  // 每次 run 都是幂等对账；发现齐后多余轮次只做 Map 查询，不重复 register。
  const retryDelays = [0, 50, 150, 350, 750, 1500, 3000, 5000, 5000, 5000]
  const tick = (index: number): void => {
    if (driverStopped || isStopped()) return
    run()
    if (index + 1 < retryDelays.length) {
      timer = setTimeout(() => { timer = undefined; tick(index + 1) }, retryDelays[index + 1])
    }
  }
  const offCreated = ctx.on('agent/created', () => { run(); return undefined })
  return {
    start: () => tick(0),
    stop: () => { stop(); offCreated() },
  }
}

/**
 * 构造中间层应用器（原 apply 内联的 applyAutoManage）：显式接收 ctx/运行态/控制层/网关态。
 * BLOCK-1（评审 §4）：本函数**整段手工重写**，不套 PR 的 hunk —— PR hunk 的上下文里
 * 没有本分支的 disposeGatewayStateSync 与 ensureOpenMounts 两行，接受 theirs 会让
 * 网关 restrict 不 lift、gw- 行不 remove（0.1.0 旧代实例冲突事故形态），且 preset
 * 关态行永远拉不起来。逐项并集见下：
 *   ① disposeGatewayStateSync 保留在最前；
 *   ② needed（{@link autoManageNeeded}）取代原来的布尔 on 作挂载条件；
 *   ③ installMcpVisibilityFilter 多传 gateFor（按模型分流）；
 *   ④ installMcpControlTools → autoDisposers = disposers（顺序不动）；闲置回收器改由
 *      syncReaper/stopReaperIfAny 独立启停（idleUnload 可经 /config 热切，不重挂中间层）；
 *   ⑤ autoManageMounted 在挂载成功后置位，随后 syncReaper；
 *   ⑥ ensureOpenMounts 保持在 needed 分支尾部。
 */
function createAutoManageApplier(
  ctx: Context,
  catalogRuntime: CatalogRuntime,
  control: McpControlCtx,
  controller: McpCallController,
  gatewayState: GatewayStateType,
  gateFor: (agent: Agent | undefined) => AssemblyGate,
  buildVisibility: () => ReadonlyMap<string, boolean>,
): { apply: CatalogRuntime['applyAutoManage']; dispose: () => void; setIdleUnload: CatalogRuntime['setIdleUnload'] } {
  let autoDisposers: Array<() => void> = []
  /** 闲置回收器的停止函数（仅在 autoManageMounted && catalogRuntime.idleUnload 时存在）。 */
  let stopReaper: (() => void) | undefined
  const noteMounted = (serverName: string): void => controller.noteMounted(serverName)
  // 每次真正 register 成功都会给 server 记空闲计时起点（启动探活也由此进入回收候选）。
  onPhase2Mounted = noteMounted
  const stopReaperIfAny = (): void => {
    if (!stopReaper) return
    const stop = stopReaper
    stopReaper = undefined
    stop()
  }
  /** 按当下 (mounted && idleUnload) 同步回收器生命周期：只启停 reaper，不扰动其他中间层 disposer。 */
  const syncReaper = (): void => {
    if (catalogRuntime.autoManageMounted && catalogRuntime.idleUnload) {
      if (stopReaper) return
      try {
        stopReaper = controller.startIdleReaper()
      } catch (error) {
        // 审查 NIT：回收器启动失败只告警，不让 apply 处于「已挂载但抛错」的半成品状态。
        ctx.logger.warn?.(`mcp-skill-panel: idle reaper start failed: ${messageOf(error)}`)
      }
      return
    }
    stopReaperIfAny()
  }
  const apply: CatalogRuntime['applyAutoManage'] = (on, byRoute, hides) => {
    stopReaperIfAny()
    for (const d of autoDisposers) d()
    autoDisposers = []
    disposeGatewayStateSync(ctx, gatewayState)
    catalogRuntime.autoManage = on
    if (byRoute !== undefined) catalogRuntime.autoManageByRoute = byRoute
    if (hides !== undefined) catalogRuntime.middleLayerHides = hides
    // 挂载条件不是「总开关 on」而是「有任何模型可能用到」：总开关关 + grok:true
    // 也要挂，否则覆盖项永远无法生效（控制工具注册表是进程级的一份）。
    const needed = autoManageNeeded(on, catalogRuntime.autoManageByRoute)
    catalogRuntime.autoManageMounted = false
    if (!needed) return
    const disposers: Array<() => void> = []
    try {
      // 语义甲：mcp__ 隐藏改由 installAgentRestrictHide（restrict deny all）负责；旧装配过滤/SDK段/definitions/直调守卫不再安装（真机 e2e 验证 restrict 单独即可隐藏）。
      disposers.push(installAgentRestrictHide(ctx, { gateFor, buildVisibility, isHidden: hiddenForAssembly }))
      disposers.push(installMcpControlTools(ctx, control, controller, gateFor))
      // 语义甲 Phase1：把全部 MCP server 一次性挂到官方 mcpManager（常驻）。时序注意：
      // apply() 同步期 ctx.mcpManager / ctx.loader.entries 可能尚未就绪 → 注入 mcpManager 后
      // 延迟一拍、实时重读 entries 再挂，避免早跑成空集（真 host e2e 实测的 0 挂载 bug）。
      // 统一的挂载世代清理：旧 AutoManage 重配 / 插件卸载 / 热重载都会走这里。
      let mountsStopped = false
      let stopMountDrivers: (() => void) | undefined
      disposers.push(() => {
        mountsStopped = true
        stopMountDrivers?.()
        phase2Clear()
      })
      // cordis 访问 ctx.mcpManager 必须经 inject（否则 "cannot get property without inject"）。
      // inject 回调的 child 才带 mcpManager → 用 child 作为挂载 ctx（loader 枚举仍用外层 ctx）。
      try {
        ctx.inject(['mcpManager'] as never, (child: Context) => {
          if (mountsStopped) return
          phase2MountCtx = child
          const driver = createMountDriver(ctx, child, () => mountsStopped)
          stopMountDrivers = driver.stop
          driver.start()
        })
      } catch {
        ctx.logger.warn?.('mcp-skill-panel: 注入 mcpManager 失败，语义甲挂载跳过（需部署 mcp-manager）')
      }
    } catch (error) {
      for (const d of disposers) d()
      catalogRuntime.autoManage = false
      // G2：挂载失败时不得留下能把 gate 打开的覆盖项 —— 否则出现「覆盖项 true 但网关
      // 未挂」：被覆盖的模型拿到 gate 打开的装配（控制工具投放），而 preset 关态行
      // 拉不起来。清空覆盖表让 decisionFor 恒回退到已置 false 的总开关，
      // 与 autoManageMounted=false 严格一致（state.json 里的用户意图不动）。
      catalogRuntime.autoManageByRoute = {}
      ctx.logger.warn(`mcp-skill-panel: autoManage enable failed: ${messageOf(error)}`)
      return
    }
    autoDisposers = disposers
    catalogRuntime.autoManageMounted = true
    // 语义甲 Phase2（opt-in 闲置卸载）：中间层挂载成功后按 idleUnload 开关启动回收器；
    // 默认关 = 常驻（Phase1 行为不变）。之后 /config 热切由 setIdleUnload → syncReaper 处理。
    syncReaper()
    // P5：open 行网关挂载（fire-and-forget；失败记 lastCheck + errors，不抛）。
    // 必须在 needed 分支尾部：preset 关态行靠它拉起（BLOCK-1 第 6 项）。
    void ensureOpenMounts({ ctx, control, state: gatewayState }).catch((error: unknown) => {
      ctx.logger.warn(`mcp-skill-panel: gateway ensureOpenMounts failed: ${messageOf(error)}`)
    })
  }
  return {
    apply,
    dispose: () => {
      stopReaperIfAny()
      if (onPhase2Mounted === noteMounted) onPhase2Mounted = undefined
      for (const d of autoDisposers) d()
    },
    setIdleUnload: (enabled) => {
      catalogRuntime.idleUnload = enabled
      syncReaper()
      if (enabled) return
      // 关闭闲置卸载 = 恢复「全部常驻」：解除 parked 并立即重挂之前被回收器卸载的 server。
      for (const name of [...phase2Parked]) {
        phase2Parked.delete(name)
        void phase2MountServer(name).catch((error: unknown) => {
          ctx.logger.warn?.(`mcp-skill-panel: remount after idleUnload off failed for "${name}": ${messageOf(error)}`)
        })
      }
    },
  }
}

export function apply(ctx: Context, config: Config = {}): void {
  // 0.2.1-rc.2：把宿主 registry 实例交给 standing-rows（实例级 generations 读取）。
  // 双保险——① apply 时立即注入（registry 已激活则当场拿到）：
  try {
    const reg = typeof ctx.get === 'function' ? ctx.get('agentPresets' as never) : undefined
    bindAgentPresetRegistry(reg ?? (ctx as { agentPresets?: unknown }).agentPresets)
  } catch { /* 老宿主无此服务 → standing-rows 自动走 livePresetMounts/降级 */ }
  // ② 就绪回调兜底（registry 晚于面板激活、state!=2 时 ctx.get 可能拿不到；
  // 仿宿主 ctx.inject(["settings"], child => ...) 模式，服务注册时自动补注入）：
  try {
    ctx.inject(['agentPresets'] as never, (child: Context) => {
      try { bindAgentPresetRegistry(child.get('agentPresets' as never) ?? (child as { agentPresets?: unknown }).agentPresets) } catch { /* 忽略 */ }
    })
  } catch { /* 服务不存在 → 降级 */ }

  // 启动早期加载 MCP 工具级禁用集合（memory Map，装配过滤同步读）。
  // 注意：加载是异步的，首个装配回合前禁用表可能未就绪（毫秒级窗口）；
  // 失败必须留日志（否则用户以为已禁用、实际全放行）。
  void loadDisabledTools().catch((error: unknown) => {
    ctx.logger.warn(`mcp-skill-panel: 加载工具级禁用表失败: ${messageOf(error)}`)
  })

  // HMR/热重载兜底：从 state.json 反向重建项目 MCP owner 映射（防项目工具
  // 在下次 session-start 前短暂按全局展示/禁用作用域错判）。
  void rebuildOwnersFromState(ctx).catch((error: unknown) => {
    ctx.logger.warn(`mcp-skill-panel: 重建项目 MCP owner 映射失败: ${messageOf(error)}`)
  })

  // 启动早期物化 MCP 启停/配置意图（0.1.7：走 configEditor.edit 写 profile patch 的
  // 预设声明行；非 profile 场合无 configEditor 时返回 0）。不阻塞 apply；失败只记日志。
  // 0.6.0：同一管线也物化「更多配置」改过的挂载配置（见 preset.syncPresetFiles 的 config 段）。
  void syncPresetFiles(ctx).then(
    (count) => {
      if (count > 0) ctx.logger.info(`runtime-inventory: materialized ${count} MCP row state(s) into profile patch`)
    },
    (error: unknown) => {
      ctx.logger.warn(`runtime-inventory: preset sync skipped: ${messageOf(error)}`)
    },
  )

  // 0.1.7：standing scope 的 acquireScope 租约随插件卸载归还
  //（租约不归还 → generation.users 不归零 → 老代际不被 collect() dispose → 泄漏）。
  ctx.effect(() => () => disposeCollectScope(), 'mcp-skill-panel: preset scope lease')

  // 0.6.0「更多配置」的热应用钩子：路由层不碰 loader，经此改 live entry 的 config。
  // 实测依据（2026-09-13）：entry.update({ config }) 在 standing 行上干净生效、不丢行、1.2s。
  // 与持久化是两件事——意图落盘（state.json）+ 启动经 configEditor 物化才是持久化路径。
  const disposeRowConfigApply = setRowConfigApplyHook(async (server, nextConfig) => {
    const entry = findStandingEntryByServer(server)
    if (!entry) return { ok: false, error: `standing 行未找到：${server}` }
    try {
      await entry.update({ config: nextConfig })
      return { ok: true }
    } catch (error) {
      return { ok: false, error: messageOf(error) }
    }
  })

  // 私有 catalog 内存态（面板联动 + 中间层共用）：采集对两种模式都启用（只读、
  // 无模型影响），autoManage=false 时仅面板停用态显示目录工具数。
  const catalogRuntime: CatalogRuntime = {
    catalog: {},
    dirty: false,
    persisting: false,
    loaded: false,
    // 初始值由下方 applyAutoManage 赋值（control/controller 构建后）
    autoManage: true,
    autoManageByRoute: {},
    middleLayerHides: 'all',
    autoManageMounted: false,
    idleUnload: config.idleUnload === true,
    keepAliveMs: config.keepAliveMs ?? 30_000,
    setIdleUnload: () => {},
    runtimeStatus: () => ({}),
    applyAutoManage: () => {},
    // 初始值由下方 installRouteServices / decisionFor 赋值（服务 holder 建立后）
    decisionFor: () => ({ on: false, source: 'master', route: undefined }),
    routeServices: {},
    lastPersistAt: null,
    persistTimer: undefined,
    tokenCache: new Map(),
    diag: {
      toolsChangeEvents: 0,
      snapshots: 0,
      lastError: null,
      lastAt: null,
      lastMcpTools: null,
      lastSchemasTotal: null,
      lastScope: null,
      lastAgentRoots: null,
      lastAgentList: null,
      loadedAt: null,
      loadedServers: null,
      // getter 而非快照：ctx.inject 的回调可能晚于 apply 落地（服务随宿主插件
      // 注册才出现），/debug 每次读都要看到**当下**的到位情况。
      get routeServices() {
        const holder = catalogRuntime.routeServices
        return {
          projections: holder.projections !== undefined,
          defaultModel: holder.defaultModel !== undefined,
          llm: holder.llm !== undefined,
        }
      },
      // G2 读数（getter，同上理由）：/debug 里与 gateway.mounted 并列，供人工核对
      // 「needed（mounted）与网关实际挂载态一致」。
      get middleware() {
        return {
          mounted: catalogRuntime.autoManageMounted,
          master: catalogRuntime.autoManage,
          byRoute: { ...catalogRuntime.autoManageByRoute },
          hides: catalogRuntime.middleLayerHides,
        }
      },
    },
  }
  // 启动早期加载持久化 catalog（last-good 兜底）；失败置空不阻塞。
  void loadCatalog(CATALOG_DIR).then(
    (catalog) => {
      catalogRuntime.catalog = catalog
      catalogRuntime.loaded = true
      catalogRuntime.diag.loadedAt = Date.now()
      catalogRuntime.diag.loadedServers = Object.keys(catalog).length
    },
    () => {
      catalogRuntime.catalog = {}
      catalogRuntime.loaded = true
      catalogRuntime.diag.loadedAt = Date.now()
      catalogRuntime.diag.loadedServers = 0
    },
  )

  // 分域缓存 + 事件驱动失效。事件在 root ctx emit（tools/change 来自工具注册表、
  // skills/change 来自 skill registry），必须挂 root 监听才能收到；用 ctx.effect
  // 确保插件卸载时解除监听（root 上的监听不随 fiber 自动清理）。
  const caches = createDomainCaches()
  ctx.effect(
    () => {
      const offTools = rootContext(ctx).on('tools/change', caches.invalidateMcp)
      // mcpManager 连接状态变化不一定伴随 tools/change（失败/重连），让面板状态缓存同步失效。
      const offMcpStatus = (rootContext(ctx) as unknown as { on(event: string, cb: () => void): () => void }).on('mcp-manager/status', caches.invalidateMcp)
      const offLoader = rootContext(ctx).on('loader/partial-dispose', caches.invalidateMcp)
      const offSkills = rootContext(ctx).on('skills/change', caches.invalidateSkills)
      return () => {
        offTools()
        offMcpStatus()
        offLoader()
        offSkills()
      }
    },
    'runtime-inventory: cache invalidation',
  )

  // tools/change 增量采集：对 enabled server 重新快照（含 mcp_call 临时启用后）。
  ctx.effect(() => {
    let scheduled = false
    const off = rootContext(ctx).on(
      'tools/change',
      () => {
        catalogRuntime.diag.toolsChangeEvents += 1
        if (scheduled) return
        scheduled = true
        ctx.timeout(() => {
          scheduled = false
          void snapshotEnabled(ctx, catalogRuntime, caches)
        }, CATALOG_SNAPSHOT_DEBOUNCE_MS)
      },
    )
    return off
  }, 'mcp-skill-panel: catalog snapshot')

  // 初始快照（可能还没有 agent，mcp__* 会在后续增量补全）。
  void snapshotEnabled(ctx, catalogRuntime, caches).catch(() => {})

  // ── 项目级（工作空间）MCP：.dsh/mcps/**/mcp.json → 惰性挂载 + 常开可见性过滤 ──
  // 仅该项目会话可见（过滤按会话 cwd），独立于 autoManage；插件卸载时整体释放。
  const disposeProjectMcp = installProjectMcp(ctx)
  ctx.effect(
    () => () => disposeProjectMcp(),
    'mcp-skill-panel: project mcp teardown',
  )

  // ── 工具级禁用过滤（常开）：用户禁用的 MCP 工具从模型目录剔除 ──
  const disposeToolFilter = installToolDisableFilter(ctx)
  ctx.effect(
    () => () => disposeToolFilter(),
    'mcp-skill-panel: tool disable teardown',
  )

  // ── 形态 2（中间层代理）：动态开关 ──────────────────────────────────────
  // 控制层（catalog/loader/state 的 IO 封装）常驻构建，零副作用；过滤 + 工具 +
  // 回收器按 autoManage 开关动态挂载/卸载（面板 /config 端点可切换，state.json
  // 持久化，config 仅作初始默认）。
  const control: McpControlCtx = buildMcpControl(ctx, catalogRuntime, config, caches)
  const controller = createMcpCallController(ctx, control)
  // 装配可见性（v0.4.2+）：每回合构建一次 server → 可见性 Map（单次 loader 遍历），
  // 过滤时 O(1) 查表。用户打开的 server 可见（disabled=false 且非 AI 临时启用）；
  // 停用或 AI 临时启用的 server 对模型过滤，经 mcp_search/mcp_call 按需调用。
  // P5（D3）：网关 gw- 行是 loader 常驻行，open（!disabled）天然可见——无需显式 put；
  // closed 行无实例即无工具（filter ??true 兜底仅影响畸形名，不影响 closed 行）。
  const buildVisibility = (): ReadonlyMap<string, boolean> => {
    const map = new Map<string, boolean>()
    // 0.5.7 修：原先只遍历 ctx.loader.entries()，而 preset 行（dsh 0.1.2-rc.1 起挂在
    // standing 组合）不在其中 → map 恒空 → filter.ts 的 `?? true` 兜底放行全部 MCP 工具
    // → 可见性层整体空转（实测 globalMcpTools=0 / scopedMcpTools=30 即此现场）。
    // 现在改为「loader 行 ∪ standing 行」并集；行的 disabled 仍是唯一事实源。
    const put = (entry: Entry): void => {
      if (!isMcpEntry(entry)) return
      const serverName = serverNameOf(entry)
      const visible = !entry.disabled && !controller.isAiEnabled(serverName)
      // 同一 serverName 出现多次时「隐藏优先」：同 scope 内重复注册本就不合法，
      // 真出现时保守取不可见，避免把已停用的 server 工具放给模型。
      const prev = map.get(serverName)
      map.set(serverName, prev === undefined ? visible : prev && visible)
    }
    for (const entry of ctx.loader.entries()) put(entry)
    for (const entry of standingMcpEntries()) put(entry)
    return map
  }
  // 按模型分流（P3a 接线 + P3b 判定）：可选服务 holder + 每次装配的判定入口。
  // 服务缺失（三个字段任一 undefined）时静默降级 —— 到位情况见 diag.routeServices。
  const routeServices = installRouteServices(ctx)
  catalogRuntime.routeServices = routeServices
  // P3b：判定 = 三级回退解出模型 → 查覆盖表（provider/model → provider）→ 总开关。
  // 空覆盖表时与旧行为逐字等价（只看总开关），故升级零配置零行为变化。
  catalogRuntime.decisionFor = (agent: Agent | undefined): RouteDecision =>
    routeDecision(resolveRoute(routeServices, agent), catalogRuntime.autoManage, catalogRuntime.autoManageByRoute)
  // 装配期 gate：每次装配按**该会话的模型**决定控制工具投放与否 + 隐藏范围。
  // 读的是运行时字段（非快照），所以 /config 改覆盖表后无需重挂即对下一轮生效。
  const gateFor = (agent: Agent | undefined): AssemblyGate => ({
    on: catalogRuntime.decisionFor(agent).on,
    hideAll: catalogRuntime.middleLayerHides === 'all',
  })
  // P4 网关常驻态：随 autoManage 开关创建/释放（restrict lift + mounts 清理，
  // 不碰 standing 本体，靠 fiber unwind）。
  // P5（B2/D1）：gw- 行建在 loader root 树，fiber 不回收——关闭/卸载走 dispose
  // 同步释放（fire-and-forget remove）；开启走 ensureOpenMounts 挂载 open 行。
  const gatewayState = createGatewayState()
  debugGatewayState = gatewayState
  const debugController = () => controller.status()
  debugControllerStatus = debugController
  const debugMounts = () => ensureOpenMounts({ ctx, control, state: gatewayState })
  debugEnsureOpenMounts = debugMounts
  const autoManage = createAutoManageApplier(ctx, catalogRuntime, control, controller, gatewayState, gateFor, buildVisibility)
  catalogRuntime.applyAutoManage = autoManage.apply
  catalogRuntime.setIdleUnload = autoManage.setIdleUnload
  // 插件卸载兜底：释放当前挂载的中间层（effect disposer 手动调用后 fiber 卸载不再重复）。
  // D-obs2：同时复位诊断单例与热应用钩子（按身份比较，旧代卸载不误清新代刚赋的值），
  // 否则 HMR 后 /debug 仍读到旧代网关态/控制器并阻留整棵旧 ctx。
  ctx.effect(
    () => () => {
      autoManage.dispose()
      disposeGatewayStateSync(ctx, gatewayState)
      disposeRowConfigApply()
      if (debugGatewayState === gatewayState) debugGatewayState = null
      if (debugControllerStatus === debugController) debugControllerStatus = null
      if (debugEnsureOpenMounts === debugMounts) debugEnsureOpenMounts = null
    },
    'mcp-skill-panel: autoManage teardown',
  )
  // 语义甲产品形态：中间层是唯一起点，始终挂载、始终隐藏全部 MCP（不再受旧 autoManage/hides 偏好影响）。
  // state.json 只保留按模型覆盖表；旧 master/hides 字段仅兼容读取，不参与生效值。
  catalogRuntime.applyAutoManage(true, {}, 'all')
  // 去冗余重挂（保留分支原语义）：state.json 的 (总开关, 覆盖表, 隐藏范围) 与刚应用的
  // 三元组完全相同时不重挂 —— applyAutoManage 会 dispose/register 控制工具 → tools/change
  // → 全会话前缀 100% miss（评审 §3-I 红线）。PR 在此处是无条件重挂，移植时改回守卫。
  let appliedKey = JSON.stringify([true, {}, 'all'])
  void readState().then((state) => {
    const master = true
    const byRoute = stateAutoManageByRoute(state)
    const hides = 'all' as const
    // 闲置卸载开关：state.json 的面板选择优先，缺省回退 cordis Config.idleUnload（默认 false）。
    // 必须在 appliedKey 早退之前应用 —— 中间层三元组没变时它也要生效。
    catalogRuntime.setIdleUnload(stateIdleUnload(state, config.idleUnload === true))
    const key = JSON.stringify([master, byRoute, hides])
    if (key === appliedKey) return
    appliedKey = key
    catalogRuntime.applyAutoManage(master, byRoute, hides)
    const overrides = Object.keys(byRoute).length
    ctx.logger.info(
      `mcp-skill-panel: autoManage = ${master}, hides = ${hides}` +
        `${overrides > 0 ? ` (+${overrides} per-model override(s))` : ''} (from panel state)`,
    )
  })

  // P1 会话边界生效（v0.5.0）：next-session 模式下，新会话首次请求前应用待生效队列。
  // agent/session-start 是 Scoped<Agent> 的 emit，root 监听可收到；应用失败保留队列，
  // 由下次边界或「立即应用」端点重试。entry.update 触发 tools/change → 新会话前缀自建
  // （无缓存可破坏）。immediate 模式不产生待办，此监听零副作用。
  ctx.effect(() => {
    let guard = false
    const off = rootContext(ctx).on(
      'agent/created',
      (): undefined => {
        if (guard) return
        guard = true
        void applyPendingMcp({ ctx, controller })
          .then((count) => {
            if (count > 0) {
              caches.invalidateMcp()
              ctx.logger.info(`runtime-inventory: applied ${count} pending MCP change(s) at session boundary`)
            }
          })
          .catch((error: unknown) => {
            ctx.logger.warn(`runtime-inventory: session-boundary apply failed: ${messageOf(error)}`)
          })
          .finally(() => {
            guard = false
          })
      },
    )
    return off
  }, 'runtime-inventory: session-boundary apply')

  ctx.inject(['webServer'], (httpCtx) => {
    httpCtx.effect(() => {
      const routes = makeRoutes(httpCtx, caches, catalogRuntime, config, controller, () => snapshotEnabled(httpCtx, catalogRuntime, caches))
      const disposers = routes.map((route) => httpCtx.webServer.register(route))
      return () => {
        for (const dispose of disposers) dispose()
      }
    }, 'runtime-inventory: routes')
  })
}
