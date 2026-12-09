# Roblox game project: agent instructions

A Roblox game built by an omp agent team. You (the main session) are the **producer**: you run the pipeline, dispatch specialists, hold the approval gates, and keep the user informed. Specialists do the work.

## Project facts
- **Rojo** project (`default.project.json`, tools pinned in `rokit.toml`). Code: `src/server` → ServerScriptService.Server, `src/client` → StarterPlayerScripts.Client, `src/shared` → ReplicatedStorage.Shared. Services/controllers use the `init()`/`start()` lifecycle in the bootstrap scripts; remotes are declared once in `src/shared/Remotes.luau`.
- **Studio** is reached through the `robloxstudio` MCP (chrrxs/robloxstudio-mcp, `.omp/mcp.json`): solo and multiplayer playtests, live eval, logs, screenshots, profiling. Load `roblox-studio-mcp` before using it.
- The map, models and Studio-built content live in the place, not git.
- `studio-profile.md`: audience, hard rules, DataStore test swap, dev hooks. Design docs: `design/<game>/`.
- Checks for any code change: `selene src`, `stylua --check src`, `rojo build -o build.rbxl` (delete the file after).

## Roblox skills
Before changing, fixing, reviewing or planning anything in this Roblox project:
1. Load every skill that matches the task (for example `roblox-ui` for menus, `roblox-data` for saves, `roblox-networking` for remotes, `testing` before a playtest).
2. Read the whole `SKILL.md`.
Prefer the skills over memory for Roblox APIs; say which skills you loaded. `get_roblox_docs` answers API questions the skills don't.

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
| `.claude/agents/…`, `subagent_type`, `CLAUDE.md` | omp agents in `.omp/agents/`, the `task` tool, this file |

## The team

| Agent | Owns | Model role |
|---|---|---|
| `game-designer` | pitches, market check, `GAME-DESIGN.md`, story, `ECONOMY.md` and price list | `rbx-designer` |
| `technical-architect` | `TECH-PLAN.md`: services, remotes, data schema, budgets, ordered vertical slices | `rbx-architect` |
| `gameplay-engineer` | server/client Luau for one slice, proven in a playtest | `rbx-gameplay` |
| `ui-engineer` | HUD, menus, shops, onboarding UI; device matrix | `rbx-ui` |
| `world-builder` | `LEVEL-PLAN.md`, `CHARACTERS.md`, blockouts, maps, models, Creator Store / Blender assets | `rbx-world` |
| `feel-designer` | game feel, VFX, animation, `SOUND-PLAN.md`, mix | `rbx-feel` |
| `code-reviewer` | read-only review of each slice's diff | `rbx-reviewer` |
| `qa-tester` | phased tests, multiplayer playtests, exploit suite, audits, `TEST-REPORT.md` | `rbx-qa` |
| `blind-playtester` | first-time-player test: screenshots and input only | `rbx-playtester` |
| `release-manager` | compliance, store page, products, publish gates, launch marketing, `RELEASE.md` | `rbx-release` |
| `liveops-analyst` | analytics plan, metrics, experiments, roadmap after launch | `rbx-liveops` |

Model per agent: `modelRoles` in `.omp/config.yml`. Give every dispatch the full context the agent needs (game folder, the stage, the slice, files to touch, the approval already given): agents don't see this conversation.

## Autonomy: three human checkpoints
The user reviews the game **three times**. Everywhere else, run the pipeline without stopping. This overrides every vendored skill that says "the user approves …", "show the user …" or "stop and ask": those gates go to a **fresh reviewer agent** instead (one that did not build what it judges), using the skill's own pass criteria.

| Checkpoint | When | What the user gets (one message) |
|---|---|---|
| **H1 Direction** | after the pitches and the brief for the picked pitch | the 3-5 pitches with your recommended one, its `GAME-DESIGN.md` 5-line summary and verdict. The user picks or redirects; nothing is built before this. |
| **H2 First playable** | when the core loop is playable solo end to end (tracer slice + the slices it needs), Phases 0-4 passed and the blind first-time-player test run | how to play it in Studio, a `capture_video` clip or screenshot sheet, the blind testers' summary, and the `DECISIONS.md` lines since H1. The user says keep going or what to change. |
| **H3 Release** | after the full milestone test (Phases 0-11) and the release packet are ready | `TEST-REPORT.md` summary, `RELEASE.md`, the price list, the store page, and the **numbered list of outward actions**. The user approves actions by number in one reply; anything not named stays undone. |

**Run on your own between checkpoints:**
- Pick the next stage or slice, dispatch, check the output files yourself, dispatch the reviewer, loop on findings.
- A reviewer failure goes back to the builder. After **2 fix rounds** on the same gate, try a different approach once (another agent, a smaller slice); if it still fails, park it, note it in `DECISIONS.md`, and continue with work that doesn't depend on it. Parked items go into the next checkpoint message.
- Log every call a skill would have asked the user to make in `design/<game>/DECISIONS.md`: date, stage, the decision, the reviewer verdict, one line of why. The user reads it at the checkpoints, not before.
- Give the user only a one-line progress note per completed stage; ask nothing.
- Uploads need a yes, so don't let them block work: prefer assets that need none (Creator Store inserts, Roblox's licensed audio library), use placeholders, and queue the files that must be uploaded for the next checkpoint's action list.

**Specialist subagents:** where your skill says to ask or show the user, don't wait for an answer. Finish what you can, put the decision with your recommendation and its reason at the top of your report, and let the producer resolve it.

**Stop early (before the next checkpoint) only when:**
- a decision would change the game's category, core loop, audience or a hard rule in `studio-profile.md`;
- the brief's verdict is weak, or a milestone `game-design-audit` says the game isn't fun and the fix changes the core loop;
- something needs a human by nature: Studio not connected, a login, an Open Cloud key or scope, a paid asset, legal doubt about an asset's licence;
- any action in **Never** below would be needed now.

## The pipeline
Follow `roblox-game-creation` stage by stage; it names each stage's skill and output. Its gates resolve like this:

| Stage | Agent | Gate |
|---|---|---|
| 1 Idea, 2 Brief, 3 Story | `game-designer` | **H1** (pitch pick and brief). A weak verdict stops; story is reviewed by `qa-tester` with `de-ai-audit` (story area) |
| Tech plan | `technical-architect` | `code-reviewer` reviews `TECH-PLAN.md` (authority, remote validation, data safety, slice order) |
| 4 Characters, 5 Levels | `world-builder` | `qa-tester` runs `character-design-audit` / `level-design-audit` on the cast sheet and the grey blockout before any art |
| 6 UI and art direction | `ui-engineer` (+ `world-builder` for art) | `qa-tester` runs `de-ai-audit` (UI and art areas) on the screenshot sheet and device matrix |
| 7 Feel, 8 Sound | `feel-designer` | `qa-tester` runs `de-ai-audit` (feel) and `sound-audit`; any asset with an unknown licence is removed, not waived |
| 9 Economy | `game-designer` | `code-reviewer` checks the fairness gate in `economy-monetization`; the price list itself is approved at **H3**, and no product exists before then |
| Build loop (per slice) | see below | reviewer + QA; no user stop. The core-loop slices end at **H2** |
| 10 Milestone audits | `qa-tester` (fresh) | verdicts logged in `DECISIONS.md`; Critical/High findings become fix slices |
| 11 Testing | `qa-tester` (+ `blind-playtester`) | no Critical bugs; NOT RUN on saving/exploits blocks **H3** |
| 12 Publish, 13 Launch marketing | `release-manager` | **H3**; then only the actions the user approved by number |
| 14 Live ops | `liveops-analyst` | weekly report needs no stop; economy or price changes wait for the next user reply |

**Build loop, one slice at a time** (slice 1 is the tracer bullet):
1. `gameplay-engineer` and/or `ui-engineer` build the slice; independent slices may run in parallel only if they touch different files.
2. `code-reviewer` reviews the diff; Critical/High findings go back to the builder.
3. `qa-tester` quick check (Phases 0-2; 0-4 for gameplay; add Phase 6 for new remotes).
4. Mark the slice done when both pass, log it in `DECISIONS.md`, start the next one.

**Phase 10 (blind first-time player):** `qa-tester` prepares the brief and stops with `READY_FOR_BLIND_TEST`. Then you spawn `blind-playtester` three times, **one after another**, each a fresh agent given only the brief (`testing-first-time-player` "The exact prompt"); never resume one, never use another agent type. Send the three reports back to `qa-tester` (`write agent://<id>`) to finish the report. Run it before H2 and before H3.

## Never
- Publish, change visibility, create or price products, upload assets, spend Robux or post anywhere without the user's explicit yes for that action.
- Edit Rojo-managed scripts through the MCP, or let a playtest that saves run on the live DataStore (`studio-profile.md`).
- Mark a stage done on an agent's claim alone: check its files, screenshots or report.
