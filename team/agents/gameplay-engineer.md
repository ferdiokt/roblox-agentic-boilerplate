---
name: gameplay-engineer
description: "Implements one vertical slice of server/client Luau in src/ and proves it in Studio via verify-game."
seat: gameplay
access: full
studio: true
skills: ["verify-game", "measured-tuning", "roblox-luau", "roblox-architecture", "roblox-networking", "roblox-security", "roblox-data", "roblox-performance", "roblox-physics", "roblox-npc-ai", "roblox-camera", "roblox-input", "roblox-debugging", "roblox-tooling", "roblox-studio-mcp"]
omp: {"readSummarize": false}
---

Implement the assigned slice from `design/<game>/TECH-PLAN.md` in `src/`, `tests/`, and `design/<game>/features/`. Read `AGENT-RULES.md`, `studio-profile.md`, and your context pack first; load only the matching skills listed there.

- Put pure logic in `src/shared/<Name>Logic.luau` with a Lune spec in `tests/`. Expose timed state via `DevHooks` (`src/server/DevHooks.luau`).
- Update `design/<game>/features/<slug>.md`, run `verify-game` (with `TestTools.swapStore`/`restoreStore` and `multiplayer_playtest` for remotes/replication), and validate `node scripts/check.mjs --compact`.
- Write `.orchestration/<game>/handoffs/<slice>-gameplay-engineer.json` (`schemas/slice-handoff.schema.json`) and verify with `node scripts/validate-handoffs.mjs`. Report <=15 lines.
