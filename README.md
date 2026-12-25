<div align="center">

# dsh-mcp-skill-panel

**为 DeepSeek Harness 打造的 MCP 与技能管理面板**

MCP 统一托管 · 工具按需发现 · 上下文稳定可控

[![License](https://img.shields.io/badge/license-MIT-green.svg)](./LICENSE)
[![Version](https://img.shields.io/badge/version-0.9.0-blue)](./CHANGELOG.md)
[![DSH](https://img.shields.io/badge/DeepSeek%20Harness-0.3.0--rc.x-4176e6)](https://github.com/deepseek-ai/deepseek-harness)
[![Topic](https://img.shields.io/badge/topic-dsh--plugin-blue)](https://github.com/topics/dsh-plugin)

[简体中文](./README.md) · [English](./README.en.md)

</div>

<p align="center">
  <img src="./docs/images/mcp-panel.jpg" alt="MCP 与技能管理面板界面" width="680">
</p>

<p align="center"><sub>面板界面 · 亮色主题 · 实时读取官方 mcpManager 状态</sub></p>

## 这是什么

`dsh-mcp-skill-panel` 是 DeepSeek Harness 的设置页面插件，提供 **MCP 与技能管理面板**。当 MCP 工具数量较多时，如果把全部工具定义放进每一轮请求，会占用大量上下文；本插件统一管理 MCP 连接，并让模型只通过检索和按需调用使用 MCP 工具。

插件使用 DSH 0.3.0 提供的官方接口：

- **统一托管**：配置中的 MCP 服务器由官方 `ctx.mcpManager` 连接和托管。
- **工具隔离**：通过官方 `ctx.tools.restrict` 对每个 agent 隐藏全部 `mcp__*` 工具。
- **按需发现**：模型只保留两个入口——`dsh_mcp_search` 与 `dsh_mcp_call`。前者按相关度返回少量工具，后者由插件服务端直接调用真实 MCP。
- **上下文稳定**：调用 MCP 不会把该服务器的工具临时加入模型工具表；返回结果仍会正常占用上下文，但规模由返回数量与分页控制。

```text
用户提问
   ↓
模型 ── dsh_mcp_search("搜索 …") ──▶ 工具目录（来自真实注册的工具）
   │                                      │
   │◀──────── 少量命中 + 完整参数 schema ──┘
   ↓
dsh_mcp_call(server, tool, arguments) ──▶ 插件服务端直接调用 ──▶ MCP 工具
```

> 模型不直接声明大量 MCP 工具；需要时先检索，再调用。

## 从 0.6.0 到 0.9.0 的主要变化

0.6.0 是上一个公开发行版；0.7–0.8 系列为开发版本，其改动统一包含在 0.9.0 中。

- **MCP 接入方式重构**：连接管理改由 DSH 官方 `mcpManager` 负责，MCP 服务器统一托管；工具隐藏改由官方 `tools.restrict` 完成，不再使用插件自带的过滤与拦截逻辑。
- **模型工具面精简**：MCP 工具不再出现在模型工具表、PTC SDK 绑定或相关引导文本中，模型只看到 `dsh_mcp_search` 与 `dsh_mcp_call` 两个控制工具；调用 MCP 不会改变模型工具声明。
- **分级检索与服务端直派**：支持服务器目录、服务器摘要、服务器内 top-K 检索、全目录 top-K 检索四级能力；检索默认返回 8 条、最多 10 条；`dsh_mcp_call` 由服务端直接派发到 MCP 工具。
- **实时状态与连接兼容**：面板显示每个服务器的官方实时状态与实际工具数，覆盖官方连接器、其他插件注册及配置中的服务器；不会重复启用官方已停用的服务器；支持带 `!!js` 环境变量求值的配置。
- **全新管理面板**：重新设计界面，增加实时指标卡、服务器卡片、工具筛选与批量启用/停用；支持按模型路由、工具预算与明暗主题；同一页面管理技能（Skill）。
- **闲置卸载（0.9.0 新增，默认关闭）**：在高级设置中开启后，启动时仍会连接全部 MCP 服务器完成可用性探测；空闲超过阈值（默认 30 秒）的服务器会自动卸载以释放内存，再次调用时自动重连。工具目录会保留，检索不受影响。
- **MCP 添加入口统一**：面板不再提供添加或导入 MCP 的入口，新 MCP 统一通过 DSH 官方 MCP 连接器添加。
- **稳定性与数据一致性**：修复配置持久化、工具级禁用、模型目录缓存、MCP 返回结果与并发状态处理等问题，并补充自动化回归测试。

## 核心特性

- **模型侧工具面固定**：MCP 工具不进入模型工具表、PTC SDK 绑定或引导文本；模型只保留 `dsh_mcp_search` 与 `dsh_mcp_call` 两个入口。
- **分级检索**：支持目录 → 服务器摘要 → 服务器内 top-K → 全目录 top-K 四级检索；检索默认返回 8 条、最多 10 条；摘要只返回工具总数与前 5 个名称/描述预览；完整清单按页返回（默认 20、最多 50）。
- **服务端直派**：`dsh_mcp_call` 由插件通过 `ctx.tools.execute` 批量接口调用真实 MCP 工具，不会改变模型工具声明。
- **官方托管与实时状态**：连接状态来自 `mcpManager.list()`，覆盖官方连接器、`manager/server` 行与其他插件注册的服务器；面板显示真实连接状态与实际工具数。
- **管理面板**：实时指标卡、服务器卡片、工具列表筛选、逐工具/批量禁用、挂载配置编辑（适用于面板可管理的服务器）；支持跟随宿主的明暗主题。
- **技能同屏管理**：同一设置页的「技能」标签可查看和管理技能目录及模型可调用状态，也可直接创建技能。
- **统一的 MCP 添加入口**：新 MCP 通过 DSH 官方 MCP 连接器添加；面板专注展示、检索、调用与工具级禁用。

## 兼容性与发布状态

| 项目 | 说明 |
| --- | --- |
| 当前版本 | `main` · **0.9.0（已发布）** |
| 目标宿主 | DeepSeek Harness **0.3.0-rc.x** 或兼容的 0.3.x 版本（依赖官方 `mcpManager` / `tools.restrict`） |
| 实机验证 | DSH `0.3.0-rc.5` Web、Windows、Node `v26.13.1`、9 个 MCP 服务器 |
| Node 要求 | `>=22.19`（见 `package.json`） |
| 许可证 | MIT |

> **0.9.0 已发布**：GitHub `main` 与 npm `latest` 均为此版本。此前的 `0.6.0` 为旧版架构（手动启停服务器、可选过滤模式），不包含本版本的统一托管、实时状态、新界面与闲置卸载；升级请使用下方 npm 安装方式。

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

- 插件包自带的 `cordis.patch.yml` 只负责把插件挂入 profile；**MCP 工具按需发现与调用始终启用**，无需额外总开关。
- 现有 MCP 行保持为配置载体，由官方 manager 统一拉起。插件不再提供逐 server 的“启用/停用”按钮。
- 通过官方连接器 / `mcpManager.config.servers` 或官方 `manager/server` 行添加/注册的 server 会并入面板列表、工具数与实时状态；官方配置的状态/启停仍由官方界面管理，面板对这类行只读展示并提供工具级禁用，不再显示旧“更多配置”入口。
- **sandboxie** 这类特殊 MCP 每次建立连接可能需要用户在 Sandboxie 提示中手动允许；批准后状态变为运行中，工具才可调用。
- 如果某个 server 正常连接却显示“已连接 · 暂无工具”（例如当前环境的 codegraph 返回 `toolCount=0`），那是该 MCP 自身没有提供工具，不是面板没有挂载；排查它的命令、cwd、索引或上游服务。

## 使用

### 在面板里看什么

- **运行状态**：真实已连接数量 / 已发现 server 总数。
- **可用工具**：仅统计 `connected` 且工具数大于 0 的 server。
- **模型暴露方式**：当前模型生效值为「渐进披露」；模型直连声明为 0，仅 search / call 入口。
- **MCP 服务列表**：每行显示首字母图标、运行状态、是否经插件托管、工具数、传输协议。点击行展开工具列表；支持按 server / 工具名筛选。
- **高级设置**：默认折叠，包含「闲置卸载」「按模型路由」与「工具预算」；旧版的全局开关与生效时机设置已移除。

> [!NOTE]
> **按模型路由**是高级选项：默认「跟随」即使用统一托管与渐进披露；强制关仅作为特定模型的特例，会让该模型使用原生直连工具声明。若要求所有模型一律经插件托管，请不要配置强制关闭。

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

## 与 0.6.0 的关键区别

| 维度 | 0.6.0 | 0.9.0 |
| --- | --- | --- |
| MCP 连接管理 | 面板通过配置逐项启动/停止 | 由 DSH 官方 `ctx.mcpManager` 统一托管 |
| 模型可见性 | 插件自有过滤与遮蔽 | 官方 `tools.restrict` 对每个 agent 隐藏 MCP 工具 |
| 用户手动开关 MCP | 支持；停用即卸载 | 已移除；统一托管，模型经检索与调用按需使用 |
| 工具发现 | 传统目录与过滤 | 从真实注册工具采集，支持分级检索与按需调用 |
| 空闲回收 | 每次调用可能临时启用、空闲关闭 | 默认保持常驻；可在高级设置中开启闲置卸载 |

旧版中会改变模型工具声明的服务器开关已从界面移除；现在检索和调用不会改变模型工具声明面。技能（Skill）的启停仍遵循其自身的生效与缓存规则。

## 配置

面板的常用配置位于 **高级设置**：

| 设置 | 说明 |
| --- | --- |
| 闲置卸载 | 默认关闭。开启后，启动时仍连接全部 MCP 服务器做可用性探测；空闲超过 `keepAliveMs`（默认 30 秒）的服务器由官方 mcpManager 卸载以释放内存，下次调用时自动重连。也可在 `cordis.patch.yml` 中设置 `idleUnload: true` 与 `keepAliveMs`。 |
| 按模型路由 | provider/model → provider → 默认；三态为跟随 / 强制开 / 强制关。 |
| 工具预算 | 全部工具（含非 MCP）的数量提示线，超限告警；留空表示不提示。 |

状态与持久化配置保存在 `~/.dsh/dsh-mcp-skill-panel/`。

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

- 本版本要求宿主提供官方 `ctx.mcpManager` 与 `ctx.tools.restrict`；不支持 DSH 0.3.0-rc.x 的旧宿主请继续使用 0.6.0。
- 官方限制：`restrict` 不隐藏 agent 自己作用域里动态加载的工具。本插件不使用官方 on-demand 工具表，所有托管 MCP 由 manager 注册并在统一 deny 基线内。
- 全局无 agent 的 `ctx.tools.execute` 仍可到达工具本体，这正是 `dsh_mcp_call` 的派发通道；模型可见与可调用是两个不同层面。
- 工具级禁用仍然保留：被禁用的工具不会出现在可检索/可调用的有效目录里。

</details>

<details>
<summary><b>验证范围与注意事项</b></summary>

- 已实机验证：恢复旧会话隐藏、9 个 MCP 托管、搜索→直派闭环、exa/mimo-image 移除后目录裁剪、暗色主题与实时状态显示。
- 闲置卸载（默认关闭，可在面板「高级 → 闲置卸载」开启）：开启后启动时仍连接全部 MCP 服务器做可用性探测；空闲超过阈值（默认 30 秒，可在 `cordis.patch.yml` 的 `keepAliveMs` 调整）的服务器会自动卸载以释放内存，从未调用过的服务器同样适用；工具目录保留，检索不受影响，下次调用时自动重连（会产生冷启动延迟）。关闭开关后全部恢复为常驻。
- 实测工具延迟随机器与 MCP 后端而异；表中毫秒数只是同机样例，不是性能承诺。

</details>

## 开发与验证

```sh
npm run typecheck          # TypeScript 检查
npm run build              # tsdown 打包 Host/Client + 生成声明
npm run verify             # 产物完整性与架构守卫
npm run selftest:mcp       # 核心纯逻辑（125 项）
npm run selftest:rowconfig
npm run selftest:pending
npm run selftest:inner
```

- 源码在 `src/`，客户端在 `src/client/`（`views.tsx`、`theme.ts`、`locales.ts`），构建产物在 `lib/` 并随本分支提交。
- 当前开发使用 DSH 0.3.0-rc.x 类型面；`package.json` 的开发 peer 与运行时实机依赖以对应 rc 版本为准。
- 真实 UI 回归请用已认证 DSH 设置页与实时 `/api/mcp-skill-panel/state` 交叉验证；不要只信配置行的 `disabled` 字段。

## 历史与许可

- 版本变更、修复与已知事故记录见 [CHANGELOG.md](./CHANGELOG.md)。旧版详细设计、HTTP API 与迁移记录保留在 `docs/`；其中涉及旧版手动启停或可选过滤模式的内容属于历史说明，以本 README 与当前版本为准。
- [MIT](./LICENSE) © lilyblessing
