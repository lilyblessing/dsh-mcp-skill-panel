import { a as setStateAiOwner, c as stateIdleUnload, f as writeState, i as readStateStatus, l as stateMiddleLayerHides, n as clearStateAiOwner, o as stateApplyMode, r as readState, s as stateAutoManageByRoute, t as STATE_DIR, u as stateToolBudget } from "./state-BTnm19dU.mjs";
import { A as snapshotFromSchemas, C as projectServerOwner, D as loadCatalog, E as scanWorkspaceMcp, O as saveCatalog, S as projectServerName, T as remountWorkspace, _ as resolveToolBulkTargets, a as createMcpCallController, b as getActiveWorkspace, c as inventoryTraceDiag, d as normalizeArguments, f as normalizeToolName, g as loadDisabledTools, h as isToolDisabled, i as buildSummaryHeader, k as serverOfMcp, m as installToolDisableFilter, n as MCP_CALL_TOOL, o as gatewayCall, p as disabledToolsOf, r as MCP_SEARCH_TOOL, s as installMcpControlTools, t as CONTROL_TOOL_NAMES, u as msgOf, v as setToolDisabled, w as rebuildOwnersFromState, x as installProjectMcp, y as setToolsDisabledBulk } from "./mcpcall-ChGrNfMD.mjs";
import { i as rootContext, r as messageOf, t as agentRoots } from "./util-dR5fFKYQ.mjs";
import { i as parseMcpServersJson, s as serversToPatchYaml } from "./mcp-convert-HlZes4zr.mjs";
import { a as serverNameOf, n as isOfficialManagerServerEntry, r as mcpEntryConfig, t as isMcpEntry } from "./mcp-entry-C-nY9EoX.mjs";
import { a as parsePresetMcpText, i as listPresetMcpRows, n as findPresetRowByServerName, o as presetConfigOf, r as isPresetDeclarationRow, s as presetDeclarationRowIdForRow, t as findPresetRowByEntryId } from "./preset-mcp-D7DE2fCz.mjs";
import Schema from "@deepseek-ai/schemastery";
import { interpolate } from "@deepseek-ai/cordis-plugin-loader";
import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { homedir } from "node:os";
import { dirname, join, parse } from "node:path";
import * as agentPresets from "@deepseek-ai/dsh-agent-preset-registry";
import { scopeOf } from "@deepseek-ai/dsh-scope";
import { StringDecoder } from "node:string_decoder";
//#region src/filter.ts
/**
* 中间层「工具是否对某次装配隐藏」的纯判定核心 + 官方 L1 loader 放行口径。
*
* 语义甲（DSH 0.3.0）：实际隐藏由 `agent-hide.ts` 的 `restrict({deny: mcp__*})` 执行；
* 本模块只保留 `hiddenForAssembly`（agent-hide / index 复用）及其工具名小助手。
* 注意：不豁免 `mcp__<server>__load_tools`。官方 toolLoading:on-demand 的 L1 loader 也是 mcp__*；
* 放行它会让模型加载出不经过 restrict 的工具（agent 自身作用域不受 deny），破坏零声明面。
* 旧的装配过滤 / SDK 段遮蔽 / definitions 遮蔽 / 直调守卫（installMcpVisibilityFilter）已随语义甲移除。
*/
const MCP_TOOL_PREFIX = "mcp__";
/** mcp__ 工具按 server 可见性的隐藏判定（畸形名保守返回 false）。 */
function hiddenByServerVisibility(name, visibility) {
	const server = serverOfMcp(name);
	if (server === null) return false;
	return !(visibility.get(server) ?? true);
}
/** 判定核心。放行顺序：非 mcp__ → 控制工具 → gate 未开 → hideAll 或服务不可见。 */
function hiddenForAssembly(name, gate, visibility) {
	if (!name.startsWith(MCP_TOOL_PREFIX)) return false;
	if (CONTROL_TOOL_NAMES.has(name)) return false;
	if (!gate.on) return false;
	if (gate.hideAll) return true;
	return hiddenByServerVisibility(name, visibility);
}
//#endregion
//#region src/agent-hide.ts
/**
* 计算某 agent 应 deny 的 mcp 工具名。
* 从插件根 ctx 的无作用域（undefined）视图读全量注册基线：它包含全局与各预设根的
* 继承工具，但不受任何单个 agent 的 restrict 影响，因此对账可重复执行且结果稳定。
*/
function computeAgentDeny(ctx, opts, agent) {
	const gate = opts.gateFor(agent);
	if (!gate.on) return [];
	const visibility = opts.buildVisibility();
	return ctx.tools.getAll(void 0).map((t) => t.name).filter((n) => opts.isHidden(n, gate, visibility));
}
/** 对单个 agent 施加 deny（空名单不调用 restrict；返回精确 disposer 与名单）。 */
function restrictAgent(agent, deny) {
	if (deny.length === 0) return {
		dispose: () => {},
		deny
	};
	const dispose = agent.ctx.tools.restrict({ deny });
	return {
		dispose: typeof dispose === "function" ? dispose : () => {},
		deny
	};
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
function installAgentRestrictHide(ctx, opts) {
	const entries = /* @__PURE__ */ new Map();
	const agents = /* @__PURE__ */ new Set();
	let draining = false;
	/** null = 全量对账（tools/change）；Agent = 只处理该 agent。 */
	const queue = [];
	const sameDeny = (a, b) => a.length === b.length && a.every((name, i) => name === b[i]);
	const ensure = (agent) => {
		let nextDeny;
		try {
			nextDeny = computeAgentDeny(ctx, opts, agent);
		} catch {
			return;
		}
		const prev = entries.get(agent);
		if (prev !== void 0 && sameDeny(prev.deny, nextDeny)) return;
		if (prev !== void 0) {
			entries.delete(agent);
			try {
				prev.dispose();
			} catch {}
		}
		if (nextDeny.length === 0) return;
		try {
			entries.set(agent, restrictAgent(agent, nextDeny));
		} catch {}
	};
	const drain = () => {
		if (draining) return;
		draining = true;
		try {
			while (queue.length > 0) {
				const batch = queue.splice(0);
				for (const item of batch) if (item === null) for (const a of [...agents]) ensure(a);
				else if (agents.has(item)) ensure(item);
			}
		} finally {
			draining = false;
		}
	};
	const enqueue = (agent) => {
		queue.push(agent);
		drain();
	};
	const ev = ctx;
	const offCreated = ev.on("agent/created", (p) => {
		const a = p.agent;
		agents.add(a);
		enqueue(a);
	});
	const offDisposed = ev.on("agent/disposed", (p) => {
		const a = p.agent;
		agents.delete(a);
		const prev = entries.get(a);
		entries.delete(a);
		try {
			prev?.dispose();
		} catch {}
	});
	const offTools = ev.on("tools/change", () => enqueue(null));
	try {
		const registry = ctx.agents;
		for (const a of registry.list()) {
			if (agents.has(a)) continue;
			agents.add(a);
			enqueue(a);
		}
	} catch {}
	return () => {
		offCreated();
		offDisposed();
		offTools();
		const owned = [...entries.values()];
		entries.clear();
		agents.clear();
		queue.length = 0;
		for (const e of owned) try {
			e.dispose();
		} catch {}
	};
}
//#endregion
//#region src/standing-rows.ts
/**
* `@deepseek-ai/dsh-agent-preset-registry` 的读取面。全部可选：
* - 0.2.0-rc.2 及更早宿主：模块级导出 livePresetMounts/standingMountFor；
* - 0.2.1-rc.2 起：模块级导出被移除，走下方 registryInstance（实例级）。
* 两条路都不可用时面板降级为 0.5.6 行为（可见性不过滤、开关只记意图），不崩。
*/
const api = agentPresets;
let registryInstance;
/** 由插件入口（index.ts apply）注入宿主 registry 实例；0.2.0- 老宿主可不调。 */
function bindAgentPresetRegistry(instance) {
	registryInstance = instance !== null && typeof instance === "object" ? instance : void 0;
}
/** 诊断快照（/debug standingDiag 用；不参与任何逻辑判断）。 */
let diag = {
	apiAvailable: false,
	apiError: null,
	apiVia: "none",
	mountsSeen: 0,
	lastPresetIds: [],
	lastRowCount: 0
};
/**
* 全进程所有 preset 的 standing 挂载（**无 agent 参数**，装配同步路径也可用）。
* 三段式：0.2.1-rc.2 实例级 generations → 0.2.0- 模块级 livePresetMounts → 降级 []。
* 过滤掉没有 tree / tree 无 entries() 的项（防御畸形挂载）。
*/
function presetMounts() {
	if (registryInstance?.generations instanceof Map) try {
		const out = [];
		for (const [scopeKey, gen] of registryInstance.generations) {
			const tree = gen?.mount?.tree;
			if (!tree || typeof tree.entries !== "function") continue;
			out.push({
				presetId: gen?.mount?.presetId,
				tree,
				scopeKey
			});
		}
		diag = {
			...diag,
			apiAvailable: true,
			apiError: null,
			apiVia: "registryGenerations",
			mountsSeen: out.length,
			lastPresetIds: out.map((m) => String(m.presetId ?? ""))
		};
		return out;
	} catch (error) {
		diag = {
			...diag,
			apiAvailable: true,
			apiError: messageOf(error)
		};
	}
	if (typeof api.livePresetMounts === "function") try {
		const raw = api.livePresetMounts();
		const out = [];
		for (const m of Array.isArray(raw) ? raw : []) {
			const tree = m?.tree;
			if (!tree || typeof tree.entries !== "function") continue;
			out.push(m);
		}
		diag = {
			...diag,
			apiAvailable: true,
			apiError: null,
			apiVia: "livePresetMounts",
			mountsSeen: out.length,
			lastPresetIds: out.map((m) => String(m.presetId ?? ""))
		};
		return out;
	} catch (error) {
		diag = {
			...diag,
			apiAvailable: true,
			apiError: messageOf(error)
		};
		return [];
	}
	diag = {
		...diag,
		apiAvailable: false,
		apiVia: "none",
		apiError: "no registry access: agentPresets service not bound and livePresetMounts not exported",
		mountsSeen: 0,
		lastPresetIds: []
	};
	return [];
}
/**
* 当前所有已挂载预设根作用域 key。catalog 采集必须看这些未加 per-agent 限制的视图
* （routine snapshot 若借用某个 agent 的 key，会被 restrict deny 得一条 mcp 也采不到）。
*/
function presetScopeKeys() {
	const out = [];
	for (const m of presetMounts()) if (m.scopeKey !== void 0 && typeof m.scopeKey === "object") out.push(m.scopeKey);
	return out;
}
/** 遍历 standing 挂载树里的全部 entry（查询时可注入已取出的 mounts）。 */
function* standingEntries(mounts = presetMounts()) {
	for (const mount of mounts) for (const entry of safeEntries(mount.tree)) yield entry;
}
/**
* 在 standing 树里按 serverName 找 MCP 行。先遍历 `livePresetMounts()`；
* 无挂载且给了 agentCtx 时再用 `standingMountFor(agentCtx)` 兜一次
* （带 agent 的调用方更精确，但不依赖它——RC.4 会话无挂载时为 undefined）。
* 命中规则与 loader 侧一致（isMcpEntry + serverNameOf），两条路径同语义。
*/
function findStandingEntryByServer(serverName, agentCtx) {
	const mounts = presetMounts();
	if (mounts.length === 0 && agentCtx !== void 0 && typeof api.standingMountFor === "function") try {
		const mount = api.standingMountFor(agentCtx);
		if (mount?.tree && typeof mount.tree.entries === "function") mounts.push(mount);
	} catch {}
	if (mounts.length === 0 && agentCtx !== void 0 && registryInstance && typeof registryInstance.generationFor === "function") try {
		const gen = registryInstance.generationFor(agentCtx);
		const tree = gen?.mount?.tree;
		if (tree && typeof tree.entries === "function") mounts.push({
			presetId: gen?.mount?.presetId,
			tree
		});
	} catch {}
	for (const entry of standingEntries(mounts)) {
		if (!isMcpEntry(entry)) continue;
		if (serverNameOf(entry) === serverName) return entry;
	}
}
/**
* 在 standing 树里按行 id 找行（toggleMcp 直传 entryId 时用）。
*
* 0.1.7 两种 id 形态都接受：`entry.id` 是绝对 id（`<owner entry id>:<rowId>`），
* 而 `compositionInventory()` / 面板 / state.json 给的是**相对** id（如
* `mcp-filesystem`，见 registry mountedCompositionRows 剥前缀处）。形态变更后
* 句柄不再失联，也兼容 state.json 里的历史长 id。
*/
function findStandingEntryById(entryId) {
	if (entryId.length === 0) return void 0;
	for (const entry of standingEntries()) if (String(entry.id) === entryId || String(entry.options.id) === entryId) return entry;
}
/** 全部 standing MCP 行（可见性层用：需同时覆盖 open 与 closed 两种行）。 */
function standingMcpEntries() {
	const out = [];
	for (const entry of standingEntries()) {
		if (!isMcpEntry(entry)) continue;
		out.push(entry);
	}
	diag = {
		...diag,
		lastRowCount: out.length
	};
	return out;
}
/**
* 全部**已安装**的 MCP server（含用户关闭的），供 mcp_search 列能力表。
*
* 与 `standingMcpEntries()` 的差别：这里只要"配置里存在这一行"就算已安装，
* 不要求它有运行实例 —— 这正是 rc.8 语义里「关着的 server 仍应可被检索到」的落点
* （0.5.7 之前关掉的行既不在 loader 也不在 catalog，模型完全看不到它存在）。
*/
function installedMcpRows() {
	const out = [];
	for (const entry of standingMcpEntries()) out.push({
		serverName: serverNameOf(entry),
		entryId: String(entry.id),
		open: entry.disabled !== true,
		hasEntry: true
	});
	out.sort((a, b) => a.serverName.localeCompare(b.serverName));
	return out;
}
/** entries() 迭代器防御：挂载途中树可能重建，抛错时按空树处理并记诊断。 */
function safeEntries(tree) {
	if (!tree) return [];
	try {
		const it = tree.entries();
		return Array.isArray(it) ? it : [...it];
	} catch (error) {
		diag = {
			...diag,
			apiError: messageOf(error)
		};
		return [];
	}
}
/** /debug 诊断读数（只读快照，外部改不到内部状态）。 */
function standingDiag() {
	return { ...diag };
}
//#endregion
//#region src/gateway.ts
/** 网关行 entryId 前缀（连字符；冒号是 EntryTree.sep 不可用，见 B4）。 */
const GATEWAY_ENTRY_PREFIX = "gw-mcp-";
/** 网关行 entryId ↔ serverName 双向映射（B4 三键落字）。 */
function gatewayEntryId(serverName) {
	return `${GATEWAY_ENTRY_PREFIX}${serverName}`;
}
function gatewayServerOfEntryId(entryId) {
	if (!entryId.startsWith("gw-mcp-")) return null;
	return entryId.slice(7);
}
/** 空网关态。 */
function createGatewayState() {
	return {
		restrictDisposers: [],
		mounts: /* @__PURE__ */ new Map(),
		entryIds: /* @__PURE__ */ new Map(),
		lastCheck: null,
		syncing: false
	};
}
/**
* 子 scope 视野隔离：在给定 tools 服务上 deny 除双工具外的全部继承 `mcp__*` 名。
* deny 表调用方传入（动态表：`view(standingKey).visible` 快照，见 MVT-5 R3-2）。
* 未知名按 dsh-tools 语义抛错——调用方须只传已知 global 名（MVT-4 R2-2）。
*/
function isolateChildScope(childTools, inheritMcpNames) {
	return childTools.restrict({ deny: [...inheritMcpNames] });
}
/**
* open 行网关挂载决策（纯逻辑，可自测）：
* - preset 行缺失/不可挂载（config undefined）→ 'skip'（回退旧直通语义）；
* - preset 行 disabled → 'skip'（拒绝语义归 gatewayCall，前置已判定）；
* - loader 已有同名 server 行（官方行/项目行/global 行启用中，网关让路）→ 'skip-official'
*  （B3：rc.1 下 standing 行不在 loader.entries，判据=loader 同 serverName 行存在；
*   standing 行与网关行是否同 scope 抛错互斥未经现网实证，不假设——让路即不建第二实例）；
* - 已有同名 mount → 'reuse'（防 #3984 `already in use` / #4798 重复注册）；
* - 否则 'mount'。
*/
function decideMount(serverName, presetConfig, presetDisabled, mounted, hasLoaderRow = false) {
	if (!presetConfig) return "skip";
	if (presetDisabled) return "skip";
	if (hasLoaderRow) return "skip-official";
	if (mounted.has(serverName)) return "reuse";
	return "mount";
}
/**
* 网关自检断言（MVT-4 ASSERT-A/A2 产品化）：child 可见面恒为双工具。
* 纯逻辑：visible 名单由调用方传入（`tools.view(childKey).visible.keys()`），
* 本函数只做集合比对，不碰运行时。
*/
function checkChildVisible(visibleNames) {
	const sorted = [...visibleNames].sort();
	const ok = sorted.length === 2 && sorted[0] === "dsh_mcp_call" && sorted[1] === "dsh_mcp_search";
	return {
		ok,
		detail: ok ? `child visible == [${MCP_CALL_TOOL}, ${MCP_SEARCH_TOOL}]` : `child visible unexpected: ${JSON.stringify(sorted)}`
	};
}
/** 释放网关挂载态：restrict disposer 逐个 lift + loader gw- 行逐个 remove + 清 mounts（B2）。 */
function disposeGatewayState(ctx, state) {
	for (const dispose of state.restrictDisposers.splice(0)) try {
		dispose();
	} catch (error) {
		ctx.logger.warn?.(`mcp-skill-panel: gateway restrict lift failed: ${messageOf(error)}`);
	}
	for (const [serverName, entryId] of [...state.entryIds]) {
		try {
			ctx.loader.remove(entryId)?.catch?.(() => void 0);
		} catch {}
		state.entryIds.delete(serverName);
	}
	state.mounts.clear();
}
/** 同步释放（applyAutoManage 同步体内/卸载兜底共用；remove fire-and-forget）。 */
function disposeGatewayStateSync(ctx, state) {
	disposeGatewayState(ctx, state);
}
/**
* 网关常驻挂载（P5）：open 的 preset 行经 loader.create 自托管拉起 dsh-mcp-client。
*
* 真值表（B3）：
* - preset 无行/不可挂载（config undefined）→ skipped（回退旧直通语义）；
* - preset 行 disabled → skipped（拒绝语义归 gatewayCall）；
* - loader 已有同名 server 行 → skippedOfficial（网关让路，不建第二实例）；
* - mounts 已有同名 → reused；
* - 否则 loader.create({id: gw-mcp-<server>, name, config, disabled:false}) → mounted/errors。
*
* 关意图即拆（WARN-3 补关链路，2026-09-10 现网实证）：
* - toggle 网关行只写 state.json desired 意图（routes.ts 网关分支，不碰 live gw- 行）；
* - 本轮先读 state，对「已挂载 mounts 中 desired=true（关意图）」的行逐个 loader.remove
*   并清 mounts/entryIds 账，记 unmounted；意图链不动（state/pending 由 toggle 侧维护）。
* - 开意图（desired=false/无意图）走正常挂载真值表；关→开即重挂。
*
* 单飞（W3）：syncing guard + 顶层 try/finally；一家失败记 errors 不抛（一家挂不拖全家）。
* preset 选择（W4）：调用方 agent 优先，无则 roots[0]/list[0]（与 cachedPresetRow 同规则）；
* listPresetMcpRows 按 presetId 全量列出行，挂载逐行决策。
*/
async function ensureOpenMounts(deps, presetId) {
	const { ctx, state } = deps;
	const out = {
		mounted: [],
		reused: [],
		skipped: [],
		skippedOfficial: [],
		unmounted: [],
		errors: []
	};
	if (state.syncing) return out;
	state.syncing = true;
	try {
		let pid = presetId;
		if (!pid) try {
			const live = agentRoots(ctx)[0] ?? ctx.agents.list()[0];
			pid = live ? ctx.agentPresets.composedPreset(live.ctx) ?? void 0 : void 0;
		} catch {
			pid = void 0;
		}
		if (!pid) {
			state.lastCheck = {
				at: Date.now(),
				ok: true,
				detail: "mounted=0 reused=0 skipped=0 skippedOfficial=0 unmounted=0 errors=0 (no preset)"
			};
			return out;
		}
		const { listPresetMcpRows } = await import("./preset-mcp-D7DE2fCz.mjs").then((n) => n.c);
		const { isMcpEntry, serverNameOf } = await import("./mcp-entry-C-nY9EoX.mjs").then((n) => n.i);
		const { MCP_CLIENT_NAME } = await import("./mcp-convert-HlZes4zr.mjs").then((n) => n.n);
		const { readStateStatus } = await import("./state-BTnm19dU.mjs").then((n) => n.d);
		const listRows = deps.listRows ?? (async (c, pid2) => listPresetMcpRows(c, pid2));
		const readIntents = deps.readIntents ?? (async () => {
			const read = await readStateStatus();
			if (!read.ok) throw new Error(read.error ?? "state.json unreadable");
			return (presetRowIdRef.current ? read.state?.mcp?.[presetRowIdRef.current] : void 0) ?? {};
		});
		let rows = [];
		const presetRowIdRef = { current: "" };
		try {
			const listed = await listRows(ctx, pid);
			rows = listed.rows;
			presetRowIdRef.current = listed.presetRowId;
		} catch (error) {
			state.lastCheck = {
				at: Date.now(),
				ok: false,
				detail: `listPreset failed: ${messageOf(error)}`
			};
			return out;
		}
		let intents = {};
		try {
			intents = await readIntents();
			for (const [serverName, entryId] of [...state.entryIds]) {
				if (!state.mounts.has(serverName)) {
					state.entryIds.delete(serverName);
					continue;
				}
				const row = rows.find((r) => r.serverName === serverName);
				if (!row) continue;
				if (intents[row.rowId]?.desired !== true) continue;
				try {
					await ctx.loader.remove(entryId);
				} catch (error) {
					const msg = messageOf(error);
					if (!/not found|cannot resolve|no such|不存在|已失效|already removed/i.test(msg)) {
						ctx.logger.warn?.(`mcp-skill-panel: gateway unmount "${serverName}" failed, retry next round: ${msg}`);
						continue;
					}
				}
				state.entryIds.delete(serverName);
				state.mounts.delete(serverName);
				out.unmounted.push(serverName);
			}
		} catch (error) {
			state.lastCheck = {
				at: Date.now(),
				ok: false,
				detail: `readIntents failed: ${messageOf(error)}`
			};
			return out;
		}
		const loaderServers = /* @__PURE__ */ new Set();
		try {
			for (const entry of ctx.loader.entries()) {
				if (!isMcpEntry(entry)) continue;
				loaderServers.add(serverNameOf(entry));
			}
		} catch {}
		for (const row of rows) {
			if (intents[row.rowId]?.desired === true) {
				out.skipped.push(row.serverName);
				continue;
			}
			const decision = decideMount(row.serverName, row.config, row.disabled, state.mounts, loaderServers.has(row.serverName));
			if (decision === "skip") {
				out.skipped.push(row.serverName);
				continue;
			}
			if (decision === "skip-official") {
				out.skippedOfficial.push(row.serverName);
				continue;
			}
			if (decision === "reuse") {
				out.reused.push(row.serverName);
				continue;
			}
			const entryId = gatewayEntryId(row.serverName);
			try {
				await ctx.loader.create({
					id: entryId,
					name: MCP_CLIENT_NAME,
					config: { ...row.config },
					disabled: false
				});
				state.mounts.set(row.serverName, Date.now());
				state.entryIds.set(row.serverName, entryId);
				out.mounted.push(row.serverName);
			} catch (error) {
				out.errors.push({
					server: row.serverName,
					error: messageOf(error)
				});
				ctx.logger.warn?.(`mcp-skill-panel: gateway mount "${row.serverName}" failed: ${messageOf(error)}`);
			}
		}
		const ok = out.errors.length === 0;
		state.lastCheck = {
			at: Date.now(),
			ok,
			detail: `mounted=${out.mounted.length} reused=${out.reused.length} skipped=${out.skipped.length} skippedOfficial=${out.skippedOfficial.length} unmounted=${out.unmounted.length} errors=${out.errors.length}`
		};
		return out;
	} finally {
		state.syncing = false;
	}
}
//#endregion
//#region src/middleware-mount.ts
const COPY_FIELDS = [
	"transport",
	"command",
	"args",
	"env",
	"cwd",
	"url",
	"headers",
	"startupTimeoutMs",
	"toolCallTimeoutMs",
	"closeTimeoutMs",
	"reconnect",
	"oauth"
];
/** 从 loader entry / preset 行的 config 抽出 mcpManager 需要的连接字段（保守映射：只搬白名单字段）。 */
function managedEntryFromConfig(cfg) {
	if (cfg === null || typeof cfg !== "object") return void 0;
	const src = cfg;
	const out = {};
	for (const k of COPY_FIELDS) if (k in src) out[k] = src[k];
	if (out.transport !== "stdio" && out.transport !== "streamable-http") return void 0;
	return out;
}
/** 语义甲 Phase2：单 server 挂载，返回其 dispose（供闲置卸载 + 重挂）。 */
async function mountOneServer(ctx, name, entry) {
	const mgr = ctx.mcpManager;
	if (!mgr) throw new Error("mcpManager 不可用");
	const d = await mgr.register(name, entry);
	return typeof d === "function" ? d : () => {};
}
//#endregion
//#region src/pending.ts
/** 待生效队列（进程内存态；重启后由 state.json.desired + syncPresetFiles 承接）。 */
const pendingMcp = /* @__PURE__ */ new Map();
/**
* 解析待生效意图/行 id 对应的行句柄：loader 优先，preset 行回落 standing 树（0.5.7 起 preset 行不在 loader 可达域）。
* 两者都 miss 才视为行已失效（调用方清队列）。
*/
function resolveEntry(ctx, id) {
	try {
		const entry = ctx.loader.resolve(id);
		if (entry) return entry;
	} catch {}
	return findStandingEntryById(id);
}
/**
* 应用整条待生效队列：对每项 entry.update(desired)；用户启用方向 markUserEnabled
* （清 AI 标记 → 转为「用户打开」语义，回收器不再回收）。成功即从队列清除；
* 失败保留（下个边界重试）。返回实际应用数。调用方负责收尾 single invalidateMcp。
*/
async function applyPendingMcp(deps) {
	const { ctx } = deps;
	let applied = 0;
	const queuedIds = new Set(pendingMcp.keys());
	for (const [entryId, pending] of [...pendingMcp.entries()]) try {
		const entry = resolveEntry(ctx, entryId);
		if (!entry || !isMcpEntry(entry)) {
			pendingMcp.delete(entryId);
			continue;
		}
		if (!pending.disabled && deps.controller) deps.controller.markUserEnabled(serverNameOf(entry));
		pendingMcp.delete(entryId);
		applied += 1;
		ctx.logger.info?.(`mcp-skill-panel: applied pending toggle ${entryId} → disabled=${pending.disabled}`);
	} catch (error) {
		ctx.logger.warn?.(`mcp-skill-panel: pending apply "${entryId}" failed: ${messageOf(error)}`);
	}
	applied += await applyStateResidue(deps, await readState().catch(() => void 0), queuedIds);
	return applied;
}
/**
* state.json 残留补齐（见 applyPendingMcp ②）。只改 live（entry.update），
* 不动 state.json 与 lastApplied（lastApplied 语义 = 上次物化后的启停值，供物化判定）。
* `queuedIds` = 本次边界开始时的内存队列键快照（① 段已消费并删除，故不能改用
* pendingMcp 现值判重），命中即跳过，避免同一行被「应用 + 回滚」两次。
*/
async function applyStateResidue(deps, state, queuedIds) {
	const { ctx } = deps;
	const mcp = state?.mcp;
	if (!mcp || Object.keys(mcp).length === 0) return 0;
	let applied = 0;
	for (const [presetRowId, rows] of Object.entries(mcp)) {
		if (!isPresetDeclarationRow(ctx, presetRowId)) continue;
		for (const [rowId, rowState] of Object.entries(rows ?? {})) {
			if (!rowState || typeof rowState.desired !== "boolean") continue;
			const entry = resolveEntry(ctx, rowId);
			if (!entry || !isMcpEntry(entry)) continue;
			const liveId = String(entry.id);
			const liveRowId = String(entry.options.id ?? "");
			if (queuedIds.has(liveId) || liveRowId.length > 0 && queuedIds.has(liveRowId)) continue;
			if (rowState.desired === entry.disabled) continue;
			try {
				if (!rowState.desired && deps.controller) deps.controller.markUserEnabled(serverNameOf(entry));
				applied += 1;
				ctx.logger.info?.(`mcp-skill-panel: applied state-residue toggle ${entry.id} → disabled=${rowState.desired}`);
			} catch (error) {
				ctx.logger.warn?.(`mcp-skill-panel: state-residue apply "${entry.id}" failed: ${messageOf(error)}`);
			}
		}
	}
	return applied;
}
/** 当前待生效项数量（面板/诊断用）。 */
function pendingMcpCount() {
	return pendingMcp.size;
}
//#endregion
//#region src/row-display.ts
/** 行状态徽标判定（纯函数，selftest 表驱动回归）。
* 语义（2026-08-27 发布前独立审查修正）：active/idle 以 **liveTools**（真实注册）
* 为准——displayTools 含 catalog 快照兜底，用它判定 active 会掩盖「scope 解析
* 失败但 catalog 有旧快照」的故障现场（面板显示健康而实际工具未注册）。
* displayTools 仅用于 tools/tokens 数值展示与停用态回填。
*/
function computeStatus(disabled, running, liveTools) {
	if (disabled) return "disabled";
	if (!running) return "failed";
	return liveTools > 0 ? "active" : "idle";
}
/** 展示用读数判定（0.6.0 诚实上报；纯函数，selftest 表驱动回归）。
*
* 与 computeStatus 的区别：这里决定 tools/tokens **显示什么数字**。
* 此前两条路径都写成 `liveTools > 0 ? liveTools : catalogInfo?.tools.length ?? 0`，
* 于是「行启用且在跑、却一个工具都没注册」的故障现场被目录快照伪装成健康
* （2026-09-13 实测 codegraph：缺 `.codegraph` 索引 → 子进程空转零注册，
* 面板却渲染 running=true/tools=4，而 Host 注册表 mcp__* = 0，mcp_call 60s 超时）。
*
* 现在：**启用 + 在跑 + liveTools=0 → unregistered=true 且 tools=0**（不再回落目录快照），
* 目录快照只回落到 `toolList`（工具级禁用 UI 仍可用）。停用行照旧回落快照，
* 保留「该 server 有哪些工具可被 mcp_search 检索」的语义。
*/
function rowDisplay(disabled, running, liveTools, catalogTools) {
	const unregistered = !disabled && running && liveTools <= 0;
	if (unregistered) return {
		displayTools: 0,
		unregistered
	};
	return {
		displayTools: liveTools > 0 ? liveTools : catalogTools,
		unregistered
	};
}
/** 模型面可见性作用域判定（0.6.0 收口；纯函数，selftest 表驱动回归）。
*
* 起因（发布前独立审查 cbc-W1）：`modelVisible` 只扣「AI 临时启用」，**不扣**
* `middleLayerHides === 'all'` —— 而装配过滤在 `gate.on && gate.hideAll` 时把该
* server 的工具**全部**剔除（`filter.ts`）。于是 `'all'` + 本会话 gate 打开时，
* 卡片仍挂「模型可见」，与本次装配结果相反（同类失真本批已在能力摘要表
* `buildSummaryHeader` 上修过，行徽标漏了）。
*
* @param disabled - 该行是否停用（停用行不进装配）。
* @param aiOwned - 该行是否正被 AI 经 dsh_mcp_call 临时启用保活（对模型不可见）。
* @param hideAllActive - 中间层生效且隐藏范围为 `'all'`（等价于 filter.ts 的 `gate.on && gate.hideAll`）。
* @returns `'direct'`（进本次装配）/ `'via-middle-layer'`（不进装配，改经中间层取用）/ `'hidden'`。
*/
function modelVisibleScope(disabled, aiOwned, hideAllActive) {
	if (disabled || aiOwned) return "hidden";
	return hideAllActive ? "via-middle-layer" : "direct";
}
//#endregion
//#region src/model-route.ts
/**
* 挂载可选服务捕获：服务在时填 holder，随作用域卸载时清空。
* @returns holder —— 装配过滤同步读；服务缺失时字段为 undefined。
*/
function installRouteServices(ctx) {
	const holder = {};
	ctx.inject(["sessionProjections"], (scoped) => {
		holder.projections = scoped.sessionProjections;
		return () => {
			holder.projections = void 0;
		};
	});
	ctx.inject(["agentDefaultModel"], (scoped) => {
		holder.defaultModel = scoped.agentDefaultModel;
		return () => {
			holder.defaultModel = void 0;
		};
	});
	ctx.inject(["llm"], (scoped) => {
		holder.llm = scoped.llm;
		return () => {
			holder.llm = void 0;
		};
	});
	return holder;
}
/** 两个字段都是非空字符串才算一条可用路由。 */
function asRoute(value) {
	if (!value) return void 0;
	const provider = value.provider;
	const model = value.model;
	if (typeof provider !== "string" || provider.length === 0) return void 0;
	if (typeof model !== "string" || model.length === 0) return void 0;
	return {
		provider,
		model
	};
}
/**
* 解析该 agent 下一个请求会用的模型路由。
* 三级回退与 dsh-api-session-controller 一致；每步都对异常兜底
* （装配过滤是热路径，任何抛出都会打断整轮提示词装配）。
* @param services - 可选服务 holder（{@link installRouteServices} 产出）。
* @param agent - 本次装配所属 agent；缺省（诊断装配）返回 undefined。
* @returns 解析到的路由，或全部落空时 undefined。
*/
function resolveRoute(services, agent) {
	if (!agent) return void 0;
	try {
		const state = services.projections?.stateOf(agent.session, "modelSelection");
		const pending = asRoute(state?.pending);
		if (pending) return pending;
	} catch {}
	try {
		const logged = asRoute(agent.session.requestHeader()?.config);
		if (logged) return logged;
	} catch {}
	try {
		return asRoute(services.defaultModel?.currentSelection());
	} catch {
		return;
	}
}
/** 一条路由的精确键（provider/model）——按模型的覆盖项用它。 */
function routeKey(route) {
	return `${route.provider}/${route.model}`;
}
/**
* 按路由决定 AI 中间层是否对本次装配生效。
*
* 查表顺序 `provider/model` → `provider` → 总开关；没有任何覆盖项时
* 等价于旧行为（纯总开关），所以升级零配置零行为变化。
* 未解析出路由时保守走总开关 —— 宁可维持既有行为，也不静默改变工具集。
* @param route - {@link resolveRoute} 的结果。
* @param master - 面板总开关（state.json 的 config.autoManage）。
* @param byRoute - 覆盖表（键为 provider 或 provider/model）。
* @returns 生效与否及其依据。
*/
function routeDecision(route, master, byRoute) {
	if (!route) return {
		on: master,
		source: "no-route",
		route: void 0
	};
	if (byRoute) {
		const exact = byRoute[routeKey(route)];
		if (typeof exact === "boolean") return {
			on: exact,
			source: "model",
			route
		};
		const byProvider = byRoute[route.provider];
		if (typeof byProvider === "boolean") return {
			on: byProvider,
			source: "provider",
			route
		};
	}
	return {
		on: master,
		source: "master",
		route
	};
}
/**
* 把 {@link RouteDecision} 投影成面板视图（`autoManageActive` / `/models` 的 `active`）。
*
* 抽出来的理由：`/state`（collect.ts）与 `/models`（routes.ts）两处都要这份投影，
* 各自手写一遍 `decision.route?.provider ?? null` 就有了两套漂移点 —— 面板上「哪条
* 是当前路由」的高亮与实际生效依据必须来自同一个函数。`null`（不是 `undefined`）
* 是刻意的：这两个视图都要过 JSON，`undefined` 字段会整个消失。
* @param decision - `catalogRuntime.decisionFor(agent)` 或 `routeDecision(...)` 的结果。
*/
function activeRouteView(decision) {
	return {
		on: decision.on,
		source: decision.source,
		provider: decision.route?.provider ?? null,
		model: decision.route?.model ?? null
	};
}
/**
* 抓取 provider / 模型目录（`/models` 的唯一数据来源）。
*
* 三条降级路径都是刻意的，且都**不抛**（`/models` 是开放读端点，任何抛都会变成
* 500 把整张卡片打成错误态）：
* - `llm` 缺失（精简组合 / 服务未注册）→ 空目录；
* - `listProviders()` 抛错 → 空目录；
* - 单个 provider 的 `listModels()` 抛错 → **只**该 provider 空模型表，其余照常。
* `listModels` 可能触达 adapter 网络，故第三条是必需的（一个坏 adapter 不该拖垮整页）。
* 结果按 provider 字典序排序：UI 折叠顺序与 selftest 断言都不该受扇出完成顺序影响。
* @param llm - 经 ctx.inject 捕获的 llm 服务引用（直接读 ctx.llm 会抛）。
*/
async function fetchProviderCatalog(llm) {
	if (!llm) return [];
	let list;
	try {
		list = llm.listProviders();
	} catch {
		return [];
	}
	const providers = [];
	await Promise.all(list.map(async (entry) => {
		let models = [];
		try {
			models = await llm.listModels(entry.id);
		} catch {
			models = [];
		}
		providers.push({
			provider: entry.id,
			name: entry.name,
			models: models.map((model) => ({
				id: model.id,
				name: model.name
			}))
		});
	}));
	providers.sort((a, b) => a.provider.localeCompare(b.provider));
	return providers;
}
/**
* 缓存新鲜度判定（纯函数：TTL 命中 / 过期由 selftest 直接断言，不必起 HTTP 服务）。
* @param fetchedAt - 上次**真实抓取**的时间戳；null = 从未抓取过。
* @param now - 当前时间戳。
* @param ttlMs - TTL 毫秒数（端点传 routes.ts 的 `MODELS_TTL_MS`）。
* @returns true = 可直接复用缓存，false = 必须重新抓取。
*/
function modelsCacheFresh(fetchedAt, now, ttlMs) {
	return fetchedAt !== null && now - fetchedAt < ttlMs;
}
//#endregion
//#region src/collect.ts
/** 分域缓存 TTL：事件驱动失效为主，TTL 只是兜底（事件丢失场景） */
const DOMAIN_TTL_MS = 6e4;
/** 已确认的 skill 状态在 collectState 中覆盖 snapshot 旧值的有效期 */
const CONFIRMED_SKILL_TTL_MS = 6e4;
/**
* 最近一次 toggle 确认过的 skill 状态（name → modelInvocable）。
* 服务端轮询用 skills.get 实时读文件确认，早于 snapshot 的发现缓存失效，
* 用它覆盖 collectState 里的陈旧 candidate 值。
*/
const confirmedSkills = /* @__PURE__ */ new Map();
function createDomainCaches() {
	const mcpCache = /* @__PURE__ */ new Map();
	const skillsCache = /* @__PURE__ */ new Map();
	const mcpAggregates = /* @__PURE__ */ new Map();
	const schemasCache = /* @__PURE__ */ new Map();
	return {
		mcpCache,
		skillsCache,
		mcpAggregates,
		schemasCache,
		invalidateMcp: () => {
			mcpCache.clear();
			mcpAggregates.clear();
			schemasCache.clear();
		},
		invalidateSkills: () => skillsCache.clear()
	};
}
function tokenEstimate(parameters) {
	try {
		return Math.max(1, Math.round(JSON.stringify(parameters ?? {}).length / 4));
	} catch {
		return 1;
	}
}
/** 写时清理过期条目（P2-8）：分域缓存 / 聚合 / 已确认 skill 的 Map 长期运行不膨胀。 */
function pruneByTtl(map, now, ttlMs) {
	for (const [key, entry] of map) if (now - entry.at >= ttlMs) map.delete(key);
}
/** 写时清理过期条目（P2-8）：分域缓存 / 聚合 / 已确认 skill 的 Map 长期运行不膨胀。 */
function pruneExpired(map, now) {
	pruneByTtl(map, now, DOMAIN_TTL_MS);
}
/**
* 按 scope 共享的 schemas 原始缓存：路径 A（catalog 采集）与路径 B（面板聚合）
* 共用同一份深克隆结果，避免 tools.change 风暴期内重复深克隆。
* key = scopeKey ?? null；TTL 由调用方指定（路径 A 500ms，路径 B 60s）。
*/
function getSchemasView(ctx, caches, scopeKey, ttlMs) {
	const key = scopeKey ?? null;
	const now = Date.now();
	const maxTtl = Math.max(ttlMs, DOMAIN_TTL_MS);
	pruneByTtl(caches.schemasCache, now, maxTtl);
	const hit = caches.schemasCache.get(key);
	if (hit && now - hit.at < ttlMs) return hit.schemas;
	const schemas = scopeKey ? ctx.tools.getAll(scopeKey).map((t) => ({
		name: t.name,
		description: t.description,
		parameters: t.parameters
	})) : ctx.tools.getAll().map((t) => ({
		name: t.name,
		description: t.description,
		parameters: t.parameters
	}));
	caches.schemasCache.set(key, {
		at: now,
		schemas
	});
	return schemas;
}
function resolveAgent(ctx, sessionId) {
	if (sessionId) {
		const byId = ctx.agents.get(sessionId);
		if (byId) return byId;
	}
	const roots = agentRoots(ctx);
	if (roots.length > 0) return roots[0];
	return ctx.agents.list()[0];
}
/**
* 进程级共享的 scope key（standing 层）。
*
* 关键坑（2026-08-27 实测）：HTTP 请求路径（routes 的 httpCtx）下既解析不到
* agent（roots/list 空或非目标）也拿不到 standing 层的 scope key（该服务视图受限）
* → scope key 恒 undefined → schemas 落入空视图，面板聚合全 0
* （filesystem 等「无工具」）。而 apply 早期 ctx 下该 key 可解析
* （快照路径一直正常，lastMcpTools=17）。
* 解法：scope key 在 apply 早期解析一次并缓存（进程级单例），所有路径复用。
*
* 0.1.7（2026-09-24）：旧的「取 key」服务方法已删除，等价物是
* `agentPresets.acquireScope()` —— 它返回 `{ key, [Symbol.asyncDispose] }`，即
* **租约**：释放会归还 generation.users，老代际被 collect() dispose 后 key 指向
* 已卸载的 scope（故必须持有到插件卸载，见 disposeCollectScope）。
* 默认取 default preset，与旧语义一致；default 不可用时抛 `agent-preset/invalid`，
* 由本函数 catch 后走空视图降级。
*/
let sharedScopeKey;
/** scope key 解析来源（NIT-1：scopeDiag 现场取证用）：'agent' | 'standing' | null。 */
let sharedScopeKeySource = null;
/** standing scope 的租约（0.1.7 acquireScope 返回；插件卸载时归还）。 */
let scopeLease;
/**
* `Symbol.asyncDispose`（tsconfig `lib: ["ES2022","DOM"]` 未含 esnext.disposable，
* 故按 symbol 取，不引全局 AsyncDisposable 类型）。
*/
const ASYNC_DISPOSE = Symbol.asyncDispose;
/** 归还 standing scope 租约并清缓存（apply 里经 ctx.effect 挂到插件卸载；可重入）。 */
function disposeCollectScope() {
	const lease = scopeLease;
	scopeLease = void 0;
	sharedScopeKey = void 0;
	sharedScopeKeySource = null;
	if (!lease) return;
	lease.dispose().catch(() => void 0);
}
async function resolveCollectScopeKey(ctx, sessionId) {
	if (sharedScopeKey !== void 0) return sharedScopeKey;
	try {
		const agent = resolveAgent(ctx, sessionId);
		if (agent) {
			const key = scopeOf(agent.ctx);
			if (key !== void 0) {
				sharedScopeKey = key;
				sharedScopeKeySource = "agent";
				return key;
			}
		}
	} catch {}
	try {
		const svc = ctx.agentPresets;
		if (typeof svc.acquireScope !== "function") return sharedScopeKey;
		const lease = await svc.acquireScope();
		const key = lease?.key;
		if (key !== void 0) {
			const dispose = lease[ASYNC_DISPOSE];
			scopeLease = {
				key,
				dispose: typeof dispose === "function" ? dispose : async () => {}
			};
			sharedScopeKey = key;
			sharedScopeKeySource = "standing";
			return key;
		}
	} catch {}
	return sharedScopeKey;
}
/** scope key 解析来源（/debug scopeDiag 展示用）。 */
function scopeKeySource() {
	return sharedScopeKeySource;
}
function baseView(ctx, agent, cwd) {
	let preset = null;
	try {
		if (agent) preset = ctx.agentPresets.composedPreset(agent.ctx) ?? null;
	} catch {
		preset = null;
	}
	return {
		sessionId: agent ? agent.id : null,
		preset,
		cwd: cwd ?? null
	};
}
/**
* 按 name 去重合并两个 schemas 视图（scoped 优先）。
*
* ⚠️ 2026-08-27 实测结论：`tools.schemas()`（无参全局视图）**不含任何 mcp__ 工具**
* （全部 mcp 工具注册在 scope 层）→ 本合并当前环境恒为 no-op，属**防御性合并**：
* 若未来出现联邦/全局作用域注册的 mcp 工具，此路径才生效。filesystem 等 patch 层
* server 此前「无工具」的真正根因是 HTTP 路径 scope key 解析失败（3872206 共享缓存
* 修复），与全局视图无关——维护时勿按旧注释误判为「全局 realm 有工具」。
* 同名条目 scoped 优先（占位条目会压过全局完整 schema，当前两视图同源不触发）。
*/
function mergeSchemas(scoped, global) {
	if (!global || global.length === 0) return scoped;
	const seen = /* @__PURE__ */ new Set();
	for (const schema of scoped) seen.add(String(schema?.name ?? ""));
	const out = scoped.slice();
	for (const schema of global) {
		const name = String(schema?.name ?? "");
		if (name.length === 0 || seen.has(name)) continue;
		seen.add(name);
		out.push(schema);
	}
	return out;
}
function computeAggregate(schemas) {
	const byServer = /* @__PURE__ */ new Map();
	let mcpToolsTotal = 0;
	let mcpTokensTotal = 0;
	for (const schema of schemas) {
		const server = serverOfMcp(String(schema.name ?? ""));
		if (!server) continue;
		const entry = byServer.get(server) ?? {
			tools: 0,
			tokens: 0
		};
		entry.tools += 1;
		const est = tokenEstimate(schema.parameters);
		entry.tokens += est;
		byServer.set(server, entry);
		mcpToolsTotal += 1;
		mcpTokensTotal += est;
	}
	return {
		byServer,
		mcpToolsTotal,
		mcpTokensTotal
	};
}
/**
* 按 scope 复用的 MCP 聚合缓存（C 项优化）：tools.schemas 深克隆 300+ 工具是
* collectMcp 最重的一步；聚合结果在 tools/change 事件间隙直接复用，
* TTL 只是事件丢失时的兜底。key = scopeKey（null 表示全局视图）。
*/
function getMcpAggregate(ctx, caches, scopeKey, errors) {
	const key = scopeKey ?? null;
	pruneExpired(caches.mcpAggregates, Date.now());
	const hit = caches.mcpAggregates.get(key);
	if (hit && Date.now() - hit.at < 6e4) return hit.value;
	let schemas = [];
	try {
		schemas = getSchemasView(ctx, caches, scopeKey, DOMAIN_TTL_MS);
		if (scopeKey) schemas = mergeSchemas(schemas, getSchemasView(ctx, caches, void 0, DOMAIN_TTL_MS));
	} catch (error) {
		errors.push(`tools.schemas: ${messageOf(error)}`);
	}
	const value = computeAggregate(schemas);
	caches.mcpAggregates.set(key, {
		at: Date.now(),
		value
	});
	return value;
}
/** catalog 快照兜底的工具列表（schemas 视图缺失该 server 时用）。 */
function catalogToolList(catalogInfo) {
	return catalogInfo.tools.map((tool) => ({
		name: String(tool.name ?? ""),
		description: String(tool.description ?? ""),
		tokens: tokenEstimate(tool.parameters)
	}));
}
/** runtime 三字段的条件投影（undefined 不输出键；toolCount=0/空串 lastError 仍保留）。 */
function runtimeFields(runtime) {
	if (runtime === void 0) return {};
	const fields = { runtimeState: runtime.state };
	if (runtime.toolCount !== void 0) fields.runtimeToolCount = runtime.toolCount;
	if (runtime.lastError !== void 0) fields.runtimeError = runtime.lastError;
	return fields;
}
/** 停用态 token 估算缓存（P2-6）：fetchedAt 不变则复用，避免每次面板请求
* 对停用 server（如 cheatengine 173 工具）全量 JSON.stringify。 */
function catalogTokens(runtime, serverName, info) {
	if (!info) return 0;
	const hit = runtime.tokenCache.get(serverName);
	if (hit && hit.fetchedAt === info.fetchedAt) return hit.tokens;
	const tokens = info.tools.reduce((sum, t) => sum + tokenEstimate(t.parameters), 0);
	runtime.tokenCache.set(serverName, {
		fetchedAt: info.fetchedAt,
		tokens
	});
	return tokens;
}
/**
* 行级**工具级启用数**：按禁用集合折算该 server 的工具数与 token 估算。
*
* 口径（2026-09-16 移植裁量 F1）：这是「工具级启用数」而**不是**「实际进入上下文的
* 工具数」—— 与 installToolDisableFilter 同源（同一张表、同一套作用域分派），但
* 不减 server 级可见性（AI 临时启用 / 面板隐藏 server）与 project-mcp 的工作区过滤。
* 面板文案不得越界声明。
*/
function effectiveOf(toolList, toolDisabled, fallbackTools, fallbackTokens) {
	if (!toolList) return {
		toolsEnabled: fallbackTools,
		tokensEnabled: fallbackTokens
	};
	let toolsEnabled = 0;
	let tokensEnabled = 0;
	for (const tool of toolList) {
		if (toolDisabled.has(tool.name)) continue;
		toolsEnabled += 1;
		tokensEnabled += tool.tokens;
	}
	return {
		toolsEnabled,
		tokensEnabled
	};
}
/**
* 全部工具（含 read/edit/bash/skill 等非 MCP 工具）计数 —— 工具预算红线用。
*
* 口径（2026-09-16 移植裁量 F2，覆盖 PR 原文）：**优先取请求面真值** ——
* 会话上一次已落盘请求的装配后工具表（`session.requestHeader()?.tools`，
* EpochHeader.tools = Assembled tool schemas）。它已是全部装配过滤器（工具级禁用 /
* server 级可见性 / project-mcp 工作区）跑完的结果，对 350 这类 provider 上限是
* 正确的比较对象；代价是有一轮延迟（读到的是上一次请求）。
*
* 取不到（冷启动、无会话上下文、诊断装配）时回退**注册表**口径：PR 原式的
* `schemas.length - (mcpToolsTotal - mcpToolsEnabledTotal)`。注册表视图不等于请求面
* （不扣 server 级隐藏与项目工作区过滤），所以是近似值 —— 调用方必须把
* `toolsAllSource` 透出到面板与 API，不得混同。
*/
function toolsAllCounts(agent, schemas, mcpToolsTotal, mcpToolsEnabledTotal) {
	try {
		const tools = agent?.session?.requestHeader()?.tools;
		if (Array.isArray(tools)) return {
			toolsAllTotal: tools.length,
			toolsAllEnabled: tools.length,
			toolsAllSource: "request"
		};
	} catch {}
	return {
		toolsAllTotal: schemas.length,
		toolsAllEnabled: schemas.length - (mcpToolsTotal - mcpToolsEnabledTotal),
		toolsAllSource: "registry"
	};
}
async function collectMcp(deps, sessionId) {
	const { ctx } = deps;
	const errors = [];
	const agent = resolveAgent(ctx, sessionId);
	const scopeKey = await resolveCollectScopeKey(ctx, sessionId);
	const cwd = agent?.session?.header?.cwd ?? void 0;
	const decision = deps.catalogRuntime.decisionFor(agent);
	const hideAllActive = deps.catalogRuntime.middleLayerHides === "all" && decision.on;
	const { byServer, mcpToolsTotal, mcpTokensTotal } = getMcpAggregate(ctx, deps.caches, scopeKey, errors);
	let schemas = getSchemasView(ctx, deps.caches, scopeKey, DOMAIN_TTL_MS);
	if (scopeKey) schemas = mergeSchemas(schemas, getSchemasView(ctx, deps.caches, void 0, DOMAIN_TTL_MS));
	const toolsByServer = /* @__PURE__ */ new Map();
	let mcpToolsEnabledTotal = 0;
	let mcpTokensEnabledTotal = 0;
	for (const schema of schemas) {
		const name = String(schema?.name ?? "");
		if (!name.startsWith("mcp__")) continue;
		const server = serverOfMcp(name);
		if (server === null) continue;
		const tokens = tokenEstimate(schema?.parameters);
		if (!isToolDisabled(name, cwd)) {
			mcpToolsEnabledTotal += 1;
			mcpTokensEnabledTotal += tokens;
		}
		let list = toolsByServer.get(server);
		if (!list) {
			list = [];
			toolsByServer.set(server, list);
		}
		list.push({
			name,
			description: String(schema?.description ?? ""),
			tokens
		});
	}
	for (const list of toolsByServer.values()) list.sort((a, b) => a.name.localeCompare(b.name));
	const { toolsAllTotal, toolsAllEnabled, toolsAllSource } = toolsAllCounts(agent, schemas, mcpToolsTotal, mcpToolsEnabledTotal);
	const mcp = [];
	const stateRead = await readStateStatus();
	const state = stateRead.ok ? stateRead.state : void 0;
	if (!stateRead.ok) errors.push(`state.json: ${stateRead.error ?? "unreadable"}`);
	const runtimeByName = deps.catalogRuntime.runtimeStatus?.() ?? {};
	try {
		for (const entry of ctx.loader.entries()) {
			if (!isMcpEntry(entry)) continue;
			const serverName = serverNameOf(entry);
			const runtime = runtimeByName[serverName] ?? (isOfficialManagerServerEntry(entry) && entry.disabled ? {
				state: "disabled",
				configured: true,
				enabled: false
			} : void 0);
			const projectWorkspace = projectServerOwner(serverName);
			const agg = byServer.get(serverName);
			const liveTools = agg?.tools ?? 0;
			const running = entry.fiber !== void 0;
			const disabled = entry.disabled;
			const declRowId = presetDeclarationRowIdForRow(ctx, String(entry.options.id ?? ""));
			const rowDesired = declRowId === void 0 ? void 0 : state?.mcp?.[declRowId]?.[String(entry.options.id ?? "")]?.desired;
			const catalogInfo = deps.catalogRuntime.catalog[serverName];
			const disp = rowDisplay(disabled, running, liveTools, catalogInfo?.tools.length ?? 0);
			const displayTools = disp.displayTools;
			const displayTokens = liveTools > 0 ? agg?.tokens ?? 0 : catalogTokens(deps.catalogRuntime, serverName, catalogInfo);
			const status = disp.unregistered ? "failed" : computeStatus(disabled, running, liveTools);
			const transportRaw = mcpEntryConfig(entry)?.transport;
			const toolDisabled = disabledToolsOf(serverName, projectWorkspace);
			let toolList = toolsByServer.get(serverName);
			if (!toolList && catalogInfo) toolList = catalogToolList(catalogInfo);
			const effective = effectiveOf(toolList, toolDisabled, displayTools, displayTokens);
			const aiOwned = deps.catalogRuntime.autoManage && (deps.controller?.isAiEnabled(serverName) ?? false);
			const scope = modelVisibleScope(disabled, aiOwned, hideAllActive);
			mcp.push({
				entryId: entry.id,
				rowId: entry.options.id,
				serverName,
				transport: transportRaw ? String(transportRaw) : null,
				...runtimeFields(runtime),
				disabled,
				running,
				tools: displayTools,
				tokens: displayTokens,
				toolsEnabled: effective.toolsEnabled,
				tokensEnabled: effective.tokensEnabled,
				toolList: toolList?.map((tool) => ({
					name: tool.name,
					description: tool.description,
					disabled: toolDisabled.has(tool.name)
				})) ?? null,
				status,
				unregistered: disp.unregistered,
				modelVisible: scope === "direct",
				modelVisibleScope: scope,
				aiOwned,
				desired: rowDesired,
				pending: rowDesired !== void 0 ? rowDesired !== disabled : false,
				workspace: projectWorkspace,
				source: gatewayServerOfEntryId(entry.id) !== null ? "gateway" : isOfficialManagerServerEntry(entry) ? "manager-row" : "live"
			});
		}
	} catch (error) {
		errors.push(`loader.entries: ${messageOf(error)}`);
	}
	try {
		const presetId = agent ? ctx.agentPresets.composedPreset(agent.ctx) ?? null : null;
		if (presetId) {
			const { rows: presetRows } = await listPresetMcpRows(ctx, presetId);
			const liveServers = new Set(mcp.map((row) => row.serverName));
			for (const pr of presetRows) {
				if (liveServers.has(pr.serverName)) continue;
				const projectWorkspace = projectServerOwner(pr.serverName);
				const runtime = runtimeByName[pr.serverName];
				const agg = byServer.get(pr.serverName);
				const liveTools = agg?.tools ?? 0;
				const rowDesired = pr.presetRowId.length === 0 ? void 0 : state?.mcp?.[pr.presetRowId]?.[pr.rowId]?.desired;
				const pendingHit = pendingMcp.get(pr.entryId);
				let pendingFlag = false;
				if (pendingHit) pendingFlag = pendingHit.disabled !== pr.disabled;
				else if (rowDesired !== void 0) pendingFlag = rowDesired !== pr.disabled;
				const catalogInfo = deps.catalogRuntime.catalog[pr.serverName];
				const disp = rowDisplay(pr.disabled, pr.running, liveTools, catalogInfo?.tools.length ?? 0);
				const displayTools = disp.displayTools;
				const displayTokens = liveTools > 0 ? agg?.tokens ?? 0 : catalogTokens(deps.catalogRuntime, pr.serverName, catalogInfo);
				const status = disp.unregistered ? "failed" : computeStatus(pr.disabled, pr.running, liveTools);
				const toolDisabled = disabledToolsOf(pr.serverName, projectWorkspace);
				let toolList = toolsByServer.get(pr.serverName);
				if (!toolList && catalogInfo) toolList = catalogToolList(catalogInfo);
				const effective = effectiveOf(toolList, toolDisabled, displayTools, displayTokens);
				const aiOwned = deps.catalogRuntime.autoManage && (deps.controller?.isAiEnabled(pr.serverName) ?? false);
				const scope = modelVisibleScope(pr.disabled, aiOwned, hideAllActive);
				mcp.push({
					entryId: pr.entryId,
					rowId: pr.rowId,
					serverName: pr.serverName,
					transport: pr.transport,
					...runtimeFields(runtime),
					disabled: pr.disabled,
					running: pr.running,
					tools: displayTools,
					tokens: displayTokens,
					toolsEnabled: effective.toolsEnabled,
					tokensEnabled: effective.tokensEnabled,
					toolList: toolList?.map((tool) => ({
						name: tool.name,
						description: tool.description,
						disabled: toolDisabled.has(tool.name)
					})) ?? null,
					status,
					unregistered: disp.unregistered,
					modelVisible: scope === "direct",
					modelVisibleScope: scope,
					aiOwned,
					desired: rowDesired,
					pending: pendingFlag,
					workspace: projectWorkspace,
					source: "preset"
				});
			}
		}
	} catch (error) {
		errors.push(`preset-mcp: ${messageOf(error)}`);
	}
	try {
		const known = new Set(mcp.map((row) => row.serverName));
		for (const [serverName, rt] of Object.entries(runtimeByName)) {
			if (known.has(serverName) || rt.configured === false) continue;
			const agg = byServer.get(serverName);
			const liveTools = agg?.tools ?? 0;
			const catalogInfo = deps.catalogRuntime.catalog[serverName];
			const connected = rt.state === "connected";
			const displayTools = connected ? liveTools : 0;
			const displayTokens = connected && liveTools > 0 ? agg?.tokens ?? 0 : 0;
			const toolDisabled = disabledToolsOf(serverName, void 0);
			let toolList = toolsByServer.get(serverName);
			if (!toolList && catalogInfo) toolList = catalogToolList(catalogInfo);
			const effective = effectiveOf(toolList, toolDisabled, displayTools, displayTokens);
			let status = "idle";
			if (rt.state === "disabled") status = "disabled";
			else if (rt.state === "failed") status = "failed";
			else if (connected && liveTools > 0) status = "active";
			let scope;
			if (rt.state === "disabled" || rt.state === "failed") scope = "hidden";
			else scope = hideAllActive ? "via-middle-layer" : "direct";
			mcp.push({
				entryId: "manager:" + serverName,
				rowId: "manager:" + serverName,
				serverName,
				transport: rt.transport ?? null,
				...runtimeFields(rt),
				disabled: rt.state === "disabled",
				running: connected,
				tools: displayTools,
				tokens: displayTokens,
				toolsEnabled: effective.toolsEnabled,
				tokensEnabled: effective.tokensEnabled,
				toolList: toolList?.map((tool) => ({
					name: tool.name,
					description: tool.description,
					disabled: toolDisabled.has(tool.name)
				})) ?? null,
				status,
				unregistered: false,
				modelVisible: scope === "direct",
				modelVisibleScope: scope,
				aiOwned: false,
				pending: false,
				source: "manager"
			});
			known.add(serverName);
		}
		mcp.sort((a, b) => a.serverName.localeCompare(b.serverName));
	} catch (error) {
		errors.push(`mcp-manager-only: ${messageOf(error)}`);
	}
	return {
		...baseView(ctx, agent, cwd),
		mcp,
		mcpTotal: mcp.length,
		mcpDisabled: mcp.filter((row) => row.disabled).length,
		mcpToolsTotal,
		mcpTokensTotal,
		mcpToolsEnabledTotal,
		mcpTokensEnabledTotal,
		toolsAllTotal,
		toolsAllEnabled,
		toolsAllSource,
		toolBudget: stateToolBudget(state ?? {}) ?? null,
		autoManage: deps.catalogRuntime.autoManage,
		autoManageByRoute: { ...deps.catalogRuntime.autoManageByRoute },
		autoManageByRoutePersisted: stateAutoManageByRoute(state ?? {}),
		autoManageMounted: deps.catalogRuntime.autoManageMounted,
		idleUnload: deps.catalogRuntime.idleUnload === true,
		keepAliveMs: deps.catalogRuntime.keepAliveMs,
		middleLayerHides: deps.catalogRuntime.middleLayerHides,
		autoManageActive: activeRouteView(decision),
		activeWorkspace: getActiveWorkspace(),
		errors
	};
}
async function collectSkills(deps, sessionId) {
	const { ctx } = deps;
	const errors = [];
	const agent = resolveAgent(ctx, sessionId);
	const cwd = agent?.session?.header?.cwd ?? void 0;
	const skills = [];
	let skillsModelVisible = 0;
	try {
		const snapshot = await ctx.skills.snapshot({
			scope: agent,
			cwd
		});
		for (const summary of snapshot.skills) {
			const confirmed = confirmedSkills.get(summary.name);
			const modelInvocable = confirmed && Date.now() - confirmed.at < CONFIRMED_SKILL_TTL_MS ? confirmed.modelInvocable : summary.invocation?.modelInvocable !== false;
			if (modelInvocable) skillsModelVisible += 1;
			skills.push({
				name: summary.name,
				description: summary.description ?? "",
				source: summary.source ?? "unknown",
				modelInvocable,
				userInvocable: summary.invocation?.userInvocable !== false
			});
		}
	} catch (error) {
		errors.push(`skills.snapshot: ${messageOf(error)}`);
	}
	return {
		...baseView(ctx, agent, cwd),
		skills,
		skillsTotal: skills.length,
		skillsModelVisible,
		errors
	};
}
//#endregion
//#region src/preset.ts
const DISABLE_KEY = "disable-model-invocation";
function escapeRegExp(value) {
	return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
/** 新行分隔符：跟随原文件。 */
function lineSep(text) {
	return text.includes("\r\n") ? "\r\n" : "\n";
}
const ROW_START = /^-\s*id:/;
/** 定位 `- id: <rowId>` 行块 [idx, end)；找不到返回 undefined。 */
function locateRow(lines, rowId) {
	const rowRe = new RegExp(`^-\\s*id:\\s*${escapeRegExp(rowId)}\\s*(?:#.*)?$`);
	const idx = lines.findIndex((line) => rowRe.test(line));
	if (idx < 0) return void 0;
	let end = idx + 1;
	while (end < lines.length && !ROW_START.test(lines[end])) end += 1;
	return {
		idx,
		end
	};
}
function requireRow(lines, rowId) {
	const located = locateRow(lines, rowId);
	if (!located) throw new Error(`row "- id: ${rowId}" not found in composition file`);
	return located;
}
/** 取行首空白数。 */
function indentOf(line) {
	return /^(\s*)/.exec(line)?.[1].length ?? 0;
}
/**
* 取某行块的**直接子键缩进**：块内首个非空子行的缩进（大于行本身缩进时）。
* 标准预设为 rowIndent+2；也兼容合法的 4 空格子键写法（E-obs1 审查 WARN：固定 +2
* 会把 4 空格子键上的 disabled 当不存在，再在 2 空格处插一个 → 混排非法 YAML）。
*/
function childIndentOf(lines, idx, end) {
	const rowIndent = indentOf(lines[idx]);
	for (let i = idx + 1; i < end; i += 1) {
		const line = lines[i];
		if (line.trim().length === 0) continue;
		const indent = indentOf(line);
		return indent > rowIndent ? indent : rowIndent + 2;
	}
	return rowIndent + 2;
}
/**
* 在组合文件中对 `- id: <rowId>` 行做 `  <key>: <value>` 标记的插入/移除。
* 逐行文本编辑，保留注释与 !!js 表达式原样（loader 的 yaml.dump 会丢注释，故不用）。
*
* 语义（2026-08-27 修复）：value=true 保证标记存在且为 true（已有 false 时反转）；
* value=false 移除标记。此前 value=true 遇到已存在的 `disabled: false` 会原样返回
* （只支持插入/删除不支持反转），导致物化失败后 lastApplied 与文件脱节，
* 下次启动被误判「外部修改」而删掉 state 条目（obsidian 设置丢失事故）。
*/
function setRowFlag(text, rowId, key, value) {
	const nl = lineSep(text);
	const lines = text.split(/\r?\n/);
	const { idx, end } = requireRow(lines, rowId);
	const block = lines.slice(idx, end);
	const childIndent = childIndentOf(lines, idx, end);
	const pad = " ".repeat(childIndent);
	const flagRe = new RegExp(`^\\s{${childIndent}}${escapeRegExp(key)}:\\s*(true|false)\\s*$`);
	const flagAt = block.findIndex((line) => flagRe.test(line));
	if (flagAt >= 0) {
		if (value) {
			if (/:\s*false\s*$/.test(block[flagAt])) {
				lines.splice(idx + flagAt, 1, `${pad}${key}: true`);
				return lines.join(nl);
			}
			return text;
		}
		lines.splice(idx + flagAt, 1);
		return lines.join(nl);
	}
	if (value) {
		lines.splice(idx + 1, 0, `${pad}${key}: true`);
		return lines.join(nl);
	}
	return text;
}
/** 允许通过面板编辑的挂载配置键（与 mcp-convert.ts 的挂载形态一致）。 */
const EDITABLE_CONFIG_KEYS = [
	"transport",
	"command",
	"args",
	"env",
	"cwd",
	"url",
	"headers",
	"toolCallTimeoutMs",
	"failOnStartupError"
];
/**
* 未转义的普通标量可直接裸写的字符集。
* 首字符另有限制：不能是 `- ? : , [ ] { } # & * ! | > ' " % @ \`` 等 YAML 指示符开头
* （如 `--mcp` 会被当成块序列指示符的歧义区），这类一律加引号 ——
* 与预设里既有写法一致（`args: ['serve', '--mcp']`）。
*/
const PLAIN_SCALAR = /^[A-Za-z0-9_./\\:-]+$/;
const SAFE_FIRST = /^[A-Za-z0-9_./\\]/;
/**
* 裸写后会被解析成**非字符串**的标量形态。
*
* 预设组合按 `yaml.JSON_SCHEMA.extend(!!js)` 解析（cordis-plugin-include 的
* entryListSchema），于是 `300` 是 number、`true` 是 boolean、`~` 是 null、
* `.inf` 是 Infinity。env 这类值必须是字符串，裸写会**静默改类型**
* （实测：原始 `MIMO_TIMEOUT: '300'` 被物化成 `300`）。
* JSON_SCHEMA 不认 YAML 1.1 的 `yes/no/on/off`（实测仍为字符串），故无需为其加引号。
*/
const NON_STRING_SCALAR = /^(?:~|true|false|null|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?|[-+]?0[xX][0-9a-fA-F]+|[-+]?0[oO][0-7]+|[-+]?0[bB][01]+|[-+]?\.(?:inf|nan))$/i;
/** 运行态的 `!!js` 表达式载体（cordis-plugin-include 的 construct 产物）。 */
function isJsExprObject(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value) && typeof value.__jsExpr === "string";
}
/**
* flow 映射的键：仅纯标识符形态裸写；含空格/冒号等需引号的键用单引号（E-obs4：
* 旧实现裸写 `{ a b: 1, x:y: 2 }` 产出歧义/非法 YAML）。常见 env 键（MIMO_API_KEY）字节不变。
*/
function yamlFlowKey(key) {
	return /^[A-Za-z_][A-Za-z0-9_.-]*$/.test(key) ? key : `'${key.replace(/'/g, "''")}'`;
}
/**
* 0.6.0：把配置值序列化成**单行 YAML**（写入预设文件用）。
*
* 保守策略：只在确认安全时才裸写，其余一律单引号包裹（YAML 单引号里 `'` 需写成 `''`）。
* 数组/对象用 flow 风格（与预设里既有的 `args: ['serve', '--mcp']` 一致）。
* `!!js` 表达式写回**标签形态**（与 dsh 自己的 `represent` 一致），不退化成
* `{ __jsExpr: ... }`：两者求值等价（`interpolate` 认 `__jsExpr` 键），但标签形态
* 保住文件原有写法，改配置不会把用户的表达式写成另一种方言。
*/
function configValueToYaml(value) {
	if (typeof value === "boolean" || typeof value === "number") return String(value);
	if (isJsExprObject(value)) return `!!js ${JSON.stringify(value.__jsExpr)}`;
	if (Array.isArray(value)) return `[${value.map((v) => configValueToYaml(v)).join(", ")}]`;
	if (value !== null && typeof value === "object") return `{ ${Object.entries(value).map(([k, v]) => `${yamlFlowKey(k)}: ${configValueToYaml(v)}`).join(", ")} }`;
	const s = String(value ?? "");
	if (s.length > 0 && PLAIN_SCALAR.test(s) && SAFE_FIRST.test(s) && !NON_STRING_SCALAR.test(s)) return s;
	return `'${s.replace(/'/g, "''")}'`;
}
/** 把配置对象转成用于"是否已物化"比对的稳定文本（键排序，避免顺序抖动导致重复写）。 */
function configKeysToYamlText(config) {
	return Object.keys(config).sort().map((k) => `${k}: ${configValueToYaml(config[k])}`).join("\n");
}
/** SKILL.md frontmatter 的 disable-model-invocation 键注入/移除（kebab-case 是唯一合法形式）。 */
function setSkillFlag(text, value) {
	const has = new RegExp(`^${DISABLE_KEY}:\\s*true\\s*$`, "m").test(text);
	if (value && !has) {
		const m = /^---\s*(\r?\n)/.exec(text);
		if (!m) return text;
		return `---${m[1]}${DISABLE_KEY}: true${m[1]}${text.slice(m[0].length)}`;
	}
	if (!value && has) return text.replace(new RegExp(`^\\s*${DISABLE_KEY}:\\s*true\\s*\\r?\\n?`, "m"), "");
	return text;
}
/** dsh-skill-filesystem 的 skill 名约束：kebab-case（非合法名会被发现层丢弃）。 */
const SKILL_NAME_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** skill 名是否合法（kebab-case，前端预校验与后端落盘共用）。 */
function isValidSkillName(name) {
	return SKILL_NAME_PATTERN.test(name);
}
/**
* 生成 SKILL.md 文本：frontmatter（name/description）+ 正文。
* description 用 JSON 双引号标量（合法 YAML，冒号/换行安全）；正文原样保留。
*/
function buildSkillMd(name, description, body) {
	const nl = "\n";
	return `---${nl}name: ${name}${nl}description: ${JSON.stringify(description)}${nl}---${nl}${nl}${body.replace(/\s+$/, "")}${nl}`;
}
/** 读取某行当前是否带 disabled: true（true/false/null=无标记）。 */
function rowDisabledState(text, rowId) {
	const lines = text.split(/\r?\n/);
	const located = locateRow(lines, rowId);
	if (!located) return null;
	const block = lines.slice(located.idx, located.end);
	const childIndent = childIndentOf(lines, located.idx, located.end);
	const flagRe = new RegExp(`^\\s{${childIndent}}disabled:\\s*(true|false)\\s*$`);
	const flagLine = block.find((line) => flagRe.test(line));
	if (!flagLine) return null;
	return /:\s*true\s*$/.test(flagLine);
}
/**
* 0.1.7 启动早期物化：把 state.json 的 MCP 启停/配置意图写进 **profile patch 的预设声明行**。
*
* 走官方写入面 `ctx.configEditor.edit`（config-editor：文件锁 + 原子写 +
* reconcileProfilePatches 热重载；官方 settings 即此法）。声明式预设没有独立文件，
* 故 state.mcp 的第一级键 = **预设声明行的 Loader 行 id**；找不到该声明行（含 0.1.5
* 遗留的「预设文件路径」键）→ 跳过该键（死键不迁移、不猜）。
*
* 幂等（0.1.7 新增）：目标 `disabled` 与目标 config 键都已一致时**不调用 edit** ——
* 每次 edit 都会触发该声明行的 reconcile/重挂，无谓的重挂正是要避免的事故形态
*（W0 报告 §5-2 P10 护栏）。非 profile 场合（无 configEditor 服务）不写盘，返回 0。
*/
async function syncPresetFiles(ctx) {
	const editor = ctx.get("configEditor");
	if (editor === void 0) return 0;
	const state = await readState();
	const mcp = state.mcp;
	if (!mcp || Object.keys(mcp).length === 0) return 0;
	let materialized = 0;
	for (const [presetRowId, rows] of Object.entries(mcp)) {
		const entry = editor.entries().find((row) => String(row.options.id ?? "") === presetRowId);
		if (entry === void 0) continue;
		const current = entry.options.config ?? {};
		if (mergeRowIntents(Array.isArray(current.plugins) ? current.plugins : [], rows) === void 0) {
			for (const [rowId, row] of Object.entries(rows)) {
				if (row.desired === row.lastApplied) continue;
				mcp[presetRowId][rowId] = {
					...row,
					lastApplied: row.desired
				};
			}
			continue;
		}
		await editor.edit(entry, (cur) => {
			const curPlugins = Array.isArray(cur.plugins) ? cur.plugins : [];
			return {
				...cur,
				plugins: mergeRowIntents(curPlugins, rows) ?? curPlugins
			};
		});
		materialized += 1;
		for (const [rowId, row] of Object.entries(rows)) mcp[presetRowId][rowId] = {
			desired: row.desired,
			lastApplied: row.desired,
			config: row.config,
			...row.config && Object.keys(row.config).length > 0 ? { configAppliedYaml: configKeysToYamlText(row.config) } : {}
		};
	}
	await writeState(state);
	return materialized;
}
/**
* 把 state 里的行意图合并进声明行的 plugins 数组；**无变化返回 undefined**（幂等闸）。
*
* - `desired === true` → 该行写 `disabled: true`；`desired === false` → 删除 `disabled` 键
*   （与旧 setRowFlag 的「value=false 即移除标记」同语义）。
* - `config` 键（「更多配置」意图）：先按 state 里的 `configAppliedYaml` 判定是否已物化，
*   未物化则整键合并进该行 `config`；0.1.7 不再有文本写入，`!!js` 表达式由 config-editor
*   自己的 `__jsExpr` → `!!js` 标签回写处理。
*/
function mergeRowIntents(plugins, rows) {
	let changed = false;
	const next = plugins.map((plugin) => {
		const want = rows[String(plugin.id ?? "")];
		if (want === void 0) return plugin;
		let row = plugin;
		if (want.desired === true) {
			if (plugin.disabled !== true) {
				row = {
					...row,
					disabled: true
				};
				changed = true;
			}
		} else if ("disabled" in row) {
			row = { ...row };
			delete row.disabled;
			changed = true;
		}
		if (want.config && Object.keys(want.config).length > 0 && configKeysToYamlText(want.config) !== want.configAppliedYaml) {
			const base = row.config !== null && typeof row.config === "object" && !Array.isArray(row.config) ? row.config : {};
			row = {
				...row,
				config: {
					...base,
					...want.config
				}
			};
			changed = true;
		}
		return row;
	});
	return changed ? next : void 0;
}
//#endregion
//#region src/routes.ts
/**
* HTTP 路由层：控制动作（toggleMcp/toggleSkill）与全部 /api/mcp-skill-panel/* 端点。
*
* 从 index.ts 拆出（可维护性批次 P1-1），并收敛端点样板（P2-6）：
* defineHandler 统一 method 校验 / 异步错误响应 / {ok:true,...} 包装。
*/
/**
* B4：网关行 serverName → 当前会话 preset 行定位（entryId 映射不到 preset entryId，
* 按 serverName 精确匹配；presetId 取当前会话 composedPreset，无会话返回 undefined）。
*/
async function findPresetRowByServerNameLike(ctx, serverName) {
	try {
		const { resolveAgent } = await import("./collect-D0sDRhuc.mjs");
		const agent = resolveAgent(ctx, void 0);
		const presetId = agent ? ctx.agentPresets.composedPreset(agent.ctx) ?? null : null;
		if (!presetId) return void 0;
		const row = await findPresetRowByServerName(ctx, presetId, serverName);
		if (!row) return void 0;
		return {
			presetId,
			row,
			presetRowId: row.presetRowId
		};
	} catch {
		return;
	}
}
const API_PREFIX = "/api/mcp-skill-panel";
/** 旧前缀（0.3.1 及以前为 /api/runtime-inventory），保留兼容 */
const LEGACY_API_PREFIX = "/api/runtime-inventory";
/** skill toggle 后等待 watcher 失效 catalog 的最长时间 */
const SKILL_TOGGLE_CONFIRM_MS = 5e3;
/** 进程级随机令牌：写操作（启停/config）要求客户端在 x-panel-token 头携带；
* 阻断跨源 / DNS-rebinding 对本地控制端点的盲写。GET 只读保持开放。 */
const PANEL_TOKEN = randomBytes(32).toString("hex");
/** readBody 体积上限：防无界 body 累积（本地 DoS 向量）。 */
const MAX_BODY_BYTES = 65536;
/** 行配置白名单：serverName + 可编辑 config 键（与 preset.EDITABLE_CONFIG_KEYS 同源）。 */
const ROW_CONFIG_KEYS = ["serverName", ...EDITABLE_CONFIG_KEYS];
/** `/models` 的 provider/模型目录 TTL（ms）。见 modelsCatalog 的取舍注释。 */
const MODELS_TTL_MS = 6e4;
/** `/models` 单次抓取的时间上界（ms）。见 modelsCatalog 的超时注释：本端点是**开放读端点**，
* 不能被一个卡住的 adapter 永久黏住（无超时 + 单飞 = 该 adapter 恢复前对所有调用者不可用）。 */
const MODELS_FETCH_TIMEOUT_MS = 8e3;
function json(res, code, body) {
	res.statusCode = code;
	res.setHeader("content-type", "application/json");
	res.end(JSON.stringify(body));
}
function ok(res, data) {
	json(res, 200, {
		ok: true,
		...data
	});
}
/**
* 读请求体（上限 MAX_BODY_BYTES 字节）。
*
* P1-2 修复（2026-09-15）：
*  ① 拼串改走 StringDecoder：原先 `body += String(chunk)`，多字节字符正好跨 chunk 边界时
*     两个半个字符各自被 String(chunk) 解成 U+FFFD（乱码）——任何含中文的 body
*     （例如中文 cwd / 中文 args / skill 描述）在多包到达下都会损坏。
*     长度同理改按字节计（Buffer.byteLength），不再按「解码后字符数」估。
*  ② 超限分支先解绑监听器再 destroy：原先只 destroy，request 上仍挂着 data/end/error
*     三个闭包（闭包持有已 reject 的 promise 与 body 累积串）→ 每个被拒请求泄漏一份。
*     正常结束同样显式解绑（同一 cleanup 路径）。
*/
function readBody(req) {
	return new Promise((resolve, reject) => {
		const decoder = new StringDecoder("utf8");
		let bytes = 0;
		let body = "";
		const onData = (chunk) => {
			bytes += Buffer.byteLength(chunk, "utf8");
			if (bytes > MAX_BODY_BYTES) {
				cleanup();
				req.destroy();
				reject(/* @__PURE__ */ new Error(`body exceeds ${MAX_BODY_BYTES} bytes`));
				return;
			}
			body += typeof chunk === "string" ? chunk : decoder.write(chunk);
		};
		const onEnd = () => {
			body += decoder.end();
			cleanup();
			resolve(body);
		};
		const onError = (error) => {
			cleanup();
			reject(error);
		};
		const cleanup = () => {
			req.off("data", onData);
			req.off("end", onEnd);
			req.off("error", onError);
		};
		req.on("data", onData);
		req.on("end", onEnd);
		req.on("error", onError);
	});
}
function queryParam(url, key) {
	const m = new RegExp(`[?&]${key}=([^&]+)`).exec(url);
	return m ? decodeURIComponent(m[1]) : void 0;
}
/** 写操作 token 校验（x-panel-token === 本进程随机令牌）。 */
function tokenOk(req) {
	return req.headers["x-panel-token"] === PANEL_TOKEN;
}
/** 端点样板：method 校验 + 异步执行 + {ok:true} 包装 + 统一错误码（POST 参数错 400 / GET 服务错 500）。
* guarded=true 时要求 x-panel-token 匹配（写操作鉴权）。 */
function handle(method, run, guarded = false) {
	return (req, res) => {
		if (req.method !== method) {
			json(res, 405, {
				ok: false,
				error: "method-not-allowed"
			});
			return;
		}
		if (guarded && !tokenOk(req)) {
			json(res, 401, {
				ok: false,
				error: "unauthorized"
			});
			return;
		}
		Promise.resolve(run(req)).then((data) => ok(res, data)).catch((error) => json(res, method === "POST" ? 400 : 500, {
			ok: false,
			error: messageOf(error)
		}));
	};
}
/**
* 同 path 多 method 路由：webServer 的 exact 路由按 path 唯一（同 path 重复注册
* 会中断后续注册），因此 GET+POST 共存的端点必须合并为单个 handler 内部分发。
* guardPosts=true 时仅 POST 需要 x-panel-token（GET 只读端点始终开放，
* 与 0.4.7+「读端点开放、写操作鉴权」的设计一致；2026-08-27 修复：此前
* guardPosts 对 GET 也生效，/config 读取被锁 → 面板生效时机恒显示默认值）。
*/
function handleAny(entries, guardPosts = false) {
	if (!guardPosts && entries.some((e) => e.method === "POST")) throw new Error("handleAny: POST entries require guardPosts=true");
	return (req, res) => {
		const entry = entries.find((e) => e.method === req.method);
		if (!entry) {
			json(res, 405, {
				ok: false,
				error: "method-not-allowed"
			});
			return;
		}
		handle(entry.method, entry.run, guardPosts && entry.method === "POST")(req, res);
	};
}
async function toggleMcp(deps, entryId, disabled, applyMode) {
	const { ctx } = deps;
	const mode = applyMode ?? stateApplyMode(await readState());
	let entry;
	try {
		entry = ctx.loader.resolve(entryId);
	} catch {
		entry = void 0;
	}
	if (!entry) entry = findStandingEntryById(entryId);
	if (!entry || gatewayServerOfEntryId(entryId) !== null) {
		const gwServer = gatewayServerOfEntryId(entryId);
		const found = (gwServer ? await findPresetRowByServerNameLike(ctx, gwServer).catch(() => void 0) : void 0) ?? await findPresetRowByEntryId(ctx, entryId).catch(() => void 0);
		if (found) {
			const declRowId = found.presetRowId;
			if (declRowId.length > 0) {
				const state = await readState();
				state.mcp ??= {};
				state.mcp[declRowId] ??= {};
				state.mcp[declRowId][found.row.rowId] = {
					desired: disabled,
					lastApplied: found.row.disabled
				};
				await writeState(state);
			}
			pendingMcp.set(entryId, {
				entryId,
				file: declRowId.length > 0 ? declRowId : null,
				rowId: found.row.rowId,
				disabled
			});
			if (!disabled && deps.controller) deps.controller.markUserEnabled(found.row.serverName);
			return {
				entryId,
				rowId: found.row.rowId,
				serverName: found.row.serverName,
				disabled,
				desired: disabled,
				running: found.row.running,
				persisted: declRowId.length > 0,
				file: declRowId.length > 0 ? declRowId : null,
				applied: false,
				pending: true,
				source: "gateway"
			};
		}
	}
	if (!entry) throw new Error(`entry "${entryId}" is not an MCP row`);
	if (!isMcpEntry(entry)) throw new Error(`entry "${entryId}" is not an MCP row`);
	const rowId = entry.options.id;
	const serverName = serverNameOf(entry);
	const projectWorkspace = projectServerOwner(serverName);
	if (projectWorkspace !== void 0) {
		if (!disabled && deps.controller) deps.controller.markUserEnabled(serverName);
		const state = await readState();
		state.projectMcp ??= {};
		state.projectMcp[projectWorkspace] ??= {};
		state.projectMcp[projectWorkspace][serverName] = disabled;
		await writeState(state);
		return {
			entryId,
			rowId,
			serverName,
			disabled,
			running: entry.fiber !== void 0,
			persisted: true,
			workspace: projectWorkspace,
			applied: true,
			pending: false
		};
	}
	const deferred = mode === "next-session";
	if (deferred) {
		const declRowId = presetDeclarationRowIdForRow(ctx, rowId);
		pendingMcp.set(entryId, {
			entryId,
			file: declRowId ?? null,
			rowId,
			disabled
		});
	} else {
		pendingMcp.delete(entryId);
		if (disabled) {
			const presetSnapshot = deps.catalogRuntime.catalog[serverNameOf(entry)];
			if (!presetSnapshot || presetSnapshot.tools.length === 0) try {
				await deps.controller?.fetchInventory(serverNameOf(entry), 1500);
			} catch (error) {
				ctx.logger.warn?.(`mcp-skill-panel: pre-close inventory snapshot for "${serverNameOf(entry)}" failed: ${messageOf(error)}`);
			}
		}
		if (!disabled && deps.controller) deps.controller.markUserEnabled(serverNameOf(entry));
	}
	const declRowId = presetDeclarationRowIdForRow(ctx, rowId);
	let persisted = false;
	if (declRowId !== void 0) {
		const state = await readState();
		state.mcp ??= {};
		state.mcp[declRowId] ??= {};
		state.mcp[declRowId][rowId] = {
			desired: disabled,
			lastApplied: entry.disabled === true
		};
		await writeState(state);
		persisted = true;
	}
	return {
		entryId,
		rowId,
		serverName,
		disabled,
		running: entry.fiber !== void 0,
		persisted,
		file: declRowId ?? null,
		applied: !deferred,
		pending: deferred
	};
}
async function toggleSkill(deps, skillName, disabled, sessionId) {
	const { ctx } = deps;
	const agent = resolveAgent(ctx, sessionId);
	const cwd = agent?.session?.header?.cwd;
	const def = await ctx.skills.get(skillName, {
		scope: agent,
		cwd
	});
	if (!def?.path) throw new Error(`skill "${skillName}" has no file path (${def?.source ?? "unknown source"})`);
	const text = await readFile(def.path, "utf8");
	const next = setSkillFlag(text, disabled);
	if (next !== text) await writeFile(def.path, next, "utf8");
	const deadline = Date.now() + SKILL_TOGGLE_CONFIRM_MS;
	let confirmed = false;
	let wait = 80;
	while (Date.now() < deadline) {
		const after = await ctx.skills.get(skillName, {
			scope: agent,
			cwd
		});
		if (after && after.invocation?.modelInvocable === !disabled) {
			confirmed = true;
			break;
		}
		const remaining = deadline - Date.now();
		if (remaining <= 0) break;
		await ctx.timeout(Math.min(wait, remaining));
		wait = Math.min(wait * 2, 1e3);
	}
	pruneExpired(confirmedSkills, Date.now());
	if (confirmed) confirmedSkills.set(skillName, {
		modelInvocable: !disabled,
		at: Date.now()
	});
	return {
		name: skillName,
		disabled,
		modelInvocable: !disabled,
		path: def.path,
		confirmed
	};
}
/** 0.6.0：配置合法性校验（UI 预校验与后端落盘共用同一套规则）。 */
function validateRowConfig(config) {
	const transport = config.transport === void 0 ? void 0 : String(config.transport);
	if (transport !== void 0 && transport !== "stdio" && transport !== "streamable-http") throw new Error(`transport 只能是 stdio 或 streamable-http（收到 ${transport}）`);
	const hasCommand = typeof config.command === "string" && config.command.trim().length > 0;
	const hasUrl = typeof config.url === "string" && config.url.trim().length > 0;
	if (transport === "streamable-http") {
		if (!hasUrl) throw new Error("streamable-http 需要 url");
	} else if (transport === "stdio" || transport === void 0 && hasCommand) {
		if (!hasCommand) throw new Error("stdio 需要 command");
	} else if (!hasCommand && !hasUrl) throw new Error("需要 command（stdio）或 url（streamable-http）之一");
	if (config.url !== void 0 && !/^https?:\/\//i.test(String(config.url))) throw new Error("url 需以 http:// 或 https:// 开头");
	if (config.args !== void 0 && !Array.isArray(config.args)) throw new Error("args 必须是数组");
	if (config.cwd !== void 0 && (typeof config.cwd !== "string" || config.cwd.length === 0)) throw new Error("cwd 必须是非空字符串");
	if (config.toolCallTimeoutMs !== void 0) {
		const n = Number(config.toolCallTimeoutMs);
		if (!Number.isFinite(n) || n <= 0) throw new Error("toolCallTimeoutMs 必须是正数");
	}
	for (const mapKey of ["env", "headers"]) {
		const value = config[mapKey];
		if (value === void 0) continue;
		if (value === null || typeof value !== "object" || Array.isArray(value)) throw new Error(`${mapKey} 必须是键值对象`);
	}
}
/**
* 0.6.0：把配置意图写进 state.json（运行期唯一安全的写面）。
* 结构：state.mcp[预设声明行 id][行 id].config —— 启动早期由 syncPresetFiles 物化。
* 0.1.7：第二级键仍是行 id，第一级由「预设文件路径」改为「预设声明行的 Loader 行 id」。
*/
async function writeRowConfigIntent(server, described, config) {
	const file = typeof described.presetRowId === "string" ? described.presetRowId : null;
	const rowId = typeof described.rowId === "string" ? described.rowId : null;
	if (!file || !rowId) throw new Error(`无法定位该行的预设声明行/行 id（server=${server}）`);
	const state = await readState();
	state.mcp ??= {};
	state.mcp[file] ??= {};
	const prev = state.mcp[file][rowId];
	const lastApplied = prev?.lastApplied ?? null;
	state.mcp[file][rowId] = {
		desired: prev?.desired ?? false,
		lastApplied,
		config
	};
	await writeState(state);
	return {
		file,
		rowId,
		config
	};
}
let rowConfigApplyHook = null;
/**
* 由 index.ts 在 apply 里注入（热改 live entry 的 config）；传 null 或调用返回的 disposer 可清除。
* 返回的释放函数只清「仍是传入的那份 hook」（防旧代卸载把新代刚注入的钩子抹掉）。
*/
function setRowConfigApplyHook(hook) {
	rowConfigApplyHook = hook;
	return () => {
		if (rowConfigApplyHook === hook) rowConfigApplyHook = null;
	};
}
async function applyRowConfigToLive(server, config) {
	if (!rowConfigApplyHook) return {
		ok: false,
		error: "热应用不可用（钩子未注入）"
	};
	return rowConfigApplyHook(server, config);
}
/** 0.6.0：描述某个 standing 行的**全量挂载配置**与运行态（只读；/debug/rowConfig 与配置编辑共用）。 */
async function describeRow(ctx, server) {
	const entry = findStandingEntryByServer(server);
	const out = {
		server,
		standing: standingDiag(),
		entryFound: entry !== void 0
	};
	if (!entry) return out;
	const cfg = entry.options.config ?? {};
	const safe = {};
	for (const k of ROW_CONFIG_KEYS) if (cfg[k] !== void 0) safe[k] = cfg[k];
	out.entryId = String(entry.id);
	out.rowId = entry.options.id ?? null;
	out.disabled = entry.disabled === true;
	out.running = entry.fiber !== void 0;
	out.config = safe;
	out.configKeys = Object.keys(cfg);
	out.presetRowId = String(entry.options.id ?? "").length > 0 ? presetDeclarationRowIdForRow(ctx, String(entry.options.id ?? "")) ?? null : null;
	return out;
}
/**
* GET 回传脱敏占位（P1-1，2026-09-15）。
*
* 问题：/mcp/rowConfig 与 /debug/rowConfig 的 GET 经 describeRow 回传 **求值后** 的
* env/headers（里面通常就是 token / API key），而这两个 GET 端点按设计**不要求**
* x-panel-token（「读端点开放、写操作鉴权」）——于是任何本地页面/脚本一发起 GET
* 就能把 secrets 原样取走，写侧却要令牌，防线是反的。
*
* 边界：脱敏**只发生在 GET/POST 响应体的组装处**，describeRow 内部仍返回真值
* （POST 的「live 现值 → set/unset」合并必须基于真值，否则改 cwd 会把 env 一并
* 写成占位符）；存储、live 配置、意图落盘一律不动，POST 写侧照收真值。
*/
const MASKED_VALUE = "***MASKED***";
const MASK_KEYS = ["env", "headers"];
/** 浅拷 + 置换敏感段：键名保留（面板要能看出「有哪些 key」），值一律换成固定占位。 */
function maskSecrets(config) {
	const out = { ...config };
	for (const key of MASK_KEYS) {
		const value = out[key];
		if (value === null || typeof value !== "object" || Array.isArray(value)) continue;
		const masked = {};
		for (const name of Object.keys(value)) masked[name] = MASKED_VALUE;
		out[key] = masked;
	}
	return out;
}
/**
* F3b（2026-09-15）哨兵：**占位符即「保留原值」**。
*
* 问题：F3 让 GET 回传把 env/headers 的值换成 MASKED_VALUE，而面板 client
* （views.tsx RowConfigModal）是「读回显 → 进文本框 → 整体 POST 回写」结构：
* 用户打开弹窗只改 cwd 就点保存，也会把占位符当真值写回 → 真 token 被抹掉。
*
* 修法（纯后端，client 不动）：写侧把占位符解释成"这一条保持 live 现值"——
*   · 占位值 + live 有对应键 → 恢复 live 真值；
*   · 占位值 + live 无对应键 → **丢弃该条**（绝不把占位符本身存进去）；
*   · 非占位值 → 照收（真轮换 token 必须生效）；被 unset 删掉的键不会出现在 next 里。
* next[key] 非对象（字符串/数组/null）原样放过，交给 validateRowConfig 判错。
*/
function unmaskEcho(next, live) {
	const out = { ...next };
	for (const key of MASK_KEYS) {
		const incoming = out[key];
		if (incoming === null || typeof incoming !== "object" || Array.isArray(incoming)) continue;
		const base = live[key];
		const liveMap = base !== null && typeof base === "object" && !Array.isArray(base) ? base : {};
		const merged = {};
		for (const name of Object.keys(incoming)) {
			const value = incoming[name];
			if (value !== MASKED_VALUE) {
				merged[name] = value;
				continue;
			}
			if (Object.prototype.hasOwnProperty.call(liveMap, name)) merged[name] = liveMap[name];
		}
		out[key] = merged;
	}
	return out;
}
/** describeRow 回传体的脱敏包装（GET 回传与 POST 的 before/after/willWrite 回显共用）。 */
function maskDescribed(described) {
	const config = described.config;
	if (config === null || typeof config !== "object" || Array.isArray(config)) return described;
	return {
		...described,
		config: maskSecrets(config)
	};
}
async function pathExists(path) {
	try {
		await access(path);
		return true;
	} catch {
		return false;
	}
}
/**
* 解析 skill 的项目根：与 dsh-skill-filesystem 的 findProjectRoot 一致 ——
* 从 cwd 向上找最近含 .git 的目录，找不到退化为 cwd 本身。
* （skill 的项目发现走这个规则，MCP 的工作空间规则是裸 cwd，两者不同。）
*/
async function resolveSkillProjectRoot(cwd) {
	let current = cwd;
	for (;;) {
		if (await pathExists(join(current, ".git"))) return current;
		const parent = parse(current).root;
		if (current === parent) return cwd;
		current = dirname(current);
	}
}
/** 添加 skill：name/description/body → <root>/skills/<name>/SKILL.md（存在即拒绝）。 */
async function addSkill(name, description, body, target, workspace) {
	if (!isValidSkillName(name)) throw new Error(`技能名 "${name}" 需为 kebab-case（小写字母/数字/连字符）`);
	if (description.trim().length === 0) throw new Error("描述不能为空");
	if (body.trim().length === 0) throw new Error("指令（正文）不能为空");
	let base;
	if (target === "global") base = join(homedir(), ".dsh", "skills");
	else {
		if (typeof workspace !== "string" || workspace.length === 0) throw new Error("project 目标需要 workspace（当前会话工作空间）");
		base = join(await resolveSkillProjectRoot(workspace), ".dsh", "skills");
	}
	const dir = join(base, name);
	if (await pathExists(dir)) throw new Error(`技能已存在：${dir}`);
	await mkdir(dir, { recursive: true });
	const file = join(dir, "SKILL.md");
	try {
		await writeFile(file, buildSkillMd(name, description, body), {
			encoding: "utf8",
			flag: "wx"
		});
	} catch (error) {
		if (error.code === "EEXIST") throw new Error(`技能已存在：${dir}`);
		throw error;
	}
	return { path: file };
}
/** 上一次真实抓取的目录 + 在飞的抓取（单飞）。进程级：目录与面板一样是进程全局读数。 */
const modelsCache = {
	fetchedAt: null,
	providers: null,
	inflight: null,
	startedSeq: 0,
	acceptedSeq: 0
};
/** 清空目录缓存（**仅供自测**：TTL 命中 / 失效 / 超时三条路径在 Node 侧的唯一入口）。 */
function __resetModelsCache() {
	modelsCache.fetchedAt = null;
	modelsCache.providers = null;
	modelsCache.inflight = null;
	modelsCache.startedSeq = 0;
	modelsCache.acceptedSeq = 0;
}
/** 超时哨兵：`Promise.race` 无法把「超时」与「抓取真的返回空目录」区分开，故用唯一对象标记。 */
const MODELS_FETCH_TIMEOUT = Symbol("modelsFetchTimeout");
/** 抓取时间上界的 promise：到点用哨兵 resolve（**不取消**那次真实抓取，见 modelsCatalog）。 */
function fetchDeadline(ms) {
	return new Promise((resolve) => {
		setTimeout(() => resolve(MODELS_FETCH_TIMEOUT), ms).unref?.();
	});
}
/** 发起一次真实抓取并登记为在飞（单飞）。返回登记进 `modelsCache.inflight` 的那个 promise。 */
function startModelsFetch(llm) {
	const seq = ++modelsCache.startedSeq;
	const fetch = fetchProviderCatalog(llm).then((providers) => {
		if (seq >= modelsCache.acceptedSeq) {
			modelsCache.acceptedSeq = seq;
			modelsCache.providers = providers;
			modelsCache.fetchedAt = Date.now();
		}
		return providers;
	});
	let inflight;
	inflight = fetch.finally(() => {
		if (modelsCache.inflight === inflight) modelsCache.inflight = null;
	});
	modelsCache.inflight = inflight;
	return inflight;
}
/**
* 取 provider/模型目录，带 TTL 缓存与单飞。
*
* 取舍（为什么必须缓存）：`listModels` 是逐个 provider 打到 adapter 的调用，可能
* 触达网络；而 `/models` 与其它读端点一样是**无鉴权 GET**（本仓「读端点开放、
* 写操作鉴权」的设计，见 handleAny 注释）。TTL 缓存把这条开放端点的扇出上界锁死
* 成**每 60s 至多一次**完整抓取 —— 这就是对「无鉴权读端点会放大到 adapter」的
* 缓解手段；单飞再保证并发请求共享同一个在飞 promise，不会因并发而乘上扇出。
*
* `cached` 的语义：本次响应**直接取自**已完成的 TTL 缓存（没有参与任何抓取）。
* 与别人共享在飞抓取的并发请求同样是 `false` —— 它们确实不是从缓存拿到的。
*
* 时间上界（为什么必须有）：单飞把「一个 adapter 卡住」从「一次慢响应」放大成「端点对外
* 不可用」—— `inflight` 一旦被一个**永不 settle** 的 `listModels` 钉住，之后每个 `/models`
* 请求都 await 同一个 pending promise（对外表现为「宿主 llm 服务未提供 provider 目录」，
* 连报错都没有）。故单次抓取套 `Promise.race` 上界 `MODELS_FETCH_TIMEOUT_MS`：
* 超时只改**本次请求**的返回（空目录 + `cached:false`），不写缓存、不动 `fetchedAt`，
* 并清掉 `inflight` 让下一个请求能重新发起抓取；迟到的真实结果照常写缓存。
*
* @param llm - 经 ctx.inject 捕获的 llm 服务引用（缺失时降级为空目录，不抛）。
* @param timeoutMs - 抓取时间上界（ms），**仅供自测注入**（默认 `MODELS_FETCH_TIMEOUT_MS`；
* 生产调用点不传，避免把一个「测试用的口子」变成第二个配置面）。
*/
async function modelsCatalog(llm, timeoutMs = MODELS_FETCH_TIMEOUT_MS) {
	const now = Date.now();
	if (modelsCache.providers !== null && modelsCacheFresh(modelsCache.fetchedAt, now, MODELS_TTL_MS)) return {
		providers: modelsCache.providers,
		cached: true,
		fetchedAt: modelsCache.fetchedAt
	};
	const inflight = modelsCache.inflight ?? startModelsFetch(llm);
	const raced = await Promise.race([inflight, fetchDeadline(timeoutMs)]);
	if (raced === MODELS_FETCH_TIMEOUT) {
		if (modelsCache.inflight === inflight) modelsCache.inflight = null;
		return {
			providers: [],
			cached: false,
			fetchedAt: modelsCache.fetchedAt
		};
	}
	return {
		providers: raced,
		cached: false,
		fetchedAt: modelsCache.fetchedAt
	};
}
/** 中间层运行态三字段的同一投影（/config GET、/config POST、/models 共用）。 */
function autoManageView(runtime, state) {
	return {
		autoManage: runtime.autoManage,
		autoManageByRoute: stateAutoManageByRoute(state),
		autoManageMounted: runtime.autoManageMounted
	};
}
/** /config 端点：读/写中间层运行态、按模型覆盖表、applyMode 与工具预算（写操作需令牌）。 */
function createConfigRoute(caches, catalogRuntime, config) {
	const { invalidateMcp } = caches;
	return handleAny([{
		method: "GET",
		run: async () => {
			const state = await readState();
			return {
				...autoManageView(catalogRuntime, state),
				middleLayerHides: stateMiddleLayerHides(state),
				applyMode: stateApplyMode(state),
				configAutoManage: config.autoManage ?? null,
				toolBudget: stateToolBudget(state) ?? null,
				idleUnload: catalogRuntime.idleUnload,
				keepAliveMs: catalogRuntime.keepAliveMs
			};
		}
	}, {
		method: "POST",
		run: async (req) => {
			const parsed = JSON.parse(await readBody(req) || "{}");
			const state = await readState();
			state.config ??= {};
			const routeKeyOf = (table) => JSON.stringify(Object.entries(table).sort(([a], [b]) => a.localeCompare(b)));
			const masterOf = (s) => typeof s.config?.autoManage === "boolean" ? s.config.autoManage : catalogRuntime.autoManage;
			const prevMaster = masterOf(state);
			const prevRouteKey = routeKeyOf(stateAutoManageByRoute(state));
			const prevHides = stateMiddleLayerHides(state);
			if (typeof parsed.autoManage === "boolean") state.config.autoManage = parsed.autoManage;
			if (parsed.routeOverride && typeof parsed.routeOverride.key === "string" && parsed.routeOverride.key.length > 0) {
				const table = state.config.autoManageByRoute ??= {};
				const value = parsed.routeOverride.value;
				if (typeof value === "boolean") table[parsed.routeOverride.key] = value;
				else delete table[parsed.routeOverride.key];
				if (Object.keys(table).length === 0) delete state.config.autoManageByRoute;
			}
			if (parsed.middleLayerHides === "disabled" || parsed.middleLayerHides === "all") state.config.middleLayerHides = parsed.middleLayerHides;
			if (parsed.applyMode === "immediate" || parsed.applyMode === "next-session") state.config.applyMode = parsed.applyMode;
			if (parsed.toolBudget === null) delete state.config.toolBudget;
			else if (typeof parsed.toolBudget === "number" && Number.isFinite(parsed.toolBudget) && parsed.toolBudget > 0) state.config.toolBudget = Math.round(parsed.toolBudget);
			if (typeof parsed.idleUnload === "boolean") state.config.idleUnload = parsed.idleUnload;
			await writeState(state);
			const master = masterOf(state);
			const byRoute = stateAutoManageByRoute(state);
			const hides = stateMiddleLayerHides(state);
			if (master !== prevMaster || routeKeyOf(byRoute) !== prevRouteKey || hides !== prevHides) catalogRuntime.applyAutoManage(master, byRoute, hides);
			if (typeof parsed.idleUnload === "boolean" && parsed.idleUnload !== catalogRuntime.idleUnload) catalogRuntime.setIdleUnload(parsed.idleUnload);
			invalidateMcp();
			return {
				...autoManageView(catalogRuntime, state),
				middleLayerHides: stateMiddleLayerHides(state),
				applyMode: stateApplyMode(state),
				toolBudget: stateToolBudget(state) ?? null,
				idleUnload: catalogRuntime.idleUnload,
				keepAliveMs: catalogRuntime.keepAliveMs
			};
		}
	}], true);
}
/** /debug 端点（只读）：catalog 规模、scope 诊断、宿主 L1/standing/网关/回收器/控制层运行态。 */
function createDebugRoute(ctx, caches, catalogRuntime) {
	return handle("GET", async () => {
		const catalog = {};
		for (const [server, info] of Object.entries(catalogRuntime.catalog)) catalog[server] = {
			tools: info.tools.length,
			fetchedAt: info.fetchedAt,
			source: info.source
		};
		let gateway;
		let controller;
		let inventory;
		try {
			const { gatewayStateForDebug, controllerStatusForDebug, inventoryTraceForDebug } = await import("./index.js");
			gateway = gatewayStateForDebug();
			controller = controllerStatusForDebug();
			inventory = inventoryTraceForDebug();
		} catch {
			gateway = void 0;
			controller = void 0;
		}
		let reaper;
		let counters;
		try {
			const { reaperDiagnostics, controllerCounters } = await import("./mcpcall-ChGrNfMD.mjs").then((n) => n.l);
			reaper = reaperDiagnostics();
			counters = controllerCounters();
		} catch {
			reaper = void 0;
			counters = void 0;
		}
		const scopeDiag = { error: null };
		try {
			const scopeKey = await resolveCollectScopeKey(ctx, void 0);
			const scoped = scopeKey ? getSchemasView(ctx, caches, scopeKey, DOMAIN_TTL_MS) : [];
			const globalView = getSchemasView(ctx, caches, void 0, DOMAIN_TTL_MS);
			const mcpNames = (scopeKey ? mergeSchemas(scoped, globalView) : scoped).map((s) => String(s?.name ?? "")).filter((name) => name.startsWith("mcp__"));
			const scopedMcp = scoped.map((s) => String(s?.name ?? "")).filter((name) => name.startsWith("mcp__"));
			const globalMcp = globalView.map((s) => String(s?.name ?? "")).filter((name) => name.startsWith("mcp__"));
			scopeDiag.scopeKeyType = scopeKey ? typeof scopeKey : null;
			scopeDiag.scopeKeySource = scopeKeySource();
			scopeDiag.scopedTotal = scoped.length;
			scopeDiag.scopedMcpTools = scopedMcp.length;
			scopeDiag.globalTotal = globalView.length;
			scopeDiag.globalMcpTools = globalMcp.length;
			scopeDiag.mergedMcpTools = mcpNames.length;
			scopeDiag.scopedMcpSample = scopedMcp.slice(0, 20);
			scopeDiag.globalMcpSample = globalMcp.slice(0, 20);
		} catch (error) {
			scopeDiag.error = messageOf(error);
		}
		const l1LoaderTools = [];
		for (const info of Object.values(catalogRuntime.catalog)) for (const tool of info.tools) {
			const name = String(tool.name ?? "");
			if (name.startsWith("mcp__") && name.endsWith("__load_tools")) l1LoaderTools.push(name);
		}
		return {
			diag: catalogRuntime.diag,
			catalog,
			scopeDiag,
			l1: {
				loaderTools: l1LoaderTools,
				loaderToolCount: l1LoaderTools.length
			},
			standingDiag: standingDiag(),
			...controller ? { controllerStatus: controller } : {},
			...inventory !== void 0 ? { inventoryTrace: inventory } : {},
			...reaper !== void 0 ? { reaper } : {},
			...counters !== void 0 ? { counters } : {},
			...gateway ? { gateway } : {}
		};
	});
}
/**
* 0.6.0「更多配置」：读/写某个 MCP 行的**挂载配置**（cwd/command/args/env/url/headers…）。
* 
* 动机：面板卡片只显示 serverName/transport/disabled，看不到 cwd 一类字段；而
* codegraph 这类按 cwd 认项目的 MCP 一旦缺 cwd 就表现为"行在跑却零工具"。
* 
* 三段式（与 toggle 的架构一致，铁律不破）：
*   ① 立即生效：热改 live entry 的 config（实测干净：entry.update({config}) 不丢行）；
*   ② 意图落盘：写 state.json（运行期唯一安全的写面）；
*   ③ 启动物化：syncPresetFiles 在 apply 早期把意图写进预设行。
*/
function createRowConfigRoute(ctx, caches) {
	const { invalidateMcp } = caches;
	return handleAny([{
		method: "GET",
		run: async (req) => {
			const server = (new URL(req.url ?? "/", "http://127.0.0.1").searchParams.get("server") ?? "").trim();
			if (!server) throw new Error("server is required");
			return {
				...maskDescribed(await describeRow(ctx, server)),
				editableKeys: EDITABLE_CONFIG_KEYS
			};
		}
	}, {
		method: "POST",
		run: async (req) => {
			const body = JSON.parse(await readBody(req) || "{}");
			const server = String(body.server ?? "").trim();
			if (!server) throw new Error("server is required");
			const described = await describeRow(ctx, server);
			if (described.entryFound !== true) throw new Error(`standing 行未找到：${server}`);
			const badKeys = [...Object.keys(body.set ?? {}), ...body.unset ?? []].filter((k) => !EDITABLE_CONFIG_KEYS.includes(k));
			if (badKeys.length > 0) throw new Error(`不允许的配置键：${badKeys.join(", ")}`);
			const live = described.config ?? {};
			let nextConfig = { ...live };
			for (const key of body.unset ?? []) delete nextConfig[key];
			for (const [key, value] of Object.entries(body.set ?? {})) nextConfig[key] = value;
			nextConfig = unmaskEcho(nextConfig, live);
			validateRowConfig(nextConfig);
			await writeRowConfigIntent(server, described, nextConfig);
			const applied = body.apply === false ? {
				ok: false,
				error: "skipped (apply:false)"
			} : await applyRowConfigToLive(server, nextConfig);
			invalidateMcp();
			return {
				ok: true,
				server,
				applied,
				after: maskDescribed(await describeRow(ctx, server))
			};
		}
	}], true);
}
/**
* 0.6.0 取证用（只读）：读某 server 行的**全量挂载配置**（含 cwd/command/args/env）。
* 
* 面板卡片只显示 serverName/transport/disabled，看不到 cwd 一类字段；而
* codegraph 这类按 cwd 认项目的 MCP，配置错在哪正是靠这个端点定位的
* （症状：行"在跑"却零工具，因为没有 cwd → 子进程在会话工作区找不到索引）。
* 同时附带模块身份读数（模块私有 WeakMap 若错位会静默失联）。
*/
function createDebugRowConfigRoute(ctx) {
	return handleAny([{
		method: "GET",
		run: async (req) => {
			const server = (new URL(req.url ?? "/", "http://127.0.0.1").searchParams.get("server") ?? "").trim();
			if (!server) throw new Error("server is required");
			return maskDescribed(await describeRow(ctx, server));
		}
	}, {
		method: "POST",
		run: async (req) => {
			const body = JSON.parse(await readBody(req) || "{}");
			const server = String(body.server ?? "").trim();
			if (!server) throw new Error("server is required");
			const entry = findStandingEntryByServer(server);
			if (!entry) throw new Error(`standing 行未找到：${server}`);
			const before = await describeRow(ctx, server);
			const live = entry.options.config ?? {};
			let next = { ...live };
			for (const key of body.unset ?? []) delete next[key];
			for (const [key, value] of Object.entries(body.set ?? {})) next[key] = value;
			next = unmaskEcho(next, live);
			const rejected = Object.keys(next).filter((k) => !ROW_CONFIG_KEYS.includes(k));
			if (rejected.length > 0) throw new Error(`不允许的配置键：${rejected.join(", ")}`);
			if (body.update === false) return {
				dryRun: true,
				before: maskDescribed(before),
				willWrite: maskSecrets(next)
			};
			let updateError = null;
			try {
				await entry.update({ config: next });
			} catch (error) {
				updateError = messageOf(error);
			}
			await new Promise((resolve) => setTimeout(resolve, 1200));
			return {
				updateError,
				before: maskDescribed(before),
				after: maskDescribed(await describeRow(ctx, server))
			};
		}
	}], true);
}
function makeRoutes(ctx, caches, catalogRuntime, config = {}, controller, triggerSnapshot) {
	const deps = {
		ctx,
		caches,
		catalogRuntime,
		controller
	};
	const { mcpCache, skillsCache, invalidateMcp, invalidateSkills } = caches;
	/** 分域读缓存的公共模板（同一 key/TTL/失败删键语义）。 */
	const cachedDomain = (cache, collect) => {
		return (sessionId) => {
			const key = sessionId ?? "*";
			pruneExpired(cache, Date.now());
			const hit = cache.get(key);
			if (hit && Date.now() - hit.at < 6e4) return hit.promise;
			const promise = collect(sessionId).catch((error) => {
				cache.delete(key);
				throw error;
			});
			cache.set(key, {
				at: Date.now(),
				promise
			});
			return promise;
		};
	};
	const cachedMcp = cachedDomain(mcpCache, (sessionId) => collectMcp(deps, sessionId));
	const cachedSkills = cachedDomain(skillsCache, (sessionId) => collectSkills(deps, sessionId));
	const routes = [
		{
			kind: "exact",
			path: `${API_PREFIX}/state`,
			handler: handle("GET", async (req) => {
				const url = req.url ?? "";
				const sessionId = queryParam(url, "session");
				const part = queryParam(url, "part") ?? "all";
				if (part === "mcp") return { state: await cachedMcp(sessionId) };
				if (part === "skills") return { state: await cachedSkills(sessionId) };
				const [mcp, skills] = await Promise.all([cachedMcp(sessionId), cachedSkills(sessionId)]);
				return { state: {
					...mcp,
					...skills,
					errors: [...mcp.errors, ...skills.errors]
				} };
			})
		},
		{
			kind: "exact",
			path: `${API_PREFIX}/mcp/toggle`,
			handler: handle("POST", async (req) => {
				const parsed = JSON.parse(await readBody(req) || "{}");
				if (!parsed.entryId) throw new Error("entryId is required");
				const applyMode = stateApplyMode(await readState());
				const result = await toggleMcp(deps, parsed.entryId, Boolean(parsed.disabled), applyMode);
				invalidateMcp();
				return result;
			}, true)
		},
		{
			kind: "exact",
			path: `${API_PREFIX}/mcp/toggleBatch`,
			handler: handle("POST", async (req) => {
				const parsed = JSON.parse(await readBody(req) || "{}");
				const toggles = Array.isArray(parsed.toggles) ? parsed.toggles : [];
				if (toggles.length === 0) throw new Error("toggles array is required (non-empty)");
				const items = toggles.map((item) => {
					if (!item?.entryId) throw new Error("entryId is required in every toggle item");
					return {
						entryId: item.entryId,
						disabled: Boolean(item.disabled)
					};
				});
				const applyMode = stateApplyMode(await readState());
				const results = [];
				let failed = 0;
				try {
					for (const item of items) try {
						results.push(await toggleMcp(deps, item.entryId, item.disabled, applyMode));
					} catch (error) {
						failed += 1;
						results.push({
							entryId: item.entryId,
							ok: false,
							error: messageOf(error)
						});
					}
					return {
						results,
						count: results.length,
						failed
					};
				} finally {
					invalidateMcp();
				}
			}, true)
		},
		{
			kind: "exact",
			path: `${API_PREFIX}/mcp/applyPending`,
			handler: handle("POST", async (req) => {
				if (JSON.parse(await readBody(req) || "{}").confirm !== true) throw new Error("applyPending 需要显式确认：请求体须带 { \"confirm\": true }（该操作会让当前会话下一轮 100% miss 前缀缓存，费率约为 hit 的 5–12.5 倍）。这是「用户已知晓费用」的强制生效出口，不接受静默调用。");
				const applied = await applyPendingMcp(deps);
				invalidateMcp();
				return {
					applied,
					confirmed: true
				};
			}, true)
		},
		{
			kind: "exact",
			path: `${API_PREFIX}/skill/toggle`,
			handler: handle("POST", async (req) => {
				const parsed = JSON.parse(await readBody(req) || "{}");
				if (!parsed.name) throw new Error("name is required");
				const result = await toggleSkill(deps, parsed.name, Boolean(parsed.disabled), parsed.session);
				invalidateSkills();
				return result;
			}, true)
		},
		{
			kind: "exact",
			path: `${API_PREFIX}/skill/add`,
			handler: handle("POST", async (req) => {
				const parsed = JSON.parse(await readBody(req) || "{}");
				if (typeof parsed.name !== "string" || parsed.name.trim().length === 0) throw new Error("name is required");
				if (typeof parsed.description !== "string") throw new Error("description is required");
				if (typeof parsed.body !== "string") throw new Error("body is required");
				const target = parsed.target === "project" ? "project" : "global";
				let workspace = typeof parsed.workspace === "string" && parsed.workspace.length > 0 ? parsed.workspace : void 0;
				if (!workspace) workspace = resolveAgent(ctx, void 0)?.session?.header?.cwd;
				const result = await addSkill(parsed.name, parsed.description, parsed.body, target, workspace);
				const agent = resolveAgent(ctx, void 0);
				const cwd = agent?.session?.header?.cwd;
				const deadline = Date.now() + SKILL_TOGGLE_CONFIRM_MS;
				let confirmed = false;
				let wait = 80;
				while (Date.now() < deadline) {
					if (await ctx.skills.get(parsed.name, {
						scope: agent,
						cwd
					}).catch(() => void 0)) {
						confirmed = true;
						break;
					}
					const remaining = deadline - Date.now();
					if (remaining <= 0) break;
					await ctx.timeout(Math.min(wait, remaining));
					wait = Math.min(wait * 2, 1e3);
				}
				pruneExpired(confirmedSkills, Date.now());
				if (confirmed) confirmedSkills.set(parsed.name, {
					modelInvocable: true,
					at: Date.now()
				});
				invalidateSkills();
				return {
					target,
					...result,
					confirmed
				};
			}, true)
		},
		{
			kind: "exact",
			path: `${API_PREFIX}/config`,
			handler: createConfigRoute(caches, catalogRuntime, config)
		},
		{
			kind: "exact",
			path: `${API_PREFIX}/models`,
			handler: handle("GET", async (req) => {
				const session = queryParam(req.url ?? "", "session") ?? null;
				const catalog = await modelsCatalog(catalogRuntime.routeServices.llm);
				const state = await readState();
				return {
					providers: catalog.providers,
					...autoManageView(catalogRuntime, state),
					active: activeRouteView(catalogRuntime.decisionFor(resolveAgent(ctx, session ?? void 0))),
					session,
					cached: catalog.cached,
					fetchedAt: catalog.fetchedAt
				};
			})
		},
		{
			kind: "exact",
			path: `${API_PREFIX}/token`,
			handler: handle("GET", async () => ({ token: PANEL_TOKEN }))
		},
		{
			kind: "exact",
			path: `${API_PREFIX}/debug`,
			handler: createDebugRoute(ctx, caches, catalogRuntime)
		},
		{
			kind: "exact",
			path: `${API_PREFIX}/mcp/rowConfig`,
			handler: createRowConfigRoute(ctx, caches)
		},
		{
			kind: "exact",
			path: `${API_PREFIX}/debug/rowConfig`,
			handler: createDebugRowConfigRoute(ctx)
		},
		{
			kind: "exact",
			path: `${API_PREFIX}/debug/collect`,
			handler: handle("POST", async () => {
				try {
					const { ensureOpenMountsForDebug } = await import("./index.js");
					await ensureOpenMountsForDebug().catch(() => void 0);
				} catch {}
				await triggerSnapshot();
				return { diag: catalogRuntime.diag };
			}, true)
		},
		{
			kind: "exact",
			path: `${API_PREFIX}/mcp/toolToggle`,
			handler: handle("POST", async (req) => {
				const parsed = JSON.parse(await readBody(req) || "{}");
				if (typeof parsed.serverName !== "string" || parsed.serverName.length === 0) throw new Error("serverName is required");
				if (typeof parsed.toolName !== "string" || parsed.toolName.length === 0) throw new Error("toolName is required");
				await setToolDisabled(parsed.serverName, parsed.toolName, Boolean(parsed.disabled));
				invalidateMcp();
				return {
					serverName: parsed.serverName,
					toolName: parsed.toolName,
					disabled: Boolean(parsed.disabled),
					disabledTools: [...disabledToolsOf(parsed.serverName)]
				};
			}, true)
		},
		{
			kind: "exact",
			path: `${API_PREFIX}/mcp/toolBulk`,
			handler: handleAny([{
				method: "POST",
				run: async (req) => {
					const parsed = JSON.parse(await readBody(req) || "{}");
					if (typeof parsed.serverName !== "string" || parsed.serverName.length === 0) throw new Error("serverName is required");
					if (typeof parsed.disabled !== "boolean") throw new Error("disabled (boolean) is required");
					const serverName = parsed.serverName;
					const row = (await cachedMcp(parsed.session)).mcp.find((item) => item.serverName === serverName);
					if (!row) throw new Error(`unknown MCP server: ${serverName}`);
					const known = row.toolList ?? [];
					if (known.length === 0) throw new Error(`no tool catalog for ${serverName} (enable it once so its tools can be discovered)`);
					const resolved = resolveToolBulkTargets(known.map((tool) => tool.name), parsed.toolNames);
					if ("error" in resolved) throw new Error(resolved.error);
					const changed = resolved.targets.length === 0 ? 0 : await setToolsDisabledBulk(serverName, resolved.targets, parsed.disabled);
					invalidateMcp();
					const disabledTools = [...disabledToolsOf(serverName)];
					return {
						serverName,
						disabled: parsed.disabled,
						disabledTools,
						disabledCount: disabledTools.length,
						changed,
						ignoredToolNames: resolved.ignored
					};
				}
			}], true)
		},
		{
			kind: "exact",
			path: `${API_PREFIX}/mcp/preview`,
			handler: handle("POST", async (req) => {
				const parsed = JSON.parse(await readBody(req) || "{}");
				if (typeof parsed.json !== "string" || parsed.json.trim().length === 0) throw new Error("json is required");
				const { servers, errors, warnings } = parseMcpServersJson(parsed.json);
				if (errors.length > 0) throw new Error(errors.join("；"));
				if (Object.keys(servers).length === 0) throw new Error("未解析出任何 MCP server");
				return {
					names: Object.keys(servers),
					yaml: serversToPatchYaml(servers),
					warnings
				};
			}, true)
		},
		{
			kind: "exact",
			path: `${API_PREFIX}/mcp/add`,
			handler: handle("POST", async () => {
				throw new Error("面板不再提供添加 MCP；请通过 DSH 官方 MCP 连接器添加。");
			}, true)
		}
	];
	return [...routes, ...routes.map((route) => ({
		...route,
		path: route.path.replace(API_PREFIX, LEGACY_API_PREFIX)
	}))];
}
//#endregion
//#region src/index.ts
/**
* dsh-mcp-skill-panel — Host 半区入口
*
* 设置页「MCP 与技能管理面板」的数据与控制面：
* - MCP 页：枚举 loader 预设子树中的 mcp-* 行 + tools.schemas(scope) 聚合工具数/token，
*   启停 = loader entry.update({disabled})（实时生效）。
* - Skill 页：skills.snapshot/get 枚举目录，启停 = SKILL.md frontmatter
*   `disable-model-invocation: true` 注入/移除（watcher 实时失效 catalog）。
*
* 本文件只保留：Config / catalog 采集 / 中间层装配 / 生命周期。数据收集与路由见
* collect.ts / routes.ts，状态持久化见 state.ts / preset.ts，控制层见 mcpcall.ts。
*
* Phase A 实测结论（2026-08-15，动态探针验证）：
* - ctx.loader.entries() 枚举全部行（含嵌套预设行，id 如 agent-preset-registry:mcp-cheatengine）
* - loader.resolve() 需要完整嵌套 id；entry.update({disabled}) 实时 dispose/restart
* - 预设树（PresetTree）write() 是 no-op → loader.update 不写盘
* - tools.schemas(scope) 必须传 scopeOf(agent.ctx)（agent 对象/standingKey 会落回全局视图）
* - skill 文件经 skills.get(name, {scope, cwd}).path 定位；改 frontmatter 由
*   dsh-skill-filesystem 的 chokidar watcher 实时失效
*
* 0.1.7 修正（2026-09-24）：**preset 行不再出现在 `ctx.loader.entries()`**——
* 声明式预设的行挂在注册表私有的内存 Loader 树（PresetTree）上，只能经
* `livePresetMounts()` / `standingMountFor()` 拿句柄（见 standing-rows.ts），
* 且 `entry.id` 是绝对 id、组合清单给的是相对 id（两形态都按 id 匹配）。
*
* MCP 持久化（0.1.7 起，2026-09-24）：
* 运行期**不直接写 profile patch**（也不再有预设组合文件可写）—— 声明式预设的
* 启停/配置意图一律经官方写入面 `ctx.configEditor.edit` 物化（config-editor 自带
* 文件锁 + 原子写 + reconcileProfilePatches 热重载，官方 settings 即此法）。
* 历史理由（已失效，仅存档）：旧包用 `{mtimeMs,size}` stamp 检测预设文件变化，变化时
* 删除 standing 记录并重挂，但旧 standing 的 fiber/scope 不 dispose → 旧 mcp-client
* 实例的 serverName 仍占用 → 新挂载全部 "already in use" → 会话创建/resume 失败。
* 持久化链路：toggle 只写插件状态文件（~/.dsh/dsh-mcp-skill-panel/state.json），
* 下次启动 apply 早期由 syncPresetFiles() 经 configEditor 物化到 profile patch。
*/
let debugGatewayState = null;
function gatewayStateForDebug() {
	if (!debugGatewayState) return {
		mounted: [],
		lastCheck: null
	};
	return {
		mounted: [...debugGatewayState.mounts.keys()].sort(),
		lastCheck: debugGatewayState.lastCheck
	};
}
/**
* 0.5.8：/debug 只读曝光「临时启用控制器」的内部状态。
*
* 取证教训（0.5.7 首次实测「拉起后是否自动回收」）：当时只有「最终没关」这一个
* 事实，看不到 aiEnabled 集合是否真的收下了这个 server，也看不到回收器每轮的
* 判定输入，导致一轮实验不可判。此函数与 `reaperDiagnostics()` 一起把那条链
* 全部落成读数：`aiOwned`（回收器唯一作用域）+ 每轮 keepAliveMs/候选/跳过原因。
*/
let debugControllerStatus = null;
function controllerStatusForDebug() {
	if (!debugControllerStatus) return { aiOwned: [] };
	const now = Date.now();
	return { aiOwned: debugControllerStatus().map((row) => ({
		...row,
		idleMs: now - row.lastUsed
	})) };
}
/** 0.6.3：能力表采集的逐阶段痕迹（/debug 的 inventoryTrace）。 */
function inventoryTraceForDebug() {
	return inventoryTraceDiag();
}
/** P5（W3）：/debug/collect 先挂载后快照的挂载入口（无 control 闭包时 no-op）。 */
let debugEnsureOpenMounts = null;
function ensureOpenMountsForDebug() {
	if (!debugEnsureOpenMounts) return Promise.resolve(void 0);
	return debugEnsureOpenMounts();
}
const name = "runtime-inventory";
const inject = [
	"fs",
	"skills",
	"tools",
	"agents",
	"agentPresets",
	"loader",
	"systemPrompt",
	"timer"
];
const Config = Schema.object({
	autoManage: Schema.boolean().description("兼容旧配置：语义甲中间层由产品固定启用，运行时忽略 false").default(true),
	keepAliveMs: Schema.number().min(1e3).description("MCP 保活空闲回收窗口（ms）").default(3e4),
	idleUnload: Schema.boolean().description("语义甲 Phase2：闲置卸载（opt-in；默认 false 常驻）").default(false),
	searchLimitDefault: Schema.number().min(1).description("dsh_mcp_search 缺省 top-K").default(8),
	searchLimitMax: Schema.number().min(1).description("dsh_mcp_search top-K 上限").default(10),
	serverSummary: Schema.dict(Schema.string()).description("MCP 能力摘要表（serverName → 一句话）")
});
/** 私有 catalog 持久化目录（与 state.ts 同目录 ~/.dsh/dsh-mcp-skill-panel）。 */
const CATALOG_DIR = STATE_DIR;
/** mcp_call 注册/调用的默认超时（读 entry config toolCallTimeoutMs，缺省回退）。 */
const DEFAULT_TOOL_TIMEOUT_MS = 6e4;
/** tools/change 后增量快照的去抖窗口。 */
const CATALOG_SNAPSHOT_DEBOUNCE_MS = 150;
/** catalog 持久化写盘防抖（P1-3）：tools/change 风暴期合并写盘。 */
const CATALOG_PERSIST_DEBOUNCE_MS = 300;
/** 语义甲 Phase2（opt-in 闲置卸载）运行时表：config 供重挂、mounted 供卸载、mountCtx 带 mcpManager。 */
const phase2Configs = /* @__PURE__ */ new Map();
const phase2Mounted = /* @__PURE__ */ new Map();
/** 在途挂载：同一个 server 的并发 reconcile / 按需重挂只 register 一次。 */
const phase2Pending = /* @__PURE__ */ new Map();
/**
* 被闲置回收器主动卸载的 server（parked，审查 B1）：mount-all 的退避重试 / agent/created 对账
* 不得再把它们自动重挂，否则「空闲回收」会在每次新会话或下一次 driver tick 被撤销。
* 解除时机：按需调用（ensureEnabled→mountServer）成功重挂时，或用户关闭 idleUnload 恢复常驻时。
*/
const phase2Parked = /* @__PURE__ */ new Set();
/** 在途卸载（审查 W1）：按需重挂前先等旧 dispose 完成，避免新旧两代 register/unregister 交错。 */
const phase2Unmounting = /* @__PURE__ */ new Map();
let phase2MountCtx = null;
/** 生命周期代次：teardown 后迟到的 mount Promise 只能自毁，不得把 disposer 塞回新代。 */
let phase2Epoch = 0;
/**
* 新挂载成功回调（由 createAutoManageApplier 接到 controller.noteMounted）：给每个新挂载的
* server 记一次「活动时间」起点，使启动 mount-all 连上的 server 也进入闲置回收候选
* （Phase2 开启时：启动全部连接探活 → keepAliveMs 后集体闲置卸载）。
*/
let onPhase2Mounted;
/** 幂等挂起单个 server（Phase2 重挂与启动 reconcile 共用）。调用方负责 catch。 */
async function phase2MountServer(serverName) {
	const unmounting = phase2Unmounting.get(serverName);
	if (unmounting !== void 0) await unmounting.catch(() => void 0);
	if (phase2Mounted.has(serverName)) return;
	const inflight = phase2Pending.get(serverName);
	if (inflight !== void 0) return inflight;
	const entry = phase2Configs.get(serverName);
	const mountCtx = phase2MountCtx;
	if (entry === void 0 || mountCtx === null) return;
	const epoch = phase2Epoch;
	const pending = mountOneServer(mountCtx, serverName, entry).then((dispose) => {
		if (epoch !== phase2Epoch || phase2MountCtx !== mountCtx) {
			try {
				dispose();
			} catch {}
			return;
		}
		phase2Mounted.set(serverName, dispose);
		phase2Parked.delete(serverName);
		try {
			onPhase2Mounted?.(serverName);
		} catch {}
	}).finally(() => {
		if (phase2Pending.get(serverName) === pending) phase2Pending.delete(serverName);
	});
	phase2Pending.set(serverName, pending);
	return pending;
}
async function phase2UnmountServer(serverName) {
	const inflight = phase2Pending.get(serverName);
	if (inflight !== void 0) await inflight.catch(() => void 0);
	const existing = phase2Unmounting.get(serverName);
	if (existing !== void 0) return existing;
	const dispose = phase2Mounted.get(serverName);
	if (dispose === void 0) return;
	const epoch = phase2Epoch;
	phase2Mounted.delete(serverName);
	phase2Parked.add(serverName);
	const task = (async () => {
		try {
			await dispose();
		} catch (error) {
			if (epoch === phase2Epoch) phase2Parked.delete(serverName);
			throw error;
		} finally {
			phase2Unmounting.delete(serverName);
		}
	})();
	phase2Unmounting.set(serverName, task);
	return task;
}
/** 释放本代全部挂载；先作废代次，在途 Promise 完成后自行 dispose，不复活已清除的表。 */
function phase2Clear() {
	phase2Epoch += 1;
	phase2MountCtx = null;
	phase2Configs.clear();
	phase2Pending.clear();
	phase2Parked.clear();
	const owned = [...phase2Mounted.values()];
	phase2Mounted.clear();
	for (const dispose of owned) try {
		dispose();
	} catch {}
}
/**
* 读当前所有 MCP server 的真实运行态。mcpManager 的 statuses 是官方连接真值；
* 原生 loader 行（若仍启用）不在 manager 中，则以当前工具表实际注册的工具数为准，
* 不再让旧 catalog 快照或 fiber 状态伪装成可用。纯读，不触发连接或注册。
*/
function readMcpRuntimeStatus(ctx) {
	const out = {};
	const actual = /* @__PURE__ */ new Map();
	try {
		for (const tool of ctx.tools.getAll()) {
			const owner = serverOfMcp(String(tool.name ?? ""));
			if (owner !== null) actual.set(owner, (actual.get(owner) ?? 0) + 1);
		}
	} catch {}
	try {
		const mgr = phase2MountCtx?.mcpManager;
		const configuredServers = mgr?.config?.servers ?? {};
		for (const view of mgr?.list?.() ?? []) {
			const name = typeof view?.name === "string" ? view.name : "";
			if (!name) continue;
			const status = view.status ?? {};
			const registered = actual.get(name) ?? 0;
			const state = typeof status.state === "string" ? status.state : "unknown";
			const reported = typeof status.toolCount === "number" ? status.toolCount : void 0;
			const toolCount = registered > 0 ? registered : reported;
			const cfg = configuredServers[name];
			out[name] = {
				state: registered > 0 ? "connected" : state,
				...toolCount === void 0 ? {} : { toolCount },
				...typeof status.lastError === "string" && status.lastError.length > 0 ? { lastError: status.lastError.slice(0, 240) } : {},
				configured: view.configured !== false,
				origin: cfg === void 0 ? "registered" : "configured",
				...typeof cfg?.transport === "string" ? { transport: cfg.transport } : {},
				...cfg?.enabled === false ? { enabled: false } : { enabled: true }
			};
		}
	} catch {}
	for (const [name, count] of actual) if (out[name] === void 0) out[name] = {
		state: "connected",
		toolCount: count,
		configured: true,
		enabled: true,
		origin: "registered"
	};
	return out;
}
/** 从 loader entries 反查某 serverName 对应的 mcp 行（serverName 取自 config）。 */
function findMcpEntry(ctx, serverName) {
	for (const entry of ctx.loader.entries()) {
		if (!isMcpEntry(entry)) continue;
		if (serverNameOf(entry) === serverName) return entry;
	}
	return findStandingEntryByServer(serverName);
}
/** server 自己的注册/调用超时阈值。 */
function serverTimeoutMs(ctx, serverName) {
	const entry = findMcpEntry(ctx, serverName);
	if (!entry) return DEFAULT_TOOL_TIMEOUT_MS;
	const t = mcpEntryConfig(entry)?.toolCallTimeoutMs;
	return typeof t === "number" && Number.isFinite(t) && t > 0 ? t : DEFAULT_TOOL_TIMEOUT_MS;
}
function sameToolList(a, b) {
	if (a.length !== b.length) return false;
	for (let i = 0; i < a.length; i += 1) if (a[i].name !== b[i].name || a[i].description !== b[i].description) return false;
	return true;
}
/** 原子写回 catalog.json；失败保留 dirty 标记以在下次重试。
* P1-3：写盘后 CATALOG_PERSIST_DEBOUNCE_MS 内的新变更延迟合并（ctx.timeout 绑 ctx，
* 卸载自动清理）；正在写盘时置 dirty 排队（finally 补一次）。 */
async function persistCatalog(next, runtime) {
	if (runtime.persisting) {
		runtime.dirty = true;
		return;
	}
	if (!runtime.dirty) return;
	const ctx = next();
	if (runtime.lastPersistAt !== null && Date.now() - runtime.lastPersistAt < CATALOG_PERSIST_DEBOUNCE_MS) {
		runtime.persistTimer?.();
		runtime.persistTimer = ctx.timeout(() => {
			runtime.persistTimer = void 0;
			persistCatalog(next, runtime);
		}, CATALOG_PERSIST_DEBOUNCE_MS);
		return;
	}
	runtime.persisting = true;
	try {
		await saveCatalog(CATALOG_DIR, runtime.catalog);
		runtime.dirty = false;
		runtime.lastPersistAt = Date.now();
	} catch (error) {
		ctx.logger.warn(`mcp-skill-panel: catalog persist failed: ${messageOf(error)}`);
	} finally {
		runtime.persisting = false;
		if (runtime.dirty) persistCatalog(next, runtime);
	}
}
/**
* 解析 scope 并取 schema 视图（preset 层共享，任一 standing 即可）。
*
* 关键坑（v0.4.1 + 2026-08-27）：HTTP/apply ctx 下 agents 与 standing 层服务的视图
* 受限（roots/list 空或服务不可解析）。统一走 collect.resolveCollectScopeKey 的
* 进程级缓存：apply 早期预热一次，快照与面板路径共用同一 standing scope key
*（0.1.7 该 key 是 acquireScope 的**租约**，卸载时由 ctx.effect 归还，见下）。
*/
/**
* catalog 的采集口径：**未受限的根/预设根视图并集**，绝不借用某个 agent 的 scope。
* 语义甲下每个 agent 都被 restrict deny 全部 mcp__（包括已恢复的旧会话）；
* getSchemasView(agentScopeKey) 只会得到 0 条 mcp，按它快照会把 catalog 采空。
* - 无参 getAll：全局注册（mcpManager 常驻 server 落在这里）；
* - 各 generation 的 scopeKey：官方预设行自己的注册（如仍在运行的 mcp-client）。
* 去重后返回；老宿主拿不到 generation key 时回退旧的 standing 租约。
*/
async function resolveScopeSchemas(ctx, caches) {
	const merged = /* @__PURE__ */ new Map();
	const add = (list) => {
		for (const schema of list) {
			const name = String(schema?.name ?? "");
			if (name.length > 0 && !merged.has(name)) merged.set(name, schema);
		}
	};
	add(getSchemasView(ctx, caches, void 0, 500));
	const keys = presetScopeKeys();
	for (const key of keys) try {
		add(getSchemasView(ctx, caches, key, 500));
	} catch {}
	if (keys.length === 0) try {
		const scopeKey = await resolveCollectScopeKey(ctx, void 0);
		if (scopeKey !== void 0) add(getSchemasView(ctx, caches, scopeKey, 500));
	} catch {}
	return [...merged.values()];
}
/** 对所有当前 enabled 的 mcp server 重新快照。 */
async function snapshotEnabled(ctx, runtime, caches) {
	runtime.diag.snapshots += 1;
	if (!runtime.loaded) {
		runtime.diag.lastAt = Date.now();
		runtime.diag.lastError = "skipped: catalog not loaded yet";
		return;
	}
	try {
		const next = { ...runtime.catalog };
		let changed = false;
		let rootsCount = 0;
		let listCount = 0;
		try {
			rootsCount = agentRoots(ctx).length;
			listCount = ctx.agents.list().length;
		} catch {
			rootsCount = -1;
			listCount = -1;
		}
		runtime.diag.lastAgentRoots = rootsCount;
		runtime.diag.lastAgentList = listCount;
		const schemas = await resolveScopeSchemas(ctx, caches);
		runtime.diag.lastSchemasTotal = schemas.length;
		let mcpTools = 0;
		const activeServers = /* @__PURE__ */ new Set();
		for (const schema of schemas) {
			const name = String(schema?.name ?? "");
			if (name.startsWith("mcp__")) mcpTools += 1;
			const serverName = serverOfMcp(name);
			if (serverName !== null) activeServers.add(serverName);
		}
		runtime.diag.lastMcpTools = mcpTools;
		runtime.diag.lastScope = mcpTools > 0;
		for (const serverName of activeServers) {
			let tools;
			try {
				tools = snapshotFromSchemas(schemas, serverName);
			} catch {
				continue;
			}
			const prev = next[serverName];
			if (prev && prev.source === "live" && sameToolList(prev.tools, tools)) continue;
			if (tools.length === 0) continue;
			next[serverName] = {
				tools,
				fetchedAt: Date.now(),
				source: "live"
			};
			changed = true;
		}
		const loaderRows = [...ctx.loader.entries()].filter(isMcpEntry);
		const standingRows = standingMcpEntries().filter(isMcpEntry);
		const alive = /* @__PURE__ */ new Set([
			...activeServers,
			...phase2Configs.keys(),
			...phase2Mounted.keys()
		]);
		for (const entry of [...loaderRows, ...standingRows]) alive.add(serverNameOf(entry));
		const runtimeNow = readMcpRuntimeStatus(ctx);
		for (const [name, rt] of Object.entries(runtimeNow)) if (rt.configured !== false) alive.add(name);
		const hasOfficialManaged = Object.values(runtimeNow).some((rt) => rt.configured !== false && rt.origin === "configured");
		if (standingRows.length > 0 || hasOfficialManaged) {
			for (const key of Object.keys(next)) if (!alive.has(key)) {
				delete next[key];
				changed = true;
			}
		}
		runtime.catalog = next;
		if (changed) {
			runtime.dirty = true;
			persistCatalog(() => ctx, runtime);
		}
		runtime.diag.lastAt = Date.now();
		runtime.diag.lastError = null;
	} catch (error) {
		runtime.diag.lastError = messageOf(error);
		runtime.diag.lastAt = Date.now();
	}
}
/** preset 行解析缓存（presetId+serverName → standing 行，有效 60s）；见下方 WARN-2 失效口径说明。 */
function createCachedPresetRow(ctx) {
	const presetRowCache = /* @__PURE__ */ new Map();
	return async (agent, serverName) => {
		try {
			const live = agent ?? agentRoots(ctx)[0] ?? ctx.agents.list()[0];
			const presetId = live ? ctx.agentPresets.composedPreset(live.ctx) ?? null : null;
			if (!presetId) return void 0;
			const key = `${presetId}\0${serverName}`;
			const hit = presetRowCache.get(key);
			if (hit && Date.now() - hit.at < 6e4) return hit.row;
			const row = await findPresetRowByServerName(ctx, presetId, serverName);
			presetRowCache.set(key, {
				at: Date.now(),
				row
			});
			if (presetRowCache.size > 500) {
				const oldest = presetRowCache.keys().next();
				if (!oldest.done) presetRowCache.delete(oldest.value);
			}
			return row;
		} catch {
			return;
		}
	};
}
/** 构建控制层依赖（McpControlCtx）：封闭 catalog/loader/state 的 IO。 */
function buildMcpControl(ctx, runtime, config, caches) {
	const cachedPresetRow = createCachedPresetRow(ctx);
	const commitSnapshot = (serverName, tools) => {
		runtime.catalog = {
			...runtime.catalog,
			[serverName]: {
				tools,
				fetchedAt: Date.now(),
				source: "live"
			}
		};
		runtime.dirty = true;
		persistCatalog(() => ctx, runtime);
		return {
			tools: tools.length,
			joined: false
		};
	};
	runtime.runtimeStatus = () => readMcpRuntimeStatus(ctx);
	return {
		keepAliveMs: config.keepAliveMs ?? 3e4,
		searchLimitDefault: config.searchLimitDefault ?? 8,
		searchLimitMax: config.searchLimitMax ?? 10,
		serverSummary: config.serverSummary ?? {},
		getCatalog: () => runtime.catalog,
		setCatalog: (catalog) => {
			runtime.catalog = catalog;
		},
		persistCatalog: () => persistCatalog(() => ctx, runtime),
		resolveEntry: (serverName) => findMcpEntry(ctx, serverName),
		mountServer: async (serverName) => {
			try {
				await phase2MountServer(serverName);
			} catch {}
		},
		unmountServer: async (serverName) => {
			try {
				await phase2UnmountServer(serverName);
			} catch {}
		},
		serverTimeoutMs: (serverName) => serverTimeoutMs(ctx, serverName),
		resolvePresetRow: async (serverName, agent) => cachedPresetRow(agent, serverName),
		resolvePresetConfig: async (serverName, agent) => (await cachedPresetRow(agent, serverName))?.config,
		presetTimeoutMs: async (serverName) => (await cachedPresetRow(void 0, serverName))?.toolCallTimeoutMs,
		setAiOwner: (entryId, at) => setStateAiOwner(entryId, at),
		clearAiOwner: (entryId) => clearStateAiOwner(entryId),
		snapshotEnabled: () => snapshotEnabled(ctx, runtime, caches),
		requestSnapshot: () => snapshotEnabled(ctx, runtime, caches),
		/**
		* 0.6.0：按需采集能力表（mcp_search 命中「已安装但无快照」的关闭行时）。
		* 行此刻已被调用方临时拉起，这里只负责采 schema 快照 + 落 catalog.json。
		*/
		collectInventory: async (serverName) => {
			const schemas = await resolveScopeSchemas(ctx, caches);
			const tools = snapshotFromSchemas(schemas, serverName);
			if (tools.length === 0) return null;
			return commitSnapshot(serverName, tools);
		},
		/** 已安装 MCP server 清单（preset standing ∪ host loader）：enabled=配置开关，open=真实常驻挂载态。 */
		installedInventory: () => {
			const runtime = readMcpRuntimeStatus(ctx);
			const rows = /* @__PURE__ */ new Map();
			for (const row of installedMcpRows()) rows.set(row.serverName, { enabled: row.open });
			for (const entry of ctx.loader.entries()) {
				if (!isMcpEntry(entry)) continue;
				if (String(entry.options?.id ?? "").startsWith("projmcp-")) continue;
				rows.set(serverNameOf(entry), { enabled: entry.disabled !== true });
			}
			for (const [name, rt] of Object.entries(runtime)) {
				if (rows.has(name)) continue;
				if (rt.configured === false) continue;
				rows.set(name, { enabled: rt.enabled !== false });
			}
			const UP = /* @__PURE__ */ new Set([
				"connected",
				"connecting",
				"reconnecting"
			]);
			return [...rows].map(([server, row]) => {
				const rt = runtime[server];
				const mounted = rt === void 0 ? phase2Mounted.has(server) : UP.has(rt.state);
				return {
					server,
					open: mounted,
					enabled: row.enabled,
					mounted
				};
			});
		},
		/**
		* P3b（G3 / 评审风险 7）：中间层隐藏范围的**当下值**（函数式读取，非快照 ——
		* /config 可动态切换）。能力摘要表按它换口径，否则摘要会宣称 server
		* 「已打开并对模型可见」，与 hideAll 下本次装配的实际可见性直接矛盾。
		*/
		middleLayerHides: () => runtime.middleLayerHides,
		/**
		* 0.6.2：由调用方（命中视图）采到的 schema 落 catalog —— **首选**采集路径。
		* 0.6.1 的采空 bug 正是口径不一致所致（见 mcpcall.ts collectInventory 注释），
		* 这里只做过滤与落盘，采集口径由调用方给定。
		*/
		storeInventory: async (serverName, schemas) => {
			const tools = snapshotFromSchemas(schemas, serverName);
			if (tools.length === 0) return null;
			return commitSnapshot(serverName, tools);
		}
	};
}
/**
* 中间层是否需要挂载（P3b；评审 §3-G 第 5 条 / §3-I）。
*
* 挂载条件不是「总开关 on」而是「有任何模型可能用到」：总开关关 + `grok: true`
* 也必须挂 —— 控制工具注册表是进程级的一份，不挂的话覆盖项永远无法生效
* （被覆盖的模型会看到 dsh_mcp_search，但 preset 关态行拉不起来）。
*
* G2 一致性不变量（由 selftest 穷举 master × 覆盖表 × 模型验证）：
* 任一会话 `routeDecision(...).on === true` ⇒ 本函数必为 true。
* 两者读的是同一份输入（master + 覆盖表），所以只要挂载不失败就不会出现
* 「gate 打开但网关没挂」；挂载失败时 applyAutoManage 会把覆盖表清空兜住。
* @param master - 总开关（state.json 的 config.autoManage）。
* @param byRoute - 覆盖表（键为 provider 或 provider/model）。
* @returns 是否需要挂载中间层。
*/
function autoManageNeeded(master, byRoute) {
	return master || Object.values(byRoute).some((value) => value === true);
}
/**
* 一次幂等对账：只负责「把当前发现的、尚未挂载的 server 交给 mcpManager.register」。
* - 不要求一次看全：启动时 preset registry 的 generation 往往晚于本插件 apply 完成，
*   因此由 inject 回调里的有限退避重试 + agent/created 唤醒反复调用本函数；
* - 已挂载/在途不重复 register；官方 mcpManager 原本已配置的同名 server 直接复用不抢注；
* - 失败必须逐 server 告警（旧实现 catch 完全静默，线上无法区分未发现 vs register 失败）。
*/
function mountAllManagedServers(ctx, mountCtx, onError) {
	const specs = /* @__PURE__ */ new Map();
	const reportError = (name, error) => {
		if (onError) onError(name, error);
		else ctx.logger.warn?.(`mcp-skill-panel: mount "${name}" failed: ${messageOf(error)}`);
	};
	const consider = (e) => {
		if (!isMcpEntry(e)) return;
		if (isOfficialManagerServerEntry(e)) return;
		if (String(e.options?.id ?? "").startsWith("projmcp-")) return;
		const serverName = serverNameOf(e);
		if (specs.has(serverName)) return;
		let evaluated;
		try {
			evaluated = interpolate(e.ctx, mcpEntryConfig(e));
		} catch (error) {
			reportError(serverName, /* @__PURE__ */ new Error(`config expression: ${messageOf(error)}`));
			return;
		}
		const managed = managedEntryFromConfig(evaluated);
		if (!managed) return;
		specs.set(serverName, managed);
	};
	for (const e of ctx.loader.entries()) {
		if (isMcpEntry(e) && e.disabled !== true) continue;
		consider(e);
	}
	for (const e of standingMcpEntries()) consider(e);
	if (specs.size === 0) return;
	const managedByOther = /* @__PURE__ */ new Set();
	try {
		const mgr = mountCtx.mcpManager;
		for (const view of mgr?.list?.() ?? []) if (view?.configured === true && typeof view.name === "string") managedByOther.add(view.name);
	} catch {}
	for (const [name, entry] of specs) {
		if (managedByOther.has(name)) continue;
		phase2Configs.set(name, entry);
		if (phase2Mounted.has(name) || phase2Pending.has(name) || phase2Parked.has(name)) continue;
		phase2MountServer(name).catch((error) => reportError(name, error));
	}
}
/**
* mcpManager 对账驱动：有限退避重试 + agent/created 唤醒；start 从 tick(0) 起跑，
* stop 停定时器并解绑监听。isStopped 是挂载世代已停止的只读探针。
*/
function createMountDriver(ctx, mountCtx, isStopped) {
	let timer;
	let driverStopped = false;
	const reported = /* @__PURE__ */ new Set();
	const stop = () => {
		driverStopped = true;
		if (timer !== void 0) {
			clearTimeout(timer);
			timer = void 0;
		}
	};
	const run = () => {
		if (driverStopped || isStopped()) return;
		try {
			mountAllManagedServers(ctx, mountCtx, (name, error) => {
				if (reported.has(name)) return;
				reported.add(name);
				ctx.logger.warn?.(`mcp-skill-panel: mount "${name}" failed: ${messageOf(error)}`);
			});
		} catch (error) {
			ctx.logger.warn?.(`mcp-skill-panel: mount-all reconcile failed: ${messageOf(error)}`);
		}
	};
	const retryDelays = [
		0,
		50,
		150,
		350,
		750,
		1500,
		3e3,
		5e3,
		5e3,
		5e3
	];
	const tick = (index) => {
		if (driverStopped || isStopped()) return;
		run();
		if (index + 1 < retryDelays.length) timer = setTimeout(() => {
			timer = void 0;
			tick(index + 1);
		}, retryDelays[index + 1]);
	};
	const offCreated = ctx.on("agent/created", () => {
		run();
	});
	return {
		start: () => tick(0),
		stop: () => {
			stop();
			offCreated();
		}
	};
}
/**
* 构造中间层应用器（原 apply 内联的 applyAutoManage）：显式接收 ctx/运行态/控制层/网关态。
* BLOCK-1（评审 §4）：本函数**整段手工重写**，不套 PR 的 hunk —— PR hunk 的上下文里
* 没有本分支的 disposeGatewayStateSync 与 ensureOpenMounts 两行，接受 theirs 会让
* 网关 restrict 不 lift、gw- 行不 remove（0.1.0 旧代实例冲突事故形态），且 preset
* 关态行永远拉不起来。逐项并集见下：
*   ① disposeGatewayStateSync 保留在最前；
*   ② needed（{@link autoManageNeeded}）取代原来的布尔 on 作挂载条件；
*   ③ installMcpVisibilityFilter 多传 gateFor（按模型分流）；
*   ④ installMcpControlTools → autoDisposers = disposers（顺序不动）；闲置回收器改由
*      syncReaper/stopReaperIfAny 独立启停（idleUnload 可经 /config 热切，不重挂中间层）；
*   ⑤ autoManageMounted 在挂载成功后置位，随后 syncReaper；
*   ⑥ ensureOpenMounts 保持在 needed 分支尾部。
*/
function createAutoManageApplier(ctx, catalogRuntime, control, controller, gatewayState, gateFor, buildVisibility) {
	let autoDisposers = [];
	/** 闲置回收器的停止函数（仅在 autoManageMounted && catalogRuntime.idleUnload 时存在）。 */
	let stopReaper;
	const noteMounted = (serverName) => controller.noteMounted(serverName);
	onPhase2Mounted = noteMounted;
	const stopReaperIfAny = () => {
		if (!stopReaper) return;
		const stop = stopReaper;
		stopReaper = void 0;
		stop();
	};
	/** 按当下 (mounted && idleUnload) 同步回收器生命周期：只启停 reaper，不扰动其他中间层 disposer。 */
	const syncReaper = () => {
		if (catalogRuntime.autoManageMounted && catalogRuntime.idleUnload) {
			if (stopReaper) return;
			try {
				stopReaper = controller.startIdleReaper();
			} catch (error) {
				ctx.logger.warn?.(`mcp-skill-panel: idle reaper start failed: ${messageOf(error)}`);
			}
			return;
		}
		stopReaperIfAny();
	};
	const apply = (on, byRoute, hides) => {
		stopReaperIfAny();
		for (const d of autoDisposers) d();
		autoDisposers = [];
		disposeGatewayStateSync(ctx, gatewayState);
		catalogRuntime.autoManage = on;
		if (byRoute !== void 0) catalogRuntime.autoManageByRoute = byRoute;
		if (hides !== void 0) catalogRuntime.middleLayerHides = hides;
		const needed = autoManageNeeded(on, catalogRuntime.autoManageByRoute);
		catalogRuntime.autoManageMounted = false;
		if (!needed) return;
		const disposers = [];
		try {
			disposers.push(installAgentRestrictHide(ctx, {
				gateFor,
				buildVisibility,
				isHidden: hiddenForAssembly
			}));
			disposers.push(installMcpControlTools(ctx, control, controller, gateFor));
			let mountsStopped = false;
			let stopMountDrivers;
			disposers.push(() => {
				mountsStopped = true;
				stopMountDrivers?.();
				phase2Clear();
			});
			try {
				ctx.inject(["mcpManager"], (child) => {
					if (mountsStopped) return;
					phase2MountCtx = child;
					const driver = createMountDriver(ctx, child, () => mountsStopped);
					stopMountDrivers = driver.stop;
					driver.start();
				});
			} catch {
				ctx.logger.warn?.("mcp-skill-panel: 注入 mcpManager 失败，语义甲挂载跳过（需部署 mcp-manager）");
			}
		} catch (error) {
			for (const d of disposers) d();
			catalogRuntime.autoManage = false;
			catalogRuntime.autoManageByRoute = {};
			ctx.logger.warn(`mcp-skill-panel: autoManage enable failed: ${messageOf(error)}`);
			return;
		}
		autoDisposers = disposers;
		catalogRuntime.autoManageMounted = true;
		syncReaper();
		ensureOpenMounts({
			ctx,
			control,
			state: gatewayState
		}).catch((error) => {
			ctx.logger.warn(`mcp-skill-panel: gateway ensureOpenMounts failed: ${messageOf(error)}`);
		});
	};
	return {
		apply,
		dispose: () => {
			stopReaperIfAny();
			if (onPhase2Mounted === noteMounted) onPhase2Mounted = void 0;
			for (const d of autoDisposers) d();
		},
		setIdleUnload: (enabled) => {
			catalogRuntime.idleUnload = enabled;
			syncReaper();
			if (enabled) return;
			for (const name of [...phase2Parked]) {
				phase2Parked.delete(name);
				phase2MountServer(name).catch((error) => {
					ctx.logger.warn?.(`mcp-skill-panel: remount after idleUnload off failed for "${name}": ${messageOf(error)}`);
				});
			}
		}
	};
}
function apply(ctx, config = {}) {
	try {
		bindAgentPresetRegistry((typeof ctx.get === "function" ? ctx.get("agentPresets") : void 0) ?? ctx.agentPresets);
	} catch {}
	try {
		ctx.inject(["agentPresets"], (child) => {
			try {
				bindAgentPresetRegistry(child.get("agentPresets") ?? child.agentPresets);
			} catch {}
		});
	} catch {}
	loadDisabledTools().catch((error) => {
		ctx.logger.warn(`mcp-skill-panel: 加载工具级禁用表失败: ${messageOf(error)}`);
	});
	rebuildOwnersFromState(ctx).catch((error) => {
		ctx.logger.warn(`mcp-skill-panel: 重建项目 MCP owner 映射失败: ${messageOf(error)}`);
	});
	syncPresetFiles(ctx).then((count) => {
		if (count > 0) ctx.logger.info(`runtime-inventory: materialized ${count} MCP row state(s) into profile patch`);
	}, (error) => {
		ctx.logger.warn(`runtime-inventory: preset sync skipped: ${messageOf(error)}`);
	});
	ctx.effect(() => () => disposeCollectScope(), "mcp-skill-panel: preset scope lease");
	const disposeRowConfigApply = setRowConfigApplyHook(async (server, nextConfig) => {
		const entry = findStandingEntryByServer(server);
		if (!entry) return {
			ok: false,
			error: `standing 行未找到：${server}`
		};
		try {
			await entry.update({ config: nextConfig });
			return { ok: true };
		} catch (error) {
			return {
				ok: false,
				error: messageOf(error)
			};
		}
	});
	const catalogRuntime = {
		catalog: {},
		dirty: false,
		persisting: false,
		loaded: false,
		autoManage: true,
		autoManageByRoute: {},
		middleLayerHides: "all",
		autoManageMounted: false,
		idleUnload: config.idleUnload === true,
		keepAliveMs: config.keepAliveMs ?? 3e4,
		setIdleUnload: () => {},
		runtimeStatus: () => ({}),
		applyAutoManage: () => {},
		decisionFor: () => ({
			on: false,
			source: "master",
			route: void 0
		}),
		routeServices: {},
		lastPersistAt: null,
		persistTimer: void 0,
		tokenCache: /* @__PURE__ */ new Map(),
		diag: {
			toolsChangeEvents: 0,
			snapshots: 0,
			lastError: null,
			lastAt: null,
			lastMcpTools: null,
			lastSchemasTotal: null,
			lastScope: null,
			lastAgentRoots: null,
			lastAgentList: null,
			loadedAt: null,
			loadedServers: null,
			get routeServices() {
				const holder = catalogRuntime.routeServices;
				return {
					projections: holder.projections !== void 0,
					defaultModel: holder.defaultModel !== void 0,
					llm: holder.llm !== void 0
				};
			},
			get middleware() {
				return {
					mounted: catalogRuntime.autoManageMounted,
					master: catalogRuntime.autoManage,
					byRoute: { ...catalogRuntime.autoManageByRoute },
					hides: catalogRuntime.middleLayerHides
				};
			}
		}
	};
	loadCatalog(CATALOG_DIR).then((catalog) => {
		catalogRuntime.catalog = catalog;
		catalogRuntime.loaded = true;
		catalogRuntime.diag.loadedAt = Date.now();
		catalogRuntime.diag.loadedServers = Object.keys(catalog).length;
	}, () => {
		catalogRuntime.catalog = {};
		catalogRuntime.loaded = true;
		catalogRuntime.diag.loadedAt = Date.now();
		catalogRuntime.diag.loadedServers = 0;
	});
	const caches = createDomainCaches();
	ctx.effect(() => {
		const offTools = rootContext(ctx).on("tools/change", caches.invalidateMcp);
		const offMcpStatus = rootContext(ctx).on("mcp-manager/status", caches.invalidateMcp);
		const offLoader = rootContext(ctx).on("loader/partial-dispose", caches.invalidateMcp);
		const offSkills = rootContext(ctx).on("skills/change", caches.invalidateSkills);
		return () => {
			offTools();
			offMcpStatus();
			offLoader();
			offSkills();
		};
	}, "runtime-inventory: cache invalidation");
	ctx.effect(() => {
		let scheduled = false;
		return rootContext(ctx).on("tools/change", () => {
			catalogRuntime.diag.toolsChangeEvents += 1;
			if (scheduled) return;
			scheduled = true;
			ctx.timeout(() => {
				scheduled = false;
				snapshotEnabled(ctx, catalogRuntime, caches);
			}, CATALOG_SNAPSHOT_DEBOUNCE_MS);
		});
	}, "mcp-skill-panel: catalog snapshot");
	snapshotEnabled(ctx, catalogRuntime, caches).catch(() => {});
	const disposeProjectMcp = installProjectMcp(ctx);
	ctx.effect(() => () => disposeProjectMcp(), "mcp-skill-panel: project mcp teardown");
	const disposeToolFilter = installToolDisableFilter(ctx);
	ctx.effect(() => () => disposeToolFilter(), "mcp-skill-panel: tool disable teardown");
	const control = buildMcpControl(ctx, catalogRuntime, config, caches);
	const controller = createMcpCallController(ctx, control);
	const buildVisibility = () => {
		const map = /* @__PURE__ */ new Map();
		const put = (entry) => {
			if (!isMcpEntry(entry)) return;
			const serverName = serverNameOf(entry);
			const visible = !entry.disabled && !controller.isAiEnabled(serverName);
			const prev = map.get(serverName);
			map.set(serverName, prev === void 0 ? visible : prev && visible);
		};
		for (const entry of ctx.loader.entries()) put(entry);
		for (const entry of standingMcpEntries()) put(entry);
		return map;
	};
	const routeServices = installRouteServices(ctx);
	catalogRuntime.routeServices = routeServices;
	catalogRuntime.decisionFor = (agent) => routeDecision(resolveRoute(routeServices, agent), catalogRuntime.autoManage, catalogRuntime.autoManageByRoute);
	const gateFor = (agent) => ({
		on: catalogRuntime.decisionFor(agent).on,
		hideAll: catalogRuntime.middleLayerHides === "all"
	});
	const gatewayState = createGatewayState();
	debugGatewayState = gatewayState;
	const debugController = () => controller.status();
	debugControllerStatus = debugController;
	const debugMounts = () => ensureOpenMounts({
		ctx,
		control,
		state: gatewayState
	});
	debugEnsureOpenMounts = debugMounts;
	const autoManage = createAutoManageApplier(ctx, catalogRuntime, control, controller, gatewayState, gateFor, buildVisibility);
	catalogRuntime.applyAutoManage = autoManage.apply;
	catalogRuntime.setIdleUnload = autoManage.setIdleUnload;
	ctx.effect(() => () => {
		autoManage.dispose();
		disposeGatewayStateSync(ctx, gatewayState);
		disposeRowConfigApply();
		if (debugGatewayState === gatewayState) debugGatewayState = null;
		if (debugControllerStatus === debugController) debugControllerStatus = null;
		if (debugEnsureOpenMounts === debugMounts) debugEnsureOpenMounts = null;
	}, "mcp-skill-panel: autoManage teardown");
	catalogRuntime.applyAutoManage(true, {}, "all");
	let appliedKey = JSON.stringify([
		true,
		{},
		"all"
	]);
	readState().then((state) => {
		const master = true;
		const byRoute = stateAutoManageByRoute(state);
		const hides = "all";
		catalogRuntime.setIdleUnload(stateIdleUnload(state, config.idleUnload === true));
		const key = JSON.stringify([
			master,
			byRoute,
			hides
		]);
		if (key === appliedKey) return;
		appliedKey = key;
		catalogRuntime.applyAutoManage(master, byRoute, hides);
		const overrides = Object.keys(byRoute).length;
		ctx.logger.info(`mcp-skill-panel: autoManage = ${master}, hides = ${hides}${overrides > 0 ? ` (+${overrides} per-model override(s))` : ""} (from panel state)`);
	});
	ctx.effect(() => {
		let guard = false;
		return rootContext(ctx).on("agent/created", () => {
			if (guard) return;
			guard = true;
			applyPendingMcp({
				ctx,
				controller
			}).then((count) => {
				if (count > 0) {
					caches.invalidateMcp();
					ctx.logger.info(`runtime-inventory: applied ${count} pending MCP change(s) at session boundary`);
				}
			}).catch((error) => {
				ctx.logger.warn(`runtime-inventory: session-boundary apply failed: ${messageOf(error)}`);
			}).finally(() => {
				guard = false;
			});
		});
	}, "runtime-inventory: session-boundary apply");
	ctx.inject(["webServer"], (httpCtx) => {
		httpCtx.effect(() => {
			const disposers = makeRoutes(httpCtx, caches, catalogRuntime, config, controller, () => snapshotEnabled(httpCtx, catalogRuntime, caches)).map((route) => httpCtx.webServer.register(route));
			return () => {
				for (const dispose of disposers) dispose();
			};
		}, "runtime-inventory: routes");
	});
}
//#endregion
export { CONTROL_TOOL_NAMES, Config, GATEWAY_ENTRY_PREFIX, MCP_CALL_TOOL, MCP_SEARCH_TOOL, __resetModelsCache, createDomainCaches as a, activeRouteView, apply, applyPendingMcp, autoManageNeeded, buildSkillMd, buildSummaryHeader, pruneExpired as c, checkChildVisible, computeStatus, controllerStatusForDebug, createGatewayState, scopeKeySource as d, decideMount, disabledToolsOf, disposeGatewayState, disposeGatewayStateSync, ensureOpenMounts, ensureOpenMountsForDebug, modelVisibleScope as f, fetchProviderCatalog, findPresetRowByServerName, gatewayCall, gatewayEntryId, gatewayServerOfEntryId, gatewayStateForDebug, hiddenForAssembly, confirmedSkills as i, inject, installProjectMcp, inventoryTraceForDebug, isOfficialManagerServerEntry, isToolDisabled, isValidSkillName, isolateChildScope, resolveAgent as l, loadDisabledTools, mergeSchemas, modelsCacheFresh, modelsCatalog, msgOf, collectMcp as n, name, normalizeArguments, normalizeToolName, disposeCollectScope as o, parsePresetMcpText, pendingMcp, pendingMcpCount, presetConfigOf, projectServerName, projectServerOwner, collectSkills as r, readMcpRuntimeStatus, readState, remountWorkspace, resolveRoute, resolveToolBulkTargets, routeDecision, routeKey, rowDisabledState, rowDisplay, getSchemasView as s, scanWorkspaceMcp, setRowFlag, setSkillFlag, setToolDisabled, setToolsDisabledBulk, stateAutoManageByRoute, stateIdleUnload, stateMiddleLayerHides, stateToolBudget, syncPresetFiles, DOMAIN_TTL_MS as t, resolveCollectScopeKey as u, writeState };
