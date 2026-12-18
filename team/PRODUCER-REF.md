# Producer Reference

Lookup tables moved out of `AGENTS.md`. Read only the section needed.

## Surviving vendored skill aliases
| Skill text says | Use |
|---|---|
| `roblox-engine-2026` | `roblox-luau`, `roblox-architecture`, `roblox-networking`, `roblox-ui`, `roblox-input` |
| `roblox-feel-audio-vfx` | `de-ai-feel`, `roblox-fun-effects`, `roblox-animation-vfx`, `sound` |
| `roblox-data-saves` | `roblox-data` |
| `roblox-pitfalls` | `roblox-tooling`, `roblox-debugging`, `roblox-publish-checklist`, `roblox-cloud` |
| `roblox-studio-ai-tools`, `open_cloud_invoke` | `roblox-studio-mcp` |
| built-in Roblox skills `rbx-*` | MCP tool `get_roblox_skills` |
| `.claude/agents/...`, `CLAUDE.md` | `team/agents/`, `AGENTS.md` |
| `roblox-design-and-launch` | `game-design`, `economy-monetization`, `publish-compliance` |
| `roblox-ui-genre-studs`, `roblox-ui-genre-scifi` | `roblox-ui` + `de-ai-ui` (`ART-DIRECTION.md`) |
| `roblox-bots-npcs` | `roblox-npc-ai` |
| `roblox-cinematics` | `roblox-camera` |

## Team roster (`team/team.json`)
| Agent | Owns | Seat |
|---|---|---|
| `game-designer` | Pitches, market check, `GAME-DESIGN.md`, `STORY.md`, `ECONOMY.md` | `designer` |
| `technical-architect` | `TECH-PLAN.md`, `Remotes.luau`, budgets, ordered slices | `architect` |
| `gameplay-engineer` | Server/client Luau slice + `features/*.md` + playtest proof | `gameplay` |
| `ui-engineer` | HUD, menus, shops, device matrix (`src/client/`) | `ui` |
| `world-builder` | `LEVEL-PLAN.md`, `CHARACTERS.md`, blockouts, Studio maps/assets | `world` |
| `feel-designer` | Core action feel, VFX, `SOUND-PLAN.md`, audio mix | `feel` |
| `code-reviewer` | Read-only diff, `TECH-PLAN.md`, and `ECONOMY.md` fairness review | `reviewer` |
| `qa-tester` | Phased testing, multiplayer/exploits, audits, `TEST-REPORT.md`, `gate.json` | `qa` |
| `blind-playtester` | Blind first-time-player test (screenshots + input only) | `playtester` |
| `release-manager` | Compliance, store page, `RELEASE.md`, `release-actions.json` | `release` |
| `liveops-analyst` | Analytics instrumentation, KPIs, experiments, `ROADMAP.md` | `liveops` |

## Stage gates (autonomous via fresh reviewers; stops only at H1, H2, H3)
| Stage | Agent | Gate |
|---|---|---|
| 1 Idea, 2 Brief, 3 Story | `game-designer` | **H1** (pitch + brief). Weak verdict stops; `qa-tester` runs `de-ai-audit` on story |
| Tech plan | `technical-architect` | `code-reviewer` verifies authority, validation, data safety, tracer slice 1 |
| 4 Characters, 5 Levels | `world-builder` | `qa-tester` runs `character-design-audit` / `level-design-audit` before art pass |
| 6 UI & art direction | `ui-engineer` + `world-builder` | `qa-tester` runs `de-ai-audit` (UI/art) on device matrix captures |
| 7 Feel, 8 Sound | `feel-designer` | `qa-tester` runs `de-ai-audit` (feel) and `sound-audit` (unknown license fails) |
| 9 Economy | `game-designer` | `code-reviewer` runs `economy-monetization` fairness gate; prices wait for **H3** |
| Build loop (per slice) | builder -> reviewer -> QA | `check-scope`, `code-reviewer`, `qa-tester` (`verify-game`), handoffs in `schemas/slice-handoff.schema.json` |
| 10 Milestone audits | `qa-tester` (fresh) | Logged in `.orchestration/<game>/DECISIONS.md`; Critical/High become fix slices |
| 11 Testing | `qa-tester` + `blind-playtester` | 0 open Critical; `savingTested` & `exploitsTested` true in `gate.json` for **H3** |
| 12 Publish, 13 Marketing | `release-manager` | **H3** (`release.mjs preflight <game> --strict`); run only user-approved numbered actions |
| 14 Live ops | `liveops-analyst` | Weekly report autonomous; economy/price updates wait for user |

## Pipeline CLI (`scripts/pipeline.mjs`)
Runtime state lives in `.orchestration/<game>/state.json` + generated `STATUS.md` (`schemas/pipeline-state.schema.json`); never hand-edit.
```bash
node scripts/pipeline.mjs init <stage> [--checkpoint <H1|H2|H3>] --game <game>
node scripts/pipeline.mjs add-slice <id> <name> --files <p1,p2,..> --game <game>
node scripts/pipeline.mjs dispatch <id> --agent <role> --game <game> [--json]
node scripts/pipeline.mjs check-scope <id> [--strict-scope] [--json] --game <game>
node scripts/pipeline.mjs move <id> <review|qa|fix|done> [--agent <agentId>] --game <game>
node scripts/pipeline.mjs block <id> <reason...> --game <game>   # or unblock <id>
node scripts/pipeline.mjs set [--stage <s>] [--checkpoint <H1|H2|H3>] [--waiting <text>] --game <game>
node scripts/pipeline.mjs next | status --game <game>
```

## Phase 10: blind first-time-player procedure
`qa-tester` writes `.orchestration/<game>/tests/<date>/blind-brief.md` and returns `READY_FOR_BLIND_TEST`. Spawn 3 fresh `blind-playtester` agents sequentially (`testing-first-time-player`), passing only the brief; send all 3 reports to `qa-tester` to finish `TEST-REPORT.md` + `gate.json`. Mark results **soft-blind** if the harness cannot hard-restrict Studio tools.
