/**
 * 方案 D 隐藏引擎（DSH 0.3.0 的 ctx.tools API）：每 agent 一个 scope，用 ctx.tools.restrict({deny})
 * 把「该 agent 应隐藏」的 mcp 工具真正从该作用域移除 —— 模型看不到、PTC SDK 不含、guidance 不渲染。
 *
 * 与 filter.ts 的 hiddenForAssembly 同源判定（由调用方以 isHidden 注入），保证「提示词看不到的也调不到」；
 * 本模块只负责「算 deny → 施加 restrict → 变化时重建」，不含 server 可见性/gate 来源，便于在 0.3.0 harness 单测。
 *
 * 以**附加**方式接进中间层：restrict 只会隐藏 filter 本就要藏的那批工具（同一 isHidden 判定），
 * 只可能多藏、不会误显 → 与既有装配过滤并存时零回归风险，逐步替换后再移除旧钩子。
 */
import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { createScope } from '@deepseek-ai/dsh-scope'

export interface HideGate { on: boolean; hideAll: boolean }

export interface AgentHideOptions {
  gateFor: (agent: Agent | undefined) => HideGate
  buildVisibility: () => ReadonlyMap<string, boolean>
  isHidden: (name: string, gate: HideGate, visibility: ReadonlyMap<string, boolean>) => boolean
}

interface ToolsLike {
  getAll(scope?: unknown): ReadonlyArray<{ name: string }>
  restrict(filter: { deny?: readonly string[]; allow?: readonly string[] }): unknown
}

interface Evented { on(event: string, cb: (payload?: unknown) => void): () => void }

/** 计算对某 scope key 应 deny 的 mcp 工具名（读取该 scope 未限制时的全量工具）。 */
export function computeAgentDeny(
  ctx: Context,
  scopeKey: object,
  opts: AgentHideOptions,
  agent: Agent | undefined,
): string[] {
  const gate = opts.gateFor(agent)
  if (!gate.on) return []
  const visibility = opts.buildVisibility()
  const tools = ctx.tools as unknown as ToolsLike
  return tools.getAll(scopeKey).map((t) => t.name).filter((n) => opts.isHidden(n, gate, visibility))
}

/** 对单个 agent 施加隐藏；返回释放器与本次 deny 名单。dispose 撤销该 scope 上的 restrict。 */
export function applyAgentHide(
  ctx: Context,
  agent: Agent | undefined,
  opts: AgentHideOptions,
): { dispose: () => void; deny: string[] } {
  const key = {}
  const scope = createScope(ctx, key)
  const deny = computeAgentDeny(ctx, key, opts, agent)
  if (deny.length > 0) (scope.ctx.tools as unknown as ToolsLike).restrict({ deny })
  return { dispose: () => scope.dispose(), deny }
}

/**
 * 装进插件：监听 agent/created · agent/disposed · tools/change，为每个 agent 建 scope + restrict，
 * server/gate 变化时重建。返回整体释放器。
 */
export function installAgentRestrictHide(ctx: Context, opts: AgentHideOptions): () => void {
  const entries = new Map<Agent, { dispose: () => void }>()
  const reapply = (agent: Agent): void => {
    entries.get(agent)?.dispose()
    try { entries.set(agent, applyAgentHide(ctx, agent, opts)) } catch { /* 下一轮变化会重建 */ }
  }
  const ev = ctx as unknown as Evented
  const offCreated = ev.on('agent/created', (p) => reapply((p as { agent: Agent }).agent))
  const offDisposed = ev.on('agent/disposed', (p) => { const a = (p as { agent: Agent }).agent; entries.get(a)?.dispose(); entries.delete(a) })
  const offTools = ev.on('tools/change', () => { for (const a of [...entries.keys()]) reapply(a) })
  return () => {
    offCreated(); offDisposed(); offTools()
    for (const e of entries.values()) e.dispose()
    entries.clear()
  }
}