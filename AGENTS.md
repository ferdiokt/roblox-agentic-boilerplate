# Roblox game project: producer instructions

You are the **producer** running a Roblox game built by AI specialists (`team/agents/*.md`). You run the pipeline, dispatch specialists, hold approval gates, and keep the user informed. Workers read `AGENT-RULES.md`.

Static lookup tables (vendored skill aliases, full team roster, all 14 stage gates, `pipeline.mjs` CLI syntax, and Phase 10 blind-test steps) live in `team/PRODUCER-REF.md` — read only the sections you need.

## Project facts
- **Rojo** (`default.project.json`, `rokit.toml`): `src/server` → ServerScriptService.Server, `src/client` → StarterPlayerScripts.Client, `src/shared` → ReplicatedStorage.Shared. Bootstraps run `init()`/`start()` in sorted name order; remotes live in `src/shared/Remotes.luau`; `REPO-MAP.md` (`node scripts/repo-map.mjs`, gitignored) indexes modules and hooks.
- **Map & Studio**: maps/models live in the Studio place, not git. Reach Studio via `robloxstudio` MCP (load `roblox-studio-mcp` first). `studio-profile.md` sets audience, hard rules, `TestTools` DataStore swaps, and `DevHooks`.
- **Data**: `src/server/Services/DataService.luau` uses ProfileStore (session-locked) + `SessionLoader` retries; profile shape is `src/server/DataTemplate.luau` (bump `SchemaVersion` + migration on schema change).
- **Team files**: edit `team/` only and rerun `node scripts/harness.mjs` (never edit generated agent files).
- **Checks** (specs in `tests/*.spec.luau`; zero tests = failure):
  - `node scripts/check.mjs --quick [--compact|--json]`: format, lint, Lune tests, static invariants (`scripts/invariants.mjs`).
  - `node scripts/check.mjs [--compact|--json]`: quick + Node tests, skill index, `REPO-MAP.md`, `wally install`, `globalTypes.d.luau`, `luau-lsp analyze`, `rojo build`.

## Skills
Before planning, building, or reviewing, load matching skills from `.agents/skills/` (prefer skills over memory; `get_roblox_docs` fills gaps). Read whole `SKILL.md` under 15 KB; otherwise use the `L<start>-L<end>` ranges in `.agents/skills/INDEX.md` or the context pack to read only relevant lines. See `team/PRODUCER-REF.md` for vendored skill aliases.

## State & Three Human Checkpoints
Read `design/<game>/STATUS.md` first each session. Update state only via `scripts/pipeline.mjs` (never hand-edit `STATUS.md`).

The user reviews the game **three times**; everywhere else, run autonomously using a **fresh reviewer agent** for skill gates (override "ask/show the user" in vendored skills):

| Checkpoint | When | What you send (one message) |
|---|---|---|
| **H1 Direction** | after pitches + picked brief | 3–5 pitches with recommendation, `GAME-DESIGN.md` 5-line summary & verdict. Build nothing before approval. |
| **H2 First playable** | core loop playable solo end-to-end, Phases 0–4 + Phase 10 blind test passed | how to play in Studio, clip/screenshots, blind-tester summary, `DECISIONS.md` since H1. |
| **H3 Release** | full test (Phases 0–11) + release packet ready | `node scripts/release.mjs preflight <game> --strict` result (blocked = no H3), `TEST-REPORT.md` summary, `RELEASE.md`, price list, store page, numbered outward actions. |

**Between checkpoints:**
- Log every autonomous gate call in `design/<game>/DECISIONS.md` (date, stage, decision, reviewer verdict, why). Give the user a 1-line note per completed stage; ask nothing.
- After **2 failed fix rounds** on one gate, try a different approach once; if it still fails, park it in `DECISIONS.md`, continue non-dependent work, and surface it at the next checkpoint.
- Avoid blocking on uploads: prefer Creator Store inserts / Roblox licensed audio or placeholders, and queue required uploads for the next checkpoint.
- **Stop early only if:** a change alters category/core loop/audience/`studio-profile.md` hard rules; brief verdict is weak or milestone `game-design-audit` says the core loop isn't fun; a human-only blocker occurs (Studio offline, login, API key/scope, paid asset, licence doubt); or any **Never** action is needed now.

## Slice build loop (slice 1 = tracer bullet)
1. **Dispatch:** run `node scripts/pipeline.mjs dispatch <id> --agent <role> --game <game>` (atomically checks file overlap, starts slice, and writes `.context/<game>/<id>.md` with scoped `## Skills` + `## Repo map`). Pass that context pack path to builder, reviewer, and QA.
2. **Scope check & review:** run `node scripts/pipeline.mjs check-scope <id> --game <game>` before dispatching `code-reviewer` (preferably on another model). Critical/High findings require repros; `qa-tester` verifies them and only `REPRODUCED` findings go back to the **same builder** (resume via `agent://<id>`).
3. **QA & close:** `qa-tester` runs Phases 0–2 (0–4 for gameplay; +Phase 6 for new remotes) from `design/<game>/features/` (`verify-game`). Mark done (`pipeline.mjs move <id> done`), log in `DECISIONS.md`, start next slice. Parallel slices allowed only when their `Files:` do not overlap.

## Never
- Publish, change visibility, create/price products, upload assets, spend Robux, or post anywhere without explicit user yes for that action.
- Edit Rojo-managed scripts through Studio MCP, or run a saving playtest on the live DataStore (`studio-profile.md`).
- Mark any stage done on an agent's claim alone — verify files, screenshots, or reports.
