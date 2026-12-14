---
name: measured-tuning
description: "Use when improving or judging any number in a Roblox game: frame time, script time, memory, load time, remote traffic, instance counts, or an economy pace from a simulation. Baseline first, one change per step, before/after with repeats, explain what limits the number before trusting it, keep only wins beyond the noise. Use for performance work, a reported slowdown, a budget check in QA phase 9, or any 'X% faster' claim."
---

# Measured tuning

Adapted from pstack's `hillclimb` playbook, `explain-the-number` principle and `benchmark-checklist` (MIT, Lauren Tan) for Roblox. Tool names are plain; load `roblox-performance` for the engine facts and `roblox-studio-mcp` for the tools.

## 1. Name the number and its target

One metric, one target, from `TECH-PLAN.md` budgets or the design (e.g. "server script time under 4 ms per frame with 12 players", "client memory under 900 MB on the phone preset", "first coin within 45 s in the economy sim"). No target, no tuning: get one written down first. Write the metric, the target and the exact measurement recipe at the top of `design/<game>/perf/<YYYY-MM-DD>-<metric>.md`.

## 2. Measure the baseline the same way every time

Fix everything the number depends on, write it down, and repeat it at least 3 times:
- the scene and state (same map, same `DevHooks.call("spawnBots", n)`, same `skipTo` phase, same test DataStore);
- the peer (`server` or `client-N`) and the device preset (`set_device_simulator`); network profile cleared or set (`reset_simulation_state`, `set_network_profile`);
- the tool and window: `capture_micro_profiler` (frame time by category), `capture_script_profiler` (Luau hotspots), `get_memory_breakdown` (memory by category, per peer), `get_scene_analysis` (instances, parts, triangles, textures);
- for pure logic (economy curves, damage math), a Lune script under `tests/` or `scripts/` that runs the model and prints the number: no Studio needed.

Report the median and the spread. If the repeats differ by more than the change you hope to make, the measurement is the problem: fix it before tuning.

## 3. Explain the number before you trust it

Before acting on a baseline or a win, answer in writing:
- **What limits it?** Script, physics, rendering, replication, memory or waiting (yields, DataStore calls). The micro profiler category that dominates is the one worth changing.
- **Is it measuring the work you think?** A warm-up spike, a one-off asset load, the profiler's own cost, or a paused client all inflate it.
- **Does it transfer?** Studio on a desktop is not a phone. Device presets change the viewport, not the CPU or GPU. Treat Studio numbers as relative (before vs after), and mark absolute device claims "unverified on hardware" until a real device run.
- **Did anything else change?** Plugins, other open Studios, background builds.

## 4. One hypothesis per step

Loop until the target is met or three steps in a row win nothing:
1. Write the hypothesis: "pooling the coin parts removes the Instance.new spike; expect -1.5 ms server".
2. Make that one change.
3. Measure exactly as in step 2, with repeats.
4. **Keep** it only if the median moved past the spread in the right direction and nothing else got worse (check the other categories and the game still plays: `verify-game` for the touched mechanic). Commit it alone, with the before/after numbers in the message.
5. **Revert** it otherwise, and log the miss: a failed hypothesis is a result.

## 5. Report

A table of steps (hypothesis, before, after, kept or reverted), the final number against the target, what limits it now, and what is unverified on hardware. "Faster" without the number, the repeats and the limiter is not a result.
