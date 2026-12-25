/**
 * 语义甲核心原语：启动时把全部 MCP server 一次性挂到官方 `ctx.mcpManager`（常驻、模型不可见由 restrict 兜），
 * 不再靠 loader 行 `update({disabled})` 启停。本模块只做「配置抽取 + 批量 register/一次性卸载」，
 * 与 server 的发现来源（loader entry / preset 行）解耦，便于在 0.3.0 harness 单测。
 */
import type { Context } from '@deepseek-ai/cordis';
/** 从 loader entry / preset 行的 config 抽出 mcpManager 需要的连接字段（保守映射：只搬白名单字段）。 */
export declare function managedEntryFromConfig(cfg: unknown): Record<string, unknown> | undefined;
export interface MountSpec {
    name: string;
    entry: Record<string, unknown>;
}
/** 语义甲 Phase2：单 server 挂载，返回其 dispose（供闲置卸载 + 重挂）。 */
export declare function mountOneServer(ctx: Context, name: string, entry: Record<string, unknown>): Promise<() => unknown>;
/** 批量挂载；返回一次性卸载器（逆序 dispose）。单个失败不影响其它 server。 */
export declare function mountAllViaManager(ctx: Context, servers: readonly MountSpec[]): Promise<() => Promise<void>>;
