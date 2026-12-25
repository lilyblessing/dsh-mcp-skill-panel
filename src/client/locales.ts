/** 双语字典：zh/en 真双语（不互为别名），语言跟随 DSH 界面设置。 */
export const NS = 'runtime-inventory'

export const en: Record<string, string> = {
  'ri.nav': 'MCP & Skill Manager',
  'ri.mcpTab': 'MCP Servers',
  'ri.skillTab': 'Skills',
  'ri.refresh': 'Refresh',
  'ri.loading': 'Loading…',
  'ri.empty': 'No data yet.',
  'ri.session': 'Session',
  'ri.preset': 'Preset',
  // stats
  // 有效统计 / 工具预算（0.6.0 移植 PR #17 特性 2/3）
  // 口径纪律：这里是「工具级启用数」（扣掉工具级禁用），**不是**「实际进入上下文」——
  // server 级隐藏（AI 临时启用 / hideAll）与 project-mcp 工作区过滤都未计入。
  // 分母限定：`mcpToolsTotal` 只统计**已挂载 server** 的注册工具（走 schemas 注册表视图），
  // 与行级计数器的目录快照分母不同源，故文案必须带上这个限定词（评审 cbc-N4 / 子代理 NIT-4）。
  'ri.budgetLabel': 'Tool budget',
  'ri.budgetOver': '{used} / {budget} tools — over budget',
  'ri.budgetOk': '{used} / {budget} tools',
  'ri.budgetSet': 'Set',
  'ri.budgetClear': 'Clear',
  'ri.budgetInvalid': 'Enter a positive whole number (e.g. 350). Nothing was changed — use "Clear" to remove the budget.',
  'ri.budgetHint':
    'Some providers cap the number of tools per request (grok: ~350 — verify with your provider). Counts every tool in the request, not just MCP ones.',
  'ri.budgetSourceRequest':
    'Counted from the assembled tool list of this session\u2019s last logged request (real value, one turn behind).',
  'ri.budgetSourceRegistry':
    'No request logged yet — falling back to the tool registry, which does not subtract server-level hiding. Treat it as an estimate.',
  // 语义甲 Phase2 闲置卸载（高级区卡片）
  'ri.idleUnloadLabel': 'Idle unload (Phase2)',
  'ri.idleUnloadOn': 'On',
  'ri.idleUnloadOff': 'Off',
  'ri.idleUnloadEnable': 'Turn on',
  'ri.idleUnloadDisable': 'Turn off',
  'ri.idleUnloadHint':
    'When on: every MCP server is still connected once at startup for an availability probe, then servers idle for more than {seconds}s are unloaded from mcpManager to free memory. The next dsh_mcp_call re-mounts on demand (first call pays cold-start latency). Off keeps all servers resident.',
  'ri.statSkills': '{n} skills',
  'ri.statSkillsVisible': '{n} model-visible',
  // mcp card
  'ri.statusUnregistered': 'Not registered',
  'ri.statusUnregisteredHint':
    'The row is enabled and running but has registered 0 tools — the subprocess likely failed to start or is idling (e.g. a missing project index). Tools still listed below come from the cached catalog; dsh_mcp_call will retry once before failing.',
  'ri.disable': 'Disable',
  'ri.enable': 'Enable',
  'ri.pending': 'Working…',
  // add MCP (quick migration)
  'ri.addMcpTarget': 'Target',
  'ri.addMcpTargetGlobal': 'Global',
  'ri.addMcpTargetProject': 'Project',
  'ri.addMcpNoWorkspace': 'No session workspace — cannot add project MCP.',
  'ri.projectBadge': 'Project',
  // add skill (create skill modal)
  'ri.addSkill': 'Create Skill',
  'ri.addSkillDropTitle': 'Upload a SKILL.md to autofill',
  'ri.addSkillDropDesc': 'Select or drag a single .md file here; its YAML frontmatter fills the name and description, the rest becomes the body.',
  'ri.addSkillName': 'Skill name',
  'ri.addSkillNamePh': 'A short, recognizable name (e.g. codemap)',
  'ri.addSkillNameInvalid': 'Name must be kebab-case (lowercase letters, digits, hyphens).',
  'ri.addSkillDesc': 'Description',
  'ri.addSkillDescPh': 'When should this skill be used? e.g. When the user asks about project structure or file relationships',
  'ri.addSkillBody': 'Instructions',
  'ri.addSkillBodyPh': 'Define how the model behaves when this skill activates. e.g.\n# codemap\n## Commands\n## When to Use\n## Output Interpretation\n## Examples',
  'ri.addSkillConfirm': 'Create',
  'ri.addSkillCancel': 'Cancel',
  'ri.addSkillError': 'Failed: {error}',
  // more-config drawer (0.6.0)
  'ri.moreConfig': 'More config…',
  'ri.cfgTitle': 'Mount config',
  'ri.cfgClose': 'Close',
  'ri.cfgSave': 'Save & apply',
  'ri.cfgTransport': 'transport (stdio | streamable-http)',
  'ri.cfgCommand': 'command (required for stdio)',
  'ri.cfgArgs': 'args (one per line)',
  'ri.cfgCwd': 'cwd (working directory of the child process)',
  'ri.cfgUrl': 'url (required for streamable-http)',
  'ri.cfgHeaders': 'headers (key=value per line)',
  'ri.cfgEnv': 'env (key=value per line)',
  'ri.cfgTimeout': 'toolCallTimeoutMs',
  'ri.cfgFailOnStartup': 'failOnStartupError (true | false)',
  'ri.cfgSavedLive': 'Saved. Applied live — the server restarted with the new config.',
  'ri.cfgSavedRestart': 'Intent saved, but live apply failed: {err}. It will be materialized into the preset on next restart.',
  'ri.cfgNextSessionHint': 'Apply mode is "next session": live apply still runs now; the preset file is written at startup.',
  'ri.cfgMissingCwdHint': 'No cwd set. MCP servers that resolve their project from the working directory (e.g. codegraph) will register zero tools until cwd points at the project root.',
  // skill card
  'ri.skillSource': 'source: {source}',
  'ri.modelVisible': 'Model',
  'ri.modelHidden': 'Hidden',
  'ri.userVisible': 'User',
  // toggles
  'ri.toggleError': 'Toggle failed: {error}',
  'ri.skillToggleOffHint': 'Remove this skill from the model catalog.',
  'ri.skillToggleOnHint': 'Make this skill model-visible again.',
  // prompt-cache warning (P0: mid-session toggle invalidation)
  'ri.cacheWarn':
    "Toggling mid-session invalidates this session's prompt cache: the next request is billed at miss rate (~5-12.5× hit). Prefer toggling at a session boundary.",
  'ri.cacheWarnDismiss': 'Dismiss',
  // apply timing
  // autoManage switch
  // middle-layer hide scope (property 5a): 'all' also hides servers you enabled
  // per-model override (property 4)
  'ri.routeTitle': 'Per-model override',
  'ri.routeDesc':
    'Decide the middle layer per model route. Lookup order: provider/model → provider → master switch. An override set to "Force on" also mounts the middle layer while the master switch is off.',
  'ri.routeInherit': 'Follow master',
  'ri.routeOn': 'Force on',
  'ri.routeOff': 'Force off',
  'ri.routeCurrent': 'resolved route',
  // 措辞纪律（评审 cbc-N9 / 子代理 WARN-4；0.6.0 会话透传后修订）：面板能拿到宿主
  // useSessions 的「当前会话」时用它（routeActiveFollow），此时才可断言「跟随当前会话」；
  // 取不到时（宿主不提供该 prop / 当前无会话）host 按 roots[0] 解析，仍只能说
  // 「绑定到本面板的会话」—— 两种情形都把解析出的 sessionId 亮出来供核对。
  'ri.routeActive': 'Session bound to this panel: {state} · {route}',
  'ri.routeActiveFollow': 'Following current session: {state} · {route}',
  'ri.routeActiveOn': 'middle layer ON',
  'ri.routeActiveOff': 'middle layer OFF',
  'ri.routeSourceModel': 'by model rule',
  'ri.routeSourceProvider': 'by provider rule',
  'ri.routeSourceMaster': 'by master switch',
  'ri.routeSourceNoRoute': 'model unknown — master switch only',
  'ri.routeUnknown': 'unknown model',
  'ri.routeNoRouteHint':
    'No session model was resolved for this view (diagnostic assembly or a missing route service), so only the master switch is evaluated — per-model overrides cannot take effect here. This is not "the override did nothing": the route itself is unknown.',
  'ri.routeMounted': 'Middle layer mounted (control tools available to models allowed by the table).',
  'ri.routeNotMounted': 'Middle layer not mounted.',
  'ri.routePersistedOnly': 'saved, not in effect',
  'ri.routePersistedHint':
    'This override is persisted in state.json but is not in effect: the middle layer failed to mount this time, so the runtime table (what the gate actually reads) was cleared while your intent was kept. You can delete or re-set it here. It is retried on the next start.',
  'ri.routeEmpty': 'No route to show yet (no session model and no override).',
  // provider / model catalog (data source for the override table; GET /models)
  // 措辞纪律：目录来自宿主的 llm 服务，是**进程级**读数（provider/模型的完整清单），
  // 不是「本会话可用的模型」—— 不得那样写（与会话透传无关，另见 ri.routeActive 注释）。
  'ri.routeCatalogHint':
    'The catalog below comes from the host llm service: you can preset a rule for any provider or model without switching to it first.',
  'ri.routeCatalogEmpty':
    'The host llm service reported no providers (a reduced setup has no llm directory). Configured keys are still listed below.',
  'ri.routeCatalogModels': '{n} models',
  'ri.routeCatalogExpand': 'Expand / collapse this provider\u2019s models',
  'ri.routeCatalogNoModels': 'This provider reported no models.',
  'ri.routeCatalogFailed': 'Provider catalog unavailable: {error} — showing configured keys only.',
  // 401/404 = 宿主进程还是旧代码（更新插件后未重启）：浏览器已加载新客户端，宿主没注册 /models。
  // 措辞只说「端点未注册 + 重启」，不猜用户的操作顺序。
  'ri.routeCatalogMissingEndpoint': 'endpoint not registered (restart DSH after updating the plugin)',
  'ri.routeConfigured': 'Other keys (configured or resolved route)',
  // bulk tool control (property 1)
  'ri.toolFilter': 'Filter tools…',
  'ri.toolBulkDisableAll': 'Disable all',
  'ri.toolBulkEnableAll': 'Enable all',
  'ri.toolBulkDisableFiltered': 'Disable {n} filtered',
  'ri.toolBulkEnableFiltered': 'Enable {n} filtered',
  'ri.toolBulkDone': '{n} tool(s) changed.',
  'ri.toolBulkIgnored': '{n} name(s) not recognized (the catalog may have changed).',
  // ── 0.8.2 modern panel ──────────────────────────────────────────────
  'ri.v2.live': 'Managed · live',
  'ri.v2.mRuntime': 'Runtime',
  'ri.v2.mRuntimeHint': 'official manager',
  'ri.v2.mTools': 'Available tools',
  'ri.v2.mToolsHint': 'over {servers} servers',
  'ri.v2.mExposure': 'Model exposure',
  'ri.v2.mProgressive': 'Progressive',
  'ri.v2.mDirect': 'Direct',
  'ri.v2.mProgressiveHint': 'search → dispatch',
  'ri.v2.mDirectHint': 'native tool declarations',
  'ri.v2.mDeclared': 'Direct MCP declarations',
  'ri.v2.mDeclaredHint': 'search + call only',
  'ri.v2.serversTitle': 'MCP servers',
  'ri.v2.searchPlaceholder': 'Filter servers…',
  'ri.v2.noMatch': 'No MCP server matches this filter.',
  'ri.v2.connected': 'Connected',
  'ri.v2.connectedNoTools': 'Connected · no tools',
  'ri.v2.connecting': 'Connecting',
  'ri.v2.reconnecting': 'Reconnecting',
  'ri.v2.waiting': 'Waiting for authorization',
  'ri.v2.failed': 'Connection failed',
  'ri.v2.unknown': 'Unknown',
  'ri.v2.officialDisabled': 'Disabled (official)',
  'ri.v2.viaMiddle': 'via middle layer',
  'ri.v2.toolsCount': '{n} tools',
  'ri.v2.toolsAvailable': '{enabled} / {total} available',
  'ri.v2.noToolsExposed': 'Connected, but this server currently exposes no tools.',
  'ri.v2.advancedTitle': 'Advanced settings',
  'ri.v2.advancedSub': 'Per-model routing · tool budget',
  'ri.v2.officialAddHint': 'To add an MCP server, use the official DeepSeek Harness connector. This panel only manages resident hosting, discovery and dispatch for configured servers.',
  'ri.toolNoMatch': 'No tool matches the filter.',
}

export const zh: Record<string, string> = {
  'ri.nav': 'MCP 与技能管理面板',
  'ri.mcpTab': 'MCP 服务器',
  'ri.skillTab': '技能',
  'ri.refresh': '刷新',
  'ri.loading': '加载中…',
  'ri.empty': '暂无数据',
  'ri.session': '会话',
  'ri.preset': '预设',
  // stats
  // 有效统计 / 工具预算（0.6.0 移植 PR #17 特性 2/3）
  // 口径纪律：这里是「工具级启用数」（扣掉工具级禁用），**不是**「实际进入上下文」——
  // server 级隐藏（AI 临时启用 / hideAll）与 project-mcp 工作区过滤都未计入。
  // 分母限定：`mcpToolsTotal` 只统计**已挂载 server** 的注册工具（schemas 注册表视图），
  // 与行级计数器的目录快照分母不同源（评审 cbc-N4 / 子代理 NIT-4）。
  'ri.budgetLabel': '工具预算',
  'ri.budgetOver': '{used} / {budget} 个工具 —— 已超预算',
  'ri.budgetOk': '{used} / {budget} 个工具',
  'ri.budgetSet': '设置',
  'ri.budgetClear': '清除',
  'ri.budgetInvalid': '请输入正整数（如 350）。本次未改动任何设置 —— 要清空预算请点「清除」。',
  'ri.budgetHint': '部分 provider 对单次请求的工具数有上限（grok 约 350，请以实际为准）。这里统计请求内的全部工具，不只是 MCP 工具。',
  'ri.budgetSourceRequest': '取数口径：本会话上一次已落盘请求的装配后工具表（真值，有一轮延迟）。',
  'ri.budgetSourceRegistry': '尚无已落盘请求 —— 回退工具注册表估算（不扣 server 级隐藏），仅供参考。',
  // 语义甲 Phase2 闲置卸载（高级区卡片）
  'ri.idleUnloadLabel': '闲置卸载（Phase2）',
  'ri.idleUnloadOn': '已开启',
  'ri.idleUnloadOff': '已关闭',
  'ri.idleUnloadEnable': '开启',
  'ri.idleUnloadDisable': '关闭',
  'ri.idleUnloadHint':
    '开启后：启动时仍会连接全部 MCP server 做一次可用性探测（工具目录照常采集），空闲超过 {seconds} 秒的 server 会从 mcpManager 卸载以节省内存；下次 dsh_mcp_call 时按需重挂（首次调用有冷启动延迟）。关闭则全部常驻。',
  'ri.statSkills': '{n} 个技能',
  'ri.statSkillsVisible': '{n} 个模型可见',
  // mcp card
  'ri.statusUnregistered': '未注册工具',
  'ri.statusUnregisteredHint':
    '该行已启用且在运行，但**零工具注册** —— 子进程多半没起来或空转（如缺项目索引）。下方列出的工具来自目录快照，不代表当前可用；dsh_mcp_call 会重试一次后失败。',
  'ri.disable': '停用',
  'ri.enable': '启用',
  'ri.pending': '处理中…',
  // 添加 MCP（快速迁移）
  'ri.addMcpTarget': '目标',
  'ri.addMcpTargetGlobal': '全局',
  'ri.addMcpTargetProject': '项目',
  'ri.addMcpNoWorkspace': '无会话工作空间，无法添加项目 MCP。',
  'ri.projectBadge': '项目',
  // 「更多配置」抽屉（0.6.0）
  'ri.moreConfig': '更多配置…',
  'ri.cfgTitle': '挂载配置',
  'ri.cfgClose': '关闭',
  'ri.cfgSave': '保存并应用',
  'ri.cfgTransport': 'transport（stdio | streamable-http）',
  'ri.cfgCommand': 'command（stdio 必填）',
  'ri.cfgArgs': 'args（每行一项）',
  'ri.cfgCwd': 'cwd（子进程工作目录）',
  'ri.cfgUrl': 'url（streamable-http 必填）',
  'ri.cfgHeaders': 'headers（每行 key=value）',
  'ri.cfgEnv': 'env（每行 key=value）',
  'ri.cfgTimeout': 'toolCallTimeoutMs',
  'ri.cfgFailOnStartup': 'failOnStartupError（true | false）',
  'ri.cfgSavedLive': '已保存并热应用——该 server 已按新配置重启。',
  'ri.cfgSavedRestart': '意图已保存，但热应用失败：{err}。下次重启会物化进预设文件。',
  'ri.cfgNextSessionHint': '当前生效时机为「下次生效」：热应用仍立即执行，预设文件在启动时写入。',
  'ri.cfgMissingCwdHint': '当前没有 cwd。按工作目录解析项目的 MCP（如 codegraph）在 cwd 指向项目根之前会注册零个工具。',
  // 创建技能弹窗
  'ri.addSkill': '创建技能',
  'ri.addSkillDropTitle': '上传进行智能解析',
  'ri.addSkillDropDesc': '选择或拖入单个 .md 文件，YAML frontmatter 填充技能名称与描述，其余进入指令栏。',
  'ri.addSkillName': '技能名称',
  'ri.addSkillNamePh': '为该技能起一个简短、易识别的名称（例如 codemap）',
  'ri.addSkillNameInvalid': '名称需为 kebab-case（小写字母/数字/连字符）。',
  'ri.addSkillDesc': '描述',
  'ri.addSkillDescPh': '该技能应该在何时使用？例如：当用户询问项目结构或文件关系时',
  'ri.addSkillBody': '指令',
  'ri.addSkillBodyPh': '定义该技能激活时模型应如何行为。例如：\n# codemap\n## Commands\n## When to Use\n## Output Interpretation\n## Examples',
  'ri.addSkillConfirm': '确认',
  'ri.addSkillCancel': '取消',
  'ri.addSkillError': '操作失败：{error}',
  // skill card
  'ri.skillSource': '来源：{source}',
  'ri.modelVisible': '模型可见',
  'ri.modelHidden': '模型隐藏',
  'ri.userVisible': '用户可用',
  // toggles
  'ri.toggleError': '切换失败：{error}',
  'ri.skillToggleOffHint': '将该技能从模型目录移除。',
  'ri.skillToggleOnHint': '恢复该技能的模型可见性。',
  // prompt-cache 警示（P0：会话中途开关致缓存失效）
  'ri.cacheWarn':
    '会话中途开关会使本会话的 Prompt Cache 失效，下次请求按 miss 费率计费（约为 hit 的 5~12.5 倍），建议在会话边界操作。',
  'ri.cacheWarnDismiss': '知道了',
  // 生效时机（applyMode）
  // autoManage 开关
  // 中间层隐藏范围（特性 5a）：'all' 连已启用的 server 也从模型面隐藏
  // 按模型覆盖（特性 4）
  'ri.routeTitle': '按模型覆盖',
  'ri.routeDesc':
    '按模型路由决定中间层是否生效。查表顺序：provider/model → provider → 总开关。覆盖项设为「强制开」时，即使总开关关闭也会挂载中间层。',
  'ri.routeInherit': '跟随总开关',
  'ri.routeOn': '强制开',
  'ri.routeOff': '强制关',
  'ri.routeCurrent': '当前解析到的路由',
  // 措辞纪律（评审 cbc-N9 / 子代理 WARN-4；0.6.0 会话透传后修订）：面板能拿到宿主
  // useSessions 的「当前会话」时用它（routeActiveFollow），此时才可断言「跟随当前会话」；
  // 取不到时（宿主不提供该 prop / 当前无会话）host 按 roots[0] 解析，仍只能说
  // 「面板绑定会话」—— 两种情形都把解析出的 sessionId 亮出来供核对。
  'ri.routeActive': '面板绑定会话：{state} · {route}',
  'ri.routeActiveFollow': '跟随当前会话：{state} · {route}',
  'ri.routeActiveOn': '中间层已生效',
  'ri.routeActiveOff': '中间层未生效',
  'ri.routeSourceModel': '按模型规则',
  'ri.routeSourceProvider': '按 provider 规则',
  'ri.routeSourceMaster': '按总开关',
  'ri.routeSourceNoRoute': '模型未知 —— 只看总开关',
  'ri.routeUnknown': '未知模型',
  'ri.routeNoRouteHint':
    '本次没有解析出会话模型（诊断装配或路由服务缺失），因此只有总开关参与判定 —— 按模型覆盖在此无从生效。这不是「覆盖没起作用」，而是路由本身未知。',
  'ri.routeMounted': '中间层已挂载（控制工具对表中的模型可见）。',
  'ri.routeNotMounted': '中间层未挂载。',
  'ri.routePersistedOnly': '已保存，未生效',
  'ri.routePersistedHint':
    '该覆盖项已持久化进 state.json，但当前不生效：本次中间层挂载失败，运行期表（gate 实际读的那张表）被清空，而你的意图被保留。可在此删除或重设，下次启动会重试挂载。',
  'ri.routeEmpty': '暂无可列出的路由（无会话模型且没有覆盖项）。',
  // provider / 模型目录（覆盖表的数据源；GET /models）
  // 措辞纪律：目录来自宿主的 llm 服务，是**进程级**读数（provider/模型的完整清单），
  // 不是「本会话可用的模型」—— 不得那样写（与会话透传无关，另见 ri.routeActive 注释）。
  'ri.routeCatalogHint': '下方目录来自宿主的 llm 服务：可为任意 provider 或模型预置规则，不必先切到该模型。',
  'ri.routeCatalogEmpty': '宿主 llm 服务未提供 provider 目录（精简组合下没有 llm 目录）。下方仍列出已配置的键。',
  'ri.routeCatalogModels': '{n} 个模型',
  'ri.routeCatalogExpand': '展开 / 折叠该 provider 的模型列表',
  'ri.routeCatalogNoModels': '该 provider 未返回模型。',
  'ri.routeCatalogFailed': 'provider 目录不可用：{error} —— 已降级为只列出已配置的键。',
  // 401/404 = 宿主进程还是旧代码（更新插件后未重启）：浏览器已加载新客户端，宿主没注册 /models。
  // 措辞只说「端点未注册 + 重启」，不猜用户的操作顺序。
  'ri.routeCatalogMissingEndpoint': '端点未注册（更新插件后需重启 DSH）',
  'ri.routeConfigured': '其它键（已配置或当前解析到的路由）',
  // 工具批量控制（特性 1）
  'ri.toolFilter': '过滤工具…',
  'ri.toolBulkDisableAll': '全部禁用',
  'ri.toolBulkEnableAll': '全部启用',
  'ri.toolBulkDisableFiltered': '禁用筛出的 {n} 个',
  'ri.toolBulkEnableFiltered': '启用筛出的 {n} 个',
  'ri.toolBulkDone': '已改动 {n} 个工具。',
  'ri.toolBulkIgnored': '有 {n} 条未识别（目录可能已变）。',
  // ── 0.8.2 modern panel ──────────────────────────────────────────────
  'ri.v2.live': '托管在线',
  'ri.v2.mRuntime': '运行状态',
  'ri.v2.mRuntimeHint': '官方托管',
  'ri.v2.mTools': '可用工具',
  'ri.v2.mToolsHint': '覆盖 {servers} 个服务',
  'ri.v2.mExposure': '模型暴露方式',
  'ri.v2.mProgressive': '渐进披露',
  'ri.v2.mDirect': '原生直连',
  'ri.v2.mProgressiveHint': '按需检索 → 直派',
  'ri.v2.mDirectHint': '原生工具声明',
  'ri.v2.mDeclared': '模型直连声明',
  'ri.v2.mDeclaredHint': '仅 search / call 入口',
  'ri.v2.serversTitle': 'MCP 服务',
  'ri.v2.searchPlaceholder': '筛选服务…',
  'ri.v2.noMatch': '没有匹配的 MCP 服务。',
  'ri.v2.connected': '运行中',
  'ri.v2.connectedNoTools': '已连接 · 暂无工具',
  'ri.v2.connecting': '连接中',
  'ri.v2.reconnecting': '重连中',
  'ri.v2.waiting': '等待授权',
  'ri.v2.failed': '连接失败',
  'ri.v2.unknown': '状态未知',
  'ri.v2.officialDisabled': '官方已停用',
  'ri.v2.viaMiddle': '经中间层取用',
  'ri.v2.toolsCount': '{n} 个工具',
  'ri.v2.toolsAvailable': '{enabled} / {total} 可用',
  'ri.v2.noToolsExposed': '服务已连接，但当前没有提供工具。',
  'ri.v2.advancedTitle': '高级设置',
  'ri.v2.advancedSub': '按模型路由 · 工具预算',
  'ri.v2.officialAddHint': '新增 MCP 请从官方 DeepSeek Harness 连接器添加；本面板负责已配置服务器的常驻托管、渐进检索与服务端直派。',
  'ri.toolNoMatch': '没有匹配的工具。',
}
