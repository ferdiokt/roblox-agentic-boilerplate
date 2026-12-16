# Developer-loop benchmark protocol

Measures whether each phase of the dev-loop speed plan makes building a slice faster and cheaper without letting defects through.

## Setup
- Harness: omp with the default `team/team.json` seats.
- Tokens: omp transcript input + output tokens, summed per dispatch.
- Wall-clock and MCP call counts: recorded by the producer.
- The baseline is captured before Phase 1 (`2026-12-16-baseline.md`).
- Workload: `workload.md`. The reference workload is exempt from H1 and is never merged.

## Runs
|Run|When|Scope|
|---|---|---|
|Full H2|baseline, and after Phase 3|the whole workload from start to H2 report ready|
|Quick delta|after Phases 1, 2 and 4|check wall-clock, plus one fixed factory dispatch|

- Factory dispatch: one service, one controller, one remote and one feature file. It runs on a throwaway clone.
- After Phase 4 also record verify-game MCP calls and failed runs.

## H2 scope and clock
- Scope: checks green, built, reviewed, QA phases 0-4, 3 blind runs.
- The clock ends when the H2 report is ready.
- User wait time is excluded.

## Metrics
Primary: time-to-H2, tokens, MCP calls, failed runs.
Also: check wall-clock (the six project checks) and escaped Critical/High defects.
Every metric gets a value or `NOT MEASURED` with the reason. Never estimate.

## Go/no-go
A regression in a primary metric blocks the next phase. The regression is either fixed or logged in `DECISIONS.md` before the phase proceeds.
