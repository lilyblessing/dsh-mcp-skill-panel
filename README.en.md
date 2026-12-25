<div align="center">

# dsh-mcp-skill-panel

**A modern MCP & Skills control panel for DeepSeek Harness**

Resident MCP servers · Progressive tool discovery · Stable model-facing tools

[![License](https://img.shields.io/badge/license-MIT-green.svg)](./LICENSE)
[![Version](https://img.shields.io/badge/version-0.9.0-blue)](./CHANGELOG.md)
[![DSH](https://img.shields.io/badge/DeepSeek%20Harness-0.3.0--rc.x-4176e6)](https://github.com/deepseek-ai/deepseek-harness)

[English](./README.en.md) · [简体中文](./README.md)

</div>

<p align="center"><img src="./docs/images/mcp-panel.jpg" alt="MCP & Skills panel 0.8.2" width="680"></p>

<p align="center"><sub>Real 0.8.2 UI, light theme, powered by live official mcpManager state</sub></p>

## What it is

`dsh-mcp-skill-panel` adds an **MCP & Skills settings page** to DSH Web. It addresses a different problem from “yet another MCP client”: as MCP tool schemas pile up, they crowd the model's tool declarations and every request's context budget.

Since **0.8.2 (Semantic A)** the plugin is built on DSH 0.3.0's official primitives:

- **Resident servers** — configured MCP servers are mounted by `ctx.mcpManager` and stay connected.
- **True hiding** — each agent uses official `ctx.tools.restrict` to deny every `mcp__*` tool. The model sees no native MCP declarations and gets no direct bindings.
- **Progressive discovery** — only two MCP control tools remain: `dsh_mcp_search` and `dsh_mcp_call`. Search discloses a bounded top-K catalog; call dispatches to the real tool on the server side.
- **Stable declarations, not zero token cost** — calling an MCP server never appends its tools to the model-visible declarations. Search results, selected schemas and real tool output still consume context normally; top-K, five-item previews and pagination bound their size.

```text
User asks a question
  → model calls dsh_mcp_search("...")
  → plugin returns a few hits with complete parameter schemas
  → model calls dsh_mcp_call(server, tool, arguments)
  → server-side dispatch reaches the real MCP tool
```

> Servers are resident and all MCP access goes through the middle layer. The old manual server toggles are gone from the product.

## Highlights

- **No raw MCP tools on the model surface** — PTC `run_code.tools` contains zero `mcp__*` entries.
- **Four discovery levels** — empty catalog; one-server summary with total count and at most 5 previews; top-K within one server; global top-K. Full lists require explicit `all:true` and are paginated.
- **Bounded output** — search defaults to 8 hits, max 10. Full-list pages default to 20, max 50. A 173-tool server can be summarized in about 2 KB rather than returning all schemas.
- **Server-side dispatch** — `dsh_mcp_call` uses the plugin's agentless `ctx.tools.execute` path, so calling MCP never changes the tool list between requests.
- **Live official status** — rows expose `connected / connecting / reconnecting / failed / disabled by official config` and the real tool count from `mcpManager.list()`, across official `config.servers`, `manager/server` rows and plugin registrations. Disabled official rows are never resurrected by this plugin.
- **Clean modern UI** — four live metric cards, compact expandable server cards with filter, per-tool and bulk disabling, and a “More configuration…” editor for command / args / env / cwd / url / headers. Follows host light/dark themes.
- **Skills in the same page** — list/manage skills and their model-invocation state, or create a new skill.
- **Official connector owns MCP creation** — the panel no longer renders an add/import MCP button or modal, and the legacy add API rejects writes. Add new MCP servers from the official DSH connector; this panel hosts, displays, discovers and dispatches already configured servers and keeps tool-level disabling.

## Compatibility & release status

| | |
| --- | --- |
| Branch | `main` · **0.9.0 released** |
| Target host | DeepSeek Harness **0.3.0-rc.x** (requires official `mcpManager` and `tools.restrict`) |
| Live verification | DSH `0.3.0-rc.5` Web on Windows, Node `v26.13.1`, real profile with 9 MCP servers / 308 tools |
| Node requirement | `>=22.19` |
| License | MIT |

> [!IMPORTANT]
> **0.9.0 is released.** GitHub `main` and npm `latest` now ship the Semantic A version (0.9.0). The older `0.6.0` line uses the legacy architecture (manual server toggles and optional middle layer) and does not include the behavior, live status or UI documented here. Upgrade with the npm command below.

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

- The bundled `cordis.patch.yml` only inserts the plugin. **The AI middle layer is always enabled**; there is no master switch to find.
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

> **Per-model routing** is an optional escape hatch: default “follow master” uses progressive disclosure for everything; “force off” makes that specific model see native tools. Leave it empty if every model must use the middle layer.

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

## Semantic A in one table

| Concern | Old architecture (≤0.7.x / npm 0.6.0) | 0.9.0 (Semantic A) |
| --- | --- | --- |
| Connection lifecycle | loader `entry.update` toggled servers manually | official `ctx.mcpManager` keeps them resident |
| Visibility | custom assembly filters / SDK masking / guards | official per-agent `tools.restrict({ deny })` |
| Manual MCP switches | present; disable meant unload | **removed**; resident and reached through the middle layer |
| Master switch / hide scope | optional middle layer, disabled-only or all | **removed**; fixed to enabled + hide all `mcp__*` |
| Catalog | old scope-dependent snapshot | collected from unrestricted real registrations, grouped by actual `mcp__<server>__` schemas |
| Temporary wake / idle unload | per-call enable/disable churn | resident by default; legacy knobs not exposed |

Server-toggle cache warnings are gone with the toggles. Skills remain an independent catalog with their own invocation settings.

## Configuration

Only two ordinary settings remain under **Advanced**:

| Setting | Meaning |
| --- | --- |
| Per-model routing | provider/model → provider → default. Inherit, force on or force off. Force off bypasses the middle layer for that model; unset means all progressive |
| Tool budget | advisory warning threshold for all tools (including non-MCP); empty disables the warning |

Old Host fields `autoManage`, `middleLayerHides` and `applyMode` are accepted only for compatibility; startup no longer uses them to disable the middle layer or switch back to partial hiding. No extra config is needed on a fresh install. State/catalog live under `~/.dsh/dsh-mcp-skill-panel/`.

## Known boundaries

<details><summary><b>Status and availability</b></summary>

- **Connected with zero tools**: handshake succeeded but the server published no tools (codegraph in the sampled profile). Check that MCP's command, cwd, index and logs; a manual toggle is not the answer.
- **Manual connection approval**: sandboxie and similar servers may require a fresh user approval per connection; tools register only after approval.
- **Freshness**: tool/connection changes invalidate cached views through `mcp-manager/status` and `tools/change`.
- Startup is asynchronous: preset rows and child processes settle from connecting to connected within seconds.

</details>

<details><summary><b>Hiding and dispatch</b></summary>

- Semantic A requires `ctx.mcpManager` and `ctx.tools.restrict` from DSH 0.3.0-rc.x. Older hosts should stay on the legacy 0.6.0 line.
- Official `restrict` does not hide tools dynamically registered in an agent's own scope. This plugin does not use native on-demand declarations for managed servers; they are registered under the manager and covered by one deny baseline.
- Agentless `ctx.tools.execute` is the execution channel used by `dsh_mcp_call`. Model visibility and tool reachability are separate.
- Tool-level disabling is preserved and affects the effective searchable/callable catalog.

</details>

<details><summary><b>Verification scope and caveats</b></summary>

- Verified live: resumed-agent hiding, nine managed servers, search→dispatch, catalog pruning after removing exa/mimo-image, dark theme and live status cards.
- Phase2 idle unload (off by default; switch under Advanced → Idle unload (Phase2)): startup still connects every MCP server once for probing; servers idle longer than `keepAliveMs` (default 30s), including never-called ones, are reaped from mcpManager to free memory. The catalog is kept and the next `dsh_mcp_call` re-mounts on demand (cold-start latency); turning the switch off unparks and restores all resident servers. Isolated and live timed soak passed (drain → stay parked → off → remount).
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
