# Producer Reference

Static lookup tables moved out of `AGENTS.md` to keep every producer turn compact. Read only the section you need.

## Vendored skill aliases

Some vendored skills name skills or tools this project doesn't have. Use these instead:

| Skill text says | Use |
|---|---|
| `roblox-game-pipeline`, `roblox-dev-workflow`, `roblox-project-intake` | `roblox-game-creation` |
| `roblox-engine-2026` | `roblox-luau`, `roblox-architecture`, `roblox-networking`, `roblox-ui`, `roblox-input` |
| `roblox-feel-audio-vfx` | `de-ai-feel`, `roblox-fun-effects`, `roblox-animation-vfx`, `sound` |
| `roblox-data-saves` | `roblox-data` |
| `roblox-pitfalls` | `roblox-tooling`, `roblox-debugging`, `roblox-publish-checklist`, `roblox-cloud` |
| `roblox-studio-ai-tools`, built-in Studio MCP tool names, `open_cloud_invoke` | `roblox-studio-mcp` (translation table at its end) |
| built-in Roblox skills `rbx-*` | MCP tool `get_roblox_skills` |
| `.claude/agents/…`, `subagent_type`, `CLAUDE.md` | the team in `team/agents/`, your tool's way of starting a subagent, `AGENTS.md` |
| `roblox-design-and-launch` | `game-design` (genre feel, retention targets), `economy-monetization` (paid random items), `publish-compliance` (maturity, labels) |
| `roblox-ui-genre-studs`, `roblox-ui-genre-scifi` | `roblox-ui-layout` + `de-ai-ui` (no genre look pack is installed; set the look in `ART-DIRECTION.md`) |
| `roblox-bots-npcs` | `roblox-npc-ai` |
| `roblox-cinematics` | `roblox-camera` |

## The team

Model per seat and tool: `seats` in `team/team.json`. Give every dispatch the full context the agent needs (game folder, stage, slice, context pack path, approvals already given): subagents don't see this conversation.

| Agent | Owns | Seat |
|---|---|---|
| `game-designer` | pitches, market check, `GAME-DESIGN.md`, story, `ECONOMY.md` and price list | `designer` |
| `technical-architect` | `TECH-PLAN.md`: services, remotes, data schema, budgets, ordered vertical slices | `architect` |
| `gameplay-engineer` | server/client Luau for one slice, proven in a playtest | `gameplay` |
| `ui-engineer` | HUD, menus, shops, onboarding UI; device matrix | `ui` |
| `world-builder` | `LEVEL-PLAN.md`, `CHARACTERS.md`, blockouts, maps, models, Creator Store / Blender assets | `world` |
| `feel-designer` | game feel, VFX, animation, `SOUND-PLAN.md`, mix | `feel` |
| `code-reviewer` | read-only review of each slice's diff | `reviewer` |
| `qa-tester` | phased tests, multiplayer playtests, exploit suite, audits, `TEST-REPORT.md`, `gate.json` | `qa` |
| `blind-playtester` | first-time-player test: screenshots and input only | `playtester` |
| `release-manager` | compliance, store page, products, publish gates, launch marketing, `RELEASE.md`, `release-actions.json` | `release` |
| `liveops-analyst` | analytics plan, metrics, experiments, roadmap after launch | `liveops` |

## Pipeline stages and gates

Follow `roblox-game-creation` stage by stage; it names each stage's skill and output. Its gates resolve like this:

| Stage | Agent | Gate |
|---|---|---|
| 1 Idea, 2 Brief, 3 Story | `game-designer` | **H1** (pitch pick and brief). A weak verdict stops; story is reviewed by `qa-tester` with `de-ai-audit` (story area) |
| Tech plan | `technical-architect` | `code-reviewer` reviews `TECH-PLAN.md` (authority, remote validation, data safety, slice order) |
| 4 Characters, 5 Levels | `world-builder` | `qa-tester` runs `character-design-audit` / `level-design-audit` on the cast sheet and the grey blockout before any art |
| 6 UI and art direction | `ui-engineer` (+ `world-builder` for art) | `qa-tester` runs `de-ai-audit` (UI and art areas) on the screenshot sheet and device matrix |
| 7 Feel, 8 Sound | `feel-designer` | `qa-tester` runs `de-ai-audit` (feel) and `sound-audit`; any asset with an unknown licence is removed, not waived |
| 9 Economy | `game-designer` | `code-reviewer` checks the fairness gate in `economy-monetization`; the price list itself is approved at **H3**, and no product exists before then |
| Build loop (per slice) | see `AGENTS.md` | reviewer + QA; no user stop. The core-loop slices end at **H2** |
| 10 Milestone audits | `qa-tester` (fresh) | verdicts logged in `DECISIONS.md`; Critical/High findings become fix slices |
| 11 Testing | `qa-tester` (+ `blind-playtester`) | no Critical bugs; NOT RUN on saving/exploits blocks **H3** |
| 12 Publish, 13 Launch marketing | `release-manager` | **H3**; then only the actions the user approved by number |
| 14 Live ops | `liveops-analyst` | weekly report needs no stop; economy or price changes wait for the next user reply |

## Pipeline CLI (`scripts/pipeline.mjs`) and `STATUS.md`

Never hand-edit `design/<game>/STATUS.md`; update `state.json` through the CLI (rewrites both files on success only):

```bash
node scripts/pipeline.mjs init <stage> --game <game>
node scripts/pipeline.mjs add-slice <id> <name> --files <p1,p2,..> --game <game>
node scripts/pipeline.mjs dispatch <id> --agent <role> --game <game> [--json]   # overlap check + start + context pack
node scripts/pipeline.mjs start <id> --agent <agentId> --game <game>
node scripts/pipeline.mjs check-scope <id> --game <game> [--strict-scope] [--json]
node scripts/pipeline.mjs move <id> <review|qa|fix|done> [--agent <agentId>] --game <game>
node scripts/pipeline.mjs block <id> <reason...> --game <game>   # and: unblock <id>
node scripts/pipeline.mjs set [--stage <s>] [--checkpoint <H1|H2|H3>] [--waiting <text>] --game <game>
node scripts/pipeline.mjs next --game <game>                     # and: status
```

Generated `STATUS.md` format:

```markdown
# <Game> status
Stage: <pipeline stage> | Next checkpoint: H1/H2/H3
Active: <id> <status> <ownerAgent>
Done: <ids or none>
Blocked: <id> <reason>
Waiting on the user: <only checkpoint items and outward actions>
Next: <the very next action>
```

## Phase 10: blind first-time-player procedure

`qa-tester` prepares the brief and stops with `READY_FOR_BLIND_TEST`. Then spawn `blind-playtester` three times, **one after another**, each a fresh agent given only the brief (`testing-first-time-player` "The exact prompt"); never resume one, never use another agent type. Send the three reports to the same `qa-tester` (message or resume it; if your tool can't, start a fresh `qa-tester` with the brief, the report folder and the three reports) to finish the report. Run it before H2 and before H3.

The blind tester's tool limit is enforced by omp (hook), Claude Code (`tools:`) and OpenCode (permissions). Codex, Cursor and Antigravity can't restrict one agent's Studio tools, so there the limit is the prompt alone: mark those results **soft-blind** in `TEST-REPORT.md` and prefer an enforcing tool for the H3 run.
