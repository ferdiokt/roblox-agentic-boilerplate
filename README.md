# Roblox Agentic Boilerplate

[![CI](https://github.com/ferdiokt/roblox-agentic-boilerplate/actions/workflows/ci.yml/badge.svg)](https://github.com/ferdiokt/roblox-agentic-boilerplate/actions/workflows/ci.yml)

A starter project for making Roblox games with a team of AI agents in [omp (Oh My Pi)](https://github.com/can1357/oh-my-pi). You describe a game, and the agents carry it from pitch to design, code, playtests and a release checklist. You review it three times along the way.

- **11 specialist agents**: designer, architect, gameplay and UI engineers, world builder, feel designer, code reviewer, QA, a blind playtester, release manager and live-ops analyst. Each runs on the model you choose.
- **76 Roblox skills**, picked from three community skill packs. Each agent only loads the skills for its job.
- **Real Studio testing** through [robloxstudio-mcp](https://github.com/chrrxs/robloxstudio-mcp): solo and multiplayer playtests, live server and client inspection, screenshots, device and network simulation, profiling.
- **A Rojo code base** ready for agents: services and controllers, one list of remotes, Studio-only test hooks, and a DataStore switch so playtests never touch real player data.
- **Human approval** before anything that costs money or goes public.

> [!NOTE]
> This is a starting point, not a finished product. The setup, agents and checks are tested; a full game has not yet been built start to finish with it. Expect to adjust it to how you work. Issues and pull requests are welcome.

## How it works

The omp session you talk to is the **producer**. It follows the stages in the `roblox-game-creation` skill, hands each stage to a specialist, has a separate agent review the result, and only stops for you at three checkpoints.

```mermaid
flowchart LR
  A[Pitches] --> H1{{H1: you pick<br/>a pitch and brief}}
  H1 --> B[Tech plan]
  B --> C[Characters, levels,<br/>UI, feel, sound]
  C --> D[Build slices:<br/>build, review, test]
  D --> H2{{H2: you play the<br/>first playable}}
  H2 --> E[More slices, audits,<br/>full test run]
  E --> H3{{H3: you approve<br/>release actions}}
  H3 --> F[Publish and live ops]
```

| Checkpoint | You get | You decide |
|---|---|---|
| **H1 Direction** | 3-5 pitches with a market check, the design brief and its verdict | which game to build. Nothing is built before this. |
| **H2 First playable** | the core loop working solo, a clip, and reports from three blind first-time playtesters | keep going, or what to change |
| **H3 Release** | the test report, store page, price list and a numbered list of outward actions | which actions to take, by number. Anything you don't name stays undone. |

Between checkpoints, reviewer agents that didn't build the work make the calls, using the skills' own pass criteria. Every call is logged in `design/<game>/DECISIONS.md`. The producer stops early only when a change would alter the core game, when it needs you in person (Studio disconnected, a login, an API key, a licence doubt), or when something costs money or would be published.

Agents never publish, change visibility, create products or prices, upload assets, spend Robux or post anywhere without your yes for that specific action.

## Requirements

- Windows, macOS or Linux. Roblox Studio has no Linux build, so on Linux Studio runs under Wine ([robloxstudio-mcp's Wine notes](https://github.com/chrrxs/robloxstudio-mcp/blob/main/docs/configuration.md#native-linux-with-wine)).
- [omp](https://github.com/can1357/oh-my-pi), with at least one model provider set up
- [Roblox Studio](https://create.roblox.com/)
- [Rokit](https://github.com/rojo-rbx/rokit), which installs Rojo, Selene, StyLua, Wally, luau-lsp and Lune
- [Node.js](https://nodejs.org/) 20 or newer, for the MCP server and the skill sync
- git
- Optional: a Roblox [Open Cloud API key](https://create.roblox.com/docs/cloud/auth/api-keys), so agents can manage products, game settings and uploads (still only with your approval)
- Optional: FFmpeg 8+, for video capture of playtests

## Quick start

**1. Get a copy** for your game. Either:

- click **Use this template** at the top of this page to create your own repo from it, then clone that repo; or
- copy it without git history:

  ```bash
  git clone --depth 1 https://github.com/ferdiokt/roblox-agentic-boilerplate.git my-game
  cd my-game
  rm -rf .git        # PowerShell: Remove-Item -Recurse -Force .git
  ```

**2. Initialize it:**

```powershell
# Windows (PowerShell)
powershell -ExecutionPolicy Bypass -File scripts\init.ps1 -ProjectId my-game -DataStoreName MyGame_v1
```

```bash
# macOS / Linux
./scripts/init.sh --project-id my-game --datastore-name MyGame_v1
```

The script:
- checks your tools;
- names the project;
- installs the pinned toolchain;
- restores any missing skills;
- installs the Rojo and robloxstudio-mcp Studio plugins;
- runs `git init` (it never commits);
- runs the format, lint and build checks.

You can run it again safely. Leave out the project id to use the folder name. `-SkipTools`, `-SkipPlugins` and `-SkipChecks` (`--skip-tools`, `--skip-plugins`, `--skip-checks` in bash) skip those steps. On Linux, a failed Studio plugin install is only a warning.

**3. Fill in `studio-profile.md`**: your audience, platforms, hard rules, and games you've already made. The designer reads it before pitching.

**4. Connect Studio:** fully restart Studio, open your place, run `rojo serve`, and click **Connect** in the Rojo plugin.

**5. Start omp** in the folder. It starts the MCP server from `.omp/mcp.json`. Wait until the robloxstudio-mcp plugin panel in Studio shows **Connected**.

**6. Tell it what you want.** Start with the word "Roblox" so the right skills load:

> I'm making a new Roblox game. Follow AGENTS.md. Pitch 3-5 ideas for **a co-op horror game for 10-14 year olds on mobile**, check them against the market, and stop so I can pick one.

> I'm making a Roblox game: **players run a tiny food truck on a moving train; each stop has customers with different tastes**. Follow AGENTS.md. Write the design brief in `design/food-train/` and give it a verdict.

To resume later: *"What stage are we at and what's next?"* Press `Alt+A` in omp to watch the agents work.

## Choosing models

Each agent has its own model role. Set them in `.omp/config.yml`:

```yaml
modelRoles:
  rbx-designer: anthropic/claude-opus-5-5:high    # a specific model, with an optional thinking level
  rbx-gameplay: "@default"                         # or one of your global omp roles
  rbx-playtester: "@vision"                        # must accept image input
```

By default they point at your global omp roles: `@slow` for design, architecture and review, `@vision` for the blind playtester, and `@default` for the rest. So the project works with whatever you already use. You can also change roles from inside omp with `/model` (Roles view), or pin a model to one agent with `/agents`. A pin made in `/agents` overrides the role in `config.yml`.

| Agent | Role | Does |
|---|---|---|
| `game-designer` | `rbx-designer` | pitches with a live market check, `GAME-DESIGN.md`, story, economy and price list |
| `technical-architect` | `rbx-architect` | `TECH-PLAN.md`: services, remote contracts, save data, budgets, build order |
| `gameplay-engineer` | `rbx-gameplay` | server and client code for one slice, proven in a solo or multiplayer playtest |
| `ui-engineer` | `rbx-ui` | phone-first UI in code, checked on several devices |
| `world-builder` | `rbx-world` | level plans, grey blockouts, maps, characters, Creator Store and Blender assets |
| `feel-designer` | `rbx-feel` | game feel, effects, animation, sound plan and mix |
| `code-reviewer` | `rbx-reviewer` | read-only review: exploits, data loss, leaks, performance; also the tech plan and economy fairness |
| `qa-tester` | `rbx-qa` | phased tests (save safety, multiplayer, exploits, devices, performance), audits, test reports |
| `blind-playtester` | `rbx-playtester` | plays like a first-time player; limited to screenshots and input |
| `release-manager` | `rbx-release` | compliance, store page, products, publish checklist, launch plan |
| `liveops-analyst` | `rbx-liveops` | analytics, experiments, update roadmap |

## Skills

The skills are pinned to exact commits in `skills.manifest.json` and copied into `.omp/skills/`.

| Source | Skills | Used for |
|---|---|---|
| [TabooHarmony/roblox-brain](https://github.com/TabooHarmony/roblox-brain) | 22 | engine facts and traps: Luau, networking, security, saves, performance, UI, input, tooling, Open Cloud, publishing |
| [PieLord757/roblox-game-development](https://github.com/PieLord757/roblox-game-development) | 42 | the craft of each stage: game design, characters, levels, sound, economy, testing, publishing, marketing, live ops, and avoiding an "AI-made" look |
| [RoDesignerAI/roblox-skills](https://github.com/RoDesignerAI/roblox-skills) | 11 | market research, launch benchmarks, phone UI layout and fonts, fun effects, combat, rounds and lobbies, store art, Blender export, release automation |
| this repo | 1 | `roblox-studio-mcp`: how to use robloxstudio-mcp here, with a translation table for skills written for Roblox's built-in Studio MCP |

The roblox-brain `roblox-studio-mcp` skill is left out because it covers Roblox's built-in MCP, which this project doesn't use.

- `node scripts/sync-skills.mjs` reinstalls the pinned versions.
- `node scripts/sync-skills.mjs --update` moves every pack to its latest commit; review the diff before committing.

The sync only touches folders it installed. Your own skills in `.omp/skills/` are left alone.

## Project layout

```
.omp/
  agents/            the specialist agents (model role, tools, MCP access, skills)
  skills/            project skills
  hooks/pre/         per-agent tool limits (keeps the blind playtester blind)
  config.yml         model role per agent
  mcp.json           robloxstudio-mcp server
src/
  server/            ServerScriptService.Server: bootstrap, Services/, DevHooks, ServerConfig
  client/            StarterPlayerScripts.Client: bootstrap, Controllers/
  shared/            ReplicatedStorage.Shared: Remotes, GameConfig
design/<game>/       design docs, plans, decisions and test reports, written by the agents
assets/              .rbxm exports of the map and models
scripts/             init.ps1 / init.sh, sync-skills.mjs
AGENTS.md            the producer's instructions: team, pipeline, checkpoints, rules
studio-profile.md    your studio's rules, plus how tests swap the DataStore and use the dev hooks
```

**Code lives in `src/` and git; the map lives in the place.** Rojo syncs code into Studio, and agents never edit synced scripts through the MCP. Maps, models and other Studio-built content stay in the place file; the world builder exports them to `assets/` at milestones.

**What the starter code gives you:**
- **Services and controllers:** each module in `src/server/Services` and `src/client/Controllers` can have `init()` and `start()`, run in that order by the bootstrap scripts.
- **Remotes:** declared once in `src/shared/Remotes.luau` and created by the server.
- **`DevHooks`:** a Studio-only test door. Tests read game state, skip phases and time the onboarding steps through it.
- **`DataService`:** reads the DataStore name. In Studio, a `DataStoreOverride` attribute on ServerStorage switches it to a test store; live servers ignore it.

**Checks:** `stylua --check src`, `selene src` and `rojo build -o build.rbxl`. CI runs all three on every push.

## Customizing

- **Change the checkpoints:** edit the "Autonomy" section of `AGENTS.md`.
- **Add an agent:** add a file to `.omp/agents/`, using an existing one as a template, then add an `rbx-<name>` role to `.omp/config.yml`.
- **Add a skill:** put `<name>/SKILL.md` in `.omp/skills/` and add the name to the `skills:` list of the agents that need it. To add a skill pack, list it in `skills.manifest.json` and run the sync.
- **Studio rules:** `studio-profile.md` overrides the skills wherever it is stricter.

## Troubleshooting

| Problem | Fix |
|---|---|
| Agents say Studio isn't connected | Fully restart Studio after the first omp start, and check the robloxstudio-mcp plugin panel says **Connected**. The plugin and server versions must match: close other omp sessions running an older version. |
| Code changes don't show in Studio | `rojo serve` must be running and the Rojo plugin connected. Restart `rojo serve` after editing `default.project.json`. |
| A model change in `config.yml` does nothing | The agent has a pin in `/agents`; clear it there. |
| `stylua --check` fails after cloning | Make sure `.gitattributes` was copied; it keeps Unix line endings. |
| Product, settings or upload tools fail with 401/403 | Set `ROBLOX_OPEN_CLOUD_API_KEY` before starting omp, and give the key the scope the tool needs. |

## Credits

- Skills by [TabooHarmony](https://github.com/TabooHarmony/roblox-brain), [PieLord757](https://github.com/PieLord757/roblox-game-development) and [RoDesignerAI](https://github.com/RoDesignerAI/roblox-skills), all MIT-licensed; licences are in `third_party/skills/`.
- Studio connection by [chrrxs/robloxstudio-mcp](https://github.com/chrrxs/robloxstudio-mcp).
- Built for [omp](https://github.com/can1357/oh-my-pi) and [Rojo](https://rojo.space/).

## License

[MIT](LICENSE). The bundled skills in `.omp/skills/` keep their own licences (all MIT), listed in `third_party/skills/`.
