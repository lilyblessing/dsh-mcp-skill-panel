/**
 * 私有 MCP catalog —— 采集 / 检索 / 持久化（P1）。
 *
 * 纯逻辑模块：不依赖 Cordis 运行时（仅类型），持久化函数显式接收目录，
 * 这样既能在插件 apply 里对 ~/.dsh/dsh-mcp-skill-panel 使用，也能被
 * scripts/selftest-mcp.mjs 用临时目录做往返自测。
 *
 * 数据形状：
 *   Catalog = { [serverName]: { tools: CatalogEntry[], fetchedAt, source } }
 *   CatalogEntry.name 是完整工具 id（mcp__<server>__<tool>），description 一句话，
 *   parameters 是 JSON Schema 参数对象。
 */

import type { ToolSchema } from './shared-types'
import { writeFileAtomic } from './atomic-write'

/** 单个工具的目录条目（完整 id + 描述 + 参数 schema）。 */
export interface CatalogEntry {
  name: string
  description: string
  parameters: unknown
}

/** 一个 MCP server 的快照。 */
export interface CatalogServer {
  tools: CatalogEntry[]
  fetchedAt: number
  source: 'live' | 'cached'
}

/** 私有 catalog：按 serverName 索引。 */
export type Catalog = Record<string /* serverName */, CatalogServer>

/** 检索命中：server + 工具。 */
export interface SearchHit {
  server: string
  tool: CatalogEntry
}

/** 从完整 tool name 解析 server 段（与 src/index.ts serverOf 一致）。 */
export function serverOfMcp(name: string): string | null {
  if (!name.startsWith('mcp__')) return null
  const rest = name.slice('mcp__'.length)
  const at = rest.indexOf('__')
  if (at < 0) return null
  return rest.slice(0, at)
}

/**
 * 从 tools.schemas(scope) 的结果里，按 `mcp__<serverName>__` 前缀抽取该 server
 * 的全部工具条目。name 是完整工具 id；参数取原样 JSON Schema。
 */
export function snapshotFromSchemas(
  schemas: ReadonlyArray<ToolSchema>,
  serverName: string,
): CatalogEntry[] {
  const prefix = `mcp__${serverName}__`
  const out: CatalogEntry[] = []
  for (const schema of schemas) {
    const name = String(schema?.name ?? '')
    if (!name.startsWith(prefix)) continue
    out.push({
      name,
      description: String(schema?.description ?? ''),
      parameters: schema?.parameters ?? {},
    })
  }
  // 稳定排序，便于 diff 与展示
  out.sort((a, b) => a.name.localeCompare(b.name))
  return out
}

/** 从工具参数 JSON Schema 提取参数名集合（properties 键）。 */
function paramNamesOf(parameters: unknown): Set<string> {
  const names = new Set<string>()
  if (parameters && typeof parameters === 'object') {
    const props = (parameters as Record<string, unknown>).properties
    if (props && typeof props === 'object') {
      for (const key of Object.keys(props)) names.add(key.toLowerCase())
    }
  }
  return names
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
export function searchCatalog(
  catalog: Catalog,
  query: string,
  limit = 8,
  scopedTo?: string,
  keep?: (toolName: string) => boolean,
): SearchHit[] {
  const q = String(query).toLowerCase()
  const terms = q.split(/[\s,，。、/\\|]+/).filter(Boolean)
  if (terms.length === 0) return []
  // 0.6.8：`scopedTo` 把打分限定在单个 server 内 —— 这是"上百个工具时模型怎么找到
  // 该调哪个"的正解：按需、有界地检索，而不是把全表灌进上下文。
  const pool = scopedTo !== undefined ? Object.entries(catalog).filter(([s]) => s === scopedTo) : Object.entries(catalog)
  const scored: Array<{ hit: SearchHit; score: number }> = []
  for (const [server, serverInfo] of pool) {
    if (!serverInfo || !Array.isArray(serverInfo.tools)) continue
    for (const tool of serverInfo.tools) {
      if (keep && !keep(tool.name)) continue
      const bare = tool.name.split('__').pop() ?? tool.name
      const nameHay = `${server}/${bare}`.toLowerCase()
      const descHay = String(tool.description ?? '').toLowerCase()
      const paramHay = [...paramNamesOf(tool.parameters)].join(' ')
      const serverHay = String(server).toLowerCase()
      let score = 0
      for (const term of terms) {
        if (bare.toLowerCase().includes(term)) score += 15
        if (serverHay.includes(term)) score += 3
        if (descHay.includes(term)) score += 6
        if (paramHay.includes(term)) score += 3
        if (nameHay.includes(term)) score += 1
      }
      if (score > 0) scored.push({ hit: { server, tool }, score })
    }
  }
  scored.sort(
    (a, b) =>
      b.score - a.score ||
      a.hit.server.localeCompare(b.hit.server) ||
      a.hit.tool.name.localeCompare(b.hit.tool.name),
  )
  const k = Math.max(1, Math.floor(Number(limit) || 1))
  return scored.slice(0, k).map((s) => s.hit)
}

/**
 * 列出某 server 的全部工具（精简：name + description；L2 无 schema）。
 * 分页：offset/limit（1..200，缺省 0/20；P3 网关定稿 limit=20）。
 *
 * 0.6.0 起**不再用 `undefined` 混表"server 不存在"**：server 可能确实已安装、
 * 只是能力表还没采过（用户关掉且从未运行过的行）。调用方据此区分三态并给出
 * 不同的 hint，而不是一律回 `found:false`（那正是 P1 实验失败的现场）。
 */
interface ServerListing {
  /** 已安装且有快照 */
  found: boolean
  /** 该 server 有快照（tools 数组可能为空） */
  hasSnapshot: boolean
  tools: Array<{ name: string; description: string }>
  totalCount: number
  fetchedAt: number | null
  source: string | null
}

export function listServer(catalog: Catalog, server: string, offset = 0, limit = 20): ServerListing {
  const start = Math.max(0, Math.floor(Number(offset) || 0))
  const size = Math.min(200, Math.max(1, Math.floor(Number(limit) || 20)))
  const serverInfo = catalog[server]
  if (!serverInfo) {
    return { found: false, hasSnapshot: false, tools: [], totalCount: 0, fetchedAt: null, source: null }
  }
  const totalCount = serverInfo.tools.length
  const tools = serverInfo.tools.slice(start, start + size).map((tool) => ({ name: tool.name, description: tool.description }))
  return {
    found: true,
    hasSnapshot: true,
    tools,
    totalCount,
    fetchedAt: serverInfo.fetchedAt ?? null,
    source: serverInfo.source ?? null,
  }
}

/** catalog 文件路径：<dir>/catalog.json。 */
function catalogFileFor(dir: string): string {
  return `${dir.replace(/[\\/]$/, '')}/catalog.json`
}

/** 从目录加载 catalog；文件不存在 / 解析失败时返回空 catalog。 */
export async function loadCatalog(dir: string): Promise<Catalog> {
  try {
    const text = await import('node:fs/promises').then((fsp) => fsp.readFile(catalogFileFor(dir), 'utf8'))
    return sanitizeCatalog(JSON.parse(text) as unknown)
  } catch {
    return {}
  }
}

/**
 * 反序列化形状校验（C-obs3）：合法 JSON 不代表是 Catalog。只保留 server 值为对象、
 * tools 为数组的条目；工具项须有 string name（description/parameters 缺失时补默认）。
 * 其余丢弃而不是把坏对象塞进内存让 searchCatalog/listServer 在读取 .tools 时抛 TypeError。
 */
function sanitizeCatalog(parsed: unknown): Catalog {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
  const out: Catalog = {}
  for (const [server, raw] of Object.entries(parsed as Record<string, unknown>)) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue
    const info = raw as { tools?: unknown; fetchedAt?: unknown; source?: unknown }
    if (!Array.isArray(info.tools)) continue
    const tools: CatalogEntry[] = []
    for (const item of info.tools) {
      if (!item || typeof item !== 'object') continue
      const tool = item as { name?: unknown; description?: unknown; parameters?: unknown }
      if (typeof tool.name !== 'string' || tool.name.length === 0) continue
      tools.push({
        name: tool.name,
        description: typeof tool.description === 'string' ? tool.description : '',
        parameters: tool.parameters ?? {},
      })
    }
    out[server] = {
      tools,
      fetchedAt: typeof info.fetchedAt === 'number' && Number.isFinite(info.fetchedAt) ? info.fetchedAt : 0,
      source: info.source === 'live' || info.source === 'cached' ? info.source : 'cached',
    }
  }
  return out
}

/** 原子写回 catalog（tmp + rename，0600）。调用方负责 mkdir。 */
export async function saveCatalog(dir: string, catalog: Catalog): Promise<void> {
  const fsp = await import('node:fs/promises')
  await fsp.mkdir(dir, { recursive: true })
  const file = catalogFileFor(dir)
  const json = JSON.stringify(catalog, null, 2)
  await writeFileAtomic(file, json, { encoding: 'utf8', mode: 0o600 })
}
