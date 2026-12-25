/**
 * 中间层「工具是否对某次装配隐藏」的纯判定核心 + 官方 L1 loader 放行口径。
 *
 * 语义甲（DSH 0.3.0）：实际隐藏由 `agent-hide.ts` 的 `restrict({deny: mcp__*})` 执行；
 * 本模块只保留 `hiddenForAssembly`（agent-hide / index 复用）及其工具名小助手。
 * 注意：不豁免 `mcp__<server>__load_tools`。官方 toolLoading:on-demand 的 L1 loader 也是 mcp__*；
 * 放行它会让模型加载出不经过 restrict 的工具（agent 自身作用域不受 deny），破坏零声明面。
 * 旧的装配过滤 / SDK 段遮蔽 / definitions 遮蔽 / 直调守卫（installMcpVisibilityFilter）已随语义甲移除。
 */
import { CONTROL_TOOL_NAMES } from './mcpcall'

const MCP_TOOL_PREFIX = 'mcp__'

/** 从完整 tool name 解析 server 段（与 catalog.serverOfMcp 一致，零依赖）。 */
function serverOfMcp(name: string): string | null {
  if (!name.startsWith(MCP_TOOL_PREFIX)) return null
  const rest = name.slice(MCP_TOOL_PREFIX.length)
  const at = rest.indexOf('__')
  if (at < 0) return null
  return rest.slice(0, at)
}

/** mcp__ 工具按 server 可见性的隐藏判定（畸形名保守返回 false）。 */
function hiddenByServerVisibility(name: string, visibility: ReadonlyMap<string, boolean>): boolean {
  const server = serverOfMcp(name)
  if (server === null) return false
  return !(visibility.get(server) ?? true)
}

/** 一次装配的中间层判定：是否生效 + 是否隐藏全部 MCP server。 */
export interface AssemblyGate {
  on: boolean
  hideAll: boolean
}

/** 判定核心。放行顺序：非 mcp__ → 控制工具 → gate 未开 → hideAll 或服务不可见。 */
export function hiddenForAssembly(
  name: string,
  gate: AssemblyGate,
  visibility: ReadonlyMap<string, boolean>,
): boolean {
  if (!name.startsWith(MCP_TOOL_PREFIX)) return false
  if (CONTROL_TOOL_NAMES.has(name)) return false
  if (!gate.on) return false
  if (gate.hideAll) return true
  return hiddenByServerVisibility(name, visibility)
}