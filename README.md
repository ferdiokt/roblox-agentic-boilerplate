# Roblox agentic game boilerplate (omp)

A starting point for building a Roblox game with a team of [omp](https://github.com/can1357/oh-my-pi) agents, from idea to publishing and live ops. It includes:

- **11 specialist agents** (`.omp/agents/`), each on its own model.
- **76 project skills** (`.omp/skills/`), with each agent limited to the skills for its job.
- **Studio access** through [chrrxs/robloxstudio-mcp](https://github.com/chrrxs/robloxstudio-mcp), which can run multiplayer playtests.
- A **Rojo** code base with dev hooks and a test-safe DataStore switch.

## Setup

1. Install [Rokit](https://github.com/rojo-rbx/rokit), Node.js 20+, git, Roblox Studio and omp.
2. Copy this boilerplate into your project folder (everything except `.git`), then from that folder run:

   ```powershell
   powershell -ExecutionPolicy Bypass -File scripts\init.ps1                    # ProjectId = folder name
   powershell -ExecutionPolicy Bypass -File scripts\init.ps1 -ProjectId tower-heist -DataStoreName TowerHeist_v1
   ```

   It checks prerequisites, sets `ProjectId` and the Rojo project name (and `DataStoreName` if given), runs `rokit install`, reinstalls any missing vendored skills, installs the Rojo and robloxstudio-mcp Studio plugins, runs `git init` if needed (it never commits), and runs the format, lint and build checks. You can run it again safely. `-SkipTools`, `-SkipPlugins` and `-SkipChecks` skip those steps.
3. Fully restart Studio, open your place, run `rojo serve`, and connect the Rojo plugin.
4. Start `omp` in the folder. It starts the `robloxstudio` MCP from `.omp/mcp.json`; wait for the Studio plugin to show **Connected**.
5. Optional: for products, passes, experience settings and uploads, set `ROBLOX_OPEN_CLOUD_API_KEY` (plus `ROBLOX_CREATOR_GROUP_ID` or `ROBLOX_CREATOR_USER_ID`) in the environment you start omp from. Grant only the scopes you want agents to use.
6. Fill in the `TODO`s in `studio-profile.md`: audience, hard rules, and who you publish under.

Then tell omp what you want, for example: *"I'm making a Roblox game, give me pitches for a co-op horror game."* The main session acts as producer (`AGENTS.md`). It follows `roblox-game-creation` stage by stage and hands each stage to a specialist.

### How much you review

You're asked three times; everything in between is judged by fresh reviewer agents using the skills' own pass criteria:

1. **H1 Direction:** pick a pitch and approve its design brief. Nothing is built before this.
2. **H2 First playable:** the core loop works solo, has passed tests, and blind first-time players have tried it. You get a clip and their summary, then say keep going or what to change.
3. **H3 Release:** you get the test report, store page, price list and a numbered list of outward actions (publish, products, uploads). Approve them by number; anything you don't name stays undone.

Every call made for you in between is logged in `design/<game>/DECISIONS.md`. The producer stops early only if something would change the core game, needs you by nature (Studio disconnected, a missing API key, a licence doubt), or needs money or publishing. To change the checkpoints, edit the "Autonomy" section of `AGENTS.md`.

## Choosing a model per agent

Each agent asks for its own model role (`model: ["@rbx-<seat>", fallback]`). Set the roles in `.omp/config.yml`:

```yaml
modelRoles:
  rbx-designer: anthropic/claude-opus-5-5:high   # a concrete model, optionally with a thinking level
  rbx-gameplay: "@default"                        # or another role
  rbx-qa: openai-codex/gpt-6.2-sol:medium
```

The defaults point at omp's built-in roles (`@slow` for design, architecture and review; `@vision` for the blind playtester, which plays from screenshots; `@default` for everyone else). This means the project works with whatever models you have already set up. You can also change roles interactively with `/model` (Roles view), or pin a model to one agent with `/agents`.

| Agent | Role | Does |
|---|---|---|
| `game-designer` | `rbx-designer` | pitches with a live market check, `GAME-DESIGN.md`, story, economy and price list |
| `technical-architect` | `rbx-architect` | `TECH-PLAN.md`: services, remote contracts, data schema, budgets, vertical slices |
| `gameplay-engineer` | `rbx-gameplay` | server and client Luau for one slice, proven in a solo or multiplayer playtest |
| `ui-engineer` | `rbx-ui` | phone-first UI in code, checked with a device matrix |
| `world-builder` | `rbx-world` | level plans, blockouts, maps, characters, Creator Store and Blender assets |
| `feel-designer` | `rbx-feel` | game feel, VFX, animation, sound plan and mix |
| `code-reviewer` | `rbx-reviewer` | read-only review: exploits, data loss, leaks, performance |
| `qa-tester` | `rbx-qa` | phased tests (DataStore safety, multiplayer, exploits, devices, performance), audits, `TEST-REPORT.md` |
| `blind-playtester` | `rbx-playtester` | first-time player test; a hook (`.omp/hooks/pre/agent-tool-policy.ts`) limits it to screenshots and input |
| `release-manager` | `rbx-release` | compliance, store page, products, publish gates, launch plan |
| `liveops-analyst` | `rbx-liveops` | analytics, experiments, roadmap |

## Skills

Third-party skills are listed and pinned in `skills.manifest.json`. They are copied flat into `.omp/skills/`, because omp doesn't look for skills nested deeper.

| Source | Skills | Why it's here |
|---|---|---|
| [TabooHarmony/roblox-brain](https://github.com/TabooHarmony/roblox-brain) | 22 | Engine facts and traps: Luau, networking, security, data, performance, UI, input, tooling, Open Cloud, publish checklist. Its `roblox-studio-mcp` (for Roblox's built-in MCP) is replaced. |
| [PieLord757/roblox-game-development](https://github.com/PieLord757/roblox-game-development) | 42 | The craft and process for each stage: game design, de-AI quality, characters, levels, sound, economy, testing, publishing, marketing, live ops. Includes approval gates and is written for robloxstudio-mcp. |
| [RoDesignerAI/roblox-skills](https://github.com/RoDesignerAI/roblox-skills) | 11 | Covers what the other two lack: live market research, launch benchmarks, phone UI layout and typography, fun effects, combat, match flow, store art, Blender export, release automation. |
| this repo | 1 | `roblox-studio-mcp`: the chrrxs MCP workflow, plus a translation table for skills written for the built-in MCP. |

`node scripts/sync-skills.mjs` reinstalls the pinned versions. `node scripts/sync-skills.mjs --update` moves every source to its latest commit. Review the diff after an update. The sync only replaces folders it vendored; skills you write in `.omp/skills/` are never touched. Licenses are in `third_party/skills/`.

## Layout

```
.omp/
  agents/          specialist agents (model role, tools, MCP scope, skill allowlist)
  skills/          project skills (vendored + authored)
  hooks/pre/       per-agent tool policy (blind playtester)
  config.yml       model role per agent
  mcp.json         robloxstudio MCP
src/
  server/          ServerScriptService.Server: bootstrap, Services/, DevHooks, ServerConfig
  client/          StarterPlayerScripts.Client: bootstrap, Controllers/
  shared/          ReplicatedStorage.Shared: Remotes, GameConfig
design/<game>/     design docs, plans, test reports (written by the agents)
assets/            .rbxm exports of the map and models
AGENTS.md          producer instructions, team, pipeline, gates
studio-profile.md  your studio's rules; DataStore test switch and dev hooks
```

Checks: `stylua --check src`, `selene src`, `rojo build -o build.rbxl` (CI runs all three).
