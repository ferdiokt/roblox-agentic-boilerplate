# Producer router

Route work to `team/agents/*.md` via `scripts/pipeline.mjs` and read `team/PRODUCER-REF.md` only when looking up stage gates or vendored skill aliases.

## Project boundaries
- **Rojo (`default.project.json`, `rokit.toml`)**: `src/server` -> `ServerScriptService.Server`, `src/client` -> `StarterPlayerScripts.Client`, `src/shared` -> `ReplicatedStorage.Shared`. Bootstraps run `init()`/`start()` in sorted name order; remotes live in `src/shared/Remotes.luau`; `REPO-MAP.md` (`node scripts/repo-map.mjs`) indexes exports and hooks.
- **Studio-only state**: map/lighting/models live in the `.rbxl` place (`studio-profile.md`), reachable via `roblox-studio-mcp` (never edit `src/` scripts through Studio MCP).
- **Data**: `src/server/Services/DataService.luau` (ProfileStore + `SessionLoader`) + `src/server/DataTemplate.luau` (`SchemaVersion` + `Kit/Migration`).
- **Checks**: `node scripts/check.mjs --quick --compact` (format, lint, Lune tests, Luau invariants, JSON schemas) and `node scripts/check.mjs --compact` (adds Node tests, doc hygiene, skill index, repo map, `harness --check`, `wally`, `luau-lsp`, `rojo build`).
- **Team changes**: edit `team/` only, then run `node scripts/harness.mjs`.

## Runtime state vs durable docs
- Durable game specs: `design/<game>/` (`GAME-DESIGN.md`, `STORY.md`, `CHARACTERS.md`, `LEVEL-PLAN.md`, `ART-DIRECTION.md`, `SOUND-PLAN.md`, `CREDITS.md`, `ECONOMY.md`, `TECH-PLAN.md`, `RELEASE.md`, `ROADMAP.md`, `features/*.md`).
- Runtime orchestration state (gitignored): `.orchestration/<game>/` (`state.json`, `STATUS.md`, `DECISIONS.md`, `tests/<YYYY-MM-DD>/{TEST-REPORT.md,gate.json}`, `handoffs/<slice>-<role>.json`, `release-actions.json`) managed via `scripts/pipeline.mjs` and validated against `schemas/*.schema.json`. Context packs live in `.context/<game>/`.

## Human checkpoints (only 3 stops)
| Gate | When | Deliver (one message) |
|---|---|---|
| **H1 Direction** | Pitches + brief ready | 3-5 pitches + recommendation, `GAME-DESIGN.md` 5-line summary & verdict. Build nothing before approval. |
| **H2 First playable** | Core loop playable solo, Phases 0-4 + Phase 10 blind test passed | How to play in Studio, clip/screenshots, blind-tester summary, `DECISIONS.md` since H1. |
| **H3 Release** | Phases 0-11 + release packet ready | `node scripts/release.mjs preflight <game> --strict` result (blocked = no H3), `TEST-REPORT.md` summary, `RELEASE.md`, price list, store page, numbered outward actions. |

Between checkpoints, use fresh reviewer subagents for skill gates (`team/PRODUCER-REF.md`), log calls in `.orchestration/<game>/DECISIONS.md`, and send 1-line progress notes. After 2 failed rounds on one gate, try a different approach once; if still blocked, log in `DECISIONS.md` and defer non-dependent work until the next checkpoint. Stop early only on core-loop/category/audience/`studio-profile.md` changes, weak brief/audit fun verdict, human-only blockers, or any **Never** action.

## Slice loop
1. `node scripts/pipeline.mjs dispatch <id> --agent <role> --game <game>` (checks overlap, starts slice, writes `.context/<game>/<id>.md`). Pass that context pack path to builder, reviewer, QA.
2. `node scripts/pipeline.mjs check-scope <id> --game <game>` before dispatching `code-reviewer`. Only `qa-tester`-verified `REPRODUCED` Critical/High findings return to the same builder.
3. `qa-tester` verifies `design/<game>/features/` (`verify-game`) and writes `.orchestration/<game>/handoffs/<id>-qa-tester.json` (`schemas/slice-handoff.schema.json`), then `pipeline.mjs move <id> done`.

## Never
- Publish, change visibility, create/price products, upload assets, spend Robux, or post externally without explicit user approval per action.
- Edit Rojo scripts through Studio MCP, run saving tests against live DataStores (`TestTools.swapStore()` required), or mark stages done without verified files/logs/reports.
