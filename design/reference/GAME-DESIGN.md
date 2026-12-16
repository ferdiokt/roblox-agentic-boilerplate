# Reference: game design

A minimal fixture used to prove the dev loop end to end. It is not a product and is never published.

## Summary
- Category: collector (one screen, one repeatable action).
- Core loop: collect a coin -> balance goes up -> HUD shows it -> balance is saved.
- Audience: solo player, any device; no other players needed.
- Verdict: strong enough as a fixture (it exercises remote, service, controller, data and migration).

## Must-haves
- One screen: a small flat arena with coins scattered on it; no menus, no map.
- One repeatable action: walk to a coin and touch it (or tap it on mobile); the coin is collected and respawns.
- Visible feedback: the balance on the HUD changes the instant the server accepts the collect.
- Persistence: leaving and rejoining shows the same balance.

## First 10 seconds
- 0 s: spawn next to a coin, HUD shows `Coins: 0`.
- Under 10 s: the first coin is collected and the HUD shows `Coins: 1`. No tutorial text needed.

## Session shape
- A session is 1-3 minutes: collect about 30-60 coins, leave, rejoin, see the balance kept.
- 12 coins are on the field at once; a collected coin respawns after 3 seconds.
- Each coin is worth 1.

## Target numbers
- First collect: under 10 s from spawn.
- Coins on field: 12; respawn delay: 3 s; value: 1 each.
- Server collect rate limit: at most 5 `CollectItem` calls per second per player.
- Collect reach: the player must be within 12 studs of the coin at the server.
- Balance cap: 1,000,000 (clamped on the server).
- Save: on leave and on the standard autosave; rejoin shows the same balance.

## Return engine
None. The fixture has no return reason on purpose.

## Out of scope
Shops, upgrades, multiplayer interaction, monetization, sound, art direction.
