# 方案 D 落地改造计划 + 回滚手册（2026-12-22）

> 目标：把 dsh-mcp-skill-panel 从「prompt 事后重渲染 + 带 parent 的内层派发 + loader 开关 + preset 物化」这套**脆弱内部钩子**，改为**方案 D**：
> 官方 mcp-client eager 挂载 + 每 agent `ctx.tools.restrict({deny})` 真隐藏 + `dsh_mcp_call` 用**无 agent** 直派。
> 保住 top_K 细粒度披露与真零声明，同时让 Auto-Review 的 `missing or ambiguous` 冲突消失，且全走公开 API。

## 0. 背景与已验证前提（0.3.0-rc.4 隔离环境实测，.subagent/dsh030-a-test）
- Claim1 ✅：agent 作用域 `restrict({deny:[mcp…]})` 后 `getAll(agent)` 里 mcp 工具归零、其余工具保留。
- Claim2 ✅：对同一被 limit 的 mcp 工具用**无 agent** `ctx.tools.execute({calls,signal})` 派发，工具本体执行成功。
- Claim3 ✅：无 agent 派发时 pre-execute 里 `exec.agent===undefined`，AR（`dsh-experimental-auto-review/lib/index.js:571-572` 首行守卫）走 `next()` 跳过，旧 shim 的 `missing or ambiguous` 不触发。
- 版本差异（为何现在不能在本机实测）：本机实装 0.2.3-alpha.2 的 `ctx.tools` **只有 register/restrict/guard/get，没有 getAll**；0.3.0 才补齐 `getAll(scope)`。故 D 的枚举/隐藏逻辑必须在 0.3.0 跑。插件 node_modules 是 junction 自 `~/.dsh/profiles/web/node_modules`，**升级 dsh 后 `npm run setup` + typecheck 自动切到 0.3.0 API**。

## 1. 回滚手册（动手前先读）
- 回滚点：git HEAD `d25eb3b`（分支 `preadapt/0.2.3-alpha.2`）。任何改动前 `git status` 须干净。
- 一键回滚：`git -C dsh-mcp-skill-panel stash -u` 或 `git reset --hard d25eb3b`（丢弃未提交改动）；已提交则 `git revert <sha>`。
- 部署侧回滚：本插件经 `~/.dsh/profiles/web/node_modules` link 到 `.deploy/dsh-mcp-skill-panel`；回滚后需重新 build 并重启 dsh 才生效（预设 bundle `dsh-preset-standard-mcp` 的 disabled 标志由面板控制，不在本次改动内）。
- 安全原则：本次只改 **src + docs**，不动运行配置 / 预设 / `~/.dsh`；不 `Remove-Item -Recurse`（删除走 `.backup-deleted\`）。

## 2. 变更点（file:line，按依赖顺序）
### 2.1 连接层：官方 mcp-client eager 挂载（替代 loader.resolve 开关 + preset 物化）
- 现状内部钩子：`loader.resolve(id).update({disabled})` 启停（index.ts:15 / pending.ts:45,67,148 / project-mcp.ts:203 / routes.ts:196 / standing-rows.ts:8）；启动早期把意图 materialize 到 preset 文件（index.ts:616 / filter.ts:717 / preset.ts:388,408,421）。
- 改法：服务器增删启停改为 `ctx.mcpManager.register(name, entry)` / disposer（0.3.0 `@deepseek-ai/dsh-mcp-manager`，公共 API；重名/非法抛错、移除 await unmount）。`toolLoading:'eager'`（D 不靠官方 on-demand）。配置写入仍只走 Settings Remote（manager 无写方法）。
- 风险：mcpManager 生命周期与面板「新会话生效」语义要对齐；建议保留面板 UI 层，仅把后端从 loader 换成 mcpManager。

### 2.2 隐藏层：每 agent restrict（替代 prompt 事后重渲染）
- 现状内部钩子（filter.ts：733 行）：`system-prompt/assemble` 里逐字重渲染 `tools:sdk` 段（filter.ts:36,205,214,251,407,444,456,474）、`mcp-resource-servers` 段（256,412,491,501）、`sdkSchemas` 裁剪（35-50,167-174）；`tools/pre-execute` 的 T2′ 直调拦截（59,698,700）。
- 改法（见 `src/option-d-core.ts`）：用一个 `inject:['tools']` 的插件作用域，对每个 agent `createScope(ctx, agent)` → `scope.ctx.tools.restrict({deny: 该 agent 应隐藏的全部 mcp__ 名})`；`agent/disposed` 事件里 `scope.dispose()`。**一条 API 替掉上面整段**（被 limit 工具 reads-as-absent → 不进 getAll(agent)、不进 PTC SDK、guidance 不渲染）。
- 保留：catalog/top_K 数据源改 `probe()` / `mcpManager.list()` 快照（永不进提示词）；工具级禁用/项目级/预算/按模型路由在 `dsh_mcp_search`/`dsh_mcp_call` 内部按 catalog 过滤实现（模型侧已无原始工具，语义更集中）。
- 风险：deny 名单须随 catalog 变化重建 scope（工具增减时 dispose 旧 scope、重建 restrict）；`restrict` 必须在 agent 作用域调用（unscoped 抛错）。

### 2.3 派发层：无 agent 直派（替代带 parent 的内层派发 + AR shim）
- 现状：`src/inner-exec.ts`（123 行）`dispatchInner` 用 `ToolExecutionPipeline.prepare/dispatch/complete`，mcpcall.ts 4 个站点（610,716,790,1174）传入 `agent` 且 origin 时加 `parent`（621,725,799,1183）。`parent` 是为绕 PTC 折叠谓词与 AR，但正是 `missing or ambiguous` 的病根。
- 改法：改调 `dispatchNoAgent(ctx.tools, call, signal)`（option-d-core.ts），**不传 agent、不传 parent**。工具本体照跑（Claim2 实测），AR 因 `agent===undefined` 跳过（Claim3 实测）。
- 风险（必须注意）：4 个站点当前用 `view!.tools`（视图作用域，来自 `collectToolViews`/gateway.ts），不是根 `ctx.tools`。无 agent 直派要么在**根** tools 上执行（需确认 mcp 工具在根注册可见），要么在对应 view 的 tools 上 unscoped 执行——**这点强耦合视图层，需升级后在真实 profile 实测确认根/视图选择**，不要盲改。

### 2.4 配套：删除的 shim 与可观测
- 可删：`tools/pre-execute` 里的 T2′ parent 判别分支、AR `missing/ambiguous` shim、`tools:sdk`/`mcp-resource-servers` 重渲染。
- 需保留并改造：`dsh_mcp_search` 四档（空=server 清单 / server=X=摘要 / query=topK / 全局）不变，仅换 catalog 来源；`dsh_mcp_call` 派发换 no-agent。

## 3. 验证计划（升级 dsh 到 0.3.0 后）
1. `npm run setup`（junction 0.3.0 闭包）→ `npm run typecheck` 必须绿。
2. `npm run build` → `npm run verify`。
3. 新增 `scripts/selftest-option-d.mjs`：隔离 cordis 上下文跑 Claim1/2/3（参照 .subagent/dsh030-a-test/test-d.mjs、test-ar.mjs）。
4. 真实 profile dry-run：备用实例 + 快照比对（禁与 live 共用可写面），验证 (a) 模型工具列表无 mcp__、(b) dsh_mcp_call 真调通、(c) 真 AR 不报 missing/ambiguous、(d) 现有 selftest:rowconfig/mcp/pending/inner 全绿。
5. 通过后再切换默认。分阶段：先加 config 开关 `backend: 'restrict' | 'legacy'`，默认 legacy，实测绿后改默认。

## 4. 明确的取舍（用户需确认）
- 无 agent 直派 → 内层 mcp 调用不进会话的嵌套 tool-call 日志/UI（只外层 dsh_mcp_call 显示）。这是保 top_K 的唯一代价。
- 若要恢复嵌套展示就得带 agent，那会把 AR 冲突请回来。