import { rename, writeFile } from "node:fs/promises";
//#region src/atomic-write.ts
/** 原子写小工具（host/纯逻辑模块共用；不要被 client 入口引用）。 */
/** 写同目录 `${file}.tmp` 后 rename 覆盖目标；options 原样透传 writeFile（encoding/mode 等）。 */
async function writeFileAtomic(file, data, options) {
	const tmp = `${file}.tmp`;
	await writeFile(tmp, data, options);
	await rename(tmp, file);
}
//#endregion
//#region src/catalog.ts
/** 从完整 tool name 解析 server 段（与 src/index.ts serverOf 一致）。 */
function serverOfMcp(name) {
	if (!name.startsWith("mcp__")) return null;
	const rest = name.slice(5);
	const at = rest.indexOf("__");
	if (at < 0) return null;
	return rest.slice(0, at);
}
/**
* 从 tools.schemas(scope) 的结果里，按 `mcp__<serverName>__` 前缀抽取该 server
* 的全部工具条目。name 是完整工具 id；参数取原样 JSON Schema。
*/
function snapshotFromSchemas(schemas, serverName) {
	const prefix = `mcp__${serverName}__`;
	const out = [];
	for (const schema of schemas) {
		const name = String(schema?.name ?? "");
		if (!name.startsWith(prefix)) continue;
		out.push({
			name,
			description: String(schema?.description ?? ""),
			parameters: schema?.parameters ?? {}
		});
	}
	out.sort((a, b) => a.name.localeCompare(b.name));
	return out;
}
/** 从工具参数 JSON Schema 提取参数名集合（properties 键）。 */
function paramNamesOf(parameters) {
	const names = /* @__PURE__ */ new Set();
	if (parameters && typeof parameters === "object") {
		const props = parameters.properties;
		if (props && typeof props === "object") for (const key of Object.keys(props)) names.add(key.toLowerCase());
	}
	return names;
}
/**
* 关键词全文检索 top-K（P3 网关定稿：加权 B）。
* 打分（bench `.scratch/mvt-5-search-bench.mjs` 实测定稿，加权 B）：
* 工具裸名 substring 15 / server 名 substring 3 / 描述 substring 6 /
* 参数名命中 3 / 公名 haystack（server/bare 拼接）substring 兜底 +1。
* substring 而非 token 精确命中：中文连写（“读文件”）不切分也能命中。
* 返回按分数降序（同分按 server、name 字典序稳定）的命中数组。
*
* @param keep - 可选的工具可见性谓词（C-obs1：工具级禁用等）。在**打分与 top-K 截断之前**
*   过滤候选，避免被禁用的高分工具占满 K 个名额、返回少于 K 条仍可用的工具。
*/
function searchCatalog(catalog, query, limit = 8, scopedTo, keep) {
	const terms = String(query).toLowerCase().split(/[\s,，。、/\\|]+/).filter(Boolean);
	if (terms.length === 0) return [];
	const pool = scopedTo !== void 0 ? Object.entries(catalog).filter(([s]) => s === scopedTo) : Object.entries(catalog);
	const scored = [];
	for (const [server, serverInfo] of pool) {
		if (!serverInfo || !Array.isArray(serverInfo.tools)) continue;
		for (const tool of serverInfo.tools) {
			if (keep && !keep(tool.name)) continue;
			const bare = tool.name.split("__").pop() ?? tool.name;
			const nameHay = `${server}/${bare}`.toLowerCase();
			const descHay = String(tool.description ?? "").toLowerCase();
			const paramHay = [...paramNamesOf(tool.parameters)].join(" ");
			const serverHay = String(server).toLowerCase();
			let score = 0;
			for (const term of terms) {
				if (bare.toLowerCase().includes(term)) score += 15;
				if (serverHay.includes(term)) score += 3;
				if (descHay.includes(term)) score += 6;
				if (paramHay.includes(term)) score += 3;
				if (nameHay.includes(term)) score += 1;
			}
			if (score > 0) scored.push({
				hit: {
					server,
					tool
				},
				score
			});
		}
	}
	scored.sort((a, b) => b.score - a.score || a.hit.server.localeCompare(b.hit.server) || a.hit.tool.name.localeCompare(b.hit.tool.name));
	const k = Math.max(1, Math.floor(Number(limit) || 1));
	return scored.slice(0, k).map((s) => s.hit);
}
function listServer(catalog, server, offset = 0, limit = 20) {
	const start = Math.max(0, Math.floor(Number(offset) || 0));
	const size = Math.min(200, Math.max(1, Math.floor(Number(limit) || 20)));
	const serverInfo = catalog[server];
	if (!serverInfo) return {
		found: false,
		hasSnapshot: false,
		tools: [],
		totalCount: 0,
		fetchedAt: null,
		source: null
	};
	const totalCount = serverInfo.tools.length;
	return {
		found: true,
		hasSnapshot: true,
		tools: serverInfo.tools.slice(start, start + size).map((tool) => ({
			name: tool.name,
			description: tool.description
		})),
		totalCount,
		fetchedAt: serverInfo.fetchedAt ?? null,
		source: serverInfo.source ?? null
	};
}
/** catalog 文件路径：<dir>/catalog.json。 */
function catalogFileFor(dir) {
	return `${dir.replace(/[\\/]$/, "")}/catalog.json`;
}
/** 从目录加载 catalog；文件不存在 / 解析失败时返回空 catalog。 */
async function loadCatalog(dir) {
	try {
		const text = await import("node:fs/promises").then((fsp) => fsp.readFile(catalogFileFor(dir), "utf8"));
		return sanitizeCatalog(JSON.parse(text));
	} catch {
		return {};
	}
}
/**
* 反序列化形状校验（C-obs3）：合法 JSON 不代表是 Catalog。只保留 server 值为对象、
* tools 为数组的条目；工具项须有 string name（description/parameters 缺失时补默认）。
* 其余丢弃而不是把坏对象塞进内存让 searchCatalog/listServer 在读取 .tools 时抛 TypeError。
*/
function sanitizeCatalog(parsed) {
	if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
	const out = {};
	for (const [server, raw] of Object.entries(parsed)) {
		if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
		const info = raw;
		if (!Array.isArray(info.tools)) continue;
		const tools = [];
		for (const item of info.tools) {
			if (!item || typeof item !== "object") continue;
			const tool = item;
			if (typeof tool.name !== "string" || tool.name.length === 0) continue;
			tools.push({
				name: tool.name,
				description: typeof tool.description === "string" ? tool.description : "",
				parameters: tool.parameters ?? {}
			});
		}
		out[server] = {
			tools,
			fetchedAt: typeof info.fetchedAt === "number" && Number.isFinite(info.fetchedAt) ? info.fetchedAt : 0,
			source: info.source === "live" || info.source === "cached" ? info.source : "cached"
		};
	}
	return out;
}
/** 原子写回 catalog（tmp + rename，0600）。调用方负责 mkdir。 */
async function saveCatalog(dir, catalog) {
	await (await import("node:fs/promises")).mkdir(dir, { recursive: true });
	await writeFileAtomic(catalogFileFor(dir), JSON.stringify(catalog, null, 2), {
		encoding: "utf8",
		mode: 384
	});
}
//#endregion
export { listServer, loadCatalog, saveCatalog, searchCatalog, serverOfMcp, snapshotFromSchemas };
