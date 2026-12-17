# Studio profile

Every design, test and publish skill reads this file. Where a skill and this file disagree, the stricter rule wins. Fill in the blanks marked `TODO` before the first pitch.

## Audience
- **Target players:** TODO (for example: 9-15, all ages)
- **Platforms:** TODO (for example: mobile first, PC, console)
- **Maturity label to aim for:** TODO (for example: Minimal)
- **Tone that fits us:** TODO

## Hard rules
1. Solo-first: the core loop is fun with nobody else online.
2. All valuable state (currency, inventory, rewards, progress) is server-authoritative from the first slice.
3. Never publish, change visibility, create products or prices, upload assets, or spend money without the user's explicit yes.
4. Code lives in `src/` and git. Never edit Rojo-managed scripts through the Studio MCP.
5. TODO: your own rules.

## Banned category flags
TODO: which `game-design/CATEGORIES.md` flags are banned (for example `open-world`, `needs-friends`) and which need a written mitigation.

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

## File layout
- **Game design docs:** `design/<game>/`
- **Test reports:** `design/<game>/tests/<YYYY-MM-DD>/`
- **Code:** `src/server` (ServerScriptService.Server), `src/client` (StarterPlayerScripts.Client), `src/shared` (ReplicatedStorage.Shared)
- **Place files:** not in git. The published place holds the map, models and Studio-built content; `world-builder` exports milestones to `assets/` with `export_rbxm`.

## Sync from disk
Rojo (version pinned in `rokit.toml`). Run `rojo serve` in the repo root and connect the Rojo plugin in Studio. A running serve keeps its old tree after `default.project.json` changes: restart it and reconnect. Before trusting any playtest, read back a value you just changed. There are no test-only sync modes: test helpers ship as Studio-guarded code.

## Project identity
`workspace` attribute **`ProjectId`**, set by Rojo from `default.project.json` (rename `roblox-game` to your game's id). Confirm it with `execute_luau` (`return workspace:GetAttribute("ProjectId")`) before any write when more than one Studio is open.

## DataStore name and the test swap
- The live name is `DataStoreName` in `src/server/ServerConfig.luau`. Player saves go through `DataService` (ProfileStore, `DataService.get(player)` / `DataService.onLoaded`); nothing else opens a DataStore by name. The data shape is `src/server/DataTemplate.luau`.
- **Default:** in Studio with no override, the store is `<DataStoreName>_studio`, so a playtest never touches live data. Live servers always use `DataStoreName`; they ignore any override.
- **Per-run override (edit mode, before Play):** `TestTools.swapStore()` sets a fresh `DataStoreOverride` on ServerStorage. `TestTools.restoreStore()` clears it (end of every run).
- **Verify (in Play):** `eval_server_runtime` -> `return require(game.ServerScriptService.Server.Services.DataService).getStoreName()` must equal the name `swapStore()` returned, never the live name. If not, stop. The full call sequence is in `verify-game` sections 1, 2 and 5.
- A Rojo re-sync does **not** reset the override (Rojo does not manage ServerStorage attributes); call `TestTools.restoreStore()` so later sessions fall back to the `_studio` default.

## Dev hooks
`ServerScriptService.Server.DevHooks` (`src/server/DevHooks.luau`), Studio-only. The MCP's `eval_server_runtime` shares the game's require cache, so call it directly:

```lua
local DevHooks = require(game.ServerScriptService.Server.DevHooks)
return DevHooks.getState()            -- players, funnel timestamps, every provided state, hook names
-- DevHooks.call("skipTo", "Intermission"), DevHooks.call("setClock", 5), DevHooks.call("hold", true), DevHooks.call("spawnBots", 3)
```

Systems register hooks with `DevHooks.register(name, fn)`, state with `DevHooks.provideState(key, fn)`, and onboarding steps with `DevHooks.markFunnel(player, step)` (`joined` is recorded automatically; add `understoodGoal`, `firstCoreAction`, `firstReward` as the game builds them). A missing hook the tests need is a High bug.

## First-time-player pass criteria
Use the defaults in `testing-first-time-player` unless overridden here.
