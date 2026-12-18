# <Feature name>

Slice: <n> | Owner: <agent> | Last verified: <YYYY-MM-DD> (<pass/fail>, `.orchestration/<game>/tests/<date>/<feature>/`)

<One or two sentences: what the player does and what they get, in the player's words.>

## Sub-features
- <each variant or entry point a proof must cover, e.g. "buy with coins", "buy when broke (refused)", "buy from the second shop">

## How a player reaches it
1. <from spawn, the exact path: walk to the red pad by the fountain, press E, click "Upgrade">

## Driving it here
- Setup (DevHooks, test data): `<eval_server_runtime snippet or DevHooks.call(...)>`
- Action, as the player does it: `<simulate_*_input steps, or the remote the UI fires and its exact arguments>`
- Proof, read on the server: `<eval_server_runtime snippet and the expected value>`
- What the screen shows: <what the screenshot must contain>
- Solo or multiplayer: <solo | multiplayer, N clients, and what the other client must see>

## Gotchas
- <traps found while driving it: timing, a state the seed data lacks, an input that needs focus first>
