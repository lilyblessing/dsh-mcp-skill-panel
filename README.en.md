<div align="center">

# dsh-mcp-skill-panel

**An MCP & Skills management panel for DeepSeek Harness**

Unified MCP hosting · On-demand tool discovery · Stable model-facing tools

[![License](https://img.shields.io/badge/license-MIT-green.svg)](./LICENSE)
[![Version](https://img.shields.io/badge/version-0.9.0-blue)](./CHANGELOG.md)
[![DSH](https://img.shields.io/badge/DeepSeek%20Harness-0.3.0--rc.x-4176e6)](https://github.com/deepseek-ai/deepseek-harness)

[English](./README.en.md) · [简体中文](./README.md)

</div>

<p align="center"><img src="./docs/images/mcp-panel.jpg" alt="MCP & Skills management panel" width="680"></p>

<p align="center"><sub>Panel UI · light theme · powered by live official mcpManager state</sub></p>

## What it is

`dsh-mcp-skill-panel` adds an **MCP & Skills management panel** to DeepSeek Harness settings. When an installation has many MCP tools, declaring every tool schema in each request consumes a large part of the context window. This plugin manages MCP connections and lets the model use MCP tools through search and on-demand calls only.

The plugin is built on the official interfaces provided by DSH 0.3.0:

- **Unified hosting** — configured MCP servers are connected and managed by `ctx.mcpManager`.
- **Tool isolation** — official `ctx.tools.restrict` hides every `mcp__*` tool from each agent.
- **On-demand discovery** — the model keeps only two entry points, `dsh_mcp_search` and `dsh_mcp_call`. Search returns a small set of relevant tools; call dispatches to the real MCP tool on the plugin side.
- **Stable context** — calling an MCP tool never adds that server's tools to the model's tool declarations. Tool results still use context normally; result counts and pagination keep them bounded.

```text
User asks a question
  → model calls dsh_mcp_search("...")
  → plugin returns a few hits with complete parameter schemas
  → model calls dsh_mcp_call(server, tool, arguments)
  → server-side dispatch reaches the real MCP tool
```

> The model does not declare MCP tools directly; it searches first and calls on demand.

## What changed from 0.6.0 to 0.9.0

0.6.0 was the previous public release. Versions 0.7 and 0.8 were development releases; all of their changes are included in 0.9.0.

- **New MCP integration** — connection management now uses the official DSH `mcpManager`, and tool hiding uses official `tools.restrict` instead of the plugin's own filters and guards.
- **Simplified model tool surface** — MCP tools no longer appear in the model tool list, PTC SDK bindings or guidance text. The model only sees `dsh_mcp_search` and `dsh_mcp_call`, and calling MCP never changes its tool declarations.
- **Graded search and server-side dispatch** — four discovery levels: server catalog, server summary, top-K within a server, and global top-K. Search returns 8 hits by default and at most 10; `dsh_mcp_call` dispatches directly to the real MCP tool.
- **Live status and wider compatibility** — the panel shows each server's official runtime state and actual tool count, covering servers from the official connector, other plugins and configuration. Servers disabled in official configuration are never re-enabled by this plugin. Configurations using `!!js` environment evaluation are supported.
- **Redesigned management panel** — live metric cards, server cards, tool filtering and per-tool/bulk enabling or disabling; per-model routing, tool budget and light/dark themes; Skills are managed on the same page.
- **Idle unload (new in 0.9.0, off by default)** — when enabled in Advanced settings, startup still connects every MCP server for availability probing. Servers idle longer than the threshold (default 30 seconds) are unloaded to free memory and reconnect automatically on the next call. The tool catalog is kept, so search remains available.
- **Unified MCP creation** — the panel no longer provides an add/import MCP flow; new servers are added through the official DSH MCP connector.
- **Reliability and data consistency** — fixes for configuration persistence, tool-level disabling, model-list caching, MCP results and concurrent state handling, with additional automated regression tests.

## Highlights

- **Fixed model-facing MCP surface** — no `mcp__*` tools in model declarations, PTC `run_code.tools` or guidance; only `dsh_mcp_search` and `dsh_mcp_call` remain.
- **Four discovery levels** — catalog → server summary → top-K within one server → global top-K. Search returns 8 hits by default and at most 10; a summary returns only the total count and up to 5 name/description previews; full lists are paginated (default 20, max 50).
- **Server-side dispatch** — `dsh_mcp_call` invokes the real MCP tool through `ctx.tools.execute` without changing the model's tool declarations.
- **Official hosting and live status** — runtime state comes from `mcpManager.list()`, covering the official connector, `manager/server` rows and other plugin registrations; the panel shows real connection state and actual tool counts.
- **Management panel** — live metric cards, compact server cards, tool filtering, per-tool and bulk disabling, mounted-configuration editing for panel-managed servers, and host light/dark themes.
- **Skills on the same page** — view and manage the Skills catalog and model-invocation state, or create a new skill.
- **Single MCP creation entry point** — add new MCP servers through the official DSH MCP connector; the panel focuses on display, search, invocation and tool-level disabling.

## Compatibility & release status

| Item | Details |
| --- | --- |
| Current version | `main` · **0.9.0 (released)** |
| Target host | DeepSeek Harness **0.3.0-rc.x** or compatible 0.3.x (requires official `mcpManager` / `tools.restrict`) |
| Live verification | DSH `0.3.0-rc.5` Web on Windows, Node `v26.13.1`, 9 MCP servers |
| Node requirement | `>=22.19` |
| License | MIT |

> **0.9.0 is released.** GitHub `main` and npm `latest` both ship this version. The earlier `0.6.0` used the legacy architecture (manual server toggles and optional filtering modes) and does not include unified hosting, live status, the redesigned panel or idle unload. Use the npm command below to upgrade.

## Install

### Install from npm (recommended)

```sh
dsh plugin --profile web add dsh-mcp-skill-panel@0.9.0
```

**Restart `dsh web`** after installing or upgrading.

### Install from Git

Built `lib/` artifacts are committed, so no build is required inside the profile:

```sh
dsh plugin --profile web add "github:lilyblessing/dsh-mcp-skill-panel#v0.9.0"
```

### Local development / link install

```sh
npm run build
node scripts/deploy-link.mjs
```

The deploy script copies the build outside the repository and links host `@deepseek-ai/*` packages from the profile so two copies of host services cannot coexist. Follow its profile-link and restart instructions.

### First run

- The bundled `cordis.patch.yml` only inserts the plugin. **On-demand MCP discovery and calls are always enabled**; no additional master switch is needed.
- Existing MCP rows are configuration carriers mounted by the official manager. Per-server manual enable/disable buttons were removed.
- Servers added/registered through the official connector, `mcpManager.config.servers`, or official `manager/server` rows are now merged into the panel list, tool totals and live status. Their configuration/lifecycle stays with the official UI; the panel shows them read-only and keeps tool-level disabling, without the legacy “More configuration” editor for those official entries.
- Some servers need a user approval for every new connection, e.g. **sandboxie**. Approve its prompt; once connected its real status and tool count appear.
- A server can be **Connected · no tools** (for example codegraph with `toolCount=0`). That is the MCP server offering no tools, not a mount failure — check its command, cwd, index or upstream service.

## Using the panel

- **Runtime**: actually connected servers / discovered servers.
- **Available tools**: sum for connected servers with tool count > 0.
- **Model exposure**: Progressive; **Direct MCP declarations** is 0, only search/call entry points remain.
- **Servers**: compact cards with real status, middle-layer badge, tool count and transport. Click a row to expand tools, filter by tool name/description, disable individually or in bulk.
- **Advanced settings** (collapsed by default): per-model routing and tool budget only. The old master switch, hide-scope radio and manual-toggle apply timing were removed.

> **Per-model routing** is an advanced option: the default “follow” uses unified hosting and progressive disclosure; “force off” is an exception for a specific model that uses native direct tool declarations. To keep every model on plugin-managed hosting, do not set force off.

### Example model flow

1. `dsh_mcp_search({})` — discover installed servers.
2. `dsh_mcp_search({ server: "calcmcp" })` — total count plus five previews.
3. `dsh_mcp_search({ server: "calcmcp", query: "symbolic", topK: 1 })` — one complete schema.
4. `dsh_mcp_call({ server: "calcmcp", tool: "symbolic_tool", arguments: { operation: "simplify", expression: "…", variable: "x" } })` — execute.

`arguments` must be a JSON **object**, not a JSON string. Bare tool names or full `mcp__<server>__<tool>` names are accepted.

## Verified behavior (0.8.2 live profile)

| Observation | Result |
| --- | --- |
| Visible tools / raw `mcp__*` tools | 55 / **0** |
| Managed servers | 9 / 9 connected |
| Tool-bearing servers | 8, total **308 tools** |
| Empty catalog | concise summary of 9 servers, about 2 KB |
| `cheatengine` summary | 173 tools → total + 5 names, about 2 KB, no schema array |
| Search bounds | server-scoped topK=1 → one complete schema; global default 8, capped at 10 |
| Dispatch samples | everything.echo ~10ms; calcmcp.symbolic_tool ~175ms; sandboxie.box_list ~36ms returned four boxes |

> Counts are a snapshot of that profile. “Stable declarations” means the model-visible tool set does not churn; control-tool definitions and tool results still consume context. Actual latency depends on your machine and MCP backends.

## Key differences from 0.6.0

| Concern | 0.6.0 | 0.9.0 |
| --- | --- | --- |
| MCP connection management | Manual per-server start/stop from the panel | Unified hosting by official `ctx.mcpManager` |
| Model visibility | Plugin-owned filters and masking | Official per-agent `tools.restrict` | 
| Manual MCP switches | Present; disabling unloaded the server | Removed; unified hosting with search and on-demand calls |
| Tool discovery | Legacy catalog and filtering | Collected from real registrations with graded search and on-demand calls |
| Idle handling | Per-call temporary enabling and idle shutdown | Resident by default; idle unload can be enabled in Advanced settings |

Server switches that changed model tool declarations have been removed from the UI. Search and calls no longer change the model-facing tool set. Skills remain an independent catalog with their own invocation settings.

## Configuration

Common settings are under **Advanced**:

| Setting | Meaning |
| --- | --- |
| Idle unload | Off by default. When enabled, startup still connects every MCP server for availability probing; servers idle longer than `keepAliveMs` (default 30 seconds) are unloaded from the official mcpManager to free memory and reconnect on the next call. Can also be set in `cordis.patch.yml` with `idleUnload: true` and `keepAliveMs`. |
| Per-model routing | provider/model → provider → default. Inherit, force on or force off. |
| Tool budget | Advisory warning threshold for all tools (including non-MCP); leave empty to disable. |

State and persisted settings live under `~/.dsh/dsh-mcp-skill-panel/`.

## Known boundaries

<details><summary><b>Status and availability</b></summary>

- **Connected with zero tools**: handshake succeeded but the server published no tools (codegraph in the sampled profile). Check that MCP's command, cwd, index and logs; a manual toggle is not the answer.
- **Manual connection approval**: sandboxie and similar servers may require a fresh user approval per connection; tools register only after approval.
- **Freshness**: tool/connection changes invalidate cached views through `mcp-manager/status` and `tools/change`.
- Startup is asynchronous: preset rows and child processes settle from connecting to connected within seconds.

</details>

<details><summary><b>Hiding and dispatch</b></summary>

- This version requires official `ctx.mcpManager` and `ctx.tools.restrict` from DSH 0.3.0-rc.x. Older hosts should stay on 0.6.0.
- Official `restrict` does not hide tools dynamically registered in an agent's own scope. This plugin does not use native on-demand declarations for managed servers; they are registered under the manager and covered by one deny baseline.
- Agentless `ctx.tools.execute` is the execution channel used by `dsh_mcp_call`. Model visibility and tool reachability are separate.
- Tool-level disabling is preserved and affects the effective searchable/callable catalog.

</details>

<details><summary><b>Verification scope and caveats</b></summary>

- Verified live: resumed-agent hiding, nine managed servers, search→dispatch, catalog pruning after removing exa/mimo-image, dark theme and live status cards.
- Idle unload (off by default; switch under Advanced → Idle unload): startup still connects every MCP server for availability probing; servers idle longer than the threshold (default 30 seconds, configurable via `keepAliveMs` in `cordis.patch.yml`) are automatically unloaded to free memory, including servers that have never been called. The tool catalog is kept and search is unaffected; the next call reconnects automatically (with cold-start latency). Turning the switch off restores all servers to resident mode.
- Latency figures are one-machine samples, not a performance promise.

</details>

## Development

```sh
npm run typecheck
npm run build
npm run verify
npm run selftest:mcp
npm run selftest:rowconfig
npm run selftest:pending
npm run selftest:inner
```

Sources live in `src/`; the Web client is under `src/client/` (`views.tsx`, `theme.ts`, `locales.ts`). Built `lib/` is committed on this branch. For real UI checks, verify with the authenticated DSH settings page plus live `/api/mcp-skill-panel/state`, not configuration carrier flags alone.

## History & license

- See [CHANGELOG.md](./CHANGELOG.md) for version history. Older deep design/API documents under `docs/` describe historical architecture; this README and current source are authoritative.
- [MIT](./LICENSE) © lilyblessing
