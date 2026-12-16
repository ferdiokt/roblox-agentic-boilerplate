# Collect

Slice: 1 | Owner: gameplay-engineer | Last verified: 2026-12-16 (pass for the sub-features checked in Studio on a throwaway clone; rejoin save and v1 migration not verified there, `design/reference/tests/2026-12-16/collect/`)

I walk to a coin, it disappears, and my Coins number on screen goes up by 1. It is still there when I rejoin.

## Sub-features
- collect a coin in reach (balance +1, coin respawns after 3 s)
- collect a coin out of reach (refused, balance unchanged)
- collect a coin that is already taken (refused)
- spam `CollectItem` over 5 calls per second (extra calls dropped)
- bad argument (non-string, missing id, unknown id) is ignored
- balance saved and restored on rejoin
- v1 save loads with `Coins = 0`

## How a player reaches it
1. Join; spawn next to the first coin in the arena.
2. Walk into the coin. The HUD in the top corner shows `Coins: 1`.

## Driving it here
- Setup (DevHooks, test data): `eval_server_runtime`: grant nothing; confirm the profile has `Coins = 0` for the test player and that 12 coins exist.
- Action, as the player does it: `eval_client_runtime` walks the character into a coin with `Humanoid:MoveTo` (the client's touch fires the real `CollectItem`); or fire `CollectItem` with the coin id string from `eval_client_runtime`.
- Proof, read on the server: `eval_server_runtime` reading the player's profile `Coins`; expect 1 after one collect, unchanged after an out-of-reach or over-rate call.
- What the screen shows: the HUD reads `Coins: 1`, and the collected coin is gone from the arena.
- Solo or multiplayer: solo. A second client is only needed for the exploit check of the remote.

## Gotchas
- Run on a throwaway clone with the DataStore swap from `studio-profile.md`; never save to the live DataStore.
- Spawn must be within 12 studs of a coin or the first collect misses the 10 s target.
- Rate limit is per player; wait over 1 s between manual test bursts.
- Coins respawn after 3 s, so re-collect tests should wait for that.
- The walk from spawn to the first coin can touch another coin on the way (the 2026-12-16 walk ended at `Coins` 2).
- `get_runtime_logs` has no level flag: read the entries and filter by their level. `wait_until` takes one expression, not statements.

## Verification record
- 2026-12-16, Studio on a throwaway clone (unpublished place, PlaceId 0), solo, fresh `_test` store: collect by walking (0 -> 2, HUD `Coins: 2`), out of reach refused, bad arguments ignored, real-remote collect in reach (-> 3), already-taken coin refused, a 12-call burst accepted exactly 5 (-> 8, HUD `Coins: 8`), no game-script errors in the logs. Evidence: `design/reference/tests/2026-12-16/collect/`.
- Not verified in Studio: balance saved and restored on rejoin (an unpublished place cannot save), the v1 save migration (Lune spec only), the multiplayer exploit suite. Code review, QA phases 0-4 and the blind runs were not run.
