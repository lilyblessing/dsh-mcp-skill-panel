import { A as loadCatalog, C as projectServerOwner, D as agentRoots, E as scanWorkspaceMcp, M as serverOfMcp$1, N as snapshotFromSchemas, O as messageOf, S as projectServerName, T as remountWorkspace, _ as resolveToolBulkTargets, a as createMcpCallController, b as getActiveWorkspace, c as inventoryTraceDiag, d as normalizeArguments, f as normalizeToolName, g as loadDisabledTools, h as isToolDisabled, i as buildSummaryHeader, j as saveCatalog, k as rootContext, m as installToolDisableFilter, n as MCP_CALL_TOOL, o as gatewayCall, p as disabledToolsOf, r as MCP_SEARCH_TOOL, s as installMcpControlTools, t as CONTROL_TOOL_NAMES, u as msgOf, v as setToolDisabled, w as rebuildOwnersFromState, x as installProjectMcp, y as setToolsDisabledBulk } from "./mcpcall-8nvDL5l9.mjs";
import { a as stateAutoManageByRoute, i as stateApplyMode, l as writeState, n as readState, o as stateMiddleLayerHides, r as setStateAiOwner, s as stateToolBudget, t as clearStateAiOwner } from "./state-DaCpcNRs.mjs";
import { a as serversToRows, i as serversToPatchYaml, n as parseMcpServersJson } from "./mcp-convert-QL_5hLe8.mjs";
import { i as serverNameOf, n as mcpEntryConfig, t as isMcpEntry } from "./mcp-entry-Be8hx6aP.mjs";
import { a as parsePresetMcpText, i as listPresetMcpRows, n as findPresetRowByServerName, o as presetConfigOf, r as isPresetDeclarationRow, s as presetDeclarationRowIdForRow, t as findPresetRowByEntryId } from "./preset-mcp-C-I9LKCN.mjs";
import Schema from "@deepseek-ai/schemastery";
import { homedir } from "node:os";
import { dirname, join, parse } from "node:path";
import { randomBytes } from "node:crypto";
import { access, mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { createScope, scopeOf } from "@deepseek-ai/dsh-scope";
import * as agentPresets from "@deepseek-ai/dsh-agent-preset-registry";
import { StringDecoder } from "node:string_decoder";
//#region src/filter.ts
const MCP_TOOL_PREFIX = "mcp__";
/**
* 官方 L1 loader 工具判定（0.2.3-alpha.1 起）：`mcp__<server>__load_tools`。
* 宿主官方按需加载（toolLoading: on-demand）的入口工具，调用它只装载 schema、
* 不执行任何 MCP 工具本体。装配过滤与 T2 守卫对它**全量放行**（见两处调用点），
* 否则官方 L1 在中间层开启时会被面板彻底掐死。
*/
function isL1LoaderTool(name) {
	return name.startsWith(MCP_TOOL_PREFIX) && name.endsWith("__load_tools");
}
/** 从完整 tool name 解析 server 段（与 catalog.serverOfMcp 一致，保持本模块零依赖）。 */
function serverOfMcp(name) {
	if (!name.startsWith(MCP_TOOL_PREFIX)) return null;
	const rest = name.slice(5);
	const at = rest.indexOf("__");
	if (at < 0) return null;
	return rest.slice(0, at);
}
/**
* mcp__ 工具按 server 可见性的隐藏判定（装配过滤与 pre-execute 守卫共用的
* 同源判定核心）。畸形名（解析不出 server 段）保守返回 false —— 不隐藏、
* 不拦截，与装配过滤「不误伤」口径一致。
*/
function hiddenByServerVisibility(name, visibility) {
	const server = serverOfMcp(name);
	if (server === null) return false;
	return !(visibility.get(server) ?? true);
}
/**
* 「该工具对这次装配是否隐藏」的**唯一判定核心**：装配过滤、SDK 段遮蔽（A）、
* definitions 遮蔽（B′）、直调守卫（T2′）四处共用，保证「提示词里看不到的，
* 也调不到」不随实现分叉。
*
* 放行顺序：非 mcp__ → L1 loader → 控制工具 → gate 未开 → 可见（或 hideAll）。
*/
function hiddenForAssembly(name, gate, visibility) {
	if (!name.startsWith(MCP_TOOL_PREFIX)) return false;
	if (isL1LoaderTool(name)) return false;
	if (CONTROL_TOOL_NAMES.has(name)) return false;
	if (!gate.on) return false;
	if (gate.hideAll) return true;
	return hiddenByServerVisibility(name, visibility);
}
/** T2′ 守卫判定（薄封装，语义见 {@link hiddenForAssembly}）。 */
function shouldBlockDirectCall(name, gate, visibility) {
	return hiddenForAssembly(name, gate, visibility);
}
/** 遮蔽标记（模块级 Symbol，作 ctx.tools 实例的自有属性）。 */
const SDK_SCHEMAS_SHADOW = Symbol("mcp-skill-panel: sdkSchemas shadow");
let sdkMaskingStatus = {
	active: false,
	reason: "中间层未挂载（T1 未安装）"
};
/** /debug 读取 T1 遮蔽的当下状态（C2 降级可观测）。 */
function sdkMaskingStatusForDebug() {
	return { ...sdkMaskingStatus };
}
/** 从原型链解析出的原方法（遮蔽前调用面）。 */
function resolveSdkSchemas(tools) {
	const fn = tools.sdkSchemas;
	return typeof fn === "function" ? fn : void 0;
}
/** B′ 遮蔽标记（模块级 Symbol，作 ctx.tools 的自有属性，幂等 + dispose 归属）。 */
const DEFINITIONS_SHADOW = Symbol("mcp-skill-panel: definitions shadow");
let sdkRendererPromise;
let sdkSectionMaskStatus = {
	active: false,
	reason: "中间层未挂载（A 未安装）"
};
let mcpServersMaskStatus = {
	active: false,
	reason: "中间层未挂载（A-2 未安装）"
};
let definitionsShadowStatus = {
	active: false,
	reason: "中间层未挂载（B′ 未安装）"
};
let warnedSdkCanary = false;
let warnedSectionMask = false;
/** /debug：A（tools:sdk 段重渲染）的当下状态。 */
function sdkSectionMaskStatusForDebug() {
	return { ...sdkSectionMaskStatus };
}
/** /debug：A-2（mcp-resource-servers 名清单重渲染）的当下状态。 */
function mcpServersMaskStatusForDebug() {
	return { ...mcpServersMaskStatus };
}
/** /debug：B′（definitions 遮蔽）的当下状态。 */
function definitionsShadowStatusForDebug() {
	return { ...definitionsShadowStatus };
}
function resolveDefinitions(tools) {
	const fn = tools.definitions;
	return typeof fn === "function" ? fn : void 0;
}
/**
* 惰性装载官方渲染器。包不在本仓 deps 里：用**变量 specifier + 动态 import**
* 让类型检查与打包器都不静态解析它；宿主上解析失败（无 PTC executor / 换包名）
* 时返回 null，A 自动跳过（B′ 仍然生效）。宿主与插件共用同一份物理拷贝时
* （profile junction → workspace store），拿到的是同一个 renderToolsSdk。
*/
/**
* 先按裸 specifier import；失败则用 createRequire 解析出绝对路径再 import。
*
* 为什么需要两条路：ESM 的裸 specifier 只看插件自身的 node_modules 链 —— 部署目录
* 的 @deepseek-ai 是 web profile 的 junction，而 dsh-tool-executor-ptc 只存在于
* profiles\\node_modules（hoisted 层），ESM 走不到；CJS 的 createRequire 能命中
* 同一物理文件，解析后用 file URL import 即可拿到**宿主正在用的那一份**模块
* （同一 realpath → 同一个模块实例）。
*/
async function importBySpecifier(specifier) {
	try {
		return await import(specifier);
	} catch {
		const { createRequire } = await import("node:module");
		const { pathToFileURL } = await import("node:url");
		return await import(pathToFileURL(createRequire(import.meta.url).resolve(specifier)).href);
	}
}
function loadSdkRenderer(ctx) {
	if (sdkRendererPromise !== void 0) return sdkRendererPromise;
	sdkRendererPromise = (async () => {
		try {
			const [ptcModule, toolsModule] = await Promise.all([importBySpecifier("@deepseek-ai/dsh-tool-executor-ptc"), importBySpecifier("@deepseek-ai/dsh-tools")]);
			const renderToolsSdk = ptcModule.renderToolsSdk;
			const projectToolSchema = toolsModule.projectToolSchema;
			if (typeof renderToolsSdk !== "function" || typeof projectToolSchema !== "function") return null;
			const project = projectToolSchema;
			const render = renderToolsSdk;
			return { render: (definitions) => {
				let format;
				try {
					format = ctx.ptcRuntime?.programFormat;
				} catch {
					format = void 0;
				}
				return render(definitions.map((definition) => ({
					...project(definition, false),
					output: definition.output?.schema
				})), format ?? "function-body");
			} };
		} catch {
			return null;
		}
	})();
	return sdkRendererPromise;
}
/**
* B′：遮蔽 ctx.tools.definitions（实例自有属性）。
*
* - 只在**给了 scope**（某个 agent 的视图）时过滤；全局视图原样返回 —— 面板 /
*   宿主自身的清单读取要完整，隐藏只针对「装配与绑定」两个消费点。
* - 无隐藏项时返回同一个数组引用（零扰动：宿主 committed.text 判定不误判）。
* - dispose 原样还原安装前的属性描述符（若无人挂过自有属性则删除，原型方法恢复）。
*/
function installDefinitionsShadow(tools, gateFor, buildVisibility) {
	if (Object.prototype.hasOwnProperty.call(tools, DEFINITIONS_SHADOW)) {
		definitionsShadowStatus = {
			active: true,
			reason: "B′ 遮蔽由首次 install 持有（幂等跳过重复安装）"
		};
		return () => {};
	}
	const original = resolveDefinitions(tools);
	if (original === void 0) {
		definitionsShadowStatus = {
			active: false,
			reason: "ctx.tools.definitions 不存在（宿主版本不支持），B′ 跳过"
		};
		return () => {};
	}
	const previous = Object.getOwnPropertyDescriptor(tools, "definitions");
	const shadowed = function(scope, toolSet) {
		const all = original.call(this ?? tools, scope, toolSet);
		if (scope === void 0) return all;
		if (typeof scope?.session?.requestHeader !== "function") return all;
		let gate;
		let visibility;
		try {
			gate = gateFor(scope);
			if (!gate.on) return all;
			visibility = buildVisibility();
		} catch {
			return all;
		}
		const kept = all.filter((definition) => !hiddenForAssembly(String(definition?.name ?? ""), gate, visibility));
		return kept.length === all.length ? all : kept;
	};
	Object.defineProperty(tools, DEFINITIONS_SHADOW, {
		value: true,
		enumerable: false,
		configurable: true
	});
	Object.defineProperty(tools, "definitions", {
		configurable: true,
		enumerable: previous?.enumerable ?? false,
		writable: true,
		value: shadowed
	});
	definitionsShadowStatus = {
		active: true,
		reason: "B′ definitions 遮蔽已安装（SDK 段 / native header / bindings 同步隐藏；executable 不受影响）"
	};
	return () => {
		definitionsShadowStatus = {
			active: false,
			reason: "中间层已卸下（B′ 未安装）"
		};
		if (previous === void 0) {
			Reflect.deleteProperty(tools, "definitions");
			Reflect.deleteProperty(tools, DEFINITIONS_SHADOW);
			return;
		}
		Object.defineProperty(tools, "definitions", previous);
	};
}
/**
* A：在装配 waterfall 里重建 tools:sdk 段文本。
*
* 只在本步 gate 打开、段存在、且 canary（全量重渲染 == 宿主原文）通过时改写；
* 任何异常/不匹配都原样放行（fail-open），绝不让半截 TypeScript 进提示词。
*/
/** `mcp-resource-servers` 段的宿主模板（@deepseek-ai/dsh-mcp-resources/lib/index.js:128-132）。 */
const MCP_SERVERS_PREFIX = "## MCP resource servers\n\nUse list_mcp_resources, list_mcp_resource_templates, or read_mcp_resource with one of these names as the server argument: ";
/** 与宿主逐字同构地重渲染该段（names 已排序；空集 → 空串，宿主同样返回 ""）。 */
function renderMcpServers(names) {
	return names.length === 0 ? "" : MCP_SERVERS_PREFIX + JSON.stringify(names) + ".";
}
/** 从宿主段文本里解析 server 名单（模板不符 → null，调用方 fail-open）。 */
function parseMcpServers(text) {
	if (!text.startsWith(MCP_SERVERS_PREFIX)) return null;
	const tail = text.slice(147).trim();
	if (!tail.endsWith(".")) return null;
	try {
		const parsed = JSON.parse(tail.slice(0, -1));
		return Array.isArray(parsed) ? parsed.map((name) => String(name)) : null;
	} catch {
		return null;
	}
}
/** server 级隐藏判定（与 hiddenForAssembly 同源口径：hideAll 或该 server 不可见）。 */
function hiddenServerForAssembly(name, gate, visibility) {
	return gate.on && (gate.hideAll || visibility.get(name) === false);
}
/**
* A-1：重渲染 `tools:sdk`（工具声明面）。
* canary = 用官方 renderToolsSdk 对**全量** definitions 重渲染，必须与宿主原文逐字节
* 相同；不符说明宿主渲染形态变了 → 不改文本（fail-open）+ 告警。
*/
async function maskToolsSdkSection(ctx, sections, scope, toolSet, gate, visibility) {
	const section = sections?.find((candidate) => candidate.name === "tools:sdk");
	if (section === void 0 || typeof section.text !== "string" || section.text.length === 0) return;
	const renderer = await loadSdkRenderer(ctx);
	if (renderer === null) {
		sdkSectionMaskStatus = {
			active: false,
			reason: "渲染器不可用（@deepseek-ai/dsh-tool-executor-ptc 解析失败或未导出 renderToolsSdk），A 跳过"
		};
		return;
	}
	const definitionsFn = resolveDefinitions(ctx.tools);
	if (definitionsFn === void 0) return;
	const definitions = definitionsFn.call(ctx.tools, scope, toolSet);
	if (definitions.length === 0) return;
	if (renderer.render(definitions) !== section.text) {
		sdkSectionMaskStatus = {
			active: false,
			reason: "canary 不符（宿主渲染形态可能已变），A fail-open"
		};
		if (!warnedSdkCanary) {
			warnedSdkCanary = true;
			ctx.logger.warn("mcp-skill-panel: tools:sdk canary mismatch — 本轮不改写段文本（fail-open）");
		}
		return;
	}
	const kept = definitions.filter((definition) => !hiddenForAssembly(String(definition?.name ?? ""), gate, visibility));
	if (kept.length !== definitions.length) {
		section.text = renderer.render(kept);
		sdkSectionMaskStatus = {
			active: true,
			reason: "A 段重渲染已生效（本步隐藏 " + (definitions.length - kept.length) + " 个工具）"
		};
	} else sdkSectionMaskStatus = {
		active: true,
		reason: "A 已安装（本步无可隐藏项）"
	};
}
/**
* A-2：重渲染 `mcp-resource-servers`（server 名清单）。
* 宿主按 scope 合并注册的 server 名（`dsh-mcp-resources/lib/index.js:126-131`），
* 借用窗口会让清单抖动并泄漏 server 名。这里按同一 gate/可见性过滤：隐藏的 server
* 不进清单；全部隐藏 → 空串（宿主对空集同样返回 ""，不产生 delta）。
*/
function maskMcpServersSection(sections, gate, visibility) {
	const section = sections?.find((candidate) => candidate.name === "mcp-resource-servers");
	if (section === void 0 || typeof section.text !== "string" || section.text.length === 0) return;
	const names = parseMcpServers(section.text);
	if (names === null) {
		mcpServersMaskStatus = {
			active: false,
			reason: "模板不符（宿主段落格式可能已变），A-2 fail-open"
		};
		return;
	}
	if (renderMcpServers(names) !== section.text) {
		mcpServersMaskStatus = {
			active: false,
			reason: "canary 不符（宿主渲染形态可能已变），A-2 fail-open"
		};
		return;
	}
	const kept = names.filter((name) => !hiddenServerForAssembly(name, gate, visibility));
	if (kept.length !== names.length) {
		section.text = renderMcpServers(kept);
		mcpServersMaskStatus = {
			active: true,
			reason: "A-2 已生效（本步隐藏 " + (names.length - kept.length) + " 个 server 名）"
		};
	} else mcpServersMaskStatus = {
		active: true,
		reason: "A-2 已安装（本步无可隐藏 server）"
	};
}
/**
* A：在装配 waterfall 里重渲染两处提示词段（工具声明 + MCP server 名清单）。
*
* 只在本步 gate 打开、且 scope 是**真 Agent 视图**时介入；任何异常/模板不符都
* 原样放行（fail-open），绝不让半截 TypeScript 或错乱清单进提示词。
*/
function installSdkSectionMask(ctx, gateFor, buildVisibility) {
	if (ctx.tools === void 0) {
		sdkSectionMaskStatus = {
			active: false,
			reason: "ctx.tools 不可用（自测 harness / 非 PTC 宿主），A 跳过"
		};
		return () => {};
	}
	return rootContext(ctx).on("system-prompt/assemble", async (assembly, context, next) => {
		try {
			const sections = assembly.sections;
			const scope = context?.scope;
			if (typeof scope?.session?.requestHeader !== "function") return next();
			const gate = gateFor(scope);
			if (!gate.on) return next();
			const visibility = buildVisibility();
			const toolSet = context?.toolSet;
			await maskToolsSdkSection(ctx, sections, scope, toolSet, gate, visibility);
			maskMcpServersSection(sections, gate, visibility);
			return next();
		} catch (error) {
			if (!warnedSectionMask) {
				warnedSectionMask = true;
				ctx.logger.warn("mcp-skill-panel: prompt section mask failed: " + (error instanceof Error ? error.message : String(error)));
			}
			return next();
		}
	});
}
function installMcpVisibilityFilter(ctx, buildVisibility, gateFor, hidesFor) {
	return ctx.effect(() => {
		const off = rootContext(ctx).on("system-prompt/assemble", (assembly, context, next) => {
			if (assembly && Array.isArray(assembly.tools)) {
				const agent = context?.agent;
				const gate = gateFor(agent);
				const visibility = buildVisibility();
				assembly.tools = assembly.tools.filter((tool) => {
					const name = String(tool.name ?? "");
					if (CONTROL_TOOL_NAMES.has(name)) return gate.on;
					if (!name.startsWith(MCP_TOOL_PREFIX)) return true;
					if (isL1LoaderTool(name)) return true;
					if (gate.on && gate.hideAll) return false;
					return !hiddenByServerVisibility(name, visibility);
				});
			}
			return next();
		});
		const tools = ctx.tools;
		const hidesOf = hidesFor ?? (() => "disabled");
		let restoreSdkSchemas;
		if (tools !== void 0) {
			if (!Object.prototype.hasOwnProperty.call(tools, SDK_SCHEMAS_SHADOW)) {
				const original = resolveSdkSchemas(tools);
				if (original !== void 0) {
					sdkMaskingStatus = {
						active: true,
						reason: "T1 遮蔽已安装（实例自有属性遮蔽原型 sdkSchemas）"
					};
					const previous = Object.getOwnPropertyDescriptor(tools, "sdkSchemas");
					const shadowed = (scope) => {
						const all = original.call(tools, scope);
						if (!Array.isArray(all)) return all;
						if (hidesOf() === "all") return all.filter((item) => {
							const name = String(item?.name ?? "");
							return isL1LoaderTool(name) || !name.startsWith(MCP_TOOL_PREFIX);
						});
						const visibility = buildVisibility();
						return all.filter((item) => {
							const name = String(item?.name ?? "");
							if (!name.startsWith(MCP_TOOL_PREFIX)) return true;
							if (isL1LoaderTool(name)) return true;
							return !hiddenByServerVisibility(name, visibility);
						});
					};
					Object.defineProperty(tools, "sdkSchemas", {
						value: shadowed,
						writable: true,
						configurable: true,
						enumerable: false
					});
					Object.defineProperty(tools, SDK_SCHEMAS_SHADOW, {
						value: true,
						writable: false,
						configurable: true,
						enumerable: false
					});
					restoreSdkSchemas = () => {
						if (previous !== void 0) Object.defineProperty(tools, "sdkSchemas", previous);
						else delete tools.sdkSchemas;
						delete tools[SDK_SCHEMAS_SHADOW];
						sdkMaskingStatus = {
							active: false,
							reason: "T1 遮蔽已随中间层卸载（dispose）"
						};
					};
				} else sdkMaskingStatus = {
					active: false,
					reason: "sdkSchemas missing（dsh ≥ 0.2.2 移除 ToolRuntime.sdkSchemas）：T1 遮蔽未生效，PTC SDK 段无法按可见性遮蔽；装配过滤与 T2 守卫不受影响"
				};
			} else sdkMaskingStatus = {
				active: true,
				reason: "T1 遮蔽由首次 install 持有（幂等跳过重复安装）"
			};
		} else sdkMaskingStatus = {
			active: false,
			reason: "ctx.tools 不可用（自测 harness），T1 跳过"
		};
		const restoreDefinitions = tools !== void 0 ? installDefinitionsShadow(tools, gateFor, buildVisibility) : () => {};
		const offSdkMask = installSdkSectionMask(ctx, gateFor, buildVisibility);
		const offGuard = rootContext(ctx).on("tools/pre-execute", (exec, next) => {
			const callId = String(exec.callId ?? "");
			const isPanelInner = callId.startsWith("mcp-call-");
			const isPtcBinding = callId.includes(":ptc:");
			if (!(!isPanelInner && (isPtcBinding || exec.parent === void 0))) return next();
			const gate = gateFor(exec.agent);
			const visibility = buildVisibility();
			if (!shouldBlockDirectCall(exec.name, gate, visibility)) return next();
			return Promise.resolve({
				kind: "deny",
				reason: `MCP 工具 ${exec.name} 未在本次装配中投放（dsh-mcp-skill-panel 中间层托管）：请经 dsh_mcp_call 调用（检索用 dsh_mcp_search）`
			});
		});
		return () => {
			off();
			offGuard();
			offSdkMask();
			restoreDefinitions();
			restoreSdkSchemas?.();
		};
	}, "mcp-skill-panel: mcp visibility filter");
}
//#endregion
//#region src/agent-hide.ts
/** 计算对某 scope key 应 deny 的 mcp 工具名（读取该 scope 未限制时的全量工具）。 */
function computeAgentDeny(ctx, scopeKey, opts, agent) {
	const gate = opts.gateFor(agent);
	if (!gate.on) return [];
	const visibility = opts.buildVisibility();
	return ctx.tools.getAll(scopeKey).map((t) => t.name).filter((n) => opts.isHidden(n, gate, visibility));
}
/** 对单个 agent 施加隐藏；返回释放器与本次 deny 名单。dispose 撤销该 scope 上的 restrict。 */
function applyAgentHide(ctx, agent, opts) {
	const key = {};
	const scope = createScope(ctx, key);
	const deny = computeAgentDeny(ctx, key, opts, agent);
	if (deny.length > 0) scope.ctx.tools.restrict({ deny });
	return {
		dispose: () => scope.dispose(),
		deny
	};
}
/**
* 装进插件：监听 agent/created · agent/disposed · tools/change，为每个 agent 建 scope + restrict，
* server/gate 变化时重建。返回整体释放器。
*/
function installAgentRestrictHide(ctx, opts) {
	const entries = /* @__PURE__ */ new Map();
	const reapply = (agent) => {
		entries.get(agent)?.dispose();
		try {
			entries.set(agent, applyAgentHide(ctx, agent, opts));
		} catch {}
	};
	const ev = ctx;
	const offCreated = ev.on("agent/created", (p) => reapply(p.agent));
	const offDisposed = ev.on("agent/disposed", (p) => {
		const a = p.agent;
		entries.get(a)?.dispose();
		entries.delete(a);
	});
	const offTools = ev.on("tools/change", () => {
		for (const a of [...entries.keys()]) reapply(a);
	});
	return () => {
		offCreated();
		offDisposed();
		offTools();
		for (const e of entries.values()) e.dispose();
		entries.clear();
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
		for (const gen of registryInstance.generations.values()) {
			const tree = gen?.mount?.tree;
			if (!tree || typeof tree.entries !== "function") continue;
			out.push({
				presetId: gen?.mount?.presetId,
				tree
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
			apiError: error instanceof Error ? error.message : String(error)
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
			apiError: error instanceof Error ? error.message : String(error)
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
	for (const mount of mounts) for (const entry of safeEntries(mount.tree)) {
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
	for (const mount of presetMounts()) for (const entry of safeEntries(mount.tree)) if (String(entry.id) === entryId || String(entry.options.id) === entryId) return entry;
}
/** 全部 standing MCP 行（可见性层用：需同时覆盖 open 与 closed 两种行）。 */
function standingMcpEntries() {
	const out = [];
	for (const mount of presetMounts()) for (const entry of safeEntries(mount.tree)) {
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
			apiError: error instanceof Error ? error.message : String(error)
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
	const { ctx, control, state } = deps;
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
		const { listPresetMcpRows } = await import("./preset-mcp-C-I9LKCN.mjs").then((n) => n.c);
		const { isMcpEntry, serverNameOf } = await import("./mcp-entry-Be8hx6aP.mjs").then((n) => n.r);
		const { MCP_CLIENT_NAME } = await import("./mcp-convert-QL_5hLe8.mjs").then((n) => n.t);
		const { readState } = await import("./state-DaCpcNRs.mjs").then((n) => n.c);
		const listRows = deps.listRows ?? (async (c, pid2) => listPresetMcpRows(c, pid2));
		const readIntents = deps.readIntents ?? (async () => {
			const stateFile = await readState().catch(() => void 0);
			return (presetRowIdRef.current ? stateFile?.mcp?.[presetRowIdRef.current] : void 0) ?? {};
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
					if (/not found|cannot resolve|no such|不存在|已失效|already removed/i.test(msg)) {} else {
						ctx.logger.warn?.(`mcp-skill-panel: gateway unmount "${serverName}" failed, retry next round: ${msg}`);
						continue;
					}
				}
				state.entryIds.delete(serverName);
				state.mounts.delete(serverName);
				out.unmounted.push(serverName);
			}
		} catch {}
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
* 解析待生效意图对应的行句柄：loader 优先，preset 行回落 standing 树（0.5.7）。
* 两者都 miss 才视为行已失效（调用方清队列）。
*/
function resolvePendingEntry(ctx, entryId) {
	try {
		const entry = ctx.loader.resolve(entryId);
		if (entry) return entry;
	} catch {}
	return findStandingEntryById(entryId);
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
		const entry = resolvePendingEntry(ctx, entryId);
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
			const entry = resolveRowEntry(ctx, rowId);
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
/**
* 行 id → live 行句柄：loader 优先，preset 行回落 standing 树（0.5.7 起 preset 行不在
* loader 可达域）。0.1.7 的 standing 行 id 是绝对的，故 findStandingEntryById 两种形态都收。
*/
function resolveRowEntry(ctx, rowId) {
	try {
		const entry = ctx.loader.resolve(rowId);
		if (entry) return entry;
	} catch {}
	return findStandingEntryById(rowId);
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
function pruneExpired(map, now) {
	for (const [key, entry] of map) if (now - entry.at >= 6e4) map.delete(key);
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
	for (const [k, entry] of caches.schemasCache) if (now - entry.at >= maxTtl) caches.schemasCache.delete(k);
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
		const server = serverOfMcp$1(String(schema.name ?? ""));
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
		const server = serverOfMcp$1(name);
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
	const state = await readState().catch(() => void 0);
	try {
		for (const entry of ctx.loader.entries()) {
			if (!isMcpEntry(entry)) continue;
			const serverName = serverNameOf(entry);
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
			if (!toolList && catalogInfo) toolList = catalogInfo.tools.map((tool) => ({
				name: String(tool.name ?? ""),
				description: String(tool.description ?? ""),
				tokens: tokenEstimate(tool.parameters)
			}));
			const effective = effectiveOf(toolList, toolDisabled, displayTools, displayTokens);
			const aiOwned = deps.catalogRuntime.autoManage && (deps.controller?.isAiEnabled(serverName) ?? false);
			const scope = modelVisibleScope(disabled, aiOwned, hideAllActive);
			mcp.push({
				entryId: entry.id,
				rowId: entry.options.id,
				serverName,
				transport: transportRaw ? String(transportRaw) : null,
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
				source: gatewayServerOfEntryId(entry.id) !== null ? "gateway" : "live"
			});
		}
		mcp.sort((a, b) => a.serverName.localeCompare(b.serverName));
	} catch (error) {
		errors.push(`loader.entries: ${messageOf(error)}`);
	}
	try {
		const presetId = agent ? ctx.agentPresets.composedPreset(agent.ctx) ?? null : null;
		if (presetId) try {
			const { rows: presetRows } = await listPresetMcpRows(ctx, presetId);
			const liveServers = new Set(mcp.map((row) => row.serverName));
			for (const pr of presetRows) {
				if (liveServers.has(pr.serverName)) continue;
				const projectWorkspace = projectServerOwner(pr.serverName);
				const agg = byServer.get(pr.serverName);
				const liveTools = agg?.tools ?? 0;
				const rowDesired = pr.presetRowId.length === 0 ? void 0 : state?.mcp?.[pr.presetRowId]?.[pr.rowId]?.desired;
				const pendingHit = pendingMcp.get(pr.entryId);
				const pendingFlag = pendingHit ? pendingHit.disabled !== pr.disabled : rowDesired !== void 0 ? rowDesired !== pr.disabled : false;
				const catalogInfo = deps.catalogRuntime.catalog[pr.serverName];
				const disp = rowDisplay(pr.disabled, pr.running, liveTools, catalogInfo?.tools.length ?? 0);
				const displayTools = disp.displayTools;
				const displayTokens = liveTools > 0 ? agg?.tokens ?? 0 : catalogTokens(deps.catalogRuntime, pr.serverName, catalogInfo);
				const status = disp.unregistered ? "failed" : computeStatus(pr.disabled, pr.running, liveTools);
				const toolDisabled = disabledToolsOf(pr.serverName, projectWorkspace);
				let toolList = toolsByServer.get(pr.serverName);
				if (!toolList && catalogInfo) toolList = catalogInfo.tools.map((tool) => ({
					name: String(tool.name ?? ""),
					description: String(tool.description ?? ""),
					tokens: tokenEstimate(tool.parameters)
				}));
				const effective = effectiveOf(toolList, toolDisabled, displayTools, displayTokens);
				const aiOwned = deps.catalogRuntime.autoManage && (deps.controller?.isAiEnabled(pr.serverName) ?? false);
				const scope = modelVisibleScope(pr.disabled, aiOwned, hideAllActive);
				mcp.push({
					entryId: pr.entryId,
					rowId: pr.rowId,
					serverName: pr.serverName,
					transport: pr.transport,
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
			mcp.sort((a, b) => a.serverName.localeCompare(b.serverName));
		} catch (error) {
			errors.push(`preset-mcp: ${messageOf(error)}`);
		}
	} catch (error) {
		errors.push(`preset-mcp: ${messageOf(error)}`);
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
	const rowRe = new RegExp(`^-\\s*id:\\s*${escapeRegExp(rowId)}\\s*$`);
	const idx = lines.findIndex((line) => rowRe.test(line));
	if (idx < 0) throw new Error(`row "- id: ${rowId}" not found in composition file`);
	let end = idx + 1;
	while (end < lines.length && !/^-\s*id:/.test(lines[end])) end += 1;
	const block = lines.slice(idx, end);
	const flagRe = new RegExp(`^\\s*${escapeRegExp(key)}:\\s*(true|false)\\s*$`);
	const flagAt = block.findIndex((line) => flagRe.test(line));
	if (flagAt >= 0) {
		if (value) {
			if (/:\s*false\s*$/.test(block[flagAt])) {
				lines.splice(idx + flagAt, 1, `  ${key}: true`);
				return lines.join(nl);
			}
			return text;
		}
		lines.splice(idx + flagAt, 1);
		return lines.join(nl);
	}
	if (value) {
		lines.splice(idx + 1, 0, `  ${key}: true`);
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
	if (value !== null && typeof value === "object") return `{ ${Object.entries(value).map(([k, v]) => `${k}: ${configValueToYaml(v)}`).join(", ")} }`;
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
	lineSep(text);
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
	const rowRe = new RegExp(`^-\\s*id:\\s*${escapeRegExp(rowId)}\\s*$`);
	const idx = lines.findIndex((line) => rowRe.test(line));
	if (idx < 0) return null;
	let end = idx + 1;
	while (end < lines.length && !/^-\s*id:/.test(lines[end])) end += 1;
	const flagLine = lines.slice(idx, end).find((line) => /^\s*disabled:\s*(true|false)\s*$/.test(line));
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
		if (declRowId !== void 0) try {
			const st = await readState();
			st.mcp ??= {};
			st.mcp[declRowId] ??= {};
			st.mcp[declRowId][rowId] = {
				desired: disabled,
				lastApplied: entry.disabled === true
			};
			await writeState(st);
		} catch (error) {
			ctx.logger.warn?.(`mcp-skill-panel: persist pending intent for "${entryId}" failed: ${messageOf(error)}`);
		}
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
/**
* 路由写文件队列：串行化 appendGlobalPatch / writeProjectMcp 的「读-改-写」。
* 并发 POST（或多会话同时添加）若各自以旧内容为基底写盘，
* 先写者的内容会被后写者整体覆盖丢失 → 全部走同一 Promise 链。
*/
let fileWriteChain = Promise.resolve();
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
/** 由 index.ts 在 apply 里注入（热改 live entry 的 config）。 */
function setRowConfigApplyHook(hook) {
	rowConfigApplyHook = hook;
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
	const keep = [
		"serverName",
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
	const safe = {};
	for (const k of keep) if (cfg[k] !== void 0) safe[k] = cfg[k];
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
/**
* 定位 profile 的用户 patch 层（<profile>/cordis.patch.yml）。
*
* 0.1.7：路径由 `ctx.profileContext.patchPath` 直接提供（config-editor 亦以它为写入面，
* 见 config-editor 的 documentPath）。旧口径「从任一 root 树 entry 的持久化文件名反推
* cordis.yml 同目录」依赖 EntryTree 上的文件名属性，该属性在 0.1.7 不再是树的可依赖面，
* 故删除，改为对本机尚未实证的 profileContext 做**显式存在性检查 + 明确报错**
*（未验证项见 W0 报告 §6 U4：web profile 下恒为 <profile>/cordis.patch.yml 待实测）。
*/
function profilePatchPath(ctx) {
	const patchPath = ctx.profileContext?.patchPath;
	if (typeof patchPath === "string" && patchPath.length > 0) return patchPath;
	throw new Error("无法定位 profile 补丁文件 cordis.patch.yml（ctx.profileContext.patchPath 不可用；请确认 profile 已正常挂载后重试）");
}
/** 已存在检查：loader 存活行、standing 行或 patch 文本里已有同 id。 */
function existingRowIds(ctx, patchText) {
	const ids = /* @__PURE__ */ new Set();
	for (const entry of [...ctx.loader.entries(), ...standingMcpEntries()]) {
		if (!isMcpEntry(entry)) continue;
		ids.add(String(entry.options.id));
	}
	for (const line of patchText.split(/\r?\n/)) {
		const m = /^\s*-?\s*id:\s*([^\s]+)\s*$/.exec(line);
		if (m) ids.add(m[1]);
	}
	return ids;
}
/** 追加 `- insert:` patch 块到 profile cordis.patch.yml（串行排队 + 原子写 + 跟随原换行风格）。 */
function appendGlobalPatch(ctx, yamlBlock) {
	const run = fileWriteChain.then(async () => {
		const file = profilePatchPath(ctx);
		const existing = await readFile(file, "utf8").catch(() => "");
		const sep = existing.includes("\r\n") ? "\r\n" : "\n";
		const next = (existing.length > 0 && !existing.endsWith("\n") ? existing + sep : existing) + yamlBlock.replace(/\r?\n/g, sep);
		await writeFile(`${file}.tmp`, next, "utf8");
		await rename(`${file}.tmp`, file);
		return { file };
	});
	fileWriteChain = run.catch(() => void 0);
	return run;
}
/** 把 servers 合并写入 <workspace>/.dsh/mcps/mcp.json（新建 server 覆盖同名旧值；读-改-写串行化）。 */
function writeProjectMcp(workspace, servers) {
	const run = fileWriteChain.then(async () => {
		const mcpsDir = join(workspace, ".dsh", "mcps");
		const file = join(mcpsDir, "mcp.json");
		await mkdir(mcpsDir, { recursive: true });
		let existing = {};
		try {
			const parsed = JSON.parse(await readFile(file, "utf8"));
			if (parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)) existing = parsed;
		} catch {}
		let map = {};
		if (existing.mcpServers && typeof existing.mcpServers === "object" && !Array.isArray(existing.mcpServers)) map = existing.mcpServers;
		for (const [name, server] of Object.entries(servers)) map[name] = server;
		const payload = {
			...existing,
			mcpServers: map
		};
		await writeFile(`${file}.tmp`, JSON.stringify(payload, null, 2), "utf8");
		await rename(`${file}.tmp`, file);
		return { file };
	});
	fileWriteChain = run.catch(() => void 0);
	return run;
}
/** 全局添加：写入 profile patch + 立即挂载到 loader（粘贴即用，重启由 patch 承接）。 */
async function addGlobalMcp(ctx, servers) {
	const file = profilePatchPath(ctx);
	const existingIds = existingRowIds(ctx, await readFile(file, "utf8").catch(() => ""));
	const toAdd = /* @__PURE__ */ new Map();
	const skipped = [];
	for (const row of serversToRows(servers)) {
		if (existingIds.has(row.id)) {
			skipped.push(String(row.config.serverName));
			continue;
		}
		toAdd.set(row.id, row);
	}
	const rows = [...toAdd.values()];
	if (rows.length === 0) return {
		file,
		added: 0,
		skipped
	};
	const mounted = [];
	for (const row of rows) try {
		await ctx.loader.create(row);
		mounted.push(row);
	} catch (error) {
		skipped.push(String(row.config.serverName));
		ctx.logger.warn?.(`mcp-skill-panel: 全局 MCP "${row.config.serverName}" 挂载失败: ${messageOf(error)}`);
	}
	if (mounted.length === 0) return {
		file,
		added: 0,
		skipped
	};
	await appendGlobalPatch(ctx, serversToPatchYaml(serversFromRows(mounted)));
	return {
		file,
		added: mounted.length,
		skipped
	};
}
/** 从已挂载行重建 McpServers（落盘 patch 用；避免把未挂载成功的行写进去）。 */
function serversFromRows(rows) {
	const servers = {};
	for (const row of rows) {
		const config = row.config;
		servers[config.serverName] = config;
	}
	return servers;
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
	inflight: null
};
/** 清空目录缓存（**仅供自测**：TTL 命中 / 失效 / 超时三条路径在 Node 侧的唯一入口）。 */
function __resetModelsCache() {
	modelsCache.fetchedAt = null;
	modelsCache.providers = null;
	modelsCache.inflight = null;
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
	const fetch = fetchProviderCatalog(llm).then((providers) => {
		modelsCache.providers = providers;
		modelsCache.fetchedAt = Date.now();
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
function makeRoutes(ctx, caches, catalogRuntime, config = {}, controller, triggerSnapshot) {
	const deps = {
		ctx,
		caches,
		catalogRuntime,
		controller
	};
	const { mcpCache, skillsCache, invalidateMcp, invalidateSkills } = caches;
	const cachedMcp = (sessionId) => {
		const key = sessionId ?? "*";
		pruneExpired(mcpCache, Date.now());
		const hit = mcpCache.get(key);
		if (hit && Date.now() - hit.at < 6e4) return hit.promise;
		const promise = collectMcp(deps, sessionId).catch((error) => {
			mcpCache.delete(key);
			throw error;
		});
		mcpCache.set(key, {
			at: Date.now(),
			promise
		});
		return promise;
	};
	const cachedSkills = (sessionId) => {
		const key = sessionId ?? "*";
		pruneExpired(skillsCache, Date.now());
		const hit = skillsCache.get(key);
		if (hit && Date.now() - hit.at < 6e4) return hit.promise;
		const promise = collectSkills(deps, sessionId).catch((error) => {
			skillsCache.delete(key);
			throw error;
		});
		skillsCache.set(key, {
			at: Date.now(),
			promise
		});
		return promise;
	};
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
				const applyMode = stateApplyMode(await readState());
				const results = [];
				let failed = 0;
				for (const item of toggles) {
					if (!item?.entryId) throw new Error("entryId is required in every toggle item");
					try {
						results.push(await toggleMcp(deps, item.entryId, Boolean(item.disabled), applyMode));
					} catch (error) {
						failed += 1;
						results.push({
							entryId: item.entryId,
							ok: false,
							error: messageOf(error)
						});
					}
				}
				invalidateMcp();
				return {
					results,
					count: results.length,
					failed
				};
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
			handler: handleAny([{
				method: "GET",
				run: async () => {
					const state = await readState();
					return {
						autoManage: catalogRuntime.autoManage,
						autoManageByRoute: stateAutoManageByRoute(state),
						autoManageMounted: catalogRuntime.autoManageMounted,
						middleLayerHides: stateMiddleLayerHides(state),
						applyMode: stateApplyMode(state),
						configAutoManage: config.autoManage ?? null,
						toolBudget: stateToolBudget(state) ?? null
					};
				}
			}, {
				method: "POST",
				run: async (req) => {
					const parsed = JSON.parse(await readBody(req) || "{}");
					const state = await readState();
					state.config ??= {};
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
					await writeState(state);
					if (typeof parsed.autoManage === "boolean" || parsed.routeOverride !== void 0 || parsed.middleLayerHides !== void 0) {
						const master = typeof state.config.autoManage === "boolean" ? state.config.autoManage : catalogRuntime.autoManage;
						catalogRuntime.applyAutoManage(master, stateAutoManageByRoute(state), stateMiddleLayerHides(state));
					}
					invalidateMcp();
					return {
						autoManage: catalogRuntime.autoManage,
						autoManageByRoute: stateAutoManageByRoute(state),
						autoManageMounted: catalogRuntime.autoManageMounted,
						middleLayerHides: stateMiddleLayerHides(state),
						applyMode: stateApplyMode(state),
						toolBudget: stateToolBudget(state) ?? null
					};
				}
			}], true)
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
					autoManage: catalogRuntime.autoManage,
					autoManageByRoute: stateAutoManageByRoute(state),
					autoManageMounted: catalogRuntime.autoManageMounted,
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
			handler: handle("GET", async () => {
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
					const { reaperDiagnostics, controllerCounters } = await import("./mcpcall-8nvDL5l9.mjs").then((n) => n.l);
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
				const sdkMasking = sdkMaskingStatusForDebug();
				const ptcMasking = {
					sdkSection: sdkSectionMaskStatusForDebug(),
					resourceServers: mcpServersMaskStatusForDebug(),
					definitions: definitionsShadowStatusForDebug()
				};
				const l1LoaderTools = [];
				for (const info of Object.values(catalogRuntime.catalog)) for (const tool of info.tools) {
					const name = String(tool.name ?? "");
					if (name.startsWith("mcp__") && name.endsWith("__load_tools")) l1LoaderTools.push(name);
				}
				return {
					diag: catalogRuntime.diag,
					catalog,
					scopeDiag,
					sdkMasking,
					ptcMasking,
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
			})
		},
		{
			kind: "exact",
			path: `${API_PREFIX}/mcp/rowConfig`,
			handler: handleAny([{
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
			}], true)
		},
		{
			kind: "exact",
			path: `${API_PREFIX}/debug/rowConfig`,
			handler: handleAny([{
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
					const allowed = [
						"serverName",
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
					const rejected = Object.keys(next).filter((k) => !allowed.includes(k));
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
			}], true)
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
			handler: handle("POST", async (req) => {
				const parsed = JSON.parse(await readBody(req) || "{}");
				if (typeof parsed.json !== "string" || parsed.json.trim().length === 0) throw new Error("json is required");
				const target = parsed.target === "project" ? "project" : "global";
				const { servers, errors, warnings } = parseMcpServersJson(parsed.json);
				if (errors.length > 0) throw new Error(`转换失败：${errors.join("；")}`);
				if (Object.keys(servers).length === 0) throw new Error("没有可添加的 MCP server");
				if (target === "global") {
					const result = await addGlobalMcp(ctx, servers);
					if (result.added === 0) throw new Error(`全部跳过（已存在或挂载失败）：${result.skipped.join("、") || "未知原因"}`);
					invalidateMcp();
					return {
						target,
						...result,
						warnings
					};
				}
				let workspace = typeof parsed.workspace === "string" && parsed.workspace.length > 0 ? parsed.workspace : void 0;
				if (!workspace) workspace = getActiveWorkspace() ?? resolveAgent(ctx, void 0)?.session?.header?.cwd;
				if (typeof workspace !== "string" || workspace.length === 0) throw new Error("project 目标需要 workspace（当前会话工作空间）");
				const written = await writeProjectMcp(workspace, servers);
				await remountWorkspace(ctx, workspace);
				invalidateMcp();
				return {
					target: "project",
					...written,
					workspace,
					added: Object.keys(servers).length,
					warnings
				};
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
	autoManage: Schema.boolean().description("MCP 中间层控制（停用的 MCP 经 dsh_mcp_search/dsh_mcp_call 按需调用）").default(false),
	keepAliveMs: Schema.number().min(1e3).description("MCP 保活空闲回收窗口（ms）").default(3e4),
	idleUnload: Schema.boolean().description("语义甲 Phase2：闲置卸载（opt-in；默认 false 常驻）").default(false),
	searchLimitDefault: Schema.number().min(1).description("dsh_mcp_search 缺省 top-K").default(8),
	searchLimitMax: Schema.number().min(1).description("dsh_mcp_search top-K 上限").default(10),
	serverSummary: Schema.dict(Schema.string()).description("MCP 能力摘要表（serverName → 一句话）")
});
/** 私有 catalog 持久化目录（与 state.ts 同目录 ~/.dsh/dsh-mcp-skill-panel）。 */
const CATALOG_DIR = join(homedir(), ".dsh", "dsh-mcp-skill-panel");
/** mcp_call 注册/调用的默认超时（读 entry config toolCallTimeoutMs，缺省回退）。 */
const DEFAULT_TOOL_TIMEOUT_MS = 6e4;
/** tools/change 后增量快照的去抖窗口。 */
const CATALOG_SNAPSHOT_DEBOUNCE_MS = 150;
/** catalog 持久化写盘防抖（P1-3）：tools/change 风暴期合并写盘。 */
const CATALOG_PERSIST_DEBOUNCE_MS = 300;
/** 语义甲 Phase2（opt-in 闲置卸载）运行时表：config 供重挂、mounted 供卸载、mountCtx 带 mcpManager。 */
const phase2Configs = /* @__PURE__ */ new Map();
const phase2Mounted = /* @__PURE__ */ new Map();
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
async function resolveScopeSchemas(ctx, caches) {
	const scopeKey = await resolveCollectScopeKey(ctx, void 0);
	if (scopeKey === void 0) return [];
	return getSchemasView(ctx, caches, scopeKey, 500);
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
		for (const schema of schemas) if (String(schema.name ?? "").startsWith("mcp__")) mcpTools += 1;
		runtime.diag.lastMcpTools = mcpTools;
		runtime.diag.lastScope = mcpTools > 0;
		const rowsByName = /* @__PURE__ */ new Map();
		for (const entry of [...ctx.loader.entries(), ...standingMcpEntries()]) {
			if (!isMcpEntry(entry)) continue;
			if (!rowsByName.has(serverNameOf(entry))) rowsByName.set(serverNameOf(entry), entry);
		}
		for (const [serverName, entry] of rowsByName) {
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
		const alive = /* @__PURE__ */ new Set();
		for (const entry of [...ctx.loader.entries(), ...standingMcpEntries()]) {
			if (!isMcpEntry(entry)) continue;
			alive.add(serverNameOf(entry));
		}
		if (alive.size > 0) {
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
/** 构建控制层依赖（McpControlCtx）：封闭 catalog/loader/state 的 IO。 */
function buildMcpControl(ctx, runtime, config, caches) {
	const presetRowCache = /* @__PURE__ */ new Map();
	const cachedPresetRow = async (agent, serverName) => {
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
			if (phase2Mounted.has(serverName)) return;
			phase2Configs.get(serverName);
		},
		unmountServer: async (serverName) => {
			const d = phase2Mounted.get(serverName);
			if (!d) return;
			phase2Mounted.delete(serverName);
			try {
				await d();
			} catch {}
		},
		serverTimeoutMs: (serverName) => serverTimeoutMs(ctx, serverName),
		resolvePresetRow: async (serverName, agent) => cachedPresetRow(agent, serverName),
		resolvePresetConfig: async (serverName, agent) => {
			try {
				return (await cachedPresetRow(agent, serverName))?.config;
			} catch {
				return;
			}
		},
		presetTimeoutMs: async (serverName) => {
			try {
				return (await cachedPresetRow(void 0, serverName))?.toolCallTimeoutMs;
			} catch {
				return;
			}
		},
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
		},
		/** 0.6.0：已安装的 MCP server 清单（含用户关闭的，来自 standing 树）。 */
		installedInventory: () => installedMcpRows().map((row) => ({
			server: row.serverName,
			open: row.open
		})),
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
	setRowConfigApplyHook(async (server, nextConfig) => {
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
		autoManage: false,
		autoManageByRoute: {},
		middleLayerHides: "all",
		autoManageMounted: false,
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
		const offLoader = rootContext(ctx).on("loader/partial-dispose", caches.invalidateMcp);
		const offSkills = rootContext(ctx).on("skills/change", caches.invalidateSkills);
		return () => {
			offTools();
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
	let autoDisposers = [];
	const gatewayState = createGatewayState();
	debugGatewayState = gatewayState;
	debugControllerStatus = () => controller.status();
	debugEnsureOpenMounts = () => ensureOpenMounts({
		ctx,
		control,
		state: gatewayState
	});
	catalogRuntime.applyAutoManage = (on, byRoute, hides) => {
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
			disposers.push(installMcpControlTools(ctx, control, controller));
			const doMountAll = (mountCtx) => {
				const specs = [];
				for (const e of [...ctx.loader.entries(), ...standingMcpEntries()]) {
					if (!isMcpEntry(e)) continue;
					if (String(e.options?.id ?? "").startsWith("projmcp-")) continue;
					const managed = managedEntryFromConfig(mcpEntryConfig(e));
					if (managed) specs.push({
						name: serverNameOf(e),
						entry: managed
					});
				}
				if (specs.length === 0) return;
				for (const spec of specs) {
					phase2Configs.set(spec.name, spec.entry);
					mountOneServer(mountCtx, spec.name, spec.entry).then((d) => {
						phase2Mounted.set(spec.name, d);
					}).catch((error) => {
						ctx.logger.warn?.(`mcp-skill-panel: mount "${spec.name}" failed: ${error?.message ?? error}`);
					});
				}
				disposers.push(() => {
					for (const d of phase2Mounted.values()) try {
						d();
					} catch {}
					phase2Mounted.clear();
				});
			};
			try {
				ctx.inject(["mcpManager"], (child) => {
					setTimeout(() => doMountAll(child), 0);
				});
			} catch {
				ctx.logger.warn?.("mcp-skill-panel: 注入 mcpManager 失败，语义甲挂载跳过（需部署 mcp-manager）");
			}
			if (config.idleUnload) {
				const offReaper = controller.startIdleReaper();
				disposers.push(() => offReaper());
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
		ensureOpenMounts({
			ctx,
			control,
			state: gatewayState
		}).catch((error) => {
			ctx.logger.warn(`mcp-skill-panel: gateway ensureOpenMounts failed: ${messageOf(error)}`);
		});
	};
	ctx.effect(() => () => {
		for (const d of autoDisposers) d();
		disposeGatewayStateSync(ctx, gatewayState);
	}, "mcp-skill-panel: autoManage teardown");
	catalogRuntime.applyAutoManage(Boolean(config.autoManage), {}, "all");
	let appliedKey = JSON.stringify([
		Boolean(config.autoManage),
		{},
		"all"
	]);
	readState().then((state) => {
		const master = typeof state.config?.autoManage === "boolean" ? state.config.autoManage : Boolean(config.autoManage);
		const byRoute = stateAutoManageByRoute(state);
		const hides = stateMiddleLayerHides(state);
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
export { CONTROL_TOOL_NAMES, Config, GATEWAY_ENTRY_PREFIX, MCP_CALL_TOOL, MCP_SEARCH_TOOL, __resetModelsCache, createDomainCaches as a, activeRouteView, apply, applyPendingMcp, autoManageNeeded, buildSkillMd, buildSummaryHeader, pruneExpired as c, checkChildVisible, computeStatus, controllerStatusForDebug, createGatewayState, scopeKeySource as d, decideMount, definitionsShadowStatusForDebug, disabledToolsOf, disposeGatewayState, disposeGatewayStateSync, ensureOpenMounts, ensureOpenMountsForDebug, modelVisibleScope as f, fetchProviderCatalog, findPresetRowByServerName, gatewayCall, gatewayEntryId, gatewayServerOfEntryId, gatewayStateForDebug, confirmedSkills as i, inject, installMcpVisibilityFilter, installProjectMcp, inventoryTraceForDebug, isToolDisabled, isValidSkillName, isolateChildScope, resolveAgent as l, loadDisabledTools, mcpServersMaskStatusForDebug, mergeSchemas, modelsCacheFresh, modelsCatalog, msgOf, collectMcp as n, name, normalizeArguments, normalizeToolName, disposeCollectScope as o, parsePresetMcpText, pendingMcp, pendingMcpCount, presetConfigOf, projectServerName, projectServerOwner, collectSkills as r, readState, remountWorkspace, resolveRoute, resolveToolBulkTargets, routeDecision, routeKey, rowDisabledState, rowDisplay, getSchemasView as s, scanWorkspaceMcp, sdkMaskingStatusForDebug, sdkSectionMaskStatusForDebug, setRowFlag, setSkillFlag, setToolDisabled, setToolsDisabledBulk, stateAutoManageByRoute, stateMiddleLayerHides, stateToolBudget, syncPresetFiles, DOMAIN_TTL_MS as t, resolveCollectScopeKey as u, writeState };
