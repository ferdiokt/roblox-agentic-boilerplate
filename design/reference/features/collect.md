# Collect

Slice: 1 | Owner: gameplay-engineer | Last verified: never (not built yet; implemented on a throwaway clone)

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
- Action, as the player does it: `simulate_keyboard_input` (W) until the character touches a coin; or fire `CollectItem` with the coin id string from `eval_client_runtime`.
- Proof, read on the server: `eval_server_runtime` reading the player's profile `Coins`; expect 1 after one collect, unchanged after an out-of-reach or over-rate call.
- What the screen shows: the HUD reads `Coins: 1`, and the collected coin is gone from the arena.
- Solo or multiplayer: solo. A second client is only needed for the exploit check of the remote.

## Gotchas
- Run on a throwaway clone with the DataStore swap from `studio-profile.md`; never save to the live DataStore.
- Spawn must be within 12 studs of a coin or the first collect misses the 10 s target.
- Rate limit is per player; wait over 1 s between manual test bursts.
- Coins respawn after 3 s, so re-collect tests should wait for that.
