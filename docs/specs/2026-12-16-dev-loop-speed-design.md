# Developer-loop speed design

Date: 2026-12-16
Status: proposed (awaiting approval with its implementation plan)

## Intent

Make this boilerplate dramatically faster at **developing Roblox games with agents** — shorter wall-clock time and lower token spend from a fresh clone to the first playable (H2) and per proven slice — without lowering correctness, security, data-safety or approval gates.

The user confirmed "faster" means developer throughput, not game runtime performance, and approved the phase order below.

"1000x faster" is treated as a direction, not a literal target: the plan defines baseline metrics and measures each phase against them.

## Why now

The repo is a complete agent team, 78 skills, Studio MCP wiring, a Rojo codebase, checks and a three-checkpoint pipeline. What slows actual game building is the cost between those pieces:

- **Studio verification is hand-rolled on every run.** `verify-game` documents failure modes learned the hard way (25 s eval timeouts when code yields, stale Rojo sync, scratch places with no floor, avatar fallback, test-DataStore swap/verify/restore). Every agent re-executes a multi-call MCP recipe and can fail in the same ways.
- **Project checks are six commands duplicated in `AGENTS.md`, `scripts/init.sh` and CI**, run serially, with no quick/full split and cacheable downloads/installs repeated.
- **Every dispatched agent cold-starts on large context.** Workers read `AGENTS.md` + `studio-profile.md` + 4–10 whole skills (several are 45–115 KB), with no per-slice context pack and no reuse of a builder for fix rounds.
- **Every game rebuilds the basics.** `src/` holds only bootstrap, remotes, `DataService` and `DevHooks`; there is no tested UI, interaction, currency/inventory, shop, round or onboarding building block, and no scaffold generator. README notes no full game has been built start-to-finish.
- **Pipeline state is hand-maintained and serial.** `STATUS.md`, `DECISIONS.md`, feature files and dispatch prompts are written by hand; slices run one at a time.

## Goals

- **G1** One deterministic local check command (`scripts/check.mjs`) with `--quick` and full profiles, used by agents, init and CI.
- **G2** One reusable, low-round-trip Studio verification path: project-side test helpers, a safe Studio test-store default, explicit ready/failure signals, and a rewritten `verify-game` recipe.
- **G3** Lower per-dispatch context cost: short worker rules, a generated skill index with section-aware loading guidance, per-slice context packs, and builder reuse for fix rounds.
- **G4** A tested accelerator kit shipped in-repo, deterministic file generators, and one minimal reference vertical slice that proves the kit and the loop.
- **G5** A scripted pipeline ledger, safe parallel slices, and approval-checked release commands.
- **G6** Baseline metrics before any change and after each phase, so speedups are measured rather than claimed.

## Non-goals

- Game runtime performance (FPS, instance count, network volume) — out of scope.
- Replacing Rojo, Wally, Rokit, Lune, luau-lsp or `robloxstudio-mcp`.
- Weakening reviewer/QA gates, blind-test rules, or the three human checkpoints (H1–H3).
- Editing vendored skills (they stay pinned in `skills.manifest.json`); only routing/index/overrides are added.
- Emulating the Roblox engine in Lune; pure-logic tests remain the outside-Studio test layer.
- Dropping support for any of the six coding agents.
- Hosted services, paid infrastructure or new runtime dependencies. Scripts use Node 20 standard library plus the already-pinned toolchain.

## Anti-goals

- Speed gained by skipping verification, trusting agent claims, or loosening "only reproduced findings block".
- A framework heavy enough to force games into one genre.
- Generated files or duplicated config that drift from their source of truth.

## Constraints

- Cross-platform: Windows (PowerShell and bash), macOS and Linux. New scripts are Node 20 ESM for one implementation.
- Hard rules in `studio-profile.md` stay: game code in `src/` + git and never edited through MCP; valuable state server-authoritative; nothing published, uploaded, priced or spent without the user's explicit yes; playtests never touch a live DataStore.
- `team/` remains the single source of agent definitions; generated harness files stay gitignored and are produced by `scripts/harness.mjs`.
- The generated agent prompts are produced by `scripts/harness.mjs`; edit `team/agents/*.md`, never the generated files.

## Approaches considered

- **A — Inner-loop automation first.** Remove the repeated manual work in checks, Studio verification and init; measure failures and wall-clock. Fast to ship and helps every existing workflow, but does not reduce how much is rebuilt per game.
- **B — Kit and reference slice first.** Ship tested reusable modules, generators and a golden slice. Largest long-term leverage on new-feature time, but needs a validated inner loop and a baseline to prove it.
- **C — Orchestration and parallel pipeline first.** Script the stage/slice ledger, run slices concurrently, pipeline builder/reviewer/QA. Highest raw throughput ceiling, but risky before the gates it relies on are fast and deterministic.

**Chosen: phased A → context → B → C (Phases 0–4).** Phase 1 makes every run cheaper and removes repeatable failures; Phase 2 cuts per-dispatch cost; Phase 3 attacks the rebuild-the-basics multiplier; Phase 4 raises throughput on top of measured, deterministic gates.

## Design

### Phase 0 — Baseline and success metrics

Define and record, in `docs/benchmarks/2026-12-16-baseline.md`:

- time from initialized template to H2 on the reference workload (`design/reference/` — a minimal one-screen "collect → currency → HUD → save" slice);
- median wall-clock and token spend per slice (build + review + QA) and per stage;
- Studio MCP call count and failed playtest runs per slice;
- project-check wall-clock (quick and full);
- escaped Critical/High defects found after the slice gate.

**Benchmark protocol (fixed):**

- **Harness:** omp with the default `team/team.json` seats. Token counts come from omp session transcripts (input + output tokens per dispatch); wall-clock and MCP call counts are recorded by the producer with timestamps. Other coding agents are not part of the measured comparison; the workflow improvements still apply there.
- **Reference workload exemption:** the reference slice is test infrastructure, not a user's game. It is exempt from the H1 checkpoint and assigned no pitch/brief; Phase 0 builds it only on a throwaway clone/branch and merges none of that implementation, only the recorded numbers. `design/reference/` from Phase 3 is the reference fixture, not a product.
- **Clock scope for the full H2 measurement:** initialized template → project checks green → slice built, reviewed and fixed → QA phases 0–4 → three blind-player runs → H2 report ready. User wait time between checkpoints is excluded. Baseline and the Phase 3 repeat use the same scope.
- **Phase-boundary measurements:** after Phases 1, 2 and 4, record delta-only metrics that the phase plausibly moved: check wall-clock (quick and full) and one fixed repo-level factory dispatch (create one service, one controller, one remote and one feature file using the workflow available at that point; wall-clock and tokens) on a throwaway clone. After Phase 4, also record verify-game MCP call count and failed runs on the reference slice. A full H2 measurement happens at baseline and after Phase 3.
- **Go/no-go:** reports are informational and do not add user checkpoints between phases. A regression in a primary metric (check wall-clock, failed playtest runs, failed verify runs, or escaped Critical/High defects) blocks starting the next phase until fixed or explicitly logged in `DECISIONS.md` with its reason. Late phases are not built on top of a measured regression.
- The baseline is captured on the current code before Phase 1 lands; reports append to `docs/benchmarks/`.

### Phase 1 — One-command inner loop and Studio verification

**Check runner.** `scripts/check.mjs` (Node 20, no dependencies):

- `node scripts/check.mjs --quick`: format, lint, unit tests, script tests and the skill-index check.
- `node scripts/check.mjs`: all of quick plus Wally install (skipped when `wally.lock` and installed package state are unchanged), Roblox type definitions (re-downloaded only when the pinned `luau-lsp` version in `rokit.toml` changes, tracked by a stamp file), sourcemap + `luau-lsp analyze`, and `rojo build` (temp output deleted).
- Independent steps run concurrently; output is buffered per step and printed in a fixed order; any failure exits non-zero. Missing tools report the exact install hint from `rokit.toml`.
- `AGENTS.md`, `team/agents/*.md`, `scripts/init.sh`, `scripts/init.ps1` and `.github/workflows/ci.yml` all call this one command instead of listing six.

**Studio verification path.**

- Add `src/server/TestTools.luau` (Rojo-managed, server-side, callable from edit-mode `execute_luau` and play-mode `eval_server_runtime`):
  - `status()`: one call returning `projectId`, `isStudio`, `storeName` (effective), `override`, `hasDevHooks`, `hasServerPackages`, `scaffold` (present or not).
  - `swapStore()` / `restoreStore()`: set/clear the `DataStoreOverride` with a per-run test name; `restoreStore()` returns the effective name for the caller to assert. Both are **edit-mode only** (before Play): `DataService.init()` fixes the store name at Play start, so a play-mode swap cannot work and must error clearly. The standard recipe sets a fresh per-run `<DataStoreName>_test<unix>` override in edit before every Play (keeps runs isolated and avoids a stale studio-store session lock from a crashed run), and `restoreStore()` clears it back to nothing so the `_studio` fallback applies.
  - `ensureScaffold()` / `removeScaffold()`: idempotently create/remove a `VerifyScaffold_*` floor and `SpawnLocation` for empty scratch places.
  - `sourceHash(scriptPath)`: not feasible across the MCP boundary; the stale-sync check stays one `get_script_source` comparison on a changed file, called out in the recipe.
- Change `DataService.getStoreName()` in Studio: if `DataStoreOverride` is a non-empty string use it; otherwise, **in Studio only**, use `<DataStoreName>_studio`. Live servers always use `DataStoreName`. A Studio session can therefore never touch the live store even when the attribute was left unset. `swapStore()` remains available for an isolated fresh store per run (`<name>_test<unix>`).
- Rewrite `.agents/skills/verify-game/SKILL.md` around these helpers: TestTools status, swapStore and restoreStore helpers, one live-store assertion, start, server+client ready via `wait_until`, drive, evidence, logs, cleanup/restore — with the exact calls and error interpretation. `studio-profile.md`'s DataStore section and `qa-tester` / `builder` prompts are updated to match.
- No binary place file is committed. Verification scaffolding is provided by `TestTools`; a game's real floor/spawn remains world-builder work in the place.

**Init and setup.**

- `scripts/init.sh` / `init.ps1` keep their environment-specific steps (tools, plugins, git init) and delegate checks to `scripts/check.mjs`.
- `scripts/harness.mjs` gains `--check` mode that reports drift between `team/` and generated files without rewriting.

### Phase 2 — Context diet

- **Worker rules split.** Add `AGENT-RULES.md` (~60 lines, repo root) with the invariants every worker needs: code in `src/` + git, never edit Rojo-managed scripts through MCP, strict typing, one check command, data-safety and test-store rule, feature file in the same change, report format, skill-selection rule, never publish/upload/price. `AGENTS.md` keeps the producer pipeline and checkpoints. Worker prompts in `team/agents/*.md` read `AGENT-RULES.md` + `studio-profile.md` + task-specific docs and skills instead of full `AGENTS.md`.
- **Skill index.** `scripts/skill-index.mjs` reads `.agents/skills/*/SKILL.md` and writes `.agents/skills/INDEX.md` (name, description, size, top-level headings). Worker rule: for skills under 15 KB or when most sections apply, read the whole file; otherwise use the index to read the relevant sections first and the rest only if needed. Vendored skills are untouched; the index is regenerated by `scripts/sync-skills.mjs` and checked in `scripts/check.mjs` (quick profile; staleness only, not content rewriting). Claude's copied skills get the same index via `harness.mjs`.
- **Slice context packs.** `scripts/context.mjs <game> <slice>` assembles a compact pack in `.context/<game>/<slice>.md` (gitignored): the slice's section from `design/<game>/TECH-PLAN.md` (slices use `### Slice N: <name>` headings with `Files:` and a `Proves:` line), its `Files:` list, feature files listed by `Proves:`, the last relevant `DECISIONS.md` entries, and a pointer to `AGENT-RULES.md` instead of the full design docs. The producer passes the pack path in dispatch prompts. `technical-architect` and the TECH-PLAN template name the heading/file-list contract.
- **Builder reuse.** Producer rule: keep the builder agent id in the ledger; send reviewer/QA findings back to the same agent with `agent://<id>` for fix rounds instead of spawning fresh. Fresh agents remain for review, QA, blind tests and escalation.
- **Producer state.** Keep `STATUS.md` short and human; the producer builds packs once per slice and passes paths, not prose.

### Phase 3 — Accelerator kit, generators and reference slice

**Kit.** Tested, importable modules under `src/shared/Kit/`, `src/server/Kit/`, `src/client/Kit/` (not auto-loaded by the bootstrap; importing is optional, no framework forced). Each module has `--!strict`, focused responsibility, and a spec in `tests/Kit/` for its pure parts:

- `src/shared/Kit/RateLimit.luau` — pure token-bucket limiter.
- `src/shared/Kit/Validate.luau` — argument validators (types, finite numbers, ranges, lengths, allowed-value membership).
- `src/shared/Kit/RemoteHandler.luau` — pure handler registry with validator, rate-limit and error isolation; app code binds `Remotes` events to `handler:handle`.
- `src/shared/Kit/Ledger.luau` — pure currency grant/spend with overflow guards; idempotent receipts live in `ReceiptLedger`.
- `src/shared/Kit/Inventory.luau` — pure add/remove/count with slot/stack rules kept simple.
- `src/shared/Kit/RoundState.luau` — pure phase state machine (lobby → intermission → active → results) with transitions and timers as data.
- `src/shared/Kit/Migration.luau` — pure schema-version migration runner used by `DataService` on load.
- `src/shared/Kit/ReceiptLedger.luau` — pure idempotent purchase-receipt recording on top of player data.
- `src/server/Kit/Analytics.luau` — thin wrapper over `AnalyticsService:LogCustomEvent` / economy events with validation.
- `src/client/Kit/Ui.luau` — phone-first builders (panel, button, label/counter, toast, progress bar, list row) using `roblox-ui-layout` reserved-zone and touch floors; no screen-specific logic.
- `src/client/Kit/Audio.luau` — audio bus helper following `sound-roblox` (players, volumes, ducking hooks), creation only.

**Generators.** `scripts/new.mjs <kind> <name> [--game <game>]` with templates in `scripts/templates/`:

- `service <Name>` → `src/server/Services/<Name>Service.luau` (strict, `init`/`start` skeleton, purpose header).
- `controller <Name>` → `src/client/Controllers/<Name>Controller.luau`.
- `remote <Name> <event|unreliable|func>` → inserts the definition line in `src/shared/Remotes.luau` at a sentinel marker and prints a handler-wiring note.
- `spec <ModulePath>` → `tests/<path>.spec.luau`.
- `feature <slug> --game <game>` → `design/<game>/features/<slug>.md` from `feature-template.md`.
- `slice <slug> --game <game>` → appends a `### Slice N: <slug>` section skeleton to `TECH-PLAN.md`.
- Every generator refuses to overwrite existing files; prints what it created and what remains manual.

**Reference slice.** `design/reference/` holds a minimal game design + TECH-PLAN for a single-screen "collect item → currency → HUD → save" loop, implemented with the kit and driven through H2 (solo playtest via `verify-game`, feature file present, project checks green). It is the measurable reference workload for Phase 0 and the proof that kit + generators + context packs actually shorten the loop. Not a full 14-stage game.

### Phase 4 — Pipeline throughput and release

- **Ledger.** `design/<game>/state.json` is the machine source of truth for stage, slices (id, status, owner agent id, files), and open gates. `scripts/pipeline.mjs` provides `status`, `next`, `start <slice>`, `move <slice> <state>`, `block <slice> <reason>`, and renders `STATUS.md` from the ledger so the two cannot drift. `AGENTS.md` producer instructions reference these commands. CHECKPOINT decisions remain in `DECISIONS.md`.
- **Parallel slices.** TECH-PLAN slices declare `Files:`; `pipeline.mjs start` refuses two active slices with overlapping file ownership. Producer may run independent slices' build, review and QA concurrently; gates remain per slice. Overlap forces sequencing.
- **Release preflight.** `scripts/release.mjs preflight <game>` reads the ledger's test/audit gates, lists numbered outward actions from `RELEASE.md`, and refuses to proceed while any gate is open or `TEST-REPORT.md` has Critical findings or NOT RUN save/exploit phases. Actual outward actions stay user-approved by number and performed via existing MCP/Open Cloud tools only after that approval; the script prints a checklist and never publishes.

## Decisions taken (calls made by the design, not asked)

- Success is measured on developer throughput; Phase 0 baseline precedes any code change.
- Phase order 0 → 1 → 2 → 3 → 4 with later phases built on measured gates.
- One Node 20 stdlib check runner (`--quick`/full) with buffered parallel steps and lockfile/version-keyed caches; no new npm dependencies.
- Studio sessions default to `<DataStoreName>_studio`; the override remains for isolated per-run stores. This is a deliberate data-safety behavior change, reviewed before merge.
- Studio verification is driven by project-side Luau helpers (`TestTools`) called through the existing MCP, not a shell-to-MCP bridge.
- No binary place files in git; verification scaffold is created/removed by `TestTools`.
- Vendored skills stay untouched; the skill index is generated and the loading rule changes in project-owned prompts/rules.
- Context packs are generated to gitignored `.context/` and passed by path; `state.json` plus rendered `STATUS.md` is the pipeline ledger format.
- Kit modules are optional imports under `src/*/Kit/`, not auto-loaded and not a framework.
- The benchmark harness is omp with the default team seats; token counts come from omp transcripts, wall-clock and MCP calls recorded by the producer.
- The reference workload is a benchmark fixture exempt from H1; baseline implementation stays in a throwaway clone and only metrics are recorded.
- Full H2 measurement includes checks, reviewer loop, QA phases 0–4 and three blind runs, excluding user wait; delta-only quick metrics (check wall-clock plus one fixed repo-level factory dispatch on a throwaway clone) run after Phases 1, 2 and 4, plus reference-slice verify metrics after Phase 4; full re-measure after Phase 3.
- No extra user checkpoints between phases; a primary-metric regression blocks the next phase until fixed or logged in `DECISIONS.md`.
- `TestTools.swapStore()`/`restoreStore()` are edit-mode only; the standard recipe uses a fresh per-run test store override, so a stale `_studio` session lock cannot block the next run.
- The benchmark workload is one minimal reference vertical slice, not a full game.

## What is left to the builder

- Exact module-by-module kit task order, interfaces and tests (the implementation plan).
- Exact `scripts/check.mjs` step graph and output format (the plan fixes commands and exit behavior).
- Exact `TestTools` function signatures and verify-game call sequence (the plan fixes signatures).
- Generator template contents and `pipeline.mjs` command output details (the plan fixes contracts).
