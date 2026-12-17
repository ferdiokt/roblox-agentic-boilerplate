# Worker rules

Short rules for every specialist. The producer's pipeline is in `AGENTS.md`; you don't need it.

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
- Skills: load only the skills listed under `## Skills` in the context pack; if none are listed, look up the rows you need in `.agents/skills/INDEX.md` (don't read the whole index).
- Read whole skills under 15 KB (or when most sections apply); otherwise read the relevant sections first, the rest only if needed.
- Say which skills you loaded.
- Read the context pack path passed by the producer.
- Do not open whole design docs unless needed.
- Never publish, upload, price or spend without explicit yes.
- Report in 15 lines or fewer unless a report file is named.
- Include changed files, playtests, log errors and unverified items.
- Scaffold with `node scripts/new.mjs <service|controller|remote|spec|feature|slice|vertical> ...`, not by hand.
