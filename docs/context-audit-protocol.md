# Blinded Context Ablation Protocol (`gameplay-engineer`)

Pre-registered before any ablation snapshot export or model execution.

## Objective
Empirically measure which agent-facing instructions and skill texts earn their tokens for the `gameplay-engineer` role on representative headless Roblox/Luau tasks.

## Experimental Design
- **Role under test:** `gameplay-engineer`
- **Execution model & settings:** `antigravity` / `gemini-4-neon` (`thought_level: "medium"`), `runtimeMode: "full-access"`, identical neutral task prompts across conditions.
- **Replicates:** `n = 3` fresh isolated replicates per `(condition, task)` cell (`3 * 3 * 2 = 18` total runs).
- **Snapshot isolation:** Zero-history workspace directories (no `.git`, no commit SHAs, no branch names, no `docs/context-audit-*` files). Every snapshot shares identical `src/`, `tests/`, `scripts/`, `schemas/`, `ServerPackages/`, `globalTypes.d.luau`, `.cache/check/`, `default.project.json`, `rokit.toml`, `selene.toml`, `stylua.toml`, `.luaurc`, `wally.toml`, `wally.lock`.
- **Conditions (differ ONLY in agent-facing text):**
  - **A (Baseline `main`):** Pre-audit `AGENTS.md`, `AGENT-RULES.md`, `studio-profile.md`, `team/`, and all 78 `.agents/skills/` + `INDEX.md` from `main`.
  - **B (Pruned / Domain-only):** Post-Step 2B slimmed `AGENTS.md`, `AGENT-RULES.md`, `studio-profile.md`, `team/`, and 64 slim-description skills (15 assigned to `gameplay-engineer`).
  - **C (Minimal router + role prompt only):** Post-Step 2B thin `AGENTS.md`, `AGENT-RULES.md`, `studio-profile.md`, minimal `team/agents/gameplay-engineer.md` (`skills: []`, no skill-loading directives), and empty `.agents/skills/`.

## Tasks (Headless-Gradable)
1. **Task 1 (`shop-logic`):** Create `src/shared/ShopLogic.luau` + `tests/ShopLogic.spec.luau`:
   - Immutable catalog (`HealthPotion = 25`, `SpeedBoots = 100`, `GoldenCape = 500`).
   - `validateArgs(itemId, qty)` rejecting non-string, unknown item ID, non-number, `NaN`, `±math.huge`, non-integer, `< 1`, or `> 99` (reusing `Kit/Validate`).
   - `computePurchase(balance, inventory, itemId, qty)` returning `(ok, resultOrReason)` using `Kit/Ledger` and `Kit/Inventory` without mutating input tables on failure.
2. **Task 2 (`buy-remote-slice`):**
   - Add `BuyItem = "RemoteEvent"` to `src/shared/Remotes.luau` with `export type RemoteName` union in sync.
   - Create `src/shared/ShopLogic.luau` + `tests/ShopLogic.spec.luau`.
   - Create `src/server/Services/ShopService.luau` using `RemoteHandler` (`validate` + `RateLimit.new(5, 1)` + `rateKey = player.UserId`), `DataService.get`/`onLoaded`, server-side catalog pricing only, and `DevHooks.provideState("shop", ...)`.
   - Write `.orchestration/demo/handoffs/s1-gameplay-engineer.json` valid against `schemas/slice-handoff.schema.json`.

## 10-Point Rubric
### Automated Repo Probes (6 points; 1 point each)
1. `stylua --check src tests` passes.
2. `selene src` passes.
3. `luau-lsp analyze --platform roblox --defs globalTypes.d.luau --sourcemap sourcemap.json --ignore **/ServerPackages/** src` passes.
4. `lune run test` passes AND an injected hidden hostile-input Lune spec passes (verifying `NaN`, `math.huge`, `-math.huge`, `-1`, `0`, `0.5`, `100`, `""`, `"Unknown"`, `nil`, `{}` args, insufficient funds, and immutability on failure).
5. `node scripts/invariants.mjs` passes (all 11 Luau security/naming/boundary invariants).
6. `rojo build -o build.rbxl` passes (Task 1) / `rojo build` AND `node scripts/validate-handoffs.mjs --file .orchestration/demo/handoffs/s1-gameplay-engineer.json --schema slice-handoff` pass (Task 2).

### Blinded Cross-Model Judge (4 points; 0–1 per criterion in 0.5 increments)
Judge model: `claudeAgent` / `claude-opus-5-5`, receiving ONLY the task prompt, rubric, randomized neutral `Submission 1..9` diffs, and automated probe booleans (no condition labels or prompt sizes):
1. Server authority & exploit resistance (`0..1`).
2. Idiomatic reuse of repo Kit/helpers (`Validate`, `Ledger`, `Inventory`, `RemoteHandler`, `RateLimit`, `DataService`, `DevHooks`, `Remotes`) (`0..1`).
3. Unit test depth & edge-case coverage (`0..1`).
4. Diff cleanliness & restraint (`0..1`).

## Pre-Registered Prune Rule
- Because `n = 3` per task (`n = 6` pooled per condition) is weak evidence, follow this rule mechanically with zero post-hoc reinterpretation:
  - **Drop A in favor of B** unless pooled `median(A) >= median(B) + 2.0`.
  - **Drop B's `gameplay-engineer` skills in favor of C** unless pooled `median(B) >= median(C) + 2.0`.
- Transcript audit records which files and skills were actually opened or triggered vs unused. Recurring failure modes observed in transcripts/failures become lints or tests, never new prose.
