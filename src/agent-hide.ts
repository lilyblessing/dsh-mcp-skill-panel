/**
 * 方案 D 隐藏引擎（DSH 0.3.0 的 ctx.tools API）：每个 agent 用自己的作用域，
 * 通过 agent.ctx.tools.restrict({deny}) 把该 agent 应隐藏的 mcp 工具真正从它的视图移除
 * —— 模型看不到、PTC SDK 不含、guidance 不渲染；其他 agent 与 dsh_mcp_call 的无 agent
 * 直派视图不受影响。
 *
 * 关键约束（rc.4/rc.5 官方源码）：
 * - tools.restrict() 按 scopeOf(this.ctx) 把限制挂到**调用它的上下文**所在作用域。
 *   必须用 agent.ctx.tools.restrict；在插件 ctx 下另建临时 scope 只会限制那个临时
 *   scope，对真实 agent 零作用（旧实现即此错，且创建大量 scope fiber）。
 * - restrict() 返回精确的同步 disposer，直接保存它即可；不要额外 createScope。
 * - restrict/撤销都会同步 emit tools/change。名单必须从未受限的基线视图计算，
 *   不能从已被自己 deny 的 agent 视图反推，否则会把「已隐藏」误判为空名单而反复重建。
 * - agent.ctx 是 agent 自己的上下文，restrict 只作用于继承来的全局/预设工具；agent
 *   自身作用域里的动态注册（例如官方 L1 on-demand 已加载工具）不由本模块处理。
 */
import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'

export interface HideGate { on: boolean; hideAll: boolean }

export interface AgentHideOptions {
  gateFor: (agent: Agent | undefined) => HideGate
  buildVisibility: () => ReadonlyMap<string, boolean>
  isHidden: (name: string, gate: HideGate, visibility: ReadonlyMap<string, boolean>) => boolean
}

interface ToolsLike {
  getAll(scope?: unknown): ReadonlyArray<{ name: string }>
  restrict(filter: { deny?: readonly string[]; allow?: readonly string[] }): () => void
}

interface AgentsLike { list(): Agent[] }
interface Evented { on(event: string, cb: (payload?: unknown) => void): () => void }

/**
 * 计算某 agent 应 deny 的 mcp 工具名。
 * 从插件根 ctx 的无作用域（undefined）视图读全量注册基线：它包含全局与各预设根的
 * 继承工具，但不受任何单个 agent 的 restrict 影响，因此对账可重复执行且结果稳定。
 */
export function computeAgentDeny(
  ctx: Context,
  opts: AgentHideOptions,
  agent: Agent | undefined,
): string[] {
  const gate = opts.gateFor(agent)
  if (!gate.on) return []
  const visibility = opts.buildVisibility()
  const tools = ctx.tools as unknown as ToolsLike
  return tools.getAll(undefined).map((t) => t.name).filter((n) => opts.isHidden(n, gate, visibility))
}

/** 对单个 agent 施加 deny（空名单不调用 restrict；返回精确 disposer 与名单）。 */
function restrictAgent(agent: Agent, deny: string[]): { dispose: () => void; deny: string[] } {
  if (deny.length === 0) return { dispose: () => {}, deny }
  const agentTools = agent.ctx.tools as unknown as ToolsLike
  const dispose = agentTools.restrict({ deny })
  return { dispose: typeof dispose === 'function' ? dispose : () => {}, deny }
}

/**
 * 对单个真实 agent 施加隐藏；返回精确 disposer 与本次 deny 名单。
 * deny 为空时不调用 restrict（官方对空 filter 直接 throw），返回 no-op disposer。
 */
export function applyAgentHide(
  ctx: Context,
  agent: Agent,
  opts: AgentHideOptions,
): { dispose: () => void; deny: string[] } {
  return restrictAgent(agent, computeAgentDeny(ctx, opts, agent))
}

/**
 * 装进插件：为每个 live agent 对账 restrict。来源有两条，缺一不可：
 * - 启动时从 ctx.agents.list() **先 seed 既有 agents**（rc.5 重启后 resume 的旧会话
 *   早已存在，不会再发 agent/created；旧实现只等事件，导致恢复会话完全不隐藏）；
 * - 之后监听 agent/created / agent/disposed / tools/change 增量维护。
 *
 * 自触发防护（32a08c2 事故）：tools.restrict() 走 ScopedLayers.effect，施加与撤销都会
 * 同步 emit tools/change。旧版在监听里无条件 createScope+restrict，每轮新增 scope
 * fiber，3 分钟 11 万+ fiber / GB 级内存。现在：
 *   1. 幂等：nextDeny 永远从不含 agent 限制的根基线计算，与上次已施加名单相同即不动；
 *   2. 排队：drain 期间的 tools/change 只入队，当前批结束后再统一对账；
 *   3. 不新建 scope：disposer 就是官方 restrict 的返回值。
 */
export function installAgentRestrictHide(ctx: Context, opts: AgentHideOptions): () => void {
  const entries = new Map<Agent, { dispose: () => void; deny: string[] }>()
  const agents = new Set<Agent>()
  let draining = false
  /** null = 全量对账（tools/change）；Agent = 只处理该 agent。 */
  const queue: Array<Agent | null> = []

  const sameDeny = (a: readonly string[], b: readonly string[]): boolean =>
    a.length === b.length && a.every((name, i) => name === b[i])

  const ensure = (agent: Agent): void => {
    let nextDeny: string[]
    try { nextDeny = computeAgentDeny(ctx, opts, agent) } catch { return /* 读失败保持现状，等下一轮 */ }
    const prev = entries.get(agent)
    if (prev !== undefined && sameDeny(prev.deny, nextDeny)) return
    if (prev !== undefined) {
      entries.delete(agent)
      try { prev.dispose() } catch { /* 旧限制撤销失败也继续尝试施加新名单 */ }
    }
    if (nextDeny.length === 0) return
    try { entries.set(agent, restrictAgent(agent, nextDeny)) } catch { /* 下一轮变化会重建 */ }
  }

  const drain = (): void => {
    if (draining) return
    draining = true
    try {
      while (queue.length > 0) {
        const batch = queue.splice(0)
        for (const item of batch) {
          if (item === null) {
            for (const a of [...agents]) ensure(a)
          } else if (agents.has(item)) {
            ensure(item)
          }
        }
      }
    } finally {
      draining = false
    }
  }
  const enqueue = (agent: Agent | null): void => { queue.push(agent); drain() }

  const ev = ctx as unknown as Evented
  const offCreated = ev.on('agent/created', (p) => {
    const a = (p as { agent: Agent }).agent
    agents.add(a)
    enqueue(a)
  })
  const offDisposed = ev.on('agent/disposed', (p) => {
    const a = (p as { agent: Agent }).agent
    agents.delete(a)
    const prev = entries.get(a)
    entries.delete(a)
    try { prev?.dispose() } catch { /* agent 已销毁，限制随作用域回收 */ }
  })
  const offTools = ev.on('tools/change', () => enqueue(null))

  // 先装监听再 seed，闭合同步窗口；既有关联均已就绪（plugin inject agents）。
  try {
    const registry = ctx.agents as unknown as AgentsLike
    for (const a of registry.list()) {
      if (agents.has(a)) continue
      agents.add(a)
      enqueue(a)
    }
  } catch { /* 老宿主无 list：仅靠后续事件 */ }

  return () => {
    offCreated(); offDisposed(); offTools()
    const owned = [...entries.values()]
    entries.clear(); agents.clear(); queue.length = 0
    for (const e of owned) { try { e.dispose() } catch { /* 忽略卸载期错误 */ } }
  }
}
