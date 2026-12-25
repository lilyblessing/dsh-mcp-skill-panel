/**
 * 语义甲核心原语：启动时把全部 MCP server 一次性挂到官方 `ctx.mcpManager`（常驻、模型不可见由 restrict 兜），
 * 不再靠 loader 行 `update({disabled})` 启停。本模块只做「配置抽取 + 批量 register/一次性卸载」，
 * 与 server 的发现来源（loader entry / preset 行）解耦，便于在 0.3.0 harness 单测。
 */
import type { Context } from '@deepseek-ai/cordis'

const COPY_FIELDS = ['transport','command','args','env','cwd','url','headers','startupTimeoutMs','toolCallTimeoutMs','closeTimeoutMs','reconnect','oauth'] as const

/** 从 loader entry / preset 行的 config 抽出 mcpManager 需要的连接字段（保守映射：只搬白名单字段）。 */
export function managedEntryFromConfig(cfg: unknown): Record<string, unknown> | undefined {
  if (cfg === null || typeof cfg !== 'object') return undefined
  const src = cfg as Record<string, unknown>
  const out: Record<string, unknown> = {}
  for (const k of COPY_FIELDS) if (k in src) out[k] = src[k]
  if (out.transport !== 'stdio' && out.transport !== 'streamable-http') return undefined
  return out
}

export interface MountSpec { name: string; entry: Record<string, unknown> }

/** 语义甲 Phase2：单 server 挂载，返回其 dispose（供闲置卸载 + 重挂）。 */
export async function mountOneServer(ctx: Context, name: string, entry: Record<string, unknown>): Promise<() => unknown> {
  const mgr = (ctx as unknown as { mcpManager?: ManagerLike }).mcpManager
  if (!mgr) throw new Error('mcpManager 不可用')
  const d = await mgr.register(name, entry)
  return typeof d === 'function' ? (d as () => unknown) : () => {}
}

interface ManagerLike { register(name: string, entry: unknown): Promise<() => void> | (() => void) }

/** 批量挂载；返回一次性卸载器（逆序 dispose）。单个失败不影响其它 server。 */
export async function mountAllViaManager(ctx: Context, servers: readonly MountSpec[]): Promise<() => Promise<void>> {
  const mgr = (ctx as unknown as { mcpManager?: ManagerLike }).mcpManager
  if (!mgr) return async () => {}
  const disposers: Array<() => unknown> = []
  for (const s of servers) {
    try { const d = await mgr.register(s.name, s.entry); if (typeof d === 'function') disposers.push(d as () => unknown) }
    catch { /* 单 server 失败不阻断 */ }
  }
  return async () => { for (let i = disposers.length - 1; i >= 0; i--) { try { await disposers[i]() } catch { /* ignore */ } } }
}