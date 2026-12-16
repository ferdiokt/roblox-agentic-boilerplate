# Reference: tech plan

Fixture plan for the dev-loop reference slice. Implementation of this plan runs on a throwaway clone, never in the boilerplate itself.

## Services and controllers
- `CollectService` (server): owns collecting and the balance. Validates every collect, updates `Coins` in the player's profile, respawns the coin, replies with the new balance.
- `HudController` (client): shows `Coins: <n>` and updates it from the server's reply and the replicated balance.

## Remotes
- `CollectItem` (event, client -> server): argument is the coin instance id (a string). The server checks that the argument is a string of at most 32 characters, that the coin exists and is currently available, that the player has a character within 12 studs of the coin, and that the player is under the rate limit of 5 calls per second. Anything else is dropped silently. The client never sends an amount.
- `BalanceChanged` (event, server -> client): the new `Coins` value.

## Data schema
- v1 (current): `{ SchemaVersion = 1 }`.
- v2: adds `Coins: number`, starting at 0.
- Migration v1 -> v2: `migrations[2]` sets `data.Coins = 0` if absent.
- `SchemaVersion` in `src/server/DataTemplate.luau` is bumped to 2 with the template and the migration in the same change.

## Budgets
- 12 coin parts, no per-frame server work; collects are event driven.
- One remote call per collect; no polling.

## Slices

### Slice 1: Collect and bank
Collect a coin, see the balance on the HUD, and keep it across rejoin. Implementation runs on a throwaway clone.

Files:
- `src/server/Services/CollectService.luau`
- `src/client/Controllers/HudController.luau`
- `src/server/DataTemplate.luau`
- `src/shared/Remotes.luau`
- `design/reference/features/collect.md`

Proves:
- `design/reference/features/collect.md`

Done when: first collect under 10 s, HUD matches the server balance, a spoofed or over-rate `CollectItem` changes nothing, and the balance survives rejoin and a v1 save migrates with `Coins = 0`.
