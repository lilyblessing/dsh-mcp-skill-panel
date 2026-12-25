import { t as __exportAll } from "./rolldown-runtime-D7D4PA-g.mjs";
import { r as messageOf } from "./util-dR5fFKYQ.mjs";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
//#region src/atomic-write.ts
/** 原子写小工具（host/纯逻辑模块共用；不要被 client 入口引用）。 */
/** 写同目录 `${file}.tmp` 后 rename 覆盖目标；options 原样透传 writeFile（encoding/mode 等）。 */
async function writeFileAtomic(file, data, options) {
	const tmp = `${file}.tmp`;
	await writeFile(tmp, data, options);
	await rename(tmp, file);
}
//#endregion
//#region src/state.ts
/**
* state.json 持久化（~/.dsh/dsh-mcp-skill-panel/state.json）。
*
* 存放 MCP 行启停意图（mcp 段）、AI 临时启用标记（ai 段）与面板配置（config 段）。
* 内存态 + 写队列合并（P1-4）：启动加载一次，高频写（mcp_call 连击的 ai 标记）
* 串行合并落盘，避免每次读+写各一次文件 IO。
*/
var state_exports = /* @__PURE__ */ __exportAll({
	STATE_DIR: () => STATE_DIR,
	clearStateAiOwner: () => clearStateAiOwner,
	readState: () => readState,
	readStateStatus: () => readStateStatus,
	setStateAiOwner: () => setStateAiOwner,
	stateApplyMode: () => stateApplyMode,
	stateAutoManageByRoute: () => stateAutoManageByRoute,
	stateIdleUnload: () => stateIdleUnload,
	stateMiddleLayerHides: () => stateMiddleLayerHides,
	stateToolBudget: () => stateToolBudget,
	writeState: () => writeState
});
const LEGACY_STATE_DIR = join(homedir(), ".dsh", "dsh-runtime-inventory");
const STATE_DIR = join(homedir(), ".dsh", "dsh-mcp-skill-panel");
const STATE_FILE = join(STATE_DIR, "state.json");
/** 当前生效时机（缺省 immediate）。 */
function stateApplyMode(state) {
	return state.config?.applyMode === "next-session" ? "next-session" : "immediate";
}
/** 工具预算（>0 的有限数才有效，否则视为未设置）。 */
function stateToolBudget(state) {
	const value = state.config?.toolBudget;
	return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : void 0;
}
/**
* 按模型覆盖表（缺省空表 = 只看总开关）。
* 非布尔值/空键一律丢弃：损坏的 state.json 不得把某个模型静默切到中间层。
*/
function stateAutoManageByRoute(state) {
	const table = state.config?.autoManageByRoute;
	if (!table || typeof table !== "object") return {};
	const out = {};
	for (const [key, value] of Object.entries(table)) if (typeof value === "boolean" && key.length > 0) out[key] = value;
	return out;
}
/**
* 中间层隐藏范围（缺省 'all' = 新默认，0.6.x 起翻转）。
* 未设置 → 'all'；显式 'all' → 'all'；显式 'disabled' 与非法值 → 'disabled'
* （保守回退）：非法值不得静默变 all —— 那会让所有命中中间层的模型突然失去
* 全部 MCP 直连工具（静默的大范围行为变化），宁可退回较窄的 disabled 档。
*/
function stateMiddleLayerHides(state) {
	const raw = state.config?.middleLayerHides;
	if (raw === void 0) return "all";
	return raw === "all" ? "all" : "disabled";
}
/** 闲置卸载开关：state 显式布尔优先，否则回退 cordis Config.idleUnload（缺省 false）。 */
function stateIdleUnload(state, fallback = false) {
	const raw = state.config?.idleUnload;
	return typeof raw === "boolean" ? raw : fallback;
}
let stateCache = null;
/** 最近一次 state.json 读取/解析失败的原因（null=最近一次读取正常）；供严格读者区分「无数据」与「读坏了」。 */
let stateReadError = null;
/** 状态版本：每次 writeState 调用 +1；只有写盘成功后才推进 persistedStateVersion。 */
let stateVersion = 0;
let persistedStateVersion = 0;
let stateWriteChain = Promise.resolve();
function parseStateJson(text) {
	const parsed = JSON.parse(text);
	if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("state.json top-level is not an object");
	return parsed;
}
async function readState() {
	if (stateCache && stateReadError === null) return stateCache;
	stateReadError = null;
	let parsed;
	try {
		parsed = parseStateJson(await readFile(STATE_FILE, "utf8"));
	} catch (error) {
		if (error?.code !== "ENOENT") {
			stateReadError = messageOf(error);
			parsed = {};
		} else try {
			const legacy = join(LEGACY_STATE_DIR, "state.json");
			const text = await readFile(legacy, "utf8");
			await mkdir(STATE_DIR, { recursive: true });
			await rename(legacy, STATE_FILE);
			parsed = parseStateJson(text);
		} catch (legacyError) {
			if (legacyError?.code !== "ENOENT") stateReadError = messageOf(legacyError);
			parsed = {};
		}
	}
	stateCache = parsed;
	return parsed;
}
/**
* 严格读取：区分「文件不存在/空状态」与「读取或解析失败」（C-obs4 / A-obs3）。
* readState 保持旧契约（失败回 {}），本函数把失败原因透出给需要 fail-closed 的调用方
* （网关读关意图、collect 的 errors 列表）。
*/
async function readStateStatus() {
	const state = await readState();
	return stateReadError === null ? {
		ok: true,
		state
	} : {
		ok: false,
		state,
		error: stateReadError
	};
}
async function writeState(state) {
	stateCache = state;
	stateReadError = null;
	stateVersion += 1;
	const myVersion = stateVersion;
	const task = stateWriteChain.catch(() => {}).then(async () => {
		if (persistedStateVersion >= myVersion) return;
		const targetVersion = stateVersion;
		const current = stateCache ?? state;
		await mkdir(STATE_DIR, { recursive: true });
		await writeFileAtomic(STATE_FILE, JSON.stringify(current, null, 2), "utf8");
		persistedStateVersion = targetVersion;
	});
	stateWriteChain = task;
	await task;
}
/** AI-owner 标记读写：state.json 的 ai 段（entryId → {at}）。 */
async function setStateAiOwner(entryId, at) {
	const state = await readState();
	state.ai ??= {};
	state.ai[entryId] = { at };
	await writeState(state);
}
async function clearStateAiOwner(entryId) {
	const state = await readState();
	if (!state.ai || !(entryId in state.ai)) return;
	delete state.ai[entryId];
	await writeState(state);
}
//#endregion
export { setStateAiOwner as a, stateIdleUnload as c, state_exports as d, writeState as f, readStateStatus as i, stateMiddleLayerHides as l, clearStateAiOwner as n, stateApplyMode as o, writeFileAtomic as p, readState as r, stateAutoManageByRoute as s, STATE_DIR as t, stateToolBudget as u };
