# Game Design Benchmarks

Distilled high-signal patterns from 16 successful Roblox games, adapted from the public-domain (Unlicense) guides in [frrazer/roblox-game-boilerplate](https://github.com/frrazer/roblox-game-boilerplate/tree/main/docs/game-design). Use alongside `GAME-DESIGN.md`, `economy-monetization`, `de-ai-feel`, and `de-ai-ui`.

## Core loop & onboarding
- **Players decide within 60 seconds and rarely read.** If a mechanic needs text to explain, redesign the world signifier first.
- **One number/rule drives everything.** Display current vs requirement at every gate in green or red; failure names the number to raise and offers a free path beside any paid one.
- **The map is the progress bar.** Next goal is visible from spawn; deeper zones are visibly harder and pay more.
- **First minute is rigged and quiet:** guaranteed first reward within 60 s, nothing can go wrong, one-action tutorial steps in the world, zero Robux offers during the tutorial or the first few minutes after.

## UI recipe (toy-sticker slab)
Define tokens once in a theme module (`Ink`, `Font`, `FontDisplay`, `Role`, `Rarity`, `Stroke`, `Corner`, `Tween`) and build every element from shared components—never hand-style individual frames.
- **6-layer slab (bottom to top):**
  1. **Lip:** base color darkened to 0.60–0.66 showing 4–7 px below the face.
  2. **Face fill:** vertical `UIGradient` (Rotation 90), top lerped 28% toward white, bottom lerped 22% toward black.
  3. **Texture:** tiled world-matched pattern (`ScaleType.Tile`, 40–56 px, transparency 0.62–0.82).
  4. **Gloss:** top 38–45% white strip at 0.72–0.78 transparency (avoid `CanvasGroup` on mobile).
  5. **Double outline:** outer dark ink stroke + inner light rim (white 0.55–0.80 transparency).
  6. **Label + icon:** white heavy text with dark stroke; optional icon at 1.1–1.3× button height tilted −8° to −12°.

## Feel, juice & reward staging
Every player action should trigger at least **three** of: world reaction, popup, sound, camera response, HUD response.
- **Hold counters back until physical rewards land:** fly coins along Bezier curves, staggered 0.05 s apart, count `floor(log10(amount) * 4 + 2.5)` (5–18 coins), pitch rising per landing.
- **Pitch variation:** randomize repeated SFX pitch across `0.92–1.08`; climb pitch on chains (+2.5–4% per step).
- **Scale celebrations by formula, not hand:** `hype = clamp((log10(odds / luck) - 2) / 4, 0, 1)`. Reserve full-screen unskippable reveals for rare tiers.
- **Reward reveal cadence:** anticipation → build-up → burst → show → itemized stats → collect.
- **Make failure funny/readable** (brief fling, ragdoll, graded crash feedback, kinetic stamp) so retries stay sticky.

## Monetization pacing
- **Offer at the moment of pain or payoff**, sized to cover the exact shortfall, always next to a free path.
- **Cooldowns:** ≥240 s between any two offers; ≥480 s between repeats of the same offer (back off ×1.5 up to 1,200 s); never over a modal, cinematic, or tutorial.
- **Pause rescue timers while checkout is open** so players never lose a run mid-purchase prompt.
- **Gifting:** add a friend-gift button beside store items where appropriate; use `PurchaseService` receipt idempotency.

## Close-up polish pass ("done" gate)
Full-screen screenshots shrink small mistakes away. Before calling UI finished:
1. Capture each panel, button, and bar zoomed in or cropped.
2. Assume something is wrong; check corner rounding match, stroke weight, 4-side padding, alignment, and vertical text centering against parent and siblings.
3. Fix every flaw, re-capture, and repeat until a close pass finds nothing.
4. Test touch (landscape phone emulator) and controller navigation before reporting done.
