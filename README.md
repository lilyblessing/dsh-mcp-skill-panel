<div align="center">

# dsh-mcp-skill-panel

**为 DeepSeek Harness 打造的 MCP 与技能管理面板**

MCP 常驻托管 · 工具按需发现 · 上下文稳定可控

[![License](https://img.shields.io/badge/license-MIT-green.svg)](./LICENSE)
[![Version](https://img.shields.io/badge/version-0.9.0-blue)](./CHANGELOG.md)
[![DSH](https://img.shields.io/badge/DeepSeek%20Harness-0.3.0--rc.x-4176e6)](https://github.com/deepseek-ai/deepseek-harness)
[![Topic](https://img.shields.io/badge/topic-dsh--plugin-blue)](https://github.com/topics/dsh-plugin)

[简体中文](./README.md) · [English](./README.en.md)

</div>

<p align="center">
  <img src="./docs/images/mcp-panel.jpg" alt="MCP 与技能管理面板 0.8.2：运行状态 9/9、可用工具 308、渐进披露、模型直连声明 0" width="680">
</p>

<p align="center"><sub>0.8.2 真实界面 · 亮色主题 · 实时读取官方 mcpManager 状态</sub></p>

## 这是什么

`dsh-mcp-skill-panel` 是 DSH Web 设置页里的 **MCP 与技能管理面板**。它要解决的不是“再连一个 MCP”，而是 **MCP 工具太多以后，模型工具表和上下文被大量 schema 挤占** 的问题。

从 **0.8.2（语义甲）** 起，插件采用 DSH 0.3.0 的官方原语：

- **常驻连接**：配置中的 MCP 由官方 `ctx.mcpManager` 统一托管，启动后常驻。
- **真隐藏**：每个 agent 通过官方 `ctx.tools.restrict` 隐藏全部 `mcp__*` 工具；模型既看不到，也拿不到直调绑定。
- **按需发现**：模型只保留两个控制入口——`dsh_mcp_search` 与 `dsh_mcp_call`。前者按 top-K 渐进披露，后者由服务端直派到真实 MCP。
- **上下文稳定**：调用 MCP 不会把该 server 的工具追加进模型工具声明；模型看到的 MCP 入口始终是 search / call。返回结果照常消耗上下文，但由 top-K、预览条数和分页约束规模。

```text
用户提问
   ↓
模型 ── dsh_mcp_search("搜索 …") ──▶ 私有 catalog（来自真实注册的工具）
   │                                      │
   │◀──────── 少量命中 + 完整参数 schema ──┘
   ↓
dsh_mcp_call(server, tool, arguments) ──▶ 插件服务端直派 ──▶ MCP tool
```

> 一句话：**MCP 常驻、默认全部由中间层接管；手动启停服务器的旧开关已经退出产品。** 不需要先记工具名，也不必把几十上百个 MCP 工具声明塞进每一轮请求。

## 核心特性

- **真零声明 MCP 工具面**：PTC 的 `run_code.tools` 不含任何 `mcp__*` 直连工具；不进入工具声明、SDK 表或 guidance，不存在“先加载 363 个工具再希望模型别用”的问题。
- **四档渐进披露**：目录 → 单 server 摘要 → server 内 top-K 检索 → 全目录 top-K 检索。需要完整清单时显式 `all:true` 分页。
- **有界返回**：检索默认返回 8 条、最多 10 条；server 摘要只给工具总数与前 5 个名字/描述预览，不返回 schema 数组；全表默认每页 20、最多 50。
- **服务端直派**：`dsh_mcp_call` 经插件控制层调用 `ctx.tools.execute` 批量接口（无 agent 上下文），绕过模型工具声明，不会在两次调用之间改变工具表。
- **官方托管与实时状态**：连接状态来自 `mcpManager.list()`，同时覆盖官方 `config.servers`、`manager/server` 行与插件注册条目；面板显示真实 `connected / connecting / reconnecting / failed / 官方已停用`、实际工具数，而不是配置行的 `disabled:true` 假象。官方 disabled 行不会被重新拉起。
- **现代化面板**：顶部四张实时指标卡；MCP 服务用紧凑卡片展示，点击展开工具列表、搜索过滤、逐工具/批量禁用；“更多配置…”保留 command / args / env / cwd / url / headers 等编辑。支持宿主明暗主题。
- **技能同屏管理**：同一设置页的「技能」标签可查看与管理 Skill 目录及模型可调用状态，也可直接创建技能。
- **新增入口统一到官方连接器**：面板不再提供添加/导入 MCP 的按钮或弹窗，也不接受旧添加 API；新 MCP 一律从 DSH 官方连接器添加，面板专注已配置服务的托管展示、检索、直派与工具级禁用。

## 兼容性与发布状态

| | |
| --- | --- |
| 当前分支 | `main` · 版本 **0.9.0（已发布）** |
| 目标宿主 | DeepSeek Harness **0.3.0-rc.x**（语义甲依赖官方 `mcpManager` / `tools.restrict`） |
| 实机验证 | DSH `0.3.0-rc.5` Web、Windows、Node `v26.13.1`、真实 profile 9 个 MCP / 308 工具 |
| Node 要求 | `>=22.19`（见 `package.json`） |
| 许可证 | MIT |

> [!IMPORTANT]
> **0.9.0 已正式发布**：GitHub `main` 与 npm `latest` 均为语义甲版本（0.9.0）。此前的 `0.6.0` 是旧架构（手动启停 server / 可选中间层），不包含本文的语义甲行为、实时状态或新 UI；从旧版本升级请用下面的 npm 安装/升级方式。

## 安装

### 从 npm 安装（当前推荐）

```sh
dsh plugin --profile web add dsh-mcp-skill-panel@0.9.0
```

安装或升级后 **重启 `dsh web`** 使 Host / Client 新模块生效。

### 从 Git 安装

插件仓库已提交构建产物 `lib/`，从 Git 安装无需在 profile 里自行编译：

```sh
dsh plugin --profile web add "github:lilyblessing/dsh-mcp-skill-panel#v0.9.0"
```

### 本地开发 / Link 形态

```sh
npm run build
node scripts/deploy-link.mjs
```

`deploy-link` 把产物复制到仓库外的 `.deploy` 并使用宿主共享的 `@deepseek-ai/*` 实例，避免仓库开发依赖抢先解析造成双实例。profile 内的软链切换与重启按脚本输出操作。

### 首次启动配置

- 插件包自带的 `cordis.patch.yml` 只负责把插件挂入 profile；**AI 中间层固定启用**，不需要再找旧的总开关。
- 现有 MCP 行保持为配置载体，由官方 manager 统一拉起。插件不再提供逐 server 的“启用/停用”按钮。
- 通过官方连接器 / `mcpManager.config.servers` 或官方 `manager/server` 行添加/注册的 server 会并入面板列表、工具数与实时状态；官方配置的状态/启停仍由官方界面管理，面板对这类行只读展示并提供工具级禁用，不再显示旧“更多配置”入口。
- **sandboxie** 这类特殊 MCP 每次建立连接可能需要用户在 Sandboxie 提示中手动允许；批准后状态变为运行中，工具才可调用。
- 如果某个 server 正常连接却显示“已连接 · 暂无工具”（例如当前环境的 codegraph 返回 `toolCount=0`），那是该 MCP 自身没有提供工具，不是面板没有挂载；排查它的命令、cwd、索引或上游服务。

## 使用

### 在面板里看什么

- **运行状态**：真实已连接数量 / 已发现 server 总数。
- **可用工具**：仅统计 `connected` 且工具数大于 0 的 server。
- **模型暴露方式**：当前模型生效值为「渐进披露」；模型直连声明为 0，仅 search / call 入口。
- **MCP 服务列表**：每行显示首字母图标、运行态、经中间层标记、工具数、传输协议。点击行展开工具列表；支持按 server / 工具名筛选。
- **高级设置**：默认折叠，仅保留「按模型路由」与「工具预算」。中间层总开关、隐藏范围二选一、旧手动切换的“生效时机”已移除。

> [!NOTE]
> **按模型路由**是高级选项：默认「跟随总开关」即走渐进披露；强制关仅作为特定模型的逃生门，会让该模型使用原生直连工具声明。若要求所有模型一律经中间层，请不要配置强制关闭。

### 让模型用 MCP

直接自然语言提出任务即可，模型会自己调用控制工具。典型顺序：

1. `dsh_mcp_search({})`：不知道有哪些 server 时先空查目录；
2. `dsh_mcp_search({ server: "calcmcp" })`：看该 server 工具总数与 5 条预览；
3. `dsh_mcp_search({ server: "calcmcp", query: "symbolic", topK: 1 })`：拿命中工具的完整参数 schema；
4. `dsh_mcp_call({ server: "calcmcp", tool: "symbolic_tool", arguments: { operation: "simplify", expression: "…", variable: "x" } })`：执行并拿到文本结果。

`arguments` 必须是 **JSON 对象**，不是 JSON 字符串。工具名可传裸名（推荐）或完整的 `mcp__<server>__<tool>`，插件会归一化。

### 实机效果（0.8.2）

在一次真实 DSH Web profile 验收中：

| 观察项 | 结果 |
| --- | --- |
| 模型可见工具总数 / 其中 `mcp__*` | 55 / **0** |
| `mcpManager` 托管 | 9 个 server 全部 connected |
| 有工具的服务 | 8 个，共 308 个工具 |
| 空查目录 | 9 个 server 的精简摘要，约 2 KB |
| `cheatengine` 摘要 | 173 个工具仅返回总数预览 + 5 个名称，约 2 KB，不返回 schema 数组 |
| server 内检索 `topK=1` | 1 条命中 + 完整参数 schema；全局默认 8 条、最大 10 条 |
| 直派样例 | everything.echo 约 10ms、calcmcp.symbolic_tool 约 175ms、sandboxie.box_list 约 36ms 返回四个 box |

> 规模数字是当时 profile 的快照，会随你安装的 MCP 改变；关键行为是“只有少数控制工具进入模型工具表”。**无抖动指声明面稳定，不等于零上下文开销**：控制工具定义、检索命中的 schema 与实际工具返回仍会正常占用上下文，top-K 与分页就是用来约束这些开销。

## 语义甲：与旧版的关键区别

| 维度 | 旧架构（≤0.7.x / npm 0.6.0） | 0.9.0（语义甲） |
| --- | --- | --- |
| 连接管理 | 面板通过 loader entry.update 手动启停 MCP | 官方 `ctx.mcpManager` 常驻托管 |
| 模型可见性 | 插件自造装配过滤 / SDK 段遮蔽 / 直调守卫 | 官方 `tools.restrict({ deny })` 每 agent 真隐藏 |
| 用户手动开关 MCP | 有，停用即卸载并声称释放上下文 | **已移除**；全部常驻，按需经中间层 |
| AI 中间层开关 / 隐藏范围 | 有，可切换原生直用或仅隐藏停用项 | **已移除**；固定中间层接管、隐藏全部 `mcp__*` |
| MCP 发现 | 依赖旧 catalog 与手写过滤 | 从未受限真实注册视图采集，按真实 `mcp__<server>__` schema 分组 |
| 临时拉起 / 空闲回收 | 每次调用可能临时启用、空闲关闭 | 默认常驻，不再为调用抖动启停；旧配置字段不暴露 |

旧的“立即生效使前缀缓存失效”的服务器开关也已从界面删除；现在只有检索和直派调用，不会改变模型工具声明面。技能（Skill）的启停属于独立目录，仍遵循它自己的生效与缓存语义。

## 配置

面板日常只需两项可视化配置，均在 **高级设置**：

| 设置 | 说明 |
| --- | --- |
| 按模型路由 | provider/model → provider → 默认；三态为跟随 / 强制开 / 强制关。强制关=该模型原生直连，默认不设置即全部经中间层 |
| 工具预算 | 全部工具（含非 MCP）的数量提示线，超限告警；空表示不提示 |

Host 侧旧的 `autoManage`、`middleLayerHides`、`applyMode` 字段为兼容保留，**启动时不再用它们关闭中间层或切回部分隐藏**；新安装无需设置即可得到常开的中间层。数据与状态默认保存在 `~/.dsh/dsh-mcp-skill-panel/`。

## 已知边界与排障

<details>
<summary><b>运行状态与工具可用性</b></summary>

- **connected 但 0 工具**：连接成功只说明握手完成；若 server 没提供工具，会显示琥珀色“已连接 · 暂无工具”。查该 MCP 的启动参数、cwd、索引与日志，不要重复点击连接开关。
- **需要手动授权的 MCP**：如 sandboxie，每次新建连接需用户允许；未批准时不会注册工具。授权后状态与工具数会自动刷新。
- **面板实时状态多久更新**：连接状态与工具表变化通过 `mcp-manager/status` / `tools/change` 触发缓存失效，下一次读取即为新值。
- **进程刚启动时**：preset 行与子进程异步挂载，状态可从 connecting 变为 connected；通常数秒内稳定。

</details>

<details>
<summary><b>隐藏与直派的边界</b></summary>

- 语义甲要求宿主提供官方 `ctx.mcpManager` 与 `ctx.tools.restrict`；旧于 0.3.0-rc 的 DSH 不支持本分支，请改用支持旧架构的 0.6.0 文档/版本。
- 官方限制：`restrict` 不隐藏 agent 自己作用域里动态加载的工具。本插件不使用官方 on-demand 工具表，所有托管 MCP 由 manager 注册并在统一 deny 基线内。
- 全局无 agent 的 `ctx.tools.execute` 仍可到达工具本体，这正是 `dsh_mcp_call` 的派发通道；模型可见与可调用是两个不同层面。
- 工具级禁用仍然保留：被禁用的工具不会出现在可检索/可调用的有效目录里。

</details>

<details>
<summary><b>验证范围与注意事项</b></summary>

- 已实机验证：恢复旧会话隐藏、9 个 MCP 托管、搜索→直派闭环、exa/mimo-image 移除后目录裁剪、暗色主题与实时状态显示。
- Phase2 闲置卸载（默认关闭，面板「高级 → 闲置卸载（Phase2）」开关）：开启后启动仍全量连接探活；空闲超过 `keepAliveMs`（默认 30s）的 server（含从未被调用过的）由 reaper 从 mcpManager 卸载以释放内存，catalog 保留，下次 `dsh_mcp_call` 按需重挂（有冷启动延迟）；关闭开关会解除 park 并恢复全部常驻。已完成隔离 + 实机计时 soak（卸载→保持→关闭恢复）；换取内存的代价是闲置期后首次调用需重连。
- 实测工具延迟随机器与 MCP 后端而异；表中毫秒数只是同机样例，不是性能承诺。

</details>

## 开发与验证

```sh
npm run typecheck          # TypeScript 检查
npm run build              # tsdown 打包 Host/Client + 生成声明
npm run verify             # 产物完整性与架构守卫
npm run selftest:mcp       # 核心纯逻辑（115 项）
npm run selftest:rowconfig
npm run selftest:pending
npm run selftest:inner
```

- 源码在 `src/`，客户端在 `src/client/`（`views.tsx`、`theme.ts`、`locales.ts`），构建产物在 `lib/` 并随本分支提交。
- 当前开发使用 DSH 0.3.0-rc.x 类型面；`package.json` 的开发 peer 与运行时实机依赖以对应 rc 版本为准。
- 真实 UI 回归请用已认证 DSH 设置页与实时 `/api/mcp-skill-panel/state` 交叉验证；不要只信配置行的 `disabled` 字段。

## 历史与许可

- 版本变更、修复与已知事故记录见 [CHANGELOG.md](./CHANGELOG.md)。旧版详细设计、HTTP API 全表与迁移记录仍保留在 `docs/`，其中涉及手动启停/可选中间层的内容属于旧架构历史，以本 README 与当前源码为准。
- [MIT](./LICENSE) © lilyblessing
