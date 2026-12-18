# Studio profile

Last reviewed: 2026-12-18

Every design, test, and publish task reads this file. Where a skill and this file disagree, the stricter rule wins. Fill in `TODO` blanks before the first pitch.

## Audience
- **Target players:** TODO (for example: 9-15, all ages)
- **Platforms:** TODO (for example: mobile first, PC, console)
- **Maturity label to aim for:** TODO (for example: Minimal)
- **Tone that fits us:** TODO

## Hard rules
1. Solo-first: the core loop is fun with nobody else online.
2. Valuable state (currency, inventory, rewards, progress) is server-authoritative from slice 1.
3. Never publish, change visibility, create products or prices, upload assets, or spend Robux without the user's explicit yes.
4. Code lives in `src/` and git; never edit Rojo-managed scripts through Studio MCP.
5. TODO: your own rules.

## Banned category flags
TODO: list banned `game-design/CATEGORIES.md` flags (e.g. `open-world`, `needs-friends`) and any needing written mitigation.

## Existing games and pitches
| Game | Status | Category | Core mechanic | Twist | Setting |
|---|---|---|---|---|---|
| | | | | | |

Taken twist families (never reuse):
-

## Extra banned patterns
Additions to `de-ai/BANNED.md`:
-

## Publishing
- **Community/group to publish under:** TODO
- **Who approves publishing and spending:** the repository owner, in chat, per action
- **Default visibility for first publish:** private

## Workspace and Studio-only layout
- **Durable specs (tracked):** `design/<game>/` (design, plan, economy, `RELEASE.md`, `features/*.md`)
- **Runtime orchestration state (gitignored):** `.orchestration/<game>/` (`state.json`, `STATUS.md`, `DECISIONS.md`, `tests/`, `handoffs/`, `release-actions.json`)
- **Studio-only `.rbxl` state (not in git):** maps, terrain, lighting, spawns, models, `ServerStorage` runtime attributes, Studio settings (`Players.BanningEnabled`, `StarterPlayer.LoadCharacterAppearance`); `world-builder` exports milestones to `assets/` via `export_rbxm`.

## Studio sync, ProjectId, and DataStore safety traps
- **Rojo sync**: run `rojo serve` and connect the Studio Rojo plugin. A running `rojo serve` keeps the old tree after `default.project.json` changes — restart `rojo serve` and reconnect, then read back a changed value before trusting any playtest.
- **Project identity**: `Workspace` attribute `ProjectId` (set from `default.project.json`, default `"roblox-game"`). Confirm `workspace:GetAttribute("ProjectId")` via `execute_luau` before writing when multiple Studios are open.
- **Studio DataStore trap**: live name is `DataStoreName` in `src/server/ServerConfig.luau`. In Studio without override, `DataService` uses `<DataStoreName>_studio`; if "Enable Studio Access to API Services" is enabled, raw DataStore calls hit live unless gated. Call `TestTools.swapStore()` (sets `ServerStorage` attribute `DataStoreOverride` to `<name>_test<unix>`) before Play, confirm `DataService.getStoreName()` inside `eval_server_runtime`, and call `TestTools.restoreStore()` after Play. **Trap:** Rojo re-sync does NOT clear `ServerStorage` attributes; always run `restoreStore()`.

## Dev hooks (Studio-only)
`src/server/DevHooks.luau` (`ServerScriptService.Server.DevHooks`) shares the live require cache with `eval_server_runtime`:
```lua
local DevHooks = require(game.ServerScriptService.Server.DevHooks)
return DevHooks.getState() -- players, funnel timestamps, provided state, hook names
-- DevHooks.call("skipTo", "Intermission"), DevHooks.call("setClock", 5), DevHooks.call("hold", true), DevHooks.call("spawnBots", 3)
```
Register deterministic hooks via `DevHooks.register(name, fn)`, `DevHooks.provideState(key, fn)`, and `DevHooks.markFunnel(player, step)` (`understoodGoal`, `firstCoreAction`, `firstReward`).

## First-time-player pass criteria
Use defaults in `testing-first-time-player` unless overridden here.
