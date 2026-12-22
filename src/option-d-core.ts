/**
 * 方案 D 核心引擎（面向 DSH 0.3.0 的 ctx.tools API）。
 *
 * 把「按 agent 真隐藏 MCP 工具」与「无 agent 直派一次工具调用」抽成两个可复用函数，
 * 供 filter/index/mcpcall 的改造统一调用。设计依据见 docs/option-d-2026-12-22-plan.md。
 *
 * 已在 0.3.0-rc.4 隔离环境原型验证（.subagent/dsh030-a-test/test-d.mjs、test-ar.mjs）：
 *  - restrict deny 后 getAll(agent) 里 mcp 工具归零、其余保留；
 *  - 对被 limit 的 mcp 工具用无 agent execute 派发，工具本体执行成功；
 *  - 无 agent 派发时 AR（index.js:571-572 首行守卫 agent===undefined）走 next() 跳过。
 *
 * 本模块**刻意不 import 任何 @deepseek-ai/**，只用结构化最小接口：
 * 这样在仓库当前 junction 的 0.2.3-alpha.2 类型面（无 getAll）下也能通过 typecheck，
 * 升级到 0.3.0 后无需改动即可用。
 */

export interface OptionDToolCall {
  id: string
  name: string
  /** 原始 JSON 字符串（与 ToolCallBlock.arguments 一致）。 */
  arguments: string
}

/** 只含 D 所需子集的 tools 结构面（scope.ctx.tools 或 ctx.tools 均可传入）。 */
export interface OptionDTools {
  getAll(scope?: unknown): readonly { name: string }[]
  restrict(filter: OptionDRestriction): () => void
  execute(input: OptionDExecInput): Promise<OptionDBatchResult>
}

export interface OptionDRestriction {
  readonly allow?: readonly string[]
  readonly deny?: readonly string[]
}

export interface OptionDExecInput {
  readonly calls: readonly { readonly type: 'tool-call'; readonly id: string; readonly name: string; readonly arguments: string }[]
  readonly signal: AbortSignal
  /** 显式省略=无 agent 直派；D 路径永不带 agent/parent。 */
  readonly agent?: unknown
}

export interface OptionDBatchResult {
  readonly results?: readonly { readonly callId?: string; readonly result?: unknown }[]
}

/**
 * 在给定作用域（**必须是 agent 作用域的 tools**）把指定前缀的继承工具对模型隐藏。
 * 默认前缀 `mcp__`。返回解除器（dispose 该 scope 时调用即可）。
 *
 * 注意：`scopeTools` 应取自 `createScope(ctx, agent).ctx.tools`；在 unscoped ctx 上调用会抛错（restrict 语义）。
 */
export function hideInheritedByPrefix(scopeTools: Pick<OptionDTools, 'getAll' | 'restrict'>, prefix = 'mcp__'): () => void {
  const names = scopeTools.getAll().map((t) => t.name).filter((n) => n.startsWith(prefix))
  if (names.length === 0) return () => {}
  return scopeTools.restrict({ deny: names })
}

/** 按**显式名字**隐藏（当 catalog 已给出该 agent 应隐藏的 mcp 名时用，避免依赖 getAll）。 */
export function hideByNames(scopeTools: Pick<OptionDTools, 'restrict'>, names: readonly string[]): () => void {
  if (names.length === 0) return () => {}
  return scopeTools.restrict({ deny: names })
}

/**
 * 无 agent 直派一次工具调用：不传 agent/parent，绕开 per-agent restrict 与 Auto-Review 的 PTC-start 校验。
 * @returns 该次调用的 result（工具返回体），无结果时 undefined。
 */
export async function dispatchNoAgent(tools: Pick<OptionDTools, 'execute'>, call: OptionDToolCall, signal: AbortSignal): Promise<unknown> {
  const batch = await tools.execute({ calls: [{ type: 'tool-call', id: call.id, name: call.name, arguments: call.arguments }], signal })
  return batch.results?.[0]?.result
}