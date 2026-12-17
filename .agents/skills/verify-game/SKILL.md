---
name: verify-game
description: "Use to prove a Roblox game mechanic works by driving the real game in Studio through robloxstudio-mcp, the way a player reaches it: health check, start, drive, evidence, cleanup. Also owns the game's feature map (design/<game>/features/), one file per mechanic saying how to reach it, drive it and what end state proves it. Use after building or changing a slice, in QA phases 2-3, and before calling any gameplay done."
---

# Verify the game

A claim that a mechanic works needs a run that drives it and evidence of the result. This skill is how any agent does that run in this project, and where the knowledge of *how to prove each mechanic* lives so the next agent doesn't rediscover it. Adapted from pstack's `create-verification-skill` (MIT, Lauren Tan) for Roblox Studio.

Tool names are plain (`execute_luau`); your coding agent prefixes them. Load `roblox-studio-mcp` for the tool details and `testing-run` for the full phased test.

## 1. Health check (read-only, first, and whenever anything looks off)

Answers one question: is this Studio worth driving? It changes nothing.

1. `get_connected_instances`. Pick the instance by place name; with more than one, pass `instance_id` on every call from here on. If the open Studio is another game, or the user's place and you only need to prove code: `rojo build -o <tmp>/scratch.rbxl`, then `manage_instance action=launch source=local_file` on it, and drive that instance instead (it needs the scaffolding below).
2. `solo_playtest action=status` (and `multiplayer_playtest status`). A session you didn't start is the user's: don't stop it, stop here.
3. `execute_luau` in edit. Require `TestTools` (`ServerScriptService.Server.TestTools`) and return its status plus the place id:

```lua
local TestTools = require(game:GetService("ServerScriptService").Server.TestTools)
local status = TestTools.status()
status.placeId = game.PlaceId
return status
```

| Field | Must be | If not |
|---|---|---|
| `projectId` | the `ProjectId` in `default.project.json` | wrong Studio or wrong place: stop |
| `hasDevHooks`, `hasServerPackages` | `true` | Rojo isn't synced (`rojo serve` + Connect) or `wally install` wasn't run. If `require` itself fails, the Rojo server tree is missing: same fix |
| `isRunning` | `false` | a playtest is running; if you didn't start it, stop here |
| `scaffold` | `true` if the place has no floor or spawn | call `TestTools.ensureScaffold()` (edit mode) |
| `storeName` / `override` | a `_test<unix>` name after `swapStore()` | see Start, steps 1-2. Never Play while `storeName` is the live name |
| `placeId` | non-zero for save tests | unpublished place: ProfileStore logs "Roblox API services unavailable - data will not be saved" and runs in memory. Loading still works; save checks are NOT RUN, say so |

4. **Your code is what's running:** `get_script_source` on one line you changed in this slice and compare it with the file. A stale sync makes every later result meaningless.

## 2. Start

Every `TestTools` setup call below runs in edit mode via `execute_luau` (`local TestTools = require(game:GetService("ServerScriptService").Server.TestTools)`); `swapStore`, `restoreStore`, `ensureScaffold` and `removeScaffold` assert if called during Play.

1. If `status().scaffold` is `false` and the place needs a floor or spawn, `TestTools.ensureScaffold()`.
2. `TestTools.swapStore()` and check the returned name contains `_test`. It is a fresh `<DataStoreName>_test<unix>` per run, so a stale `_studio` session lock from an earlier run can't block you. Call `status()` again: if `storeName` is still the live name, do not Play.
3. Start the playtest:

`solo_playtest action=start mode=play` (or `multiplayer_playtest` with 2+ clients for anything with remotes, replication or other players). Wait for one stop to finish before the next start; never send stop and start in parallel.

Ready means playable, checked on both sides before any action:
- **Server**: `DataService.getStoreName()` equals the name `swapStore()` returned, and the player's data loaded: `wait_until` = `#game:GetService("Players"):GetPlayers() > 0 and require(game.ServerScriptService.Server.Services.DataService).get(game:GetService("Players"):GetPlayers()[1]) ~= nil`.
- **Client**: the character is complete: `wait_until` = `game:GetService("Players").LocalPlayer.Character ~= nil and game:GetService("Players").LocalPlayer.Character:FindFirstChild("HumanoidRootPart") ~= nil`.

How the eval tools behave (each one cost a failed run to learn):
- `code` runs **before** `wait_until` is polled. Wait in one call, act in the next.
- `wait_until` is a single expression, not statements (`local …` fails to parse on the client).
- Never yield inside `code` (`WaitForChild`, `:Wait()`, `task.wait`): the call blocks for 25 s and the bridge reports a timeout. Poll with `wait_until` instead; keep values between calls in `_G.verify…`.
- A character with only `Humanoid`, `Health` and `Animate` has fallen out of the world: a place built straight from Rojo has no floor. In a scratch place, `TestTools.ensureScaffold()` in edit adds the floor and spawn; `removeScaffold()` removes them in cleanup.
- If the avatar fails to load in a local file (`rbxassetid://… failed due to: Asset type does not match`, character without body parts), set `StarterPlayer.LoadCharacterAppearance = false` in edit as scaffolding and restore it in cleanup.

## 3. Drive, the way a player reaches it

Follow the feature file's "How a player reaches it" exactly. Order of preference:
1. **The player's own input**: `simulate_keyboard_input` / `simulate_mouse_input` after a `capture_screenshot` (coordinates come from the screenshot). For walking: one `eval_client_runtime` call stores the start (`_G.verifyStart = root.Position`) and calls `Humanoid:MoveTo(target)`; the next call's `wait_until` checks the distance from `_G.verifyStart`.
2. **The same remote the UI fires**, with the same arguments, from `eval_client_runtime`. Never a server-side shortcut for the action under test: that skips the validation you are proving.
3. **DevHooks** (`skipTo`, `setClock`, `hold`, `spawnBots`) only for time and setup *around* the action, never for the action itself.

## 4. Evidence

Prove the action **and** the resulting state, not just a final screen:
- **Server truth**: `eval_server_runtime` reading `DevHooks.getState()` or `DataService.get(player)` before and after. Saved values are checked in the data, not on a label.
- **What the player sees**: `capture_screenshot` after the action (or `capture_video` for motion and feel).
- **Logs**: `get_runtime_logs` for every peer, filtered by `level`, not by text. Zero new game-script errors.
- **Side effects**: remotes fired, items granted, currency moved, other clients updated (multiplayer).

Save everything to `design/<game>/tests/<YYYY-MM-DD>/<feature>/` and name it in the report. A failed journey is reported as a failure with its reason; never weaken the journey or the assertion to make it pass.

## 5. Cleanup (every exit, including failures)

In this order:
1. Stop the sessions you started and `reset_simulation_state`. Wait for the stop to finish.
2. In edit mode, `TestTools.removeScaffold()`, then delete any temporary scripts and undo scaffolding settings (`LoadCharacterAppearance`).
3. In edit mode, `TestTools.restoreStore()` and check the returned name is the `_studio` default, not a `_test` name.
4. Confirm with `status()` (`override` is `nil`). If you ran a later Play, `DataService.getStoreName()` shows the restored name.
5. Close a Studio you launched with `manage_instance` (`close`).

Never stop or edit what you didn't start. Evidence files stay.

## The feature map: `design/<game>/features/`

One file per player-facing mechanic, plus `README.md` listing them with their slice and last verified date. Copy `feature-template.md` (next to this file). Each file answers, from the player's side: what it is, how a player reaches it, how to drive it here, what end state proves it, and the traps found so far.

Rules:
- **The builder writes or updates the feature file in the same change as the code.** A slice without its feature file isn't done; the code reviewer checks it.
- **A proof covers every entry point the file lists.** Proving one convenient path when the file names three is incomplete.
- **When a run shows the file is wrong** (a button moved, a remote was renamed), fix the file in the same run and say so in the report. A map that drifts from the game teaches the next agent wrong steps.
- QA phases 2-3 drive the core loop from these files; Phase 10's blind testers never see them.
