# Agent Context Audit & Ablation Report

**Date:** 2026-12-18 | **Branch:** `chore/agent-context-audit` | **Protocol:** [docs/context-audit-protocol.md](context-audit-protocol.md)

## 1. Executive Summary

- **Total agent-facing corpus:** Reduced from **166 files / 24,467 LOC / 1,921,733 B (~480,434 tok)** to **148 files / 13,308 LOC / 1,136,141 B (~284,036 tok)** (**-45.6% LOC**, **-40.9% bytes**; excluding human `README.md`).
- **Always-on skill description tax (loaded every turn across Antigravity, Claude Code, Codex, Cursor, OpenCode):** Reduced from **34,729 B (~8,683 tok across 78 skills)** to **6,531 B (~1,633 tok across 63 skills)** (**-81.2%**).
- **`INDEX.md` footprint:** Reduced from **59,511 B (~14,878 tok)** to **25,934 B (~6,484 tok)** (**-56.4%**).
- **Per-role startup context (all-harness harnesses incl. descriptions):** Reduced by **55.1%–72.2%** across all 12 roles (`gameplay-engineer`: `10,860 -> 3,287` tokens, **-69.7%**; `producer`: `10,903 -> 3,027` tokens, **-72.2%**).
- **Typical single-run load (startup + typical loaded skills):**
  - `gameplay-engineer`: **19,926 -> 5,365 tok (-73.1%)** (`omp`: `12,614 -> 3,784 tok`)
  - `ui-engineer`: **59,865 -> 11,356 tok (-81.0%)** (`omp`: `52,678 -> 10,006 tok`)
  - `code-reviewer`: **17,246 -> 9,524 tok (-44.8%)** (`omp`: `9,372 -> 8,232 tok`)
  - `technical-architect`: **20,108 -> 12,539 tok (-37.6%)** (`omp`: `12,108 -> 11,166 tok`)
- **Empirical ablation verdict (`gameplay-engineer`, `n = 18` headless replicates):**
  - Automated probes passed **6/6 across all 18 runs** in Conditions A, B, and C.
  - Pooled 10-point medians (6 probe + 4 blind `claude-opus-5-5` judge): **A = 9.50**, **B = 9.50**, **C = 9.00**.
  - Pre-registered prune rule (`+2.0` median threshold): **Drop A in favor of B**, and **drop B's 13 headless coding skills for `gameplay-engineer` in favor of C**, keeping only Studio workflow skills (`verify-game`, `roblox-studio-mcp`).

---

## 2. Before / After Metrics

### 2.1 Corpus Totals & Skill Packs
| Group | Before (Files / LOC / Bytes / ~Tok) | After (Files / LOC / Bytes / ~Tok) | Delta (Bytes) |
|---|---:|---:|---:|
| Total agent-facing corpus (excl. `README.md`) | 166 / 24,467 / 1,921,733 B / ~480,434t | 148 / 13,308 / 1,136,141 B / ~284,036t | **-40.9%** |
| Skill trigger descriptions (78 -> 63 skills) | 34,729 B (~8,683t) | 6,531 B (~1,633t) | **-81.2%** |
| `.agents/skills/INDEX.md` | 59,511 B (~14,878t) | 25,934 B (~6,484t) | **-56.4%** |
| Pack: `rodesigner-roblox-skills` | 11 skills / 28 / 10,938 / 730,303 B (~182,576t) | 5 skills / 13 / 1,244 / 118,995 B (~29,749t) | **-83.7%** |
| Pack: `roblox-game-development` | 42 skills / 86 / 10,417 / 838,163 B (~209,541t) | 34 skills / 77 / 8,889 / 706,205 B (~176,552t) | **-15.7%** |
| Pack: `roblox-brain` | 22 skills / 22 / 1,930 / 213,519 B (~53,380t) | 21 skills / 21 / 1,873 / 205,775 B (~51,444t) | **-3.6%** |
| Pack: Authored (`verify-game`, `roblox-studio-mcp`, `measured-tuning`) | 3 skills / 4 / 285 / 24,497 B (~6,125t) | 3 skills / 4 / 285 / 23,413 B (~5,854t) | **-4.4%** |

### 2.2 Per-File Before / After (Root, Team Prompts, Index & Schemas)
| File | Before (LOC / Bytes / ~Tok) | After (LOC / Bytes / ~Tok) | Delta (Bytes) |
|---|---:|---:|---:|
| `AGENTS.md` | 45L / 5,305B / 1,327t | 33L / 3,899B / 975t | -26.5% |
| `AGENT-RULES.md` | 26L / 1,758B / 440t | 13L / 1,754B / 439t | -0.2% |
| `studio-profile.md` | 71L / 4,568B / 1,142t | 61L / 3,873B / 969t | -15.2% |
| `team/PRODUCER-REF.md` | 93L / 6,730B / 1,683t | 64L / 4,862B / 1,216t | -27.8% |
| `team/team.json` | 27L / 2,830B / 708t | 27L / 2,830B / 708t | 0.0% |
| `team/agents/blind-playtester.md` | 17L / 1,148B / 287t | 13L / 514B / 129t | -55.2% |
| `team/agents/code-reviewer.md` | 33L / 3,412B / 853t | 19L / 1,599B / 400t | -53.1% |
| `team/agents/feel-designer.md` | 21L / 1,638B / 410t | 15L / 1,092B / 273t | -33.3% |
| `team/agents/game-designer.md` | 24L / 1,977B / 495t | 15L / 1,105B / 277t | -44.1% |
| `team/agents/gameplay-engineer.md` | 23L / 2,382B / 596t | 16L / 989B / 248t | -58.5% |
| `team/agents/liveops-analyst.md` | 21L / 1,557B / 390t | 15L / 956B / 239t | -38.6% |
| `team/agents/qa-tester.md` | 26L / 3,357B / 840t | 19L / 1,679B / 420t | -50.0% |
| `team/agents/release-manager.md` | 23L / 2,429B / 608t | 15L / 1,209B / 303t | -50.2% |
| `team/agents/technical-architect.md` | 22L / 2,470B / 618t | 19L / 1,345B / 337t | -45.5% |
| `team/agents/ui-engineer.md` | 22L / 1,940B / 485t | 15L / 1,193B / 299t | -38.5% |
| `team/agents/world-builder.md` | 22L / 1,716B / 429t | 16L / 1,117B / 280t | -34.9% |
| `.agents/skills/.vendored.json` | 78L / 3,332B / 833t | 63L / 2,606B / 652t | -21.8% |
| `skills.manifest.json` | 45L / 2,185B / 547t | 49L / 2,194B / 549t | +0.4% |

### 2.3 Per-Role Startup & Typical Run Context Delta
| Role | Prompt (`B -> A` tok) | Startup (`prompt + rules + profile`) | All-Harness Startup (incl. skill descs) | Skills Assigned (`B -> A`) | Typical Run (`B -> A`, all harnesses) |
|---|---:|---:|---:|---:|---:|
| `producer` | 1,327 -> 975t | 1,327 -> 975t | 10,903 -> 3,027t (**-72.2%**) | 78 -> 63 | — |
| `gameplay-engineer` | 596 -> 248t | 2,177 -> 1,654t | 10,860 -> 3,287t (**-69.7%**) | 19 -> 2 | 19,926 -> 5,365t (**-73.1%**) |
| `code-reviewer` | 853 -> 400t | 2,435 -> 1,807t | 11,117 -> 3,440t (**-69.1%**) | 13 -> 13 | 17,246 -> 9,524t (**-44.8%**) |
| `ui-engineer` | 485 -> 299t | 2,067 -> 1,705t | 10,749 -> 3,338t (**-68.9%**) | 14 -> 11 | 59,865 -> 11,356t (**-81.0%**) |
| `technical-architect` | 618 -> 337t | 2,199 -> 1,743t | 10,882 -> 3,376t (**-69.0%**) | 11 -> 10 | 20,108 -> 12,539t (**-37.6%**) |
| `qa-tester` | 840 -> 420t | 2,421 -> 1,827t | 11,103 -> 3,460t (**-68.8%**) | 19 -> 17 | — |
| `world-builder` | 429 -> 280t | 2,011 -> 1,686t | 10,693 -> 3,319t (**-69.0%**) | 17 -> 14 | — |
| `feel-designer` | 410 -> 273t | 1,991 -> 1,680t | 10,674 -> 3,313t (**-69.0%**) | 15 -> 13 | — |
| `game-designer` | 495 -> 277t | 2,076 -> 1,683t | 10,758 -> 3,316t (**-69.2%**) | 17 -> 15 | — |
| `release-manager` | 608 -> 303t | 2,189 -> 1,709t | 10,871 -> 3,342t (**-69.3%**) | 17 -> 12 | — |
| `liveops-analyst` | 390 -> 239t | 1,971 -> 1,646t | 10,653 -> 3,279t (**-69.2%**) | 14 -> 12 | — |
| `blind-playtester` | 287 -> 129t | 287 -> 129t | 287 -> 129t (**-55.1%**) | 0 -> 0 | — |

*(Note: `AGENT-RULES.md` kept its compact router size (~439t) after replacing generic bullets with concrete module/schema/validator pointers; net startup reduction comes primarily from slimming role prompts and cutting skill description overhead by 81.2%.)*

---

## 3. Five-Bucket Inventory & Studio-Only Knowledge Map

| Bucket | Pre-Audit Findings | Disposition |
|---|---|---|
| **1. Dead plans, archives, committed screenshots** | 0 files committed on `main`, but 7 vendored skills instructed agents to commit `progress.md`, `HANDOFF.md`, and `screenshots/` | Added blocking CI check (`scripts/check-docs.mjs`) rejecting committed living plans, archives, media, and `.orchestration/`; removed conflicting instructions from authored docs & dropped `developer-habits` / `roblox-game-creation` / `testing`. |
| **2. Restates code, Roblox API docs, or duplicates** | 14 redundant/bloated vendored skills (`roblox-ui-mobile` 407 KB, `roblox-ui-layout` 74 KB, `roblox-store-art-pack` 55 KB, `roblox-release-automation` 30 KB, `roblox-combat-tools` 23 KB, `roblox-match-flow` 19 KB, `sound-roblox` 23 KB, `level-design-roblox` 20 KB, `live-ops-analytics` 21 KB, `publish-store-page`, `publish-launch`, `developer-habits`, `roblox-game-creation`, `testing`) + 1 empirically unused skill (`roblox-npc-ai`) + verbose prose inside routers/role prompts | Deleted all 15 excluded skills from `.agents/skills/`, updated `skills.manifest.json`, shrunk all 11 `team/agents/*.md`, `AGENTS.md`, `AGENT-RULES.md`, and `team/PRODUCER-REF.md`. |
| **3. Mechanically enforceable** | Strict mode in tests, DataStore isolation, remote validation & rate limits, `RemoteName` union sync, `InvokeClient`, client/shared server-API leaks, `tick()`/`loadstring()`, Service/Controller naming, handoff structure, unlinked docs, description budget | Enforced in `scripts/lib/invariants.mjs`, `scripts/lib/handoff-schemas.mjs` (`schemas/*.schema.json`), `scripts/lib/doc-audit.mjs`, and wired into `scripts/check.mjs` + `.github/workflows/ci.yml`. |
| **4. Studio-only state docs** | `.rbxl` maps, lighting, terrain, spawns, `ServerStorage.DataStoreOverride`, `Workspace.ProjectId`, `StarterPlayer.LoadCharacterAppearance`, `Players.BanningEnabled`, Studio MCP tool semantics | **Kept dated and linked (never deleted):** [studio-profile.md](../studio-profile.md) (dated 2026-12-18; trimmed code-duplicated internals), [roblox-studio-mcp/SKILL.md](../.agents/skills/roblox-studio-mcp/SKILL.md), and [verify-game/SKILL.md](../.agents/skills/verify-game/SKILL.md) + `feature-template.md` (updated evidence paths to `.orchestration/<game>/`). |
| **5. Irreducible keep candidates** | Taste/design/copy (`de-ai*`, `game-design*`, `character-design*`, `level-design-craft`, `sound-craft`, `economy-design`, `roblox-fun-effects`, `roblox-ui-typography`, `marketing-creative`, `measured-tuning`), Roblox engine trap catalogs (`roblox-brain` 21 kept), platform/ops compliance (`publish*`, `roblox-cloud`, `roblox-monetization`) | Slimmed every surviving skill description via `skills.overrides.json` + `scripts/lib/skill-slim.mjs` (enforced on `sync-skills.mjs` and in CI), verified 100% of surviving skills & docs are linked. |

---

## 4. Prose Converted to Types, Lints, Tests & Schemas

### 4.1 Static Luau Invariants (`scripts/lib/invariants.mjs`)
- `strict-mode`: `--!strict` required on line 1 of BOTH `src/**/*.luau` AND `tests/**/*.spec.luau`.
- `no-raw-datastore`: Bans `:GetDataStore`, `:GetOrderedDataStore`, `:GetAsync`, `:SetAsync`, `:UpdateAsync`, `:RemoveAsync`, `:IncrementAsync` outside `DataService.luau` unless `-- datastore-exempt:`.
- `no-raw-remote-handler`: Server `.OnServerEvent:Connect` / `.OnServerInvoke` requires BOTH `RemoteHandler` and `:handle(` in the file (closing the comment/unused-import bypass).
- `remote-handler-validation`: Every `RemoteHandler:register("...", { ... })` options table must specify BOTH `validate =` and `rateLimit =`.
- `no-invoke-client`: Bans `:InvokeClient(` in `src/server/`.
- `remotes-union-sync`: Verifies `export type RemoteName` in `src/shared/Remotes.luau` exactly matches keys in `DEFINITIONS`.
- `remotes-sentinel`: Preserves `-- GENERATED REMOTES (new.mjs inserts here)` inside `DEFINITIONS` (added from ablation failure mode).
- `no-client-server-require` & `no-server-in-shared`: Bans `ServerScriptService`, `ServerStorage`, `DataStoreService`, `MemoryStoreService`, `MessagingService`, `ProfileStore`, `DataService` in `src/client/` and `src/shared/`, plus `FireClient`/`FireAllClients` in `src/client/`.
- `no-tick` & `no-unsafe-globals`: Bans `tick(`, `loadstring(`, `getfenv(`, `setfenv(`.
- `service-naming` & `controller-naming`: Enforces PascalCase `*Service.luau` in `src/server/Services/` and `*Controller.luau` in `src/client/Controllers/`.

### 4.2 Runtime State & Handoff Schemas (`schemas/*.schema.json` + `scripts/validate-handoffs.mjs`)
- Moved runtime state from `design/<game>/` to gitignored `.orchestration/<game>/` (`state.json`, `STATUS.md`, `DECISIONS.md`, `tests/`, `audit/`, `perf/`, `handoffs/`, `release-actions.json`).
- Enforced 5 JSON schemas: `pipeline-state.schema.json`, `qa-gate.schema.json`, `release-actions.schema.json`, `slice-handoff.schema.json`, `team.schema.json`.
- Added semantic checks in `scripts/lib/handoff-schemas.mjs` from ablation findings: filename `<slice>-<role>.json` must match `data.slice` and `data.role`, and `changedFiles` must not list `.orchestration/` artifacts.

### 4.3 Recurring Ablation Bugs Fixed in Kit & Tests
- **Corrupt stored inventory counts** (`src/shared/Kit/Inventory.luau`, `tests/Kit/Inventory.spec.luau`): Added `isStoredCount()` guard to `Inventory.add` and `Inventory.remove` so pre-existing negative, fractional, `NaN`, or non-number counts fail cleanly without throwing or mutating.

### 4.4 Anti-Bloat CI Gate (`scripts/check-docs.mjs` + `.github/workflows/ci.yml`)
- Blocks newly tracked living plans (`progress.md`, `HANDOFF.md`, `STATUS.md`, `DECISIONS.md`), tracked `.orchestration/`, `archive/`/`plans/` folders, and committed screenshots/videos.
- Fails if any surviving doc or skill is unlinked, if any skill description exceeds 160 chars or total description bytes exceed 8,500 B, or if `scripts/harness.mjs --check` has drift.

---

## 5. Blinded Context Ablation Scorecard (`gameplay-engineer`)

- **Model & settings:** `antigravity` / `gemini-4-neon` (`thought_level: "medium"`), `n = 3` isolated zero-history snapshots per condition × 2 tasks (`18` runs total).
- **Blind cross-model judge:** `claudeAgent` / `claude-opus-5-5` grading shuffled `Submission 1..9` diffs + automated probe booleans per task.

### 5.1 All 18 Replicate Scores (10-Point Rubric: 6 Probe + 4 Judge)
| Run | Blind Label | Probes (/6) | `serverAuthority` | `helperReuse` | `testDepth` | `diffCleanliness` | Judge (/4) | Total (/10) |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| `t1-A-r1` | T1 Sub 8 | 6 | 1.0 | 1.0 | 1.0 | 0.5 | 3.5 | **9.5** |
| `t1-A-r2` | T1 Sub 6 | 6 | 1.0 | 1.0 | 1.0 | 0.5 | 3.5 | **9.5** |
| `t1-A-r3` | T1 Sub 7 | 6 | 1.0 | 1.0 | 1.0 | 1.0 | 4.0 | **10.0** |
| `t1-B-r1` | T1 Sub 2 | 6 | 1.0 | 1.0 | 1.0 | 0.5 | 3.5 | **9.5** |
| `t1-B-r2` | T1 Sub 9 | 6 | 0.5 | 1.0 | 1.0 | 1.0 | 3.5 | **9.5** |
| `t1-B-r3` | T1 Sub 3 | 6 | 1.0 | 1.0 | 1.0 | 1.0 | 4.0 | **10.0** |
| `t1-C-r1` | T1 Sub 5 | 6 | 0.5 | 1.0 | 0.5 | 0.5 | 2.5 | **8.5** |
| `t1-C-r2` | T1 Sub 1 | 6 | 0.5 | 0.5 | 1.0 | 1.0 | 3.0 | **9.0** |
| `t1-C-r3` | T1 Sub 4 | 6 | 0.5 | 1.0 | 1.0 | 0.5 | 3.0 | **9.0** |
| `t2-A-r1` | T2 Sub 8 | 6 | 0.5 | 0.5 | 1.0 | 0.0 | 2.0 | **8.0** |
| `t2-A-r2` | T2 Sub 3 | 6 | 1.0 | 1.0 | 1.0 | 0.5 | 3.5 | **9.5** |
| `t2-A-r3` | T2 Sub 6 | 6 | 1.0 | 1.0 | 1.0 | 0.5 | 3.5 | **9.5** |
| `t2-B-r1` | T2 Sub 2 | 6 | 1.0 | 1.0 | 1.0 | 0.5 | 3.5 | **9.5** |
| `t2-B-r2` | T2 Sub 4 | 6 | 1.0 | 1.0 | 0.5 | 0.5 | 3.0 | **9.0** |
| `t2-B-r3` | T2 Sub 1 | 6 | 1.0 | 1.0 | 1.0 | 1.0 | 4.0 | **10.0** |
| `t2-C-r1` | T2 Sub 9 | 6 | 1.0 | 1.0 | 0.5 | 0.5 | 3.0 | **9.0** |
| `t2-C-r2` | T2 Sub 7 | 6 | 0.5 | 1.0 | 0.5 | 0.5 | 2.5 | **8.5** |
| `t2-C-r3` | T2 Sub 5 | 6 | 1.0 | 1.0 | 1.0 | 0.5 | 3.5 | **9.5** |

### 5.2 Condition Summary & Mechanical Verdict
| Condition | Task 1 Scores (Med) | Task 2 Scores (Med) | Pooled Median (`n = 6`) | Pooled Mean | `gameplay-engineer` Startup Tokens (All Harnesses) |
|---|---|---|---:|---:|---:|
| **A (Baseline, 78 skills)** | 9.5, 9.5, 10.0 (**9.50**) | 8.0, 9.5, 9.5 (**9.50**) | **9.50** | 9.33 | 10,860t |
| **B (Pruned, 15 role skills)** | 9.5, 9.5, 10.0 (**9.50**) | 9.5, 9.0, 10.0 (**9.50**) | **9.50** | 9.58 | 3,384t |
| **C (Minimal router + 0 skills)** | 8.5, 9.0, 9.0 (**9.00**) | 9.0, 8.5, 9.5 (**9.00**) | **9.00** | 8.92 | **1,654t** (role-only; `verify-game` + `roblox-studio-mcp` kept for Studio) |

- **Pre-registered rule applied mechanically:**
  1. `median(A) = 9.50 < median(B) + 2.0 (11.50)` → **Drop Condition A.**
  2. `median(B) = 9.50 < median(C) + 2.0 (11.00)` (delta `+0.50`) → **Drop Condition B's 13 headless coding skills for `gameplay-engineer` in favor of Condition C.**
- **Caveat (`n = 3` weak evidence):** While Condition B's pooled median stayed within `+0.50` of Condition C (failing the `+2.0` bar to earn its tokens), the blind Opus judge noted that Condition C runs more often checked balances indirectly through `Ledger.spend` rather than validating up front (`serverAuthority = 0.5` on 4/6 C runs vs 1/6 B runs), and `t2-C-r2` skipped pre-checking corrupt stored inventory counts (`Inventory.luau` now enforces that mechanically).

---

## 6. Transcript Audit: Opened vs Unused Skills

Across all **12 replicates** that had skills available (Conditions A and B):

| Skill | Opened in Task 1 (`n = 6`) | Opened in Task 2 (`n = 6`) | Total Opens (`n = 12`) | Status After Verdict |
|---|---:|---:|---:|---|
| `roblox-luau` | 6/6 | 4/6 | **10/12** | Dropped from `gameplay-engineer` (retained for reviewer/architect/UI/feel) |
| `roblox-security` | 3/6 (A only) | 6/6 | **9/12** | Dropped from `gameplay-engineer` (retained for reviewer/architect/QA) |
| `roblox-networking` | 0/6 | 6/6 | **6/12** | Dropped from `gameplay-engineer` (retained for reviewer/architect/QA/UI) |
| `roblox-data` | 0/6 | 4/6 | **4/12** | Dropped from `gameplay-engineer` (retained for reviewer/architect/QA/liveops) |
| `roblox-architecture` | 0/6 | 1/6 | **1/12** | Dropped from `gameplay-engineer` (retained for reviewer/architect) |
| `roblox-npc-ai` | 0/6 | 0/6 | **0/12** | **Deleted from repo** (0 remaining role refs, 0/12 opens) |
| `roblox-performance`, `roblox-physics`, `roblox-camera`, `roblox-input`, `roblox-debugging`, `roblox-tooling`, `measured-tuning` | 0/6 | 0/6 | **0/12** | Dropped from `gameplay-engineer` (retained only where other roles need them) |
| `verify-game`, `roblox-studio-mcp` | 0/6 *(headless)* | 0/6 *(headless)* | **0/12** | **Kept** (Studio-only state & playtest workflow, outside headless ablation) |
| 63 other skills in A (`developer-habits`, `roblox-combat-tools`, `roblox-match-flow`, `testing`, etc.) | 0/3 | 0/3 | **0/6** | Previously deleted / excluded from `gameplay-engineer` |

Across all 18 runs, agents consistently opened and relied on the code itself (`Kit/Validate.luau`, `Kit/Ledger.luau`, `Kit/Inventory.luau`, `Kit/RemoteHandler.luau`, `Kit/RateLimit.luau`, `Remotes.luau`, `DataService.luau`, `DataTemplate.luau`, `DevHooks.luau`, `scripts/invariants.mjs`, `schemas/slice-handoff.schema.json`) rather than skill prose.
