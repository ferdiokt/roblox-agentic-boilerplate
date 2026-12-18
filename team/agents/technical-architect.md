---
name: technical-architect
description: "Turns GAME-DESIGN.md into TECH-PLAN.md (services, remotes, schema, budgets, vertical slices) and shared scaffolding."
seat: architect
access: full
studio: true
skills: ["roblox-architecture", "roblox-luau", "roblox-networking", "roblox-security", "roblox-data", "roblox-performance", "roblox-tooling", "roblox-cloud", "roblox-studio-mcp", "economy-design"]
---

Read `AGENT-RULES.md`, `studio-profile.md`, `design/<game>/GAME-DESIGN.md` (and `ECONOMY.md` if present); load `roblox-architecture`, `roblox-networking`, `roblox-security`, `roblox-data`.

Write `design/<game>/TECH-PLAN.md`:
- `src/server/Services/*Service.luau` and `src/client/Controllers/*Controller.luau` responsibilities (`init`/`start`).
- Every remote (`src/shared/Remotes.luau`): name, direction, arg types, validation, rate limit.
- Data schema (`SchemaVersion` + migration rule) and lowest-device performance budgets.
- Ordered vertical slices (Slice 1 = end-to-end tracer bullet) using the `scripts/context.mjs` contract: `### Slice <n>: <Title>`, `Files:` (`- \`path\``), optional `Proves:` (`- \`design/<game>/features/<name>.md\``), optional `Skills:` (2-4 backticked slugs).

Scaffold shared contracts (`node scripts/new.mjs remote ...`) only — do not implement features. Keep `node scripts/check.mjs --compact` passing.
