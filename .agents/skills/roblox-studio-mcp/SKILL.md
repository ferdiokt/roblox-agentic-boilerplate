---
name: roblox-studio-mcp
description: "Use when inspecting, running, playtesting, profiling or screenshotting the game in Roblox Studio through the robloxstudio MCP server (chrrxs/robloxstudio-mcp): solo and multiplayer playtests, live server/client eval, logs, device and network simulation, Creator Store assets, monetization and experience settings. Also translates tool names other skills use for Roblox's built-in Studio MCP (start_stop_play, open_cloud_invoke, script_grep, list_roblox_studios, rbx-* skills)."
---

# Roblox Studio MCP (chrrxs/robloxstudio-mcp)

This project talks to Studio through **`robloxstudio`** (`@chrrxs/robloxstudio-mcp`, defined once in `team/team.json`), not Roblox's built-in Studio MCP. This file uses the plain tool names; your coding agent prefixes them (`mcp__robloxstudio__capture_screenshot` in Claude Code, `mcp__robloxstudio_capture_screenshot` in omp, `robloxstudio_capture_screenshot` in OpenCode). The live tool list wins over this file. Bug-hunt method: `roblox-debugging`. Test process: `testing`.

## Setup

1. Your coding agent starts the server from the MCP config `scripts/harness.mjs` wrote for it (`npx -y @chrrxs/robloxstudio-mcp@<pinned> --auto-install-plugin`); the first start installs the Studio plugin.
2. Fully close and reopen Studio. The plugin panel must say **Connected**.
3. Plugin and server versions must match. After an upgrade: close every MCP client using the old version, restart, reopen Studio. `GET http://localhost:58741/health` shows the port owner's `serverVersion`.
4. Open Cloud tools (`manage_monetization`, `manage_experience`, `upload_asset`, place versions) need `ROBLOX_OPEN_CLOUD_API_KEY` in the environment your coding agent starts from. Give the key only the scopes an agent may use: the agent can use every one.

## Rojo owns the code

This is a Rojo project: `src/` on disk is the source of truth for every script.

- **Never** edit a Rojo-managed script with `set_script_source`, `edit_script_lines`, `insert_script_lines`, `delete_script_lines` or `find_and_replace_in_scripts`. The next sync overwrites it and git never sees it. Edit the file in `src/`.
- `rojo serve` must be running and the Studio Rojo plugin connected for disk edits to reach Studio. Before trusting a playtest, read back a value you just changed (`execute_luau` in edit, or `eval_server_runtime` in play).
- MCP is for what is **not** code: the scene, properties, attributes, Studio-built instances, playtests, runtime state, screenshots, profiling, assets.

## Pick the right Studio first

1. `get_connected_instances`: lists every connected Studio (`instance:…` IDs) and, during multiplayer tests, `multiplayerGroups` with role IDs (`…-server`, `…-client-1`).
2. Confirm it is this project: `execute_luau` → `return workspace:GetAttribute("ProjectId")` must equal the value in `default.project.json` (see `studio-profile.md`).
3. With more than one Studio open, pass `instance_id` on **every** call. Never guess.

## Tool map

| Need | Tool |
|---|---|
| Place identity, settings | `get_place_info` |
| Explore the tree | `get_project_structure`, `search_objects`, `get_instance_properties`, `get_attributes`, `selection` |
| Read or search scripts | `get_script_source`, `grep_scripts` |
| Change scene / properties | `set_properties` (atomic per instance), `execute_luau` (edit context, bulk or custom) |
| Run Luau in a running game | `eval_server_runtime`, `eval_client_runtime` (`code`, and/or `wait_until` condition, `timeout_s` ≤ 300) |
| Playtest | `solo_playtest` (`start`/`status`/`stop`, mode `play`/`run`), `multiplayer_playtest` (`start`/`status`/`add_players`/`leave_client`/`end`, `numPlayers` 1-8, `testArgs`) |
| Logs | `get_runtime_logs` (`instance_id` or `multiplayer_group_id`, `tail`, `filter`, cursors) |
| Trace without pausing | `breakpoints` (breakpoints/logpoints that record hits) |
| See it | `capture_screenshot` (frame, sequence, contact sheet), `capture_video` (motion; needs FFmpeg 8+ on Windows), `capture_device_matrix` (≤6 devices side by side) |
| Drive a player | `simulate_mouse_input`, `simulate_keyboard_input` |
| Devices and network | `set_device_simulator`, `get_device_simulator_state`, `set_network_profile`, `get_simulation_state`, `reset_simulation_state` |
| Performance | `capture_script_profiler` (`server` / `client-N`), `capture_micro_profiler`, `get_memory_breakdown`, `get_scene_analysis` |
| Creator Store | `search_assets`, `get_asset_details`, `get_asset_thumbnail`, `preview_asset`, `insert_asset` (strips scripts and package links before parenting) |
| Generate / import | `generate_model`, `import_rbxm`, `export_rbxm`, `upload_asset` |
| Money and settings | `manage_monetization`, `manage_experience` (Open Cloud key) |
| Studio processes | `manage_instance` (launch baseplate/local/published place, close, list revisions) |
| Long calls | `get_request_status` (a call that returned `state: "pending"` with a `requestId`) |
| Docs and Roblox skills | `get_roblox_docs` (engine/Luau reference), `get_roblox_skills` (Roblox's built-in `rbx-*` Assistant skills) |

## 1. Playtest loop

1. Name the question the playtest answers that reading code can't. Batch every runtime check for the change into one session.
2. Sync first (Rojo serve connected), then, before anything that saves, buys or exploits: switch to the test DataStore exactly as `studio-profile.md` says and verify it live.
3. Start:
   - Single player: `solo_playtest {action:"start"}`.
   - Anything touching remotes, replication, late joiners, trading, co-op, server authority: `multiplayer_playtest {action:"start", numPlayers:2}` (or more). Each peer is its own Studio process.
4. Wait on state, not time: `eval_server_runtime {wait_until:"<non-yielding condition>"}`. Every MCP call costs 1-3 s of game time; use the DevHooks module (`studio-profile.md`) for anything timed.
5. Act and assert with `eval_server_runtime` / `eval_client_runtime`. Unlike the built-in MCP, these share the game's **live require cache**: `require` of a started service returns the running one, so you can read its state directly.
6. Read `get_runtime_logs` for errors on every peer (`multiplayer_group_id` gives one log per peer).
7. End it: `solo_playtest {action:"stop"}` or `multiplayer_playtest {action:"end"}`. `end` reports `teardownConfirmed: true` only when no test window is left. A `start` that fails with `stale_test_windows` means windows from an earlier run are still open: `end` closes them.
8. Report what ran, what passed, the log tail, and what you could not verify.

`add_players` and `leave_client` cover late joiners and leavers mid-session. `testArgs` reaches every peer through `GetTestArgs`; `value` on `end` returns data to the edit process.

## 2. Open Cloud, assets and uploads

This MCP has **no `open_cloud_invoke`** and no keyless Studio token. Where another skill says "use the Studio MCP's `open_cloud_invoke`":

| Job | Here |
|---|---|
| Developer products, game passes | `manage_monetization`: new items stay off sale unless asked; a duplicate name is refused because Roblox can't delete them. Get the user's yes on names and prices first. |
| Title, description, devices, server size, private servers | `manage_experience`. It cannot change public/private visibility: that is the user's, in Creator Hub. |
| Upload an image, audio or mesh | `upload_asset` (owner from `ROBLOX_CREATOR_GROUP_ID` / `ROBLOX_CREATOR_USER_ID`). Uploads are permanent: confirm the file first. |
| Publish a place, restart servers, DataStore admin, badges, anything else | Open Cloud with an API key (`roblox-cloud`), `rojo upload`, or Studio **File → Publish** by the user. Publishing always needs the user's explicit yes (`publish`). |

A 401/403 means the key lacks the scope: ask the user to grant it. Never work around a permission.

## 3. Debugging and profiling

- Errors: `get_runtime_logs` per peer, then `breakpoints` logpoints on the suspect lines, then `eval_*_runtime` to read state at the moment of failure.
- CPU: `capture_script_profiler` on `server` or `client-N` during the slow moment; engine frame time: `capture_micro_profiler`.
- Memory and scene cost: `get_memory_breakdown` across peers, `get_scene_analysis`.
- Large generated Luau (big `execute_luau` payloads): follow the chunk-staging workflow in the server's `docs/large-inputs.md`; never blind-retry a mutation after a timeout. Read the target back first.

## 4. Shared Studio etiquette

- The Studio may be the user's, in use. Don't stop a playtest you didn't start.
- Hand back clean: stop sessions you started, `reset_simulation_state` (network and device), restore cameras, delete temporary scripts and instances, restore the real DataStore name.
- Screenshots of a minimized or covered Studio can be black or stale. Never report a missing element from a capture alone.

## Tool names used by other skills

Some installed skills were written for Roblox's built-in Studio MCP. Translate:

| Other skill says | Use |
|---|---|
| `list_roblox_studios`, `studio_id` | `get_connected_instances`, `instance_id` |
| `get_studio_state` | `solo_playtest` / `multiplayer_playtest` `status` |
| `start_stop_play` | `solo_playtest` / `multiplayer_playtest` |
| `execute_luau` with `Server` / `Client` | `eval_server_runtime` / `eval_client_runtime` |
| `get_console_output` | `get_runtime_logs` |
| `script_grep`, `script_search`, `script_read` | `grep_scripts`, `get_script_source` (code edits: files in `src/`) |
| `multi_edit` | edit the file in `src/` (Rojo) |
| `search_game_tree`, `inspect_instance` | `get_project_structure` / `search_objects`, `get_instance_properties` + `get_attributes` |
| `screen_capture`, `video_capture` | `capture_screenshot`, `capture_video` |
| `user_mouse_input`, `user_keyboard_input` | `simulate_mouse_input`, `simulate_keyboard_input` |
| `search_asset`, `insert_asset` | `search_assets` + `preview_asset`, `insert_asset` |
| `generate_mesh`, `generate_procedural_model` | `generate_model` |
| `open_cloud_invoke`, `upload_image` | §2 above |
| `http_get` on docs | `get_roblox_docs` |
| `list_roblox_skills`, `get_roblox_skill`, "built-in skill `rbx-…`" | `get_roblox_skills` |
| "No multi-client tool" | `multiplayer_playtest` exists here: use it |
| `character_navigation` | not available: `eval_client_runtime` with `Humanoid:MoveTo` (and `MoveToFinished`) walks the character |
| `generate_animation` | not available: use an existing animation asset or author one in Studio's Animation Editor; record the gap |
| `generate_material`, `generate_texture`, `generate_scene`, `wait_job_finished` | not available: `generate_model`, Creator Store assets, or Blender (`roblox-blender-export`) |
| `save_place` | not available: code is saved by git, the map by `export_rbxm` to `assets/`; ask the user to save the place in Studio at a checkpoint |
| `Roblox_Studio` server (`mcp__Roblox_Studio__…`) | the `robloxstudio` server; same translations as above |
| "load built-in skill `rbx-…` with the `skill` tool" | `get_roblox_skills` |
