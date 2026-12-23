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
import type { Context } from '@deepseek-ai/cordis';
import type { Agent } from '@deepseek-ai/dsh-agent';
export interface HideGate {
    on: boolean;
    hideAll: boolean;
}
export interface AgentHideOptions {
    gateFor: (agent: Agent | undefined) => HideGate;
    buildVisibility: () => ReadonlyMap<string, boolean>;
    isHidden: (name: string, gate: HideGate, visibility: ReadonlyMap<string, boolean>) => boolean;
}
/** 计算对某 scope key 应 deny 的 mcp 工具名（读取该 scope 未限制时的全量工具）。 */
export declare function computeAgentDeny(ctx: Context, scopeKey: object, opts: AgentHideOptions, agent: Agent | undefined): string[];
/** 对单个 agent 施加隐藏；返回释放器与本次 deny 名单。dispose 撤销该 scope 上的 restrict。 */
export declare function applyAgentHide(ctx: Context, agent: Agent | undefined, opts: AgentHideOptions): {
    dispose: () => void;
    deny: string[];
};
/**
 * 装进插件：监听 agent/created · agent/disposed · tools/change，为每个 agent 建 scope + restrict，
 * server/gate 变化时重建。返回整体释放器。
 *
 * 注意（DSH 0.3.0）：`tools.restrict()` 走 `ScopedLayers.effect()`，**施加与撤销都会同步 emit
 * `tools/change`**（dsh-scope `effect()` 的 onChange）。若在 `tools/change` 监听里无条件重建
 * scope + restrict，就会自触发成无限循环：每轮 `createScope` 新建一个 scope fiber，fiber 永远
 * 堆积，且每次 `internal/plugin` / `internal/status` 都触发 experimental-inspector 全量快照
 * → 内存线性飙升、CPU 打满、界面卡死（实测 3 分钟 11 万+ scope fiber / 3GB+ 堆）。
 *
 * 因此这里用两道闸：
 *  1. **幂等**：先用临时 scope key 读「当前应 deny 的名单」，与上次已施加的名单逐项相同就跳过，
 *     不重建 scope、不调用 restrict（自己 restrict 产生的 change 回来时命中这条直接返回）；
 *  2. **排队重入**：施加/撤销期间同步到达的 `tools/change` 只记入队列，等当前这轮结束后再统一
 *     补算一次，避免递归与事件风暴。
 */
export declare function installAgentRestrictHide(ctx: Context, opts: AgentHideOptions): () => void;
