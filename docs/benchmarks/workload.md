# Reference workload

A one-screen slice, built only on a throwaway clone and never merged.

## Slice
- A spawnable collectible grants currency to a server-owned balance.
- The HUD shows the balance and updates when it changes.
- The balance saves per player and survives rejoin.

## Acceptance
- Solo play: collect an item, the balance increases, the HUD updates.
- Rejoin loads the saved balance.
- `node scripts/check.mjs` passes.
- `design/reference/features/collect.md` exists.
- `verify-game` drives the mechanic in Studio.

## Metric rows to fill (each run)
|Metric|Kind|
|---|---|
|Time-to-H2 (wall-clock, user wait excluded)|primary|
|Tokens (omp transcript input + output, per dispatch and total)|primary|
|MCP calls (total, and verify-game calls after Phase 4)|primary|
|Failed runs (checks, reviews, QA, verify-game)|primary|
|Check wall-clock: wally install, stylua, selene, lune test, sourcemap + luau-lsp, rojo build|secondary|
|Escaped Critical/High defects|secondary|
|Tool versions, host OS, timestamps, failures|context|
