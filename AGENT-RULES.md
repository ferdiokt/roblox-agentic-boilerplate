# Worker router

Producer pipeline rules live in `AGENTS.md`. Read `studio-profile.md` (stricter rule wins) and the context pack passed by the producer.

- **Code ownership**: write Luau in `src/` and specs in `tests/`. Never edit Rojo-managed scripts through Studio MCP.
- **Required helpers**: use `src/shared/Remotes.luau` (`Remotes`), `src/shared/Kit/{RemoteHandler,Validate,RateLimit,Clock,Migration,Ledger,Inventory,ReceiptLedger,Rng,RoundState}.luau`, `src/server/Services/DataService.luau` (`DataService`), and `src/server/DevHooks.luau` (`DevHooks`). Enforced statically by `node scripts/invariants.mjs`.
- **Scaffold**: `node scripts/new.mjs <service|controller|remote|spec|feature|slice|vertical> ...`
- **Verification**: run `node scripts/check.mjs --quick --compact` while iterating and `node scripts/check.mjs --compact` before finishing (`lune run test` runs `tests/*.spec.luau`).
- **Studio runs**: follow `verify-game` and `studio-profile.md` (`TestTools.status()`, `swapStore()`, live `DataService.getStoreName()` check, `runChecks()`, `removeScaffold()`, `restoreStore()`). Never Play on the live DataStore.
- **Skills**: load only skills listed under `## Skills` in your context pack (or role prompt if no pack). Use `INDEX.md` `L<start>-L<end>` ranges when a skill exceeds 15 KB. State loaded skills.
- **Handoffs**: update `design/<game>/features/` in the same change and write `.orchestration/<game>/handoffs/<slice>-<role>.json` matching `schemas/slice-handoff.schema.json`. Validate with `node scripts/validate-handoffs.mjs`.
- **Outward boundary**: never publish, upload, price, or spend without explicit user approval. Report concise results (<=15 lines) with changed files, checks/playtests, log errors, and unverified items.
