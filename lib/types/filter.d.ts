/** 一次装配的中间层判定：是否生效 + 是否隐藏全部 MCP server。 */
export interface AssemblyGate {
    on: boolean;
    hideAll: boolean;
}
/** 判定核心。放行顺序：非 mcp__ → 控制工具 → gate 未开 → hideAll 或服务不可见。 */
export declare function hiddenForAssembly(name: string, gate: AssemblyGate, visibility: ReadonlyMap<string, boolean>): boolean;
