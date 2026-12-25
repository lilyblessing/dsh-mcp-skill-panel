/**
 * state.json 持久化（~/.dsh/dsh-mcp-skill-panel/state.json）。
 *
 * 存放 MCP 行启停意图（mcp 段）、AI 临时启用标记（ai 段）与面板配置（config 段）。
 * 内存态 + 写队列合并（P1-4）：启动加载一次，高频写（mcp_call 连击的 ai 标记）
 * 串行合并落盘，避免每次读+写各一次文件 IO。
 */
import { homedir } from 'node:os'
import { join } from 'node:path'
import { readFile, rename, mkdir } from 'node:fs/promises'
import { writeFileAtomic } from './atomic-write'
import { messageOf } from './util'

const LEGACY_STATE_DIR = join(homedir(), '.dsh', 'dsh-runtime-inventory')
export const STATE_DIR = join(homedir(), '.dsh', 'dsh-mcp-skill-panel')
const STATE_FILE = join(STATE_DIR, 'state.json')

/**
 * 0.1.7：key = **预设声明行的 Loader 行 id**（如 `preset-standard-mcp`）→ 每行 → 意图与
 * 上次物化状态。不再是预设组合文件路径 —— 声明式预设没有独立文件（registry
 * README.zh.md:46-48）；旧文件的键（路径形态）找不到对应声明行，由
 * preset.syncPresetFiles / pending.applyStateResidue 自然跳过（死键，不需手工清理）。
 */
export interface McpRowState {
  /** toggle 时用户意图：是否停用 */
  desired: boolean
  /**
   * 上次物化后的启停值（0.1.7 语义）。旧版是「该行在预设文件中的实际状态
   * （true/false/null=无 disabled 键）」；预设没有文件后不再有外部修改比对，
   * 本字段退化为物化账（供残留判定与回显）。
   */
  lastApplied: boolean | null
  /**
   * 0.6.0：面板"更多配置"改过的挂载配置意图（键值形态，见 preset.EDITABLE_CONFIG_KEYS）。
   * 运行期只写这里（安全）；由 syncPresetFiles 在启动早期经 configEditor 物化进
   * 预设声明行的 `config`。
   * `appliedYaml` 记录**上次已物化**的值（YAML 文本形态），相等即无需重写 ——
   * 既幂等又能在配置变更后自动重写。
   */
  config?: Record<string, unknown>
  /** 上次物化时的 YAML 文本（`key: value` 逐行 join），用于跳过重复写入 */
  configAppliedYaml?: string
}

export type StateFile = {
  mcp?: Record<string, Record<string, McpRowState>>
  /** 项目级 MCP 启停意图（工作空间 → serverName → 是否停用）；重启后由 syncRows 应用。 */
  projectMcp?: Record<string, Record<string, boolean>>
  /** 全局 MCP 工具级禁用（serverName → 禁用的工具全名 mcp__<server>__<tool>）；跨工作区生效。 */
  toolDisabled?: Record<string, string[]>
  /** 项目级 MCP 工具禁用（工作空间 → serverName → 禁用工具全名）；仅该工作区生效。 */
  projectToolDisabled?: Record<string, Record<string, string[]>>
  /** AI 自动启用标记（mcp_call 保活启用）：entryId → 上次启用时间。 */
  ai?: Record<string, { at: number }>
  /** 面板可写的插件配置（autoManage 开关、生效时机等），优先于 cordis config。 */
  config?: {
    autoManage?: boolean
    applyMode?: ApplyMode
    /**
     * 工具预算（面板红线提示用，如 grok 的 350 上限）；缺省不提示。
     * 与其它面板可写值一样只落 state.json（**不**进 cordis Config）。
     */
    toolBudget?: number
    /**
     * AI 中间层的按模型覆盖表（P3b）。键为 `provider`（整个 provider）或
     * `provider/model`（精确到模型）；值 true=启用中间层、false=禁用。
     * 查表顺序 provider/model → provider → autoManage 总开关。
     * 空表 = 旧行为（只看总开关），所以升级零配置零行为变化。
     *
     * 挂载条件（评审 §3-I / §3-G 第 5 条）：总开关 on **或**表里存在 true 项。
     * 否则「总开关关 + grok:true」的配置永远不会挂载，覆盖项形同虚设。
     */
    autoManageByRoute?: Record<string, boolean>
    /**
     * 中间层生效时隐藏哪些 MCP server（P3b）：
     * - 'disabled'（默认，旧行为）：只隐藏用户手动停用的 server。手动启用的
     *   server 仍直接可见（memory 高灵敏召回、filesystem 直接读写的用法）。
     * - 'all'：对命中中间层的模型隐藏**全部** MCP server 的工具，一律经
     *   dsh_mcp_search / dsh_mcp_call 按需取用。server 保持挂载运行 ——
     *   这正是「grok 走中间层、claude 直连全部工具」能同时成立的原因：
     *   停用 server 会连 claude 一起看不到，而这里只改装配可见性。
     */
    middleLayerHides?: 'disabled' | 'all'
    /**
     * 语义甲 Phase2：闲置卸载开关（面板「高级」里的开关，可运行期热切）。缺省时回退 cordis
     * Config.idleUnload（默认 false=全量常驻）。开启后：启动仍全部连接探活，空闲超过
     * keepAliveMs 的 server 从 mcpManager 卸载，下次 dsh_mcp_call 自动重挂。
     */
    idleUnload?: boolean
  }
}

/** 生效时机：immediate=立即（默认，下轮生效）；next-session=记意图、新会话/重启生效。 */
export type ApplyMode = 'immediate' | 'next-session'

/** 当前生效时机（缺省 immediate）。 */
export function stateApplyMode(state: StateFile): ApplyMode {
  return state.config?.applyMode === 'next-session' ? 'next-session' : 'immediate'
}

/** 工具预算（>0 的有限数才有效，否则视为未设置）。 */
export function stateToolBudget(state: StateFile): number | undefined {
  const value = state.config?.toolBudget
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined
}

/**
 * 按模型覆盖表（缺省空表 = 只看总开关）。
 * 非布尔值/空键一律丢弃：损坏的 state.json 不得把某个模型静默切到中间层。
 */
export function stateAutoManageByRoute(state: StateFile): Record<string, boolean> {
  const table = state.config?.autoManageByRoute
  if (!table || typeof table !== 'object') return {}
  const out: Record<string, boolean> = {}
  for (const [key, value] of Object.entries(table)) {
    if (typeof value === 'boolean' && key.length > 0) out[key] = value
  }
  return out
}

/**
 * 中间层隐藏范围（缺省 'all' = 新默认，0.6.x 起翻转）。
 * 未设置 → 'all'；显式 'all' → 'all'；显式 'disabled' 与非法值 → 'disabled'
 * （保守回退）：非法值不得静默变 all —— 那会让所有命中中间层的模型突然失去
 * 全部 MCP 直连工具（静默的大范围行为变化），宁可退回较窄的 disabled 档。
 */
export function stateMiddleLayerHides(state: StateFile): 'disabled' | 'all' {
  const raw = state.config?.middleLayerHides
  if (raw === undefined) return 'all'
  return raw === 'all' ? 'all' : 'disabled'
}

/** 闲置卸载开关：state 显式布尔优先，否则回退 cordis Config.idleUnload（缺省 false）。 */
export function stateIdleUnload(state: StateFile, fallback = false): boolean {
  const raw = state.config?.idleUnload
  return typeof raw === 'boolean' ? raw : fallback
}

let stateCache: StateFile | null = null
/** 最近一次 state.json 读取/解析失败的原因（null=最近一次读取正常）；供严格读者区分「无数据」与「读坏了」。 */
let stateReadError: string | null = null
/** 状态版本：每次 writeState 调用 +1；只有写盘成功后才推进 persistedStateVersion。 */
let stateVersion = 0
let persistedStateVersion = 0
let stateWriteChain: Promise<void> = Promise.resolve()

function parseStateJson(text: string): StateFile {
  const parsed = JSON.parse(text) as unknown
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('state.json top-level is not an object')
  return parsed as StateFile
}

export async function readState(): Promise<StateFile> {
  // 上次读取失败（stateReadError 非 null）时不吃缓存的 {}：重试读取，文件修复后即可自愈
  // （网关下一轮/collect 下一次请求恢复；成功或再次失败都会刷新 stateReadError）。
  if (stateCache && stateReadError === null) return stateCache
  stateReadError = null
  let parsed: StateFile
  try {
    parsed = parseStateJson(await readFile(STATE_FILE, 'utf8'))
  } catch (error) {
    const code = (error as { code?: string } | undefined)?.code
    if (code !== 'ENOENT') {
      // C-obs4：损坏/不可读不再静默当作空状态 —— 记录原因，readStateStatus 的调用方据此报错。
      stateReadError = messageOf(error)
      parsed = {}
    } else {
      // 0.2.0 改名迁移：旧状态目录（dsh-runtime-inventory）有数据则搬过来
      try {
        const legacy = join(LEGACY_STATE_DIR, 'state.json')
        const text = await readFile(legacy, 'utf8')
        await mkdir(STATE_DIR, { recursive: true })
        await rename(legacy, STATE_FILE)
        parsed = parseStateJson(text)
      } catch (legacyError) {
        if ((legacyError as { code?: string } | undefined)?.code !== 'ENOENT') stateReadError = messageOf(legacyError)
        parsed = {}
      }
    }
  }
  stateCache = parsed
  return parsed
}

/**
 * 严格读取：区分「文件不存在/空状态」与「读取或解析失败」（C-obs4 / A-obs3）。
 * readState 保持旧契约（失败回 {}），本函数把失败原因透出给需要 fail-closed 的调用方
 * （网关读关意图、collect 的 errors 列表）。
 */
export async function readStateStatus(): Promise<{ ok: boolean; state: StateFile; error?: string }> {
  const state = await readState()
  return stateReadError === null ? { ok: true, state } : { ok: false, state, error: stateReadError }
}

export async function writeState(state: StateFile): Promise<void> {
  stateCache = state
  stateReadError = null
  stateVersion += 1
  const myVersion = stateVersion
  // 串行队列 + 合并：前一笔在飞期间多次 writeState 时，队首任务写的是最新 stateCache，
  // 后续任务发现「已落盘版本 ≥ 自己的版本」即复用那次成功结果（不重复 IO）。
  // B-obs3：旧实现用一个全局 dirty 位并在 I/O 前清掉 —— A 写失败时 B 的任务看到
  // dirty=false 直接成功返回，但 B 的状态从未落盘。改为按版本记账：只有真正写盘
  // 成功才推进 persistedStateVersion；失败不推进，排队的后续任务会继续尝试落盘。
  const task = stateWriteChain
    .catch(() => {})
    .then(async () => {
      if (persistedStateVersion >= myVersion) return
      const targetVersion = stateVersion
      const current = stateCache ?? state
      await mkdir(STATE_DIR, { recursive: true })
      await writeFileAtomic(STATE_FILE, JSON.stringify(current, null, 2), 'utf8')
      persistedStateVersion = targetVersion
    })
  stateWriteChain = task
  await task
}

/** AI-owner 标记读写：state.json 的 ai 段（entryId → {at}）。 */
export async function setStateAiOwner(entryId: string, at: number): Promise<void> {
  const state = await readState()
  state.ai ??= {}
  state.ai[entryId] = { at }
  await writeState(state)
}

export async function clearStateAiOwner(entryId: string): Promise<void> {
  const state = await readState()
  if (!state.ai || !(entryId in state.ai)) return
  delete state.ai[entryId]
  await writeState(state)
}
