# Developer-loop speed Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: use superpowers:subagent-driven-development
> (recommended) or superpowers:executing-plans to implement this plan task-by-task.
> Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cut wall-clock time and token spend for building a Roblox game.

**Architecture:** Five phases over the existing repo.

  - Phase 0: measure baseline.
  - Phase 1: one-command checks and a Studio verification path.
  - Phase 2: worker rules, a skill index and slice context packs.
  - Phase 3: Kit modules, generators and a reference slice.
  - Phase 4: pipeline ledger and release preflight.

Scripts are Node 20 ESM with stdlib only.
Luau modules use `--!strict` and Lune specs.

**Tech Stack:** Node 20+, Luau, Rojo 7.7.1, Wally 0.3.2, StyLua 2.6.0,
Selene 0.33.0, luau-lsp 1.70.1, Lune 0.11.2, ProfileStore 1.0.3,
robloxstudio-mcp 3.7.0, git.

**Spec:** `docs/specs/2026-12-16-dev-loop-speed-design.md`

## Global Constraints

- Developer throughput only; no game-runtime performance work.
- New scripts are Node 20+ ESM (`.mjs`), stdlib only.
- No new npm dependencies and no `package.json`.
- Must work on Windows, macOS and Linux.
- Do not rely on shell globs or `&&` inside Node-spawned commands.
- Every new Luau module starts with `--!strict` and lives under `src/`.
- Edit files in git only; never edit Rojo scripts through Studio MCP.
- Studio playtests never touch a live DataStore.
- Only the test-store path is used in Studio.
- Live servers keep the live store name.
- Do not edit vendored skills.
- Edits to `team/agents/*.md` need `node scripts/harness.mjs`.
- `team/` remains the single source for agents, models and MCP config.
- Never publish, upload, price or spend without the user's yes.
- Quick check per task: `node scripts/check.mjs --quick`.
- Full check at phase boundaries: `node scripts/check.mjs`.
- Node tests live in `scripts/__tests__/*.test.mjs`.
- Luau specs run under `lune run test`.
- Benchmark harness is omp with default seats.
- Token counts come from omp transcripts.
- Reference workload is exempt from H1 and never merged.
- No user checkpoints between phases.
- A primary-metric regression blocks the next phase.
- Such a regression is logged in `DECISIONS.md`.

## Review Focus

- **Check cache:** stale stamps must re-run, never silently skip (Task 2).
- **Store name:** Studio/no override/empty/non-string/live cases (Task 4).
- **Bad slice input:** missing or duplicate slice fails, no file write (Task 10).
- **Overlap:** intersecting active file sets refuse and write nothing (Task 19).
- **Generators:** no overwrite, no duplicate remote, no missing sentinel (Task 15).

---

### Task 1: Benchmark protocol, workload and baseline

**Files:**
- Create: `docs/benchmarks/README.md`
- Create: `docs/benchmarks/workload.md`
- Create: `docs/benchmarks/2026-12-16-baseline.md`

**Interfaces:**
- Consumes: nothing.
- Produces: the benchmark protocol, workload spec and baseline numbers.
- Used by: Tasks 3, 10, 18 and 21.

- [ ] **Step 1: Write the protocol**

Create `docs/benchmarks/README.md`.

- Harness: omp with default `team/team.json` seats.
- Tokens: omp transcript input + output per dispatch.
- Wall-clock and MCP call counts: recorded by the producer.
- Baseline is captured before Phase 1.
- Full H2 run at baseline and after Phase 3.
- Quick delta runs after Phases 1, 2 and 4.
- Quick delta: check wall-clock, plus one fixed factory dispatch.
- Factory dispatch: one service, controller, remote and feature file.
- Factory dispatch runs on a throwaway clone.
- After Phase 4: also record verify-game MCP calls and failed runs.
- H2 scope: checks green, built, reviewed, QA 0-4, 3 blind runs.
- H2 report ready is the end of the clock.
- User wait time is excluded.
- Go/no-go: a primary-metric regression blocks the next phase.
- The regression is either fixed or logged in `DECISIONS.md`.
- Reference workload is exempt from H1 and never merged.

- [ ] **Step 2: Write the workload spec**

Create `docs/benchmarks/workload.md` describing a one-screen slice.

- A spawnable collectible grants currency to a server-owned balance.
- The HUD shows the balance and updates when it changes.
- The balance saves per player and survives rejoin.
- Acceptance: solo play, collect, balance increases, HUD updates.
- Rejoin loads the balance.
- `node scripts/check.mjs` passes.
- `design/reference/features/collect.md` exists.
- `verify-game` drives it in Studio.
- List every metric row to fill.

- [ ] **Step 3: Capture the baseline (producer, before Phase 1 code)**

Use a throwaway clone of the current repo.
Build the reference workload with the current workflow.
That means six check commands and the manual verify recipe.
Record value, timestamps, tool versions, host OS and failures.
Write them to `docs/benchmarks/2026-12-16-baseline.md`.
Do not merge the workload implementation.

- [ ] **Step 4: Verify**

The three files exist.
Every primary metric has a value or `NOT MEASURED` with a reason.
Primary metrics: time-to-H2, tokens, MCP calls, failed runs.
Also: check wall-clock and escaped Critical/High defects.

- [ ] **Step 5: Commit**

```bash
git add docs/benchmarks/README.md docs/benchmarks/workload.md docs/benchmarks/2026-12-16-baseline.md
git commit -m "docs: define developer-loop benchmark protocol and record baseline"
```

---

### Task 2: One-command check runner (`scripts/check.mjs`)

**Files:**
- Create: `scripts/lib/check-plan.mjs`
- Create: `scripts/check.mjs`
- Create: `scripts/__tests__/check.test.mjs`
- Modify: `.gitignore` (add `.cache/`)

**Interfaces:**
- Consumes: `rokit.toml`, `wally.lock`, `ServerPackages/_Index`, test files.
- `PROFILES`: quick and full.
  - quick: `format`, `lint`, `lune`, `script-tests`.
  - full: quick plus `install`, `types`, `typecheck`, `build`.
- `buildSteps({ profile, root, testFiles })` returns ordered steps.
  - Step shape: `{ id, label, kind, commands, needs, cache? }`.
  - `kind`: `"spawn"`, `"types"` or `"noop"`.
  - `format`: `stylua --check src tests`; needs `[]`.
  - `lint`: `selene src`; needs `[]`.
  - `lune`: `lune run test`; needs `[]`.
  - `script-tests`: `node --test <testFiles>`; needs `[]`.
  - `install`: `wally install`; cache `"install"`; needs `[]`.
  - `types`: kind `"types"`; cache `"types"`; needs `[]`.
  - `typecheck` needs `["install","types"]`.
  - `typecheck` runs `rojo sourcemap ... -o sourcemap.json`.
  - Then runs `luau-lsp analyze --platform roblox --defs globalTypes.d.luau ...`.
  - The analyze args also include `--sourcemap sourcemap.json` and the src path.
  - `build`: `rojo build -o build.rbxl`; needs `["install"]`.
  - Delete `build.rbxl` after a successful build.
- `discoverScriptTests(root)`: sorted `scripts/__tests__/*.test.mjs` paths.
- `needsInstall(root)` and `markInstalled(root)`.
  - Skip when `ServerPackages/_Index` exists.
  - Skip when `.cache/check/wally.stamp` equals sha256 of `wally.lock`.
  - Mark writes that stamp.
- `luauLspVersion(rokitTomlText)`: version after last `@` on the luau-lsp line.
- `needsTypes(root)` and `downloadTypes(root, fetchImpl)`.
  - Skip when `globalTypes.d.luau` exists and stamp equals version.
  - URL: `raw.githubusercontent.com/JohnnyMorganz/luau-lsp/<v>/scripts/globalTypes.d.luau`.
  - Throw on a non-OK response. Write the file, then the stamp.
- `missingToolMessage(cmd)`:
  - `missing tool "<cmd>": ... "rokit install" ... new terminal`.
- CLI: `node scripts/check.mjs [--quick]` (default full).
- Exit 0 only when every step passes or skips.
- Exit 1 on failure or missing tool.
- Spawn without a shell.
- On win32 only Rokit shims run through `cmd /c`.
- `node` uses `process.execPath`.
- Run steps in dependency waves (`needs`) concurrently.
- Buffer output; print in fixed step-id order.
- ENOENT prints `missingToolMessage(cmd)`.
- Cache stamps are written only after success.
- Print `SUMMARY <pass> passed, <skip> skipped, <fail> failed`.

- [ ] **Step 1: Write failing tests**

Create `scripts/__tests__/check.test.mjs`.
Use `node:test`, `assert/strict` and temp dirs.

1. quick ids are `format`, `lint`, `lune`, `script-tests`.
2. full ids equal the eight PROFILES order.
3. `typecheck.needs` includes `install` and `types`.
4. `build.needs` includes `install`.
5. `discoverScriptTests` returns sorted test files only.
6. `luauLspVersion` parses the `1.70.1` version from the rokit line.
7. `needsInstall` is true on a fresh root with lock and `_Index`.
8. `markInstalled` makes it false; editing lock makes it true again.
9. `needsTypes` is true with no file.
10. `downloadTypes` with fake fetch writes file and stamp.
11. Editing the rokit version makes `needsTypes` true again.
12. A fake 404 response throws and writes no stamp.
13. `missingToolMessage("selene")` names the tool and `rokit install`.

Run `node --test scripts/__tests__/check.test.mjs` - fails.

- [ ] **Step 2: Implement `scripts/lib/check-plan.mjs`**

Implement the interface using only `node:` built-ins.
`buildSteps` returns data and spawns nothing.
`downloadTypes` defaults `fetchImpl` to global `fetch`.

- [ ] **Step 3: Implement `scripts/check.mjs`**

Implement the CLI per the interface.

- Spawn in dependency waves and skip cached steps.
- Run `types` via `downloadTypes`.
- ENOENT prints `missingToolMessage`.
- Buffer and print output in fixed order.
- Delete `build.rbxl` after a successful build.
- Exit 1 on failure or missing tool.

- [ ] **Step 4: Verify**

Run `node --test scripts/__tests__/check.test.mjs` - pass.
Run `node scripts/check.mjs --quick` - four PASS lines.
Run `node scripts/check.mjs` - all eight ids pass or skip.
Rerun - `install` and `types` show SKIP.

- [ ] **Step 5: Commit**

```bash
git add scripts/lib/check-plan.mjs scripts/check.mjs scripts/__tests__/check.test.mjs .gitignore
git commit -m "feat: add one-command check runner with quick/full profiles and caches"
```

---

### Task 3: Wire checks into docs, init and CI (+ Phase 1 metrics)

**Files:**
- Modify: `AGENTS.md` (Project checks section)
- Modify: `scripts/init.sh` (checks block)
- Modify: `scripts/init.ps1` (checks block)
- Modify: `.github/workflows/ci.yml`
- Modify: `README.md` (Checks paragraph)
- Create: `docs/benchmarks/2026-12-16-phase1.md`

**Interfaces:**
- Consumes: `node scripts/check.mjs [--quick]` from Task 2.
- Produces: one documented check command everywhere.

- [ ] **Step 1: Update `AGENTS.md`**

Replace the six-command list with two commands.

- `node scripts/check.mjs --quick`: format, lint, Lune tests, Node tests.
- `node scripts/check.mjs`: quick plus stale installs, types, typecheck, build.
- Keep the note that a green run with zero tests is a failure.

- [ ] **Step 2: Update init scripts and CI**

- `scripts/init.sh`: with `SKIP_CHECKS=0`, run `node scripts/check.mjs`.
- Leave `--skip-checks` behavior and messages.
- `scripts/init.ps1`: mirror the same change.
- `.github/workflows/ci.yml`: add `actions/setup-node@v4` (Node 20).
- Replace the format/lint/test/type/build steps with `node scripts/check.mjs`.
- Keep Rokit setup and the Linux init step.
- `README.md`: name both check commands in the Checks paragraph.

- [ ] **Step 3: Verify**

Run `node scripts/check.mjs --quick` - pass.
Grep for old command lists in AGENTS, README, init scripts and CI.
Expected: none remain as command lists.
Run `bash -n scripts/init.sh`.
Read `scripts/init.ps1`; it uses the same command.

- [ ] **Step 4: Record Phase 1 quick metrics**

Use a throwaway clone with Phase 1 applied.
Time quick and full check runs, cold and warm cache.
Run the fixed factory dispatch from `docs/benchmarks/README.md`.
Write results to `docs/benchmarks/2026-12-16-phase1.md`.
Compare with the baseline on the same harness.
Use `NOT MEASURED` and a reason where unavailable.

- [ ] **Step 5: Commit**

```bash
git add \
  AGENTS.md \
  scripts/init.sh \
  scripts/init.ps1 \
  .github/workflows/ci.yml \
  README.md \
  docs/benchmarks/2026-12-16-phase1.md
git commit -m "chore: route checks through scripts/check.mjs; record phase 1 metrics"
```

---

### Task 4: Studio test-store default (`StoreName` + `DataService`)

**Review:** per-task - data safety

**Files:**
- Create: `src/server/StoreName.luau`
- Create: `tests/StoreName.spec.luau`
- Modify: `src/server/Services/DataService.luau` (`getStoreName`)
- Modify: `studio-profile.md` (DataStore section)

**Interfaces:**
- `StoreName.resolve(input)` takes `{ isStudio, liveName, override }`.
- Non-studio returns `liveName`, even when override is set.
- Studio returns override only for a non-empty string.
- Otherwise studio returns `liveName .. "_studio"`.
- Export the input type; freeze the module table.
- No Roblox imports, so Lune can require it.
- `DataService.getStoreName()` keeps `activeStoreName` when initialized.
- Before init it returns `StoreName.resolve` with the live inputs.

- [ ] **Step 1: Write failing spec**

Create `tests/StoreName.spec.luau` requiring `../src/server/StoreName`.

- Live server with override returns `liveName`.
- Studio with override `"PlayerData_v1_test1"` returns it.
- Studio with `nil`, `""` or `42` override returns `"PlayerData_v1_studio"`.
- Studio with `liveName="Foo"` and override `"other"` returns `"other"`.
- `table.isfrozen(StoreName)` is true.

Run `lune run test` - fails.

- [ ] **Step 2: Implement `StoreName`**

Write `--!strict`, the input type, `resolve` and a frozen return table.

- [ ] **Step 3: Wire `DataService`**

Use `StoreName.resolve` in the pre-init branch.
Keep the rest of `getStoreName` unchanged.

- [ ] **Step 4: Update `studio-profile.md`**

- Studio no override -> `<DataStoreName>_studio`.
- Per-run override comes from `TestTools.swapStore()` in edit mode.
- `TestTools.restoreStore()` clears it.
- Live servers always use `DataStoreName`.
- Replace manual `SetAttribute(..., nil)` restore instructions.

- [ ] **Step 5: Verify**

Run `lune run test` - pass.
Run `node scripts/check.mjs --quick` - pass.

- [ ] **Step 6: Commit**

```bash
git add \
  src/server/StoreName.luau \
  tests/StoreName.spec.luau \
  src/server/Services/DataService.luau \
  studio-profile.md
git commit -m "feat: default Studio sessions to a test DataStore name"
```

---

### Task 5: Studio `TestTools` helper

**Review:** per-task - data safety

**Files:**
- Create: `src/server/TestTools.luau`

**Interfaces:**
- `TestTools` is a sibling of `DevHooks` under `ScriptService.Server`.
- `status()` returns:
  - `projectId`, `isStudio`, `isRunning`, `storeName`, `override`.
  - `hasDevHooks`, `hasServerPackages`, `scaffold`.
- `status()` works in edit mode and Play.
- `projectId`: `workspace` attribute `ProjectId`.
- `override`: attribute only when a non-empty string.
- `storeName`: `StoreName.resolve` result.
- `hasDevHooks`: the server folder has sibling `DevHooks`.
- `hasServerPackages`: `ServerScriptService` has `ServerPackages`.
- `scaffold`: `Workspace` has `VerifyScaffold_Floor`.
- `swapStore()`:
  - Asserts `IsStudio()` and `not IsRunning()`.
  - Error text: `"TestTools.swapStore is edit-mode only (before Play)"`.
  - Sets override to `<DataStoreName>_test<os.time()>`.
  - Returns the name.
- `restoreStore()`:
  - Same edit-only asserts.
  - Sets override to `nil`.
  - Returns the effective store name.
- `ensureScaffold()`:
  - Same edit-only asserts.
  - Creates missing `VerifyScaffold_Floor` (Part, 512x4x512, y=-2).
  - Creates missing `VerifyScaffold_Spawn` (SpawnLocation, y=1).
  - Both are Anchored and in `Workspace`.
  - Returns the count created.
- `removeScaffold()`:
  - Same edit-only asserts.
  - Destroys Workspace children starting `VerifyScaffold_`.
  - Returns the count destroyed.
- Do not require `DataService`; avoid loading ProfileStore in edit mode.
- Return a frozen `TestTools` table.

- [ ] **Step 1: Implement `src/server/TestTools.luau`**

Write `--!strict` and the helpers above.
Do not edit scripts or touch the live DataStore.
Use local helper functions for the asserts.

- [ ] **Step 2: Static checks**

Run `node scripts/check.mjs --quick` - pass.

- [ ] **Step 3: Studio smoke (when Studio is connected)**

In edit mode via robloxstudio MCP `execute_luau`:

- Require `game.ServerScriptService.Server.TestTools`.
- Call `status()` and check `hasDevHooks` and `hasServerPackages`.
- Check `projectId` equals the `default.project.json` value.
- Call `swapStore()`; check name ends `_test<unix>`.
- Check `status().storeName` equals that name.
- Call `restoreStore()`; check returned name ends `_studio`.
- Call `ensureScaffold()` twice; second call returns 0.
- Call `removeScaffold()`; next call returns 0.

If Studio is not connected, record `NOT VERIFIED` and why in the task report.

- [ ] **Step 4: Commit**

```bash
git add src/server/TestTools.luau
git commit -m "feat: add Studio verification helper for test store and scaffold"
```

---

### Task 6: Rewrite the verify-game recipe around `TestTools`

**Files:**
- Modify: `.agents/skills/verify-game/SKILL.md`
- Modify: `studio-profile.md` (cross-reference only)
- Modify: `team/agents/gameplay-engineer.md`
- Modify: `team/agents/qa-tester.md`
- Modify: `team/agents/ui-engineer.md`
- Modify: `team/agents/feel-designer.md`
- Modify: `AGENTS.md` (data hook notes)

**Interfaces:**
- Consumes: `TestTools` from Task 5.
- Produces: one canonical Studio verification recipe.

The recipe:

1. Edit-mode health check via `execute_luau`.
2. Require `TestTools` and call `status()`.
3. Check project id, pieces, and no running playtest.
4. Call `ensureScaffold()` if needed.
5. Call `swapStore()` and check its `_test` name.
6. Never Play if `storeName` is the live name.
7. Start the playtest.
8. Check `DataService.getStoreName()` equals the swap name.
9. Wait for server and client ready conditions.
10. Drive, capture evidence and read logs as before.
11. Stop started sessions and reset simulation state.
12. In edit mode call `removeScaffold()`.
13. In edit mode call `restoreStore()` and check the name.
14. Confirm `DataService.getStoreName()` shows the restored state.
15. Close any launched Studio.

- The fresh `_test<unix>` store per run avoids stale `_studio` session locks.
- `swapStore`, `restoreStore` and scaffold calls are edit-mode only.
- Keep the existing failure-meaning table.
- Keep the feature-map rules and the stale-sync check.
- Remove hand-written override set/restore steps.

- [ ] **Step 1: Rewrite the skill**

Edit `.agents/skills/verify-game/SKILL.md` sections 1, 2 and 5.
Use the exact call sequence above.

- [ ] **Step 2: Update profile and prompts**

Update `studio-profile.md`'s DataStore section to point at `TestTools`.
In the four agent prompts, replace manual override text with the recipe.
Keep the rest of the prompts unchanged.

- [ ] **Step 3: Verify**

Run `node scripts/harness.mjs` to regenerate prompts.
Grep the changed files for manual `SetAttribute` restore text; none left.
Read the rewritten sections; every call names `TestTools`.
Run `node scripts/check.mjs --quick` - pass.

- [ ] **Step 4: Commit**

```bash
git add \
  .agents/skills/verify-game/SKILL.md \
  studio-profile.md \
  team/agents/gameplay-engineer.md \
  team/agents/qa-tester.md \
  team/agents/ui-engineer.md \
  team/agents/feel-designer.md \
  AGENTS.md
git commit -m "docs: rewrite Studio verification around TestTools and a fresh test store"
```

---

### Task 7: `scripts/harness.mjs --check` drift detection

**Files:**
- Modify: `scripts/harness.mjs`
- Create: `scripts/__tests__/harness.test.mjs`

**Interfaces:**
- CLI: `node scripts/harness.mjs --check [--root <dir>] [harness...]`.
- `--root <dir>` sets the repo root for both modes.
- `--check` computes the files and dirs normal mode would write.
- It compares them with disk and writes nothing.
- Prints `MISSING`, `DIFF` or `STALE` lines with relative paths.
- Exits 1 when drift exists, 0 when identical.
- Normal mode behavior is otherwise unchanged.
- Do not change `.harness.json` in check mode.

- [ ] **Step 1: Write failing tests**

Create `scripts/__tests__/harness.test.mjs`.

Make a temp root with:

- `team/team.json` with seats and MCP fields.
- one `team/agents/sample.md` with valid frontmatter.
- an `.agents/skills/` directory.

Test cases:

1. `--check omp` on the fresh root exits 1 and names the missing file.
2. It creates no files.
3. `omp --root <tmp>` exits 0 and writes files.
4. `--check omp` then exits 0.
5. Appending a line to a generated file makes check exit 1.
6. The drift line mentions `DIFF` and that file.
7. Check mode does not rewrite the edited file.

Run `node --test scripts/__tests__/harness.test.mjs` - fails.

- [ ] **Step 2: Implement `--check` and `--root`**

Parse both flags before harness names.
Build the same files/dirs maps as normal mode.
Compare before any writes.
On drift, print and exit 1. On clean, print `up to date` and exit 0.
Keep normal write and stale-removal behavior.

- [ ] **Step 3: Verify**

Run `node --test scripts/__tests__/harness.test.mjs` - pass.
Run `node scripts/harness.mjs` then `node scripts/harness.mjs --check` - exit 0.
Run `node scripts/check.mjs --quick` - pass.

- [ ] **Step 4: Commit**

```bash
git add scripts/harness.mjs scripts/__tests__/harness.test.mjs
git commit -m "feat: add harness drift check mode"
```

---

### Task 8: Generated skill index and loading rule

**Files:**
- Create: `scripts/lib/skill-index.mjs`
- Create: `scripts/skill-index.mjs`
- Create: `scripts/__tests__/skill-index.test.mjs`
- Create: `.agents/skills/INDEX.md` (generated)
- Modify: `scripts/sync-skills.mjs`
- Modify: `scripts/lib/check-plan.mjs` and `scripts/check.mjs`
- Modify: `scripts/__tests__/check.test.mjs`
- Modify: `scripts/harness.mjs`
- Modify: `README.md` (one sentence in Skills)

**Interfaces:**
- `renderIndex(skillsDir)` returns markdown.
- Table columns: `Skill | Bytes | Description | Sections`.
- One row per direct skill folder with a `SKILL.md`, sorted by name.
- `Bytes` is the `SKILL.md` byte size.
- Description is the frontmatter `description` (quotes stripped).
- Fall back to the first non-heading line; collapse newlines.
- Escape `|` in text. Sections are level-2 headings or `-`.
- `isIndexStale(skillsDir, indexPath)` compares rendered text with disk.
- CLI: `node scripts/skill-index.mjs [--check]`.
- Normal mode writes `.agents/skills/INDEX.md`.
- `--check` prints a stale message and exits 1; never writes.
- `sync-skills.mjs` regenerates the index after sync.
- Check quick gains step `skill-index` running `--check`.
- Update the quick id list in `scripts/__tests__/check.test.mjs`.
- `harness.mjs` `withSkills` sentence becomes:
  - "Load matching skills via `.agents/skills/INDEX.md`."
  - "Read whole SKILL.md when under 15 KB or most sections apply."
  - "Otherwise read the relevant sections first."

- [ ] **Step 1: Write failing tests**

Create `scripts/__tests__/skill-index.test.mjs`.

Use temp dirs with `alpha/SKILL.md` and `beta/SKILL.md`.

- `alpha` has frontmatter description and two `##` headings.
- A stray folder without `SKILL.md` is ignored.
- Render output sorts `alpha` before `beta`.
- The row has byte size, description and `When, Rules`.
- Quoted and multi-line descriptions collapse to one line.
- `isIndexStale` is true before `INDEX.md`, false after writing.
- Editing a `SKILL.md` makes it stale again.

Run `node --test scripts/__tests__/skill-index.test.mjs` - fails.

- [ ] **Step 2: Implement, wire and generate**

Implement lib and CLI.
Wire `sync-skills.mjs`, the check plan and runner step.
Update `check.test.mjs` quick ids.
Update the `withSkills` sentence in `harness.mjs`.
Run `node scripts/skill-index.mjs`.
Run `node scripts/harness.mjs`.

- [ ] **Step 3: Verify**

Run `node scripts/skill-index.mjs --check` - exit 0.
Run `node --test scripts/__tests__/skill-index.test.mjs` - pass.
Run `node scripts/check.mjs --quick` - pass with the new step.

- [ ] **Step 4: Commit**

```bash
git add \
  scripts/lib/skill-index.mjs \
  scripts/skill-index.mjs \
  scripts/__tests__/skill-index.test.mjs \
  .agents/skills/INDEX.md \
  scripts/sync-skills.mjs \
  scripts/lib/check-plan.mjs \
  scripts/check.mjs \
  scripts/__tests__/check.test.mjs \
  scripts/harness.mjs \
  README.md
git commit -m "feat: generate skill index and add staleness check"
```

---

### Task 9: Worker rules split (`AGENT-RULES.md`)

**Files:**
- Create: `AGENT-RULES.md`
- Modify: `AGENTS.md`
- Modify: `team/agents/*.md` except blind-playtester
- Modify: `README.md` (project layout mention)

**Interfaces:**
- Produces a short `AGENT-RULES.md` for every worker.
- `AGENTS.md` stays the producer pipeline.

`AGENT-RULES.md` rules:

- Read `studio-profile.md`; the stricter rule wins.
- Code lives in `src/` and git.
- Never edit Rojo-managed scripts through Studio MCP.
- Every new module uses `--!strict`.
- Validate every remote argument on the server.
- Valuable state is server-authoritative.
- Quick check: `node scripts/check.mjs --quick`.
- Full check before finishing: `node scripts/check.mjs`.
- Feature file updates in the same change.
- Studio work follows `verify-game` and `TestTools`.
- Fresh `_test<unix>` store per Play; never touch live data.
- Stop your sessions, clean scaffolds and restore the store.
- Skills: pick via `.agents/skills/INDEX.md`.
- Read whole skills under 15 KB; read relevant sections otherwise.
- Say which skills you loaded.
- Read the context pack path passed by the producer.
- Do not open whole design docs unless needed.
- Never publish, upload, price or spend without explicit yes.
- Report in 15 lines or fewer unless a report file is named.
- Include changed files, playtests, log errors and unverified items.

- [ ] **Step 1: Write `AGENT-RULES.md`**

Use the rule list above, one bullet per line.

- [ ] **Step 2: Update prompts and producer doc**

In every worker prompt except `blind-playtester`:

- Replace "read `AGENTS.md`" with "read `AGENT-RULES.md`".
- Keep their stage-specific docs.

In `AGENTS.md`: add the producer-only note.
In `README.md`: add `AGENT-RULES.md` to the layout.

- [ ] **Step 3: Verify**

Run `node scripts/harness.mjs` then `node scripts/harness.mjs --check` - exit 0.
Grep `team/agents` for `read .*AGENTS.md`; none except blind.
Run `node scripts/check.mjs --quick` - pass.

- [ ] **Step 4: Commit**

```bash
git add AGENT-RULES.md AGENTS.md team/agents README.md
git commit -m "docs: split producer pipeline from short worker rules"
```

---

### Task 10: Slice context pack generator (+ Phase 2 metrics)

**Files:**
- Create: `scripts/lib/context-pack.mjs`
- Create: `scripts/context.mjs`
- Create: `scripts/__tests__/context-pack.test.mjs`
- Create: `docs/benchmarks/2026-12-16-phase2.md`
- Modify: `.gitignore` (add `/.context/`)
- Modify: `AGENTS.md` (producer dispatch and resume rules)
- Modify: `team/agents/technical-architect.md` (slice contract)

**Interfaces:**
- `parseSliceSection(planText, slice)` returns `{ heading, body }`.
- Matches numeric id or slug of a `### Slice <n>: <Title>` heading.
- Slug: lowercase, non-alphanumerics to `-`, trimmed.
- Throws `slice "<slice>" not found in TECH-PLAN` when missing.
- Throws `duplicate slice "<slice>"` on duplicate matches.
- `extractFiles(body)` returns backticked paths in the `Files:` block.
- Throws `slice has no Files: list` when missing or empty.
- `extractProves(body)` returns backticked paths in `Proves:`.
- Returns `[]` when the block is absent.
- `buildContextPack({ root, game, slice })` returns markdown.
- Missing TECH-PLAN throws `missing TECH-PLAN for <game>`.
- Sections: rules pointer, slice contract, files, features, decisions.
- Files: `path` plus `(missing)` when absent.
- Features: each `Proves:` file content or `(not written yet)`.
- Decisions: last 20 lines of `DECISIONS.md` or `(none)`.
- Output is deterministic; no timestamps.
- CLI: `node scripts/context.mjs <game> <slice> [--out] [--root]`.
- Default output `.context/<game>/<slice>.md`.
- Creates parent dirs and prints the relative output path.
- On error prints to stderr, exits 1 and writes no file.
- `.context/` is gitignored.

Slice contract in TECH-PLAN:

- Heading `### Slice <n>: <Title>`.
- `Files:` line then `- \`path\`` bullets.
- Optional `Proves:` line then feature path bullets.

- [ ] **Step 1: Write failing tests**

Create `scripts/__tests__/context-pack.test.mjs` with temp fixtures.

Fixture: TECH-PLAN with Slice 1 and Slice 2.
Slice 1 proves `design/demo/features/collect.md` (present).
Slice 1 files: one existing path and one missing path.
DECISIONS has 25 lines.

Assertions:

1. Numeric and slug lookups return the same section.
2. Pack includes slice body and both files.
3. Missing file is marked `(missing)`; present file is not.
4. Feature content is included.
5. Only the last 20 decision lines appear.
6. Output has no timestamp.
7. Missing slice throws the exact message.
8. Missing TECH-PLAN throws the exact message.
9. Missing `Files:` throws the exact message.
10. Duplicate heading throws.
11. CLI error exits 1 and leaves no output file.
12. CLI success exits 0 and writes the file.

Run `node --test scripts/__tests__/context-pack.test.mjs` - fails.

- [ ] **Step 2: Implement and wire**

Implement lib and CLI; build fully before writing.
Add `/.context/` to `.gitignore`.
Update `AGENTS.md` producer section:
- Generate the pack before each dispatch.
- Pass the printed path to builder, reviewer and QA.
- Resume the same builder in fix rounds via `agent://<id>`.
- Record agent ids in the ledger.
Update `team/agents/technical-architect.md` with the slice contract.
Run `node scripts/harness.mjs`.

- [ ] **Step 3: Record Phase 2 quick metrics**

On a throwaway clone, run the Phase 2 factory dispatch.
Time it and note tokens.
Record check wall-clock and dispatch numbers.
Write `docs/benchmarks/2026-12-16-phase2.md`; use `NOT MEASURED` with a reason if needed.

- [ ] **Step 4: Verify**

Run `node --test scripts/__tests__/context-pack.test.mjs` - pass.
Run `node scripts/harness.mjs --check` - exit 0.
Run `node scripts/check.mjs --quick` - pass.

- [ ] **Step 5: Commit**

```bash
git add \
  scripts/lib/context-pack.mjs \
  scripts/context.mjs \
  scripts/__tests__/context-pack.test.mjs \
  .gitignore \
  AGENTS.md \
  team/agents/technical-architect.md \
  docs/benchmarks/2026-12-16-phase2.md
git commit -m "feat: generate per-slice context packs and builder resume rules"
```

---

### Task 11: Kit primitives `RateLimit` and `Validate`

**Files:**
- Create: `src/shared/Kit/RateLimit.luau`
- Create: `src/shared/Kit/Validate.luau`
- Create: `tests/Kit/RateLimit.spec.luau`
- Create: `tests/Kit/Validate.spec.luau`

**Interfaces:**
- `RateLimit.new(capacity, refillPerSecond, clock?)` returns a `Limiter`.
- Asserts capacity finite > 0 and refill finite >= 0.
- `Limiter.check(self, key)` returns a boolean.
- Each key bucket starts full.
- Each check takes one token when available.
- Tokens refill by `elapsed * refillPerSecond`, capped at capacity.
- Default clock is `os.clock`.
- `Validate.string(value, minLen?, maxLen?)` returns boolean.
- Inclusive length bounds; non-strings are false.
- `Validate.number(value, min?, max?, integer?)` returns boolean.
- Finite only; inclusive bounds; integer check when requested.
- `Validate.member(value, allowed)` returns `allowed[value] == true`.
- All modules are Lune-compatible with no Roblox globals.

- [ ] **Step 1: Write failing specs**

`tests/Kit/RateLimit.spec.luau` with a fake clock:

- Two checks pass, the third fails.
- After 1 second the next passes.
- After 10 seconds only two pass (cap).
- Different keys are isolated.
- Zero refill never refills.
- Invalid capacity or refill throws.

`tests/Kit/Validate.spec.luau`:

- String bounds are inclusive; non-strings fail.
- Numbers reject NaN, inf and string input.
- Bounds are inclusive; integer rejects 1.5.
- `member` accepts only allowed keys with value true.

Run `lune run test` - fails.

- [ ] **Step 2: Implement both modules**

Write `--!strict` modules with exported types.
Use relative requires; return frozen module tables.

- [ ] **Step 3: Verify and commit**

Run `lune run test` - pass.
Run `node scripts/check.mjs --quick` - pass.

```bash
git add \
  src/shared/Kit/RateLimit.luau \
  src/shared/Kit/Validate.luau \
  tests/Kit/RateLimit.spec.luau \
  tests/Kit/Validate.spec.luau
git commit -m "feat: add Kit rate limiter and argument validators"
```

---

### Task 12: Kit `RemoteHandler` and `Analytics`

**Files:**
- Create: `src/shared/Kit/RemoteHandler.luau`
- Create: `src/server/Kit/Analytics.luau`
- Create: `tests/Kit/RemoteHandler.spec.luau`
- Create: `tests/Kit/Analytics.spec.luau`

**Interfaces:**
- `RemoteHandler.new()` returns a handler table.
- `Options = { validate?, run, rateLimit?, rateKey? }`.
- `register(name, options)` asserts a non-empty unique name.
- `handle(name, player, ...)` returns `(ok, valueOrError)`.
- Unknown name -> `false, "unknown remote: <name>"`.
- Validate false -> `false, reason or "invalid arguments"`.
- Rate limit: `rateKey(player)` or `tostring(player)`.
- Rate limited -> `false, "rate limited"`.
- Run errors are caught -> `false, "internal error"`.
- Success -> `true, result`.
- `names()` returns the sorted handler names.
- Document the server wiring with `Remotes` `OnServerEvent` in a comment.
- `Analytics.new(service)` returns a logger.
- `logger.logCustomEvent(player, eventName, value?, fields?)` returns boolean.
- False without calling service when input is invalid.
- `eventName`: non-empty string.
- `value`: nil or finite number.
- `fields`: nil or table of string keys to plain values.
- Service calls are wrapped in `pcall`.
- `Analytics.fromGame()` resolves `AnalyticsService` lazily inside the function.

- [ ] **Step 1: Write failing specs**

`RemoteHandler.spec.luau`:

- Register plus success returns `true, value`.
- Validator false uses given or default reason.
- Rate limit with fake clock: second call fails.
- Custom `rateKey` groups keys.
- Duplicate register throws.
- Unknown remote returns the exact message.
- Handler error returns `false, "internal error"`.
- `names()` is sorted.

`Analytics.spec.luau` with a fake service:

- Valid args return true and pass exact args.
- Bad name, NaN value or bad field returns false; no calls.
- Service error returns false.
- Nil value and fields accepted.

Run `lune run test` - fails.

- [ ] **Step 2: Implement both modules**

Write `--!strict` modules.
No top-level `game` access in `Analytics`.
Return frozen module tables.

- [ ] **Step 3: Verify and commit**

Run `lune run test` - pass.
Run `node scripts/check.mjs --quick` - pass.

```bash
git add \
  src/shared/Kit/RemoteHandler.luau \
  src/server/Kit/Analytics.luau \
  tests/Kit/RemoteHandler.spec.luau \
  tests/Kit/Analytics.spec.luau
git commit -m "feat: add Kit remote handler and analytics wrapper"
```

---

### Task 13: Kit economy primitives (`Ledger`, `Inventory`, `ReceiptLedger`)

**Review:** per-task - money

**Files:**
- Create: `src/shared/Kit/Ledger.luau`
- Create: `src/shared/Kit/Inventory.luau`
- Create: `src/shared/Kit/ReceiptLedger.luau`
- Create: `tests/Kit/Ledger.spec.luau`
- Create: `tests/Kit/Inventory.spec.luau`
- Create: `tests/Kit/ReceiptLedger.spec.luau`

**Interfaces:**
- `Ledger.MAX_BALANCE = 1e15`.
- `Ledger.grant(balance, amount)` returns a number or nil.
- Both must be finite integers with balance >= 0 and amount > 0.
- Nil when the sum exceeds `MAX_BALANCE`.
- `Ledger.spend(balance, amount)` returns a number or nil.
- Nil when amount exceeds balance or inputs are invalid.
- `Inventory.count(items, id)` returns a number, 0 when missing.
- `Inventory.add(items, id, count, maxStack?)` returns boolean.
- Invalid id/count -> false, no change.
- Stack overflow -> false, no change.
- Otherwise add and return true.
- `Inventory.remove(items, id, count)` returns boolean.
- Invalid or insufficient -> false, no change.
- Otherwise subtract; delete key at 0; return true.
- `ReceiptLedger.shouldProcess(receipts, key)` returns boolean.
- False for empty key or already-true key.
- `ReceiptLedger.markProcessed(receipts, key)` returns boolean.
- False for empty key; otherwise set true and return true.
- All modules are pure and frozen.

- [ ] **Step 1: Write failing specs**

Ledger spec:

- Grant and spend happy paths.
- Reject 0, negative, fractional, NaN, inf and overflow.
- Spend past balance returns nil.

Inventory spec:

- Add, count and remove.
- Stack cap refuses and leaves the table unchanged.
- Removing to 0 deletes the key.
- Bad id or count changes nothing.

Receipt spec:

- First process check is true; after mark it is false.
- Empty key is false for both calls.
- Mark is idempotent and never resets true.

Run `lune run test` - fails.

- [ ] **Step 2: Implement the three modules**

Use `--!strict`, no Roblox globals, frozen module tables.

- [ ] **Step 3: Verify and commit**

Run `lune run test` - pass.
Run `node scripts/check.mjs --quick` - pass.

```bash
git add \
  src/shared/Kit/Ledger.luau \
  src/shared/Kit/Inventory.luau \
  src/shared/Kit/ReceiptLedger.luau \
  tests/Kit/Ledger.spec.luau \
  tests/Kit/Inventory.spec.luau \
  tests/Kit/ReceiptLedger.spec.luau
git commit -m "feat: add Kit currency, inventory and receipt primitives"
```

---

### Task 14: Kit `RoundState`, `Migration` and DataService migration run

**Review:** per-task - data migration

**Files:**
- Create: `src/shared/Kit/RoundState.luau`
- Create: `src/shared/Kit/Migration.luau`
- Create: `tests/Kit/RoundState.spec.luau`
- Create: `tests/Kit/Migration.spec.luau`
- Modify: `src/server/DataTemplate.luau` (add `migrations`)
- Modify: `src/server/Services/DataService.luau` (run migrations on load)
- Modify: `tests/DataTemplate.spec.luau`

**Interfaces:**
- Phase order is fixed: `lobby`, `intermission`, `active`, `results`.
- `RoundState.new(durations, clock?)` returns a machine.
- Durations are non-negative finite numbers; invalid asserts.
- `get()` returns the current phase, starting `lobby`.
- `update()` advances using elapsed durations and returns the phase.
- Zero-duration phases are skipped.
- `results` never wraps.
- `setPhase(phase)` true for a valid name; resets phase clock.
- `remaining()` is seconds left, `0` at results.
- `skip()` jumps to the next phase; results stays results.
- `Migration.run(data, targetVersion, migrations)` returns boolean.
- False when either version is not a finite integer >= 0.
- False when current > target.
- Runs migrations ascending from current+1 to target.
- Each runs under `pcall`; `SchemaVersion` set after each success.
- Missing migration or error -> false, keep last good version.
- `DataTemplate` exports `migrations = {}` alongside `template`.
- DataService runs migrations after `profile:Reconcile()`.
- On failure: end session, kick `KICK_LOAD_FAILED`, add no profile.

- [ ] **Step 1: Write failing specs**

RoundState spec:

- Starts in lobby; update moves phases.
- Zero-duration phases are skipped.
- Stops at results.
- `setPhase` valid/invalid and timing reset.
- `remaining` and `skip` behavior.
- Invalid duration throws.

Migration spec:

- Equal versions is a no-op.
- Applies 1, 2, 3 in order and updates `SchemaVersion`.
- Missing or failing migration returns false and keeps last good.
- Invalid inputs return false unchanged.
- Lower target returns false.

DataTemplate spec:

- `migrations` is frozen and empty by default.

Run `lune run test` - fails.

- [ ] **Step 2: Implement and wire**

Write both pure modules.
Add the frozen `migrations` table to DataTemplate.
Wire the load path in DataService.

- [ ] **Step 3: Verify and commit**

Run `lune run test` - pass.
Run `node scripts/check.mjs --quick` - pass.

```bash
git add \
  src/shared/Kit/RoundState.luau \
  src/shared/Kit/Migration.luau \
  tests/Kit/RoundState.spec.luau \
  tests/Kit/Migration.spec.luau \
  src/server/DataTemplate.luau \
  src/server/Services/DataService.luau \
  tests/DataTemplate.spec.luau
git commit -m "feat: add Kit round state and data migration runner"
```

---

### Task 15: File generators (`scripts/new.mjs`)

**Files:**
- Create: `scripts/lib/generators.mjs`
- Create: `scripts/new.mjs`
- Create: `scripts/templates/` (service, controller, spec templates)
- Create: `scripts/__tests__/generators.test.mjs`
- Modify: `src/shared/Remotes.luau` (add sentinel comment)
- Modify: `AGENT-RULES.md` (generator rule)
- Modify: `README.md` (generator usage)

**Interfaces:**
- All functions take `(root, ...)` and refuse overwrites.
- They return `{ created, manual }` and throw clear errors.
- Name rule for service/controller/remote: `^[A-Z][A-Za-z0-9]*$`.
- `createService(root, name)` -> `Services/<Name>Service.luau`.
- Template: `--!strict`, header, `init`/`start` skeletons.
- `createController(root, name)` -> `Controllers/<Name>Controller.luau`.
- `createRemote(root, name, kind)`.
- Kinds: `event`, `unreliable`, `func` map to remote classes.
- Refuse duplicate name or missing sentinel.
- Insert the definition line after the sentinel.
- `createSpec(root, modulePath)` mirrors dirs under `tests/`.
- Require path is relative from the test file to the module.
- Reject paths outside `src/` or non-`.luau`.
- `createFeature(root, game, slug)` needs `design/<game>/`.
- Refuse existing feature file.
- Copy `feature-template.md`; title from slug words.
- `createSlice(root, game, slug)` needs TECH-PLAN.
- Refuse duplicate slug; N = max existing slice number + 1.
- Append a Slice heading with Files/Proves placeholders.
- CLI: `node scripts/new.mjs <kind> ... [--root <dir>]`.
- Kinds: service, controller, remote, spec, feature, slice.
- Prints created paths and manual notes.
- Exit 2 usage, 1 refusal; nothing written on error.
- Sentinel in `Remotes.luau`:
  `-- GENERATED REMOTES (new.mjs inserts here)`.

- [ ] **Step 1: Write failing tests**

Create `scripts/__tests__/generators.test.mjs` with a temp fixture root.

Fixture: `src/...` dirs, `Remotes.luau` with sentinel, feature template, one TECH-PLAN.

Tests:

1. Service and controller files are strict with init/start.
2. Re-running either throws and leaves content unchanged.
3. Remote kinds map to correct classes.
4. Duplicate remote name throws unchanged.
5. Missing sentinel throws unchanged.
6. Bad kind or name throws.
7. Spec mirrors dirs and computes the relative require.
8. Spec rejects `tests/foo.luau` and non-`.luau`.
9. Feature needs the game dir, copies the template, refuses overwrite.
10. Slice appends Slice 1 then Slice 2.
11. Duplicate slice slug throws and leaves TECH-PLAN unchanged.
12. CLI success creates a file; bad name exits 1 with no file.

Run `node --test scripts/__tests__/generators.test.mjs` - fails.

- [ ] **Step 2: Implement, templates and sentinel**

Add the sentinel inside `DEFINITIONS` in `Remotes.luau`.
Implement lib, CLI and `{{Name}}` templates.
Templates note bootstrap auto-discovery and server validation.
Update `AGENT-RULES.md` with the generator command.
Add generator usage to README.

- [ ] **Step 3: Verify and commit**

Run `node --test scripts/__tests__/generators.test.mjs` - pass.
Run `node scripts/check.mjs --quick` - pass.
Run `node scripts/harness.mjs --check` - exit 0.

```bash
git add \
  scripts/lib/generators.mjs \
  scripts/new.mjs \
  scripts/templates \
  scripts/__tests__/generators.test.mjs \
  src/shared/Remotes.luau \
  AGENT-RULES.md \
  README.md
git commit -m "feat: add file generators for services, controllers, remotes, specs, features and slices"
```

---

### Task 16: Client Kit (`Ui` and `Audio`)

**Files:**
- Create: `src/client/Kit/Ui.luau`
- Create: `src/client/Kit/Audio.luau`

**Interfaces:**
- Load `roblox-ui-layout`, `roblox-ui-mobile` and `sound-roblox` first.
- Use their touch sizes and reserved-zone values.
- `Ui.panel(parent, name, options?)` returns a `Frame`.
- `Ui.label(parent, options)` returns a `TextLabel`.
- `Ui.counter(parent, options)` returns a `TextLabel`.
- `Ui.button(parent, options)` returns a `TextButton`.
- `onActivated` connects only when provided.
- `Ui.bar(parent, options)` returns `(Frame, setRatio)`.
- `setRatio` clamps 0-1 and resizes the fill.
- `Ui.row(parent, name, options?)` returns a `Frame` with a vertical list layout.
- `Ui.toast(parent, text, duration?)` returns a `Frame`.
- Toast default duration is 3 seconds; it destroys itself.
- Options: `name`, `text`, `size`, `position`, `anchorPoint`, `layoutOrder`.
- Every created instance is named and parented.
- No screen logic, remotes or service calls in `Ui`.
- `Audio.new(options?)` returns an audio bus.
- Options: `parent` (default `SoundService`), `masterVolume`.
- `bus.sfx(soundId, options?)` and `bus.music(soundId, options?)` return a handle.
- Handle has `play()` and `stop()`, both idempotent.
- `bus.setMasterVolume(volume)` clamps 0-1.
- Use the new Audio API with legacy `Sound` fallback.
- Empty `soundId` errors with a clear message.
- Volume is clamped 0-1; music supports `looped` and `fadeSeconds`.

- [ ] **Step 1: Load the skills**

Read the skill sections named in the interfaces.
Mention them in the task report.

- [ ] **Step 2: Implement both modules**

Write `--!strict` modules with exported option types.
Keep constants in one local table with rule comments.
Avoid top-level service fetches that break type checking.

- [ ] **Step 3: Static checks**

Run `node scripts/check.mjs --quick` - pass.

- [ ] **Step 4: Studio smoke (when Studio is connected)**

Use `execute_luau` with a temporary `ScreenGui` or Folder.

- Call every `Ui.*` builder and check class, name and parent.
- Call `bar` setter with 0.5 and check the fill size.
- Call `toast` for 0.2s and wait until it destroys itself.
- Call `Audio.new({ parent = temp })`.
- `sfx("")` must error (`pcall` false).
- Clean up all temporary instances.

If Studio is disconnected, record `NOT VERIFIED` and why.

- [ ] **Step 5: Commit**

```bash
git add src/client/Kit/Ui.luau src/client/Kit/Audio.luau
git commit -m "feat: add phone-first UI builders and audio bus helper"
```

---

### Task 17: Reference slice design docs (`design/reference/`)

**Files:**
- Create: `design/reference/GAME-DESIGN.md`
- Create: `design/reference/TECH-PLAN.md`
- Create: `design/reference/features/collect.md`

**Interfaces:**
- Consumes: Task 10 slice contract and Task 15 feature generator.
- Produces: the reference slice fixture only, not a product.

Design content:

- One screen; loop is collect -> currency -> HUD -> save.
- First collect under 10 seconds; session 1-3 minutes.
- Solo-first and one repeatable action.
- Target numbers are concrete.

TECH-PLAN content:

- `CollectService` owns server collect and balance.
- `HudController` shows the balance.
- Remote `CollectItem` with validation and rate limit.
- Data schema v2 adds `Coins`, starting at 0.
- Migration from v1 adds `Coins = 0`.
- Slice heading: `### Slice 1: Collect and bank`.
- `Files:` lists service, controller and feature files.
- `Proves:` lists `design/reference/features/collect.md`.
- Mark that this implementation runs on a throwaway clone.

- [ ] **Step 1: Write the design docs**

Create both markdown files with the content above.
Run `node scripts/new.mjs feature collect --game reference`.
Fill the generated feature file with the collect slice details.
Use Slice 1, sub-features, reaching, driving and gotchas.

- [ ] **Step 2: Verify**

Run `node scripts/context.mjs reference 1` - pack generated.
Run `node scripts/check.mjs --quick` - pass.

- [ ] **Step 3: Commit**

```bash
git add design/reference/GAME-DESIGN.md design/reference/TECH-PLAN.md design/reference/features/collect.md
git commit -m "docs: add minimal reference slice design and tech plan"
```

---

### Task 18: Reference slice implementation, Studio verify and full H2 benchmark


**Files:**
- Create: `docs/benchmarks/2026-12-16-phase3.md`
- Create: `design/reference/tests/<YYYY-MM-DD>/collect/` (evidence)
- Modify: `src/**/Kit/**` only for bugs with specs

**Interfaces:**
- Consumes: Tasks 11-17, plus the verify recipe from Task 6.
- Produces: the full H2 benchmark and Studio proof.
- Do not merge the reference game implementation into `src/`.

- [ ] **Step 1: Prepare a throwaway clone**

Clone or worktree the current HEAD on `bench/phase3-reference`.
Copy `design/reference/` into it.
Confirm `node scripts/check.mjs` passes there.

- [ ] **Step 2: Build the slice with the new workflow**

Start the clock.

- Run `node scripts/context.mjs reference 1`.
- Create `CollectService` and `HudController` with `scripts/new.mjs`.
- Add `CollectItem` remote with `scripts/new.mjs remote`.
- Implement server collect with `RemoteHandler` and `Ledger`.
- Add schema `Coins` with v1->v2 migration via `Migration`.
- Implement the HUD with `Ui`.
- Add a spec for any extracted pure logic.
- Fill the feature driving details.
- Run `node scripts/check.mjs` until green.
- Note build dispatch time and tokens.

- [ ] **Step 3: Run review, QA and blind tests**

Follow `AGENTS.md` gates.

- Code reviewer pass; reproduce findings before fixing.
- Builder fix loop; re-review.
- QA runs `verify-game` health check.
- Fresh `_test` store, solo playtest.
- Drive collect via input or the real remote.
- Capture screenshot and server `DataService` balance.
- Check logs for zero new script errors.
- Run QA phases 0-4 and three blind runs.
- Record MCP calls and failed playtest runs.

Save evidence in the clone, then copy it to `design/reference/tests/<date>/collect/`.

Stop the clock when the H2 report is ready.
Write wall-clock, tokens and comparisons to `docs/benchmarks/2026-12-16-phase3.md`.

- [ ] **Step 4: Merge only allowed outputs**

Bring back:

- `docs/benchmarks/2026-12-16-phase3.md`.
- `design/reference/tests/<date>/collect/`.
- Kit or script bug fixes, each with its test.

Do not merge the reference game code or DataTemplate change.
Remove the throwaway worktree or branch.

- [ ] **Step 5: Verify and commit**

Run `node scripts/check.mjs` - pass.
Run `node scripts/harness.mjs --check` - exit 0.

```bash
git add docs/benchmarks/2026-12-16-phase3.md design/reference/tests
git commit -m "docs: record phase 3 reference slice benchmark and evidence"
```

---

### Task 19: Pipeline ledger and overlap-safe parallel slices

**Review:** per-task - persisted format

**Files:**
- Create: `scripts/lib/pipeline.mjs`
- Create: `scripts/pipeline.mjs`
- Create: `scripts/__tests__/pipeline.test.mjs`
- Modify: `AGENTS.md` (producer ledger rules)

**Interfaces:**
- State file: `design/<game>/state.json`.
- Keys: `game`, `stage`, `nextCheckpoint`, `slices`, `waitingOnUser`, `updatedAt`.
- Slice keys: `id`, `name`, `status`, `ownerAgent`, `previousStatus`, `files`, `reason`.
- Statuses: `pending`, `building`, `review`, `qa`, `fix`, `done`, `blocked`.
- Lib exports:
  - `normalizePath(p)`: lowercase always; backslashes to `/`; trim trailing `/`.
  - `loadState(root, game)`: parse `state.json`; throws
    `missing state.json for <game>` and `invalid state.json for <game>`
    on bad JSON or missing keys.
  - `saveState(root, game, state, now?)`: sets `updatedAt` to
    `now ?? new Date().toISOString()`; writes pretty JSON plus newline;
    only the CLI success paths write.
  - `createState(game, stage, nextCheckpoint?)`: returns the state object with empty slices.
  - `addSlice(state, { id, name, files })`: throws `duplicate slice "<id>"`
    on an existing id and `slice "<id>" has no files` on an empty `files`
    list; appends a `pending` slice with `previousStatus: null`.
  - `startSlice(state, id, agent)`: throws `unknown slice "<id>"` and, on a
    non-pending slice, `slice "<id>" is <status>`; refuses overlapping active
    slices with `files overlap active slice(s): <ids>`; sets `building` and
    `ownerAgent`.
  - `moveSlice(state, id, status, agent?)`: legal transitions are
    `building -> review | fix`, `fix -> review | qa`, `review -> qa | fix`,
    `qa -> done | fix`; anything else throws `illegal transition <from> -> <to>`;
    `done` is terminal; passing `agent` updates `ownerAgent`.
  - `blockSlice(state, id, reason)`: throws for unknown ids; stores
    `previousStatus` and `reason`; sets `blocked`.
  - `unblockSlice(state, id)`: restores `previousStatus` (or `pending` when
    it was never set) and clears `previousStatus` and `reason`.
  - `overlappingActive(state, files)`: returns ids of active slices
    (`building`, `review`, `qa`, `fix`) whose normalized `files` intersect.
  - `renderStatus(state)`: returns the STATUS.md markdown lines.
  - `nextAction(state)`: returns a one-line next action: the first slice
    needing a move (`review -> qa` needs QA, `qa -> done` needs the reviewer
    verdict), else the first `pending` slice to start, else blocked work or
    the waiting-on-user line.
- Active statuses: `building`, `review`, `qa`, `fix`.
- CLI: `node scripts/pipeline.mjs <cmd> --game <game> [--root <dir>]`.
  - Commands: `init`, `add-slice`, `start`, `move`, `block`, `unblock`,
    `next`, `status`.
  - `init <stage>` writes a fresh state only when none exists.
  - `add-slice <id> <name> --files <p1,p2,..>`.
  - `start <id> --agent <agentId>`; `move <id> <status> [--agent <agentId>]`.
  - `block <id> <reason...>`; `unblock <id>`.
  - Mutations write `state.json` and re-render `design/<game>/STATUS.md`
    only on success.
  - Errors print one message to stderr and exit 1; usage errors exit 2.
- STATUS.md lines, in order:
  `# <game> status`,
  `Stage: <stage> | Next checkpoint: <nextCheckpoint>`,
  `Active: <id> <status> <ownerAgent>`,
  `Done: <ids or none>`,
  `Blocked: <id> <reason>`,
  `Waiting on the user: <waitingOnUser or nothing pending>`,
  `Next: <nextAction>`.
- JSON on disk stays the source of truth; STATUS.md is generated output.

- [ ] **Step 1: Write failing tests**

Create `scripts/__tests__/pipeline.test.mjs` with temp dirs.

1. `normalizePath` lowercases `C:\A\B.lua` to `c:/a/b.lua` on every platform.
2. `createState` plus `addSlice` twice builds two pending slices.
3. Duplicate id throws and leaves state unchanged.
4. Empty `files` throws.
5. `startSlice` sets `building` and `ownerAgent`.
6. Starting a second slice with overlapping files throws
   `files overlap active slice(s): <ids>` and leaves the in-memory state and
   the file bytes unchanged.
7. Non-overlapping `startSlice` succeeds and both slices are active.
8. Every legal `moveSlice` transition applies; `building -> qa`,
   `pending -> building` (via move) and `done -> anything` throw the exact
   message.
9. `blockSlice` stores `previousStatus` and `reason`; `unblockSlice` restores it and clears both.
10. `saveState` writes JSON whose `updatedAt` is an ISO string.
11. `renderStatus` prints one line per section in the fixed order.
12. `nextAction` picks the first actionable slice or the waiting-on-user text.
13. CLI overlap `start` exits 1 and leaves `state.json` byte-identical.
14. CLI non-overlap `start` exits 0 and updates both files.
15. CLI `next` and `status` exit 0 and print output without writing.

Run `node --test scripts/__tests__/pipeline.test.mjs` - fails.

- [ ] **Step 2: Implement `scripts/lib/pipeline.mjs`**

Implement the exports with `node:` built-ins only.
All mutations act on the passed state object and never write.
Helpers return messages that the CLI prints verbatim.

- [ ] **Step 3: Implement `scripts/pipeline.mjs`**

Parse argv manually; `--root` defaults to the cwd.
Build full file paths under `design/<game>/`.
Write `state.json` and `STATUS.md` only after the operation succeeds.

- [ ] **Step 4: Update `AGENTS.md`**

- Producer ledger section: use the `scripts/pipeline.mjs` commands.
- Never hand-edit `STATUS.md`; regenerate it with the CLI.
- Start a slice only when its files do not overlap an active slice.
- Non-overlapping slices may run build, review and QA concurrently.
- Record the builder agent id for fix-round resume.

- [ ] **Step 5: Verify and commit**

Run `node --test scripts/__tests__/pipeline.test.mjs` - pass.
Run `node scripts/check.mjs --quick` - pass.
Run `node scripts/harness.mjs --check` - exit 0.

```bash
git add \
  scripts/lib/pipeline.mjs \
  scripts/pipeline.mjs \
  scripts/__tests__/pipeline.test.mjs \
  AGENTS.md
git commit -m "feat: add pipeline ledger with overlap-safe parallel slices"
```

---

### Task 20: Release preflight (`scripts/release.mjs`)

**Files:**
- Create: `scripts/lib/release-preflight.mjs`
- Create: `scripts/release.mjs`
- Create: `scripts/__tests__/release-preflight.test.mjs`
- Modify: `team/agents/release-manager.md` (gate section)
- Modify: `AGENTS.md` (H3 message)

**Interfaces:**
- `collectPreflight({ root, game })` returns `{ ok, blockers, actions }`.
- Blockers, in order:
  - Missing or invalid `design/<game>/state.json`:
    `missing state.json for <game>` / `invalid state.json for <game>`.
  - Any slice not `done`: `slice <id> is <status>`.
  - No `TEST-REPORT.md` under `tests/<YYYY-MM-DD>/`: pick the latest date
    folder lexicographically; `missing TEST-REPORT.md in tests/<date>`.
  - Report lines matching the Critical bullet (`- [ ] Critical` or
    `**Critical**`) or a numbered item:
    `Critical finding in TEST-REPORT.md`.
  - Lines matching `NOT RUN` together with `saving` or `exploit`
    (case-insensitive):
    `NOT RUN saving/exploit in TEST-REPORT.md`.
  - Missing `design/<game>/RELEASE.md`: `missing RELEASE.md`.
- `actions`: trimmed numbered lines (`1. ...`) from `RELEASE.md`, in file order.
- `ok` is true only when `blockers` is empty.
- CLI: `node scripts/release.mjs preflight <game> [--root <dir>] [--json]`.
  - Ready: print `Preflight ok.` then each numbered action, exit 0.
  - Blocked: print each blocker to stderr, exit 1.
  - `--json` prints `{ ok, blockers, actions }` as JSON instead.
  - Read-only: no writes, no network, no Studio calls.

- [ ] **Step 1: Write failing tests**

Create `scripts/__tests__/release-preflight.test.mjs` with temp fixtures.

1. Missing `state.json` yields the exact blocker and empty actions.
2. A `qa` slice yields `slice <id> is qa`.
3. A Critical report line yields the Critical blocker.
4. A `NOT RUN` line mentioning saving or exploit yields the saving/exploit blocker.
5. A `NOT RUN` line mentioning devices only does not block.
6. Numbered `RELEASE.md` lines are returned trimmed and in order.
7. An older date folder without a report is ignored when a newer one has one.
8. Missing `RELEASE.md` blocks.
9. CLI ready exits 0 and prints numbered actions.
10. CLI blocked exits 1 and prints blockers to stderr.
11. `--json` prints the object; stdout stays parseable.
12. Filesystem is unchanged after every run.

Run `node --test scripts/__tests__/release-preflight.test.mjs` - fails.

- [ ] **Step 2: Implement `scripts/lib/release-preflight.mjs`**

Implement the collector with `node:` built-ins.
Reuse the pipeline lib only for the state shape; do not mutate.
Line matching is a small predicate; keep the exact messages above.

- [ ] **Step 3: Implement `scripts/release.mjs`**

Only the `preflight` command exists; anything else prints usage and exits 2.
Never write to disk; print per the interface.

- [ ] **Step 4: Update agent docs and regenerate**

In `team/agents/release-manager.md`, run preflight before the gate section;
a blocked preflight stops the release packet.
In `AGENTS.md`, the H3 message includes the preflight result and the
numbered outward actions the user approves.
Run `node scripts/harness.mjs` (this writes generated files and is allowed).

- [ ] **Step 5: Verify and commit**

Run `node --test scripts/__tests__/release-preflight.test.mjs` - pass.
Run `node scripts/check.mjs --quick` - pass.
Run `node scripts/harness.mjs --check` - exit 0.

```bash
git add \
  scripts/lib/release-preflight.mjs \
  scripts/release.mjs \
  scripts/__tests__/release-preflight.test.mjs \
  team/agents/release-manager.md \
  AGENTS.md
git commit -m "feat: add read-only release preflight with numbered actions"
```

---

### Task 21: Final benchmark report and docs sweep

**Files:**
- Create: `docs/benchmarks/2026-12-16-phase4.md`
- Modify: `docs/benchmarks/README.md` (Results table)
- Modify: `README.md` (layout, checks, customizing, troubleshooting)
- Modify: `AGENTS.md` (boundary read consistency)
- Modify: `studio-profile.md` (consistency only)
- Modify: `scripts/init.sh` / `scripts/init.ps1` (only if stale)
- Ensure: `docs/benchmarks/2026-12-16-phase2.md` exists

**Interfaces:**
- Consumes: Tasks 2, 3, 10, 15, 19 and 20 outputs.
- Produces: the Phase 4 report, a Results table and final docs consistency.

- [ ] **Step 1: Record Phase 4 quick metrics**

On a throwaway clone with Phase 4 applied:

- Time `node scripts/check.mjs` (full) and `--quick`, cold and warm.
- Run the fixed factory dispatch (one service, one controller, one remote,
  one feature file) and record wall-clock and tokens.
- Record `verify-game` MCP call count and failed runs on the reference slice.
- Where a number is unavailable, write `NOT MEASURED` with the reason.

Write results to `docs/benchmarks/2026-12-16-phase4.md`.

- [ ] **Step 2: Results table**

In `docs/benchmarks/README.md` add a Results table with columns
`Metric | Baseline | Phase 1 | Phase 2 | Phase 3 | Phase 4`.
One row per recorded metric; use recorded values only, never estimates;
leave `NOT MEASURED` where a cell has no recording.

- [ ] **Step 3: Docs sweep**

`README.md`:

- Checks paragraph names `node scripts/check.mjs --quick` and full.
- Project layout lists `AGENT-RULES.md`, `docs/`, `.context/`, `src/*/Kit/`,
  `scripts/new.mjs`, `pipeline.mjs`, `context.mjs`, `release.mjs`,
  `skill-index.mjs`, `check.mjs`, and `.agents/skills/INDEX.md`.
- Customizing covers Kit modules, generators, the pipeline ledger,
  context packs, the skill index and `node scripts/harness.mjs --check`.
- Troubleshooting: a missing tool is fixed with `rokit install`;
  harness drift is fixed by rerunning `node scripts/harness.mjs`.

`AGENTS.md`: boundary read consistency - checks, the `AGENT-RULES.md`
pointer, context packs, builder resume, ledger commands and the overlap
rule, and the preflight step in the H3 message.

`studio-profile.md`: consistency only; no behavior changes.

`scripts/init.sh` / `scripts/init.ps1`: update only if they still list
stale commands; otherwise leave unchanged.

- [ ] **Step 4: Final verification**

- `node scripts/check.mjs` (full) - pass.
- `node scripts/check.mjs --quick` - pass.
- `node scripts/check.mjs --quick` covers the Node script tests - pass.
- `node scripts/harness.mjs --check` - exit 0.
- `node scripts/skill-index.mjs --check` - exit 0.
- `node scripts/context.mjs reference 1` - pack regenerates.
- Grep README, AGENTS and init scripts for stale six-command lists; none remain.
- `git status --short` shows only expected files.

- [ ] **Step 5: Commit**

```bash
git add \
  docs/benchmarks/2026-12-16-phase4.md \
  docs/benchmarks/README.md \
  README.md \
  AGENTS.md \
  studio-profile.md \
  scripts/init.sh \
  scripts/init.ps1
git commit -m "docs: record final benchmark summary and update workflow documentation"
```

---

