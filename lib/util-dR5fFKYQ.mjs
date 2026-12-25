//#region src/util.ts
/** 把未知错误投影为可读字符串（日志与 HTTP 错误响应）。 */
function messageOf(error) {
	return error instanceof Error ? error.message : String(error);
}
/**
* cordis 4.2 起根上下文改由该全局 Symbol 暴露（等价 `Context.root`）。
* 用 `Symbol.for` 而非 import，保证跨多份 cordis 副本也能命中。
*/
const CORDIS_ROOT_KEY = Symbol.for("cordis.root");
/**
* 取根上下文。
*
* cordis 4.2 移除了 `ctx.root` 这个普通属性：插件 fiber 内直接读会落进 service 代理的
* 注入校验并抛 `cannot get property "root" without inject`（root 不是可注入服务，
* 声明 inject: ['root'] 也修不了），必须走 Symbol。
* 旧版（<= 4.0.x）没有该 Symbol，回退读 `ctx.root`；两代都拿不到时退回自身 ctx。
*/
function rootContext(ctx) {
	const viaSymbol = ctx[CORDIS_ROOT_KEY];
	if (viaSymbol) return viaSymbol;
	try {
		return ctx.root ?? ctx;
	} catch {
		return ctx;
	}
}
/**
* 取「根 agent」列表。
*
* DSH 0.2.3-alpha.2 起 `AgentRegistry.roots()` 被移除（dsh-agent 类型里全文已无 roots，
* 只剩 `get(id)` 与 `list()`），而面板多处需要"根会话 agent"。
* 旧版走 `roots()`；新版回退 `list()`。两代都失败时返回空数组（调用方本就有空值分支）。
*/
function agentRoots(ctx) {
	const registry = ctx.agents;
	if (!registry) return [];
	if (typeof registry.roots === "function") try {
		return registry.roots();
	} catch {}
	if (typeof registry.list === "function") try {
		return registry.list();
	} catch {
		return [];
	}
	return [];
}
/** 取当前装配上下文里会话工作区 cwd（缺失/非字符串返回 undefined）。 */
function sessionWorkspaceOf(context) {
	const cwd = context?.agent?.session?.header?.cwd;
	return typeof cwd === "string" ? cwd : void 0;
}
/** 注册常开的 system-prompt/assemble 过滤：统一 cwd 抽取与 tools 数组守卫。 */
function installAssembleFilter(ctx, effectName, filter) {
	return ctx.effect(() => rootContext(ctx).on("system-prompt/assemble", (assembly, context, next) => {
		if (assembly && Array.isArray(assembly.tools)) filter(assembly, sessionWorkspaceOf(context));
		return next();
	}), effectName);
}
//#endregion
export { rootContext as i, installAssembleFilter as n, messageOf as r, agentRoots as t };
