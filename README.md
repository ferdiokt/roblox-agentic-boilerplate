# Roblox Agentic Boilerplate

[![CI](https://github.com/ferdiokt/roblox-agentic-boilerplate/actions/workflows/ci.yml/badge.svg)](https://github.com/ferdiokt/roblox-agentic-boilerplate/actions/workflows/ci.yml)

A starter project for making Roblox games with a team of AI agents, in the coding agent you already use: [Claude Code](https://code.claude.com), [Codex](https://developers.openai.com/codex), [Cursor](https://cursor.com), [Antigravity](https://antigravity.google), [omp](https://github.com/can1357/oh-my-pi) or [OpenCode](https://opencode.ai). You describe a game, and the agents carry it from pitch to design, code, playtests and a release checklist. You review it three times along the way.

- **11 specialist agents**: designer, architect, gameplay and UI engineers, world builder, feel designer, code reviewer, QA, a blind playtester, release manager and live-ops analyst. Each runs on the model you choose. They are defined once in `team/` and generated for each coding agent.
- **63 curated Roblox skills**: 60 pruned skills from three community packs plus 3 authored here, with slim trigger descriptions (`skills.overrides.json`) in the shared `.agents/skills/` format. Each agent receives only the skills its role needs. See [docs/context-audit-protocol.md](docs/context-audit-protocol.md), [docs/context-audit-report.md](docs/context-audit-report.md), and [docs/game-design-benchmarks.md](docs/game-design-benchmarks.md) for context-ablation docs and distilled game-design/UI/feel/monetization benchmarks.
- **Real Studio testing** through [robloxstudio-mcp](https://github.com/chrrxs/robloxstudio-mcp): solo and multiplayer playtests, live server and client inspection, screenshots, device and network simulation, profiling.
- **A Rojo code base** ready for agents: services and controllers, one list of remotes, session-locked saves with ProfileStore, Studio-only test hooks, a DataStore switch so playtests never touch real player data, unit tests and a strict type check in CI.
- **Human approval** before anything that costs money or goes public.

> [!NOTE]
> This is a starting point, not a finished product. The init scripts, generator and checks are tested, and Claude Code, Antigravity and omp were started in this repo and loaded all 11 agents, the skills and the Studio MCP. Codex, Cursor and OpenCode get generated files but haven't been started here yet, and a full game has not yet been built start to finish with it. Expect to adjust it to how you work. Issues and pull requests are welcome.

## How it works

The session you talk to is the **producer**. It follows the stages in `AGENTS.md` (stage gates in `team/PRODUCER-REF.md`), tracks them with `scripts/pipeline.mjs`, hands each stage to a specialist, has a separate agent review the result, and only stops for you at three checkpoints.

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

Between checkpoints, reviewer agents that didn't build the work make the calls, using the skills' own pass criteria. Every call is logged in `.orchestration/<game>/DECISIONS.md`. The producer stops early only when a change would alter the core game, when it needs you in person (Studio disconnected, a login, an API key, a licence doubt), or when something costs money or would be published.

Agents never publish, change visibility, create products or prices, upload assets, spend Robux or post anywhere without your yes for that specific action.

## Requirements

- Windows, macOS or Linux. Roblox Studio has no Linux build, so on Linux Studio runs under Wine ([robloxstudio-mcp's Wine notes](https://github.com/chrrxs/robloxstudio-mcp/blob/main/docs/configuration.md#native-linux-with-wine)).
- A coding agent with subagents: Claude Code, Codex, Cursor, Antigravity, omp or OpenCode (see [Supported coding agents](#supported-coding-agents))
- [Roblox Studio](https://create.roblox.com/)
- [Rokit](https://github.com/rojo-rbx/rokit), which installs Rojo, Selene, StyLua, Wally, luau-lsp and Lune
- [Node.js](https://nodejs.org/) 20 or newer, for the MCP server, the skill sync and the agent-file generator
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
powershell -ExecutionPolicy Bypass -File scripts\init.ps1 -ProjectId my-game -DataStoreName MyGame_v1 -Harness claude
```

```bash
# macOS / Linux
./scripts/init.sh --project-id my-game --datastore-name MyGame_v1 --harness claude
```

The script:
- checks your tools;
- names the project;
- installs the pinned toolchain, the Wally packages and the Roblox type definitions;
- restores any missing skills;
- writes the agent files for the coding agents you name (`claude`, `codex`, `cursor`, `antigravity`, `omp`, `opencode`, comma separated, or `all`; leave it out for all);
- installs the Rojo and robloxstudio-mcp Studio plugins;
- runs `git init` (it never commits);
- runs the format, lint, unit test, type and build checks.

You can run it again safely. Leave out the project id to use the folder name. `-SkipTools`, `-SkipPlugins` and `-SkipChecks` (`--skip-tools`, `--skip-plugins`, `--skip-checks` in bash) skip those steps, and `-CleanTemplate` (`--clean-template` in bash) strips boilerplate-only tests and docs (`scripts/clean-template.mjs`) when initializing a standalone game repo. On Linux, a failed Studio plugin install is only a warning.

**3. Fill in `studio-profile.md`**: your audience, platforms, hard rules, and games you've already made. The designer reads it before pitching.

**4. Connect Studio:** fully restart Studio, open your place, run `rojo serve`, and click **Connect** in the Rojo plugin.

**5. Start your coding agent** in the folder. It starts the robloxstudio MCP server from the config the init script wrote. Codex only reads project config once you trust the project. Wait until the robloxstudio-mcp plugin panel in Studio shows **Connected**.

**6. Tell it what you want.** Start with the word "Roblox" so the right skills load:

> I'm making a new Roblox game. Follow AGENTS.md. Pitch 3-5 ideas for **a co-op horror game for 10-14 year olds on mobile**, check them against the market, and stop so I can pick one.

> I'm making a Roblox game: **players run a tiny food truck on a moving train; each stop has customers with different tastes**. Follow AGENTS.md. Write the design brief in `design/food-train/` and give it a verdict.

To resume later: *"What stage are we at and what's next?"* The producer keeps `.orchestration/<game>/STATUS.md` current, so any session, in any of the supported tools, can pick up where the last one stopped.

## Supported coding agents

The team is written once, in a neutral format, and `node scripts/harness.mjs` turns it into each tool's own files. The init script runs it; run it again after you edit `team/`. The generated files are gitignored.

| | Claude Code | Codex | Cursor | Antigravity | omp | OpenCode |
|---|---|---|---|---|---|---|
| Instructions | `CLAUDE.md` → `AGENTS.md` | `AGENTS.md` | `AGENTS.md` | `AGENTS.md` | `AGENTS.md` | `AGENTS.md` |
| Agents | `.claude/agents/` | `.codex/agents/*.toml` | `.cursor/agents/` | `.agents/agents/` | `.omp/agents/` | `.opencode/agents/` |
| Skills | `.claude/skills/` (a copy) | `.agents/skills/` | `.agents/skills/` | `.agents/skills/` | `.agents/skills/` | `.agents/skills/` |
| Studio MCP | `.mcp.json` | `.codex/config.toml` | `.cursor/mcp.json` | `.agents/mcp_config.json` | `.omp/mcp.json` | `opencode.json` |
| Model per agent | yes | yes (effort) | yes | pro / flash | yes (roles) | yes |
| Blind tester limited to 3 tools | enforced | prompt only | prompt only | prompt only | enforced (hook) | enforced |
| Read-only reviewer | enforced | prompt only | enforced | prompt only | enforced | enforced |
| Started here and loaded the team | yes | not yet | not yet | yes | yes | not yet |

"Prompt only" means the tool can't take tools away from one subagent, so the agent is told not to use them. Blind tests run there are marked soft-blind; run the H3 one in an enforcing tool. On Windows the MCP config launches `npx` through `cmd /c`, which Claude Code and Codex need; regenerate on the machine you use.

## Choosing models

Each agent sits in a **seat** (`designer`, `gameplay`, `playtester`...). Set the model for each seat and tool in `team/team.json`, then run `node scripts/harness.mjs`:

```json
"designer": { "omp": "@slow", "claude": "opus", "codex": { "effort": "high" }, "cursor": "inherit", "antigravity": "pro", "opencode": "inherit" },
"playtester": { "omp": "@vision", "claude": "inherit", ... }
```

`inherit` uses the model of the session that starts the agent. By default design, architecture and review get the strongest tier (`opus`, `pro`, `@slow`, high effort) and the rest inherit. The blind playtester needs a model that reads images. In omp, a pin made in `/agents` overrides the seat.

| Agent | Seat | Does |
|---|---|---|
| `game-designer` | `designer` | pitches with a live market check, `GAME-DESIGN.md`, story, economy and price list |
| `technical-architect` | `architect` | `TECH-PLAN.md`: services, remote contracts, save data, budgets, build order |
| `gameplay-engineer` | `gameplay` | server and client code for one slice, proven in a solo or multiplayer playtest |
| `ui-engineer` | `ui` | phone-first UI in code, checked on several devices |
| `world-builder` | `world` | level plans, grey blockouts, maps, characters, Creator Store and Blender assets |
| `feel-designer` | `feel` | game feel, effects, animation, sound plan and mix |
| `code-reviewer` | `reviewer` | read-only review: exploits, data loss, leaks, performance; also the tech plan and economy fairness |
| `qa-tester` | `qa` | phased tests (save safety, multiplayer, exploits, devices, performance), audits, test reports |
| `blind-playtester` | `playtester` | plays like a first-time player; limited to screenshots and input |
| `release-manager` | `release` | compliance, store page, products, publish checklist, launch plan |
| `liveops-analyst` | `liveops` | analytics, experiments, update roadmap |

## Skills

The skills are pinned to exact commits in `skills.manifest.json` and copied into `.agents/skills/`, the folder Codex, Cursor, Antigravity, omp and OpenCode read. Claude Code gets a copy in `.claude/skills/` from the generator.

| Source | Skills | Used for |
|---|---|---|
| [TabooHarmony/roblox-brain](https://github.com/TabooHarmony/roblox-brain) | 21 | engine facts and traps: Luau, networking, security, saves, performance, UI, input, tooling, Open Cloud, publishing (`roblox-studio-mcp` and unused `roblox-npc-ai` excluded) |
| [PieLord757/roblox-game-development](https://github.com/PieLord757/roblox-game-development) | 34 | the craft of each stage: game design, characters, levels, sound, economy, testing, publishing, marketing, live ops, and avoiding an "AI-made" look |
| [RoDesignerAI/roblox-skills](https://github.com/RoDesignerAI/roblox-skills) | 5 | market research, launch benchmarks, UI typography, fun effects, Blender export |
| this repo | 3 | `roblox-studio-mcp`, `verify-game`, `measured-tuning` |

Redundant or conflicting vendored skills are excluded in `skills.manifest.json`, and `scripts/sync-skills.mjs` automatically applies `skills.overrides.json` so skill trigger descriptions stay within the token budget.

- `node scripts/sync-skills.mjs` reinstalls the pinned versions.
- `node scripts/sync-skills.mjs --update` moves every pack to its latest commit; review the diff before committing.
- `node scripts/sync-skills.mjs --outdated` lists packs with newer commits. A monthly workflow runs it and opens an issue when one is behind.

`.agents/skills/INDEX.md` lists every skill with its size and section line ranges (`L<start>-L<end>`); `node scripts/skill-index.mjs` regenerates it and the full check fails when it is stale.

The sync only touches folders it installed. Your own skills in `.agents/skills/` are left alone. Some vendored skills name skills or Studio tools this project doesn't have; the alias table in `team/PRODUCER-REF.md` and the translation table at the end of `roblox-studio-mcp` map them.

## Project layout

```
team/
  agents/            the specialist agents: seat, access, Studio or not, skills, prompt
  PRODUCER-REF.md    static producer lookup tables (skill aliases, stage gates, CLI syntax, Phase 10)
  team.json          model per seat and tool, the robloxstudio-mcp server (pinned)
.agents/skills/      skills, shared by every supported tool
  INDEX.md           every skill with its size and section line ranges (generated by scripts/skill-index.mjs)
.omp/hooks/pre/      omp's per-agent tool limit (keeps the blind playtester blind)
src/
  server/            ServerScriptService.Server: bootstrap, Services/, Kit/, DevHooks, SessionLoader, TestTools, ServerConfig
  client/            StarterPlayerScripts.Client: bootstrap, Controllers/, Kit/
  shared/            ReplicatedStorage.Shared: Remotes, GameConfig, Kit/
tests/               unit tests (*.spec.luau), run by Lune (.lune/test.luau)
design/<game>/       durable design specs, plans, feature maps, RELEASE.md, ROADMAP.md
.orchestration/      gitignored runtime pipeline state (state.json, STATUS.md, DECISIONS.md, tests/, handoffs/, release-actions.json)
schemas/             JSON schemas for pipeline state, QA gates, release actions, team config, and slice handoffs
.context/            slice context packs written by scripts/context.mjs (gitignored)
REPO-MAP.md          compact map of services, controllers, remotes, Kit and DevHooks (gitignored)
assets/              .rbxm exports of the map and models
scripts/
  init.ps1 / init.sh setup
  harness.mjs        generates each coding agent's files from team/
  sync-skills.mjs    installs the pinned skills and applies skills.overrides.json
  skill-index.mjs    writes and checks .agents/skills/INDEX.md
  check.mjs          the project checks (--quick or full; --compact or --json)
  invariants.mjs     static Luau invariants: strict mode, banned globals, DataStore/remote boundaries, client/server split, naming
  validate-handoffs.mjs validates JSON schemas and orchestration handoffs
  check-docs.mjs     anti-bloat doc check (unlinked docs/skills, tracked plans/screenshots, desc budget)
  measure-context.mjs reports per-file and per-role context token budgets
  repo-map.mjs       writes compact REPO-MAP.md from src/ (gitignored)
  new.mjs            generators: service, controller, remote, spec, feature, slice, vertical
  pipeline.mjs       the pipeline ledger (dispatch, check-scope, overlap-safe slices) in .orchestration/<game>/
  context.mjs        slice context packs (with scoped --agent skills)
  release.mjs        read-only release preflight (--strict for JSON gate files)
  clean-template.mjs strips boilerplate-only files for spawned game repos
AGENTS.md            the producer router: team, pipeline, checkpoints, rules
AGENT-RULES.md       the short worker router every specialist reads
studio-profile.md    your studio's rules, Studio-only state, DataStore swap, and DevHooks
skills.overrides.json slim trigger description overrides and byte budget for all surviving skills
```

**Code lives in `src/` and git; the map lives in the place.** Rojo syncs code into Studio, and agents never edit synced scripts through the MCP. Maps, models and other Studio-built content stay in the place file; the world builder exports them to `assets/` at milestones.

**What the starter code gives you:**
- **Services and controllers:** each module in `src/server/Services` and `src/client/Controllers` can have `init()` and `start()`, run in deterministic sorted name order by the bootstrap scripts.
- **Remotes:** declared once in `src/shared/Remotes.luau` (with strict `RemoteName` union updated by `new.mjs`) and created by the server.
- **`DevHooks` & `TestTools`:** Studio-only test doors (`setClock`, `advanceClock`, `resetClock` via `Kit/Clock`, plus `TestTools.runChecks` for one-shot batch assertions in `eval_server_runtime`).
- **`DataService`:** loads and saves each player's data with [ProfileStore](https://madstudioroblox.github.io/ProfileStore/) (session-locked, so a player in two servers can't duplicate items) and bounded retries via `SessionLoader`. The data shape is `src/server/DataTemplate.luau`; on load, migrations run before ProfileStore fills new template keys. In Studio the store defaults to `<DataStoreName>_studio`, so a playtest never touches live saves, and a non-empty `DataStoreOverride` attribute on ServerStorage (set by `TestTools.swapStore()` for a fresh store per run) takes its place; live servers always use `DataStoreName` and ignore the attribute.
- **Kit:** small tested helpers the agents reuse instead of rewriting them: `src/shared/Kit/` (`Validate`, `RateLimit`, `RemoteHandler`, `Ledger`, `Inventory`, `Migration`, `ReceiptLedger`, `RoundState`, `Clock`, `Rng`), `src/server/Kit/` (`Analytics`) and `src/client/Kit/` (`Ui`, `Audio`).
- **Unit tests:** `lune run test` runs `tests/*.spec.luau` outside Studio, with a small `describe`/`it`/`expect` helper.

**How agents prove their work:**
- **Feature map:** every player-facing mechanic gets a file in `design/<game>/features/` that says how a player reaches it, how to drive it through robloxstudio-mcp, and what end state proves it. The builder writes it in the same change as the code; QA drives the core loop from it. The `verify-game` skill holds the recipe: a read-only health check (right Studio, Rojo synced, test DataStore set), start, drive as a player, evidence, cleanup.
- **Only proven review findings block:** the code reviewer must attach a repro to every Critical or High finding (the exact remote call and the server value that shows the damage, or a failing test). QA runs it; findings that don't reproduce are logged, not fixed.
- **Numbers come with their method:** performance and other measured claims follow `measured-tuning`: a fixed recipe, repeats, what limits the number, one change per step, and what wasn't checked on a real phone.

**Generators:** `node scripts/new.mjs` creates boilerplate files and refuses to overwrite anything:
- `service <Name>` / `controller <Name>`: `src/server/Services/<Name>Service.luau` / `src/client/Controllers/<Name>Controller.luau` with `init`/`start`. Pass the name without the suffix: `service Collect` makes `CollectService.luau` (a name ending in the suffix is refused).
- `remote <Name> <event|unreliable|func>`: adds the definition after the sentinel comment in `src/shared/Remotes.luau`.
- `spec <src/path/Module.luau>`: a spec under `tests/` mirroring the module, with the require path filled in.
- `feature <game> <slug>` or `feature <slug> --game <game>`: `design/<game>/features/<slug>.md` from the `verify-game` template.
- `slice <game> <slug>` or `slice <slug> --game <game>`: appends the next numbered `### Slice N` to `design/<game>/TECH-PLAN.md`.
- `vertical <Name> [--game <game>]`: wires `src/shared/<Name>Logic.luau`, `tests/<Name>Logic.spec.luau`, `Remotes.luau` entry, `src/server/Services/<Name>Service.luau` (with `RemoteHandler` + `DataService`), `src/client/Controllers/<Name>Controller.luau`, and (with `--game`) its feature file and `TECH-PLAN.md` slice.

**Pipeline ledger:** `.orchestration/<game>/state.json` holds the stage, checkpoint and slices; `node scripts/pipeline.mjs` (`init`, `add-slice`, `dispatch`, `start`, `check-scope`, `move`, `block`, `set`, `next`, `status`) changes it and regenerates `.orchestration/<game>/STATUS.md`, so never edit `STATUS.md` by hand. `dispatch` atomically checks file overlap, starts the slice, and writes its context pack; `check-scope` verifies `git status` stays within the slice's `Files:`.

**Context packs:** `node scripts/context.mjs <game> <slice> [--agent <name>]` writes `.context/<game>/<slice>.md` from `TECH-PLAN.md` with a scoped `## Skills` list (with `L<start>-L<end>` section ranges for large skills), the compact `## Repo map`, and recent decisions, so a dispatch passes a path instead of pasted plan text.

**Release preflight:** `node scripts/release.mjs preflight <game> [--strict]` checks `.orchestration/<game>/state.json`, `default.project.json` placeholder `ProjectId`, `gate.json` (or `TEST-REPORT.md` fallback), and `release-actions.json` (or `RELEASE.md` fallback) and reports what blocks H3. Pass `--strict` to require structured JSON gates. It changes nothing.

**Checks:** `node scripts/check.mjs --quick [--compact|--json]` runs format, lint, Lune tests, static architecture invariants (`scripts/invariants.mjs`), and schema validation (`scripts/validate-handoffs.mjs`); `node scripts/check.mjs` adds doc hygiene (`scripts/check-docs.mjs`), Node script tests, skill-index check, `REPO-MAP.md` generation, `harness --check`, stale installs, `globalTypes.d.luau`, strict type check (`luau-lsp`) and `rojo build`. Agents run quick while iterating and the full check before finishing. CI runs the full check plus `harness --check` on every push and PR.

## Customizing

- **Change the checkpoints:** edit the "Human checkpoints" section of `AGENTS.md` and the stage gates in `team/PRODUCER-REF.md`.
- **Add or change an agent:** edit `team/agents/` (copy an existing file as a template; give it a seat from `team/team.json` or add one), then run `node scripts/harness.mjs`.
- **Add a skill:** put `<name>/SKILL.md` in `.agents/skills/`, add the name to the `skills:` list of the agents that need it, and rerun `node scripts/harness.mjs`. To add a skill pack, list it in `skills.manifest.json` and run the sync.
- **Add a Kit module:** put it in `src/shared/Kit/` (or the server or client Kit folder), write its `tests/<Module>.spec.luau` (`node scripts/new.mjs spec <path>` scaffolds one) and keep it `--!strict`.
- **Scaffold code and plans:** use `node scripts/new.mjs` (`service`, `controller`, `remote`, `spec`, `feature`, `slice`, `vertical`) instead of writing boilerplate by hand; services and controllers take the name without the suffix.
- **Track the pipeline:** change slices and stages through `node scripts/pipeline.mjs`, and hand each builder, reviewer and QA agent the path from `node scripts/context.mjs <game> <slice> [--agent <name>]`.
- **Skill index:** after adding or editing a skill run `node scripts/skill-index.mjs`; the full check fails while `.agents/skills/INDEX.md` is stale.
- **Agent files:** after editing `team/`, run `node scripts/harness.mjs`; `node scripts/harness.mjs --check` exits non-zero when the generated files have drifted from `team/`.
- **Studio rules:** `studio-profile.md` overrides the skills wherever it is stricter.

## Using it with pstack

If you already use [pstack](https://github.com/cursor/plugins/tree/main/pstack) for engineering work (Cursor, Claude Code, omp), you can keep it on for this project. Two rules keep them from getting in each other's way:

- **The producer runs the game, pstack runs the code.** Start game sessions with the producer instructions in `AGENTS.md`, not `/poteto-mode`: pstack's playbooks don't know the H1-H3 checkpoints, the design stages or Studio, and two orchestrators in one session fight over the todo list and the subagents. Use `/poteto-mode` (feature, bug fix, perf, refactoring playbooks) for engineering work inside a slice, or for repo work outside the game pipeline.
- **The design docs stay.** pstack prefers code over plans; a game still needs `GAME-DESIGN.md` and `TECH-PLAN.md`, because the fun can't be specified in code.

`verify-game`, the reviewer's repro rule and `measured-tuning` are game versions of pstack's `create-verification-skill`, `interrogate` and `hillclimb`/`explain-the-number`, written for Studio so they work in every supported coding agent, with or without pstack.

## Troubleshooting

| Problem | Fix |
|---|---|
| Agents say Studio isn't connected | Fully restart Studio after the first start of your coding agent, and check the robloxstudio-mcp plugin panel says **Connected**. The plugin and server versions must match: close other sessions running an older version. |
| Codex doesn't see the agents or the Studio MCP | Trust the project (Codex asks on first start; headless: `codex exec --trust`). Project config is ignored until you do. |
| The agents or MCP server are missing in a fresh clone | The generated files are gitignored: run `node scripts/harness.mjs` (or the init script). |
| `node scripts/harness.mjs --check` reports drift | The generated agent files no longer match `team/`: rerun `node scripts/harness.mjs`. |
| A check says `stylua`, `selene`, `lune`, `wally`, `rojo` or `luau-lsp` is missing | Run `rokit install` in the repo root. |
| The full check fails on a stale skill index | Run `node scripts/skill-index.mjs` and commit `.agents/skills/INDEX.md`. |
| The quick check fails on `invariants` | Fix the reported `file:line [rule]` violation (e.g. `strict-mode`, `no-legacy-globals`, `no-tick`, `no-raw-datastore`, `no-raw-remote-handler`, `remote-handler-validation`, `no-client-server-require`, `known-remote-name`, `remotes-union-sync`, `service-naming`, `pure-module-spec`; the full list is in `scripts/lib/invariants.mjs`). |
| Code changes don't show in Studio | `rojo serve` must be running and the Rojo plugin connected. Restart `rojo serve` after editing `default.project.json`. |
| A model change in `team/team.json` does nothing | Run `node scripts/harness.mjs`. In omp, also check the agent has no pin in `/agents`. |
| `stylua --check` fails after cloning | Make sure `.gitattributes` was copied; it keeps Unix line endings. |
| Product, settings or upload tools fail with 401/403 | Set `ROBLOX_OPEN_CLOUD_API_KEY` before starting your coding agent, and give the key the scope the tool needs. |

## Credits

- Skills by [TabooHarmony](https://github.com/TabooHarmony/roblox-brain), [PieLord757](https://github.com/PieLord757/roblox-game-development) and [RoDesignerAI](https://github.com/RoDesignerAI/roblox-skills), all MIT-licensed; licences are in `third_party/skills/`.
- Studio connection by [chrrxs/robloxstudio-mcp](https://github.com/chrrxs/robloxstudio-mcp).
- `verify-game`, `measured-tuning` and the reviewer's repro rule adapt ideas from [pstack](https://github.com/cursor/plugins/tree/main/pstack) by Lauren Tan (MIT; licence in `third_party/skills/pstack.LICENSE`).
- Built on [Rojo](https://rojo.space/), [ProfileStore](https://github.com/MadStudioRoblox/ProfileStore), [Replica](vendor/Replica/README.md) (Apache-2.0) and [Lune](https://lune-org.github.io/docs).

## License

[MIT](LICENSE). The bundled skills in `.agents/skills/` keep their own licences (all MIT), listed in `third_party/skills/`.
