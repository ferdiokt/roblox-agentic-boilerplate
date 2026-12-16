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
Also: check wall-clock (the full `node scripts/check.mjs` profile; the baseline is the six separate commands it replaced) and escaped Critical/High defects.
Every metric gets a value or `NOT MEASURED` with the reason. Never estimate.

## Go/no-go
A regression in a primary metric blocks the next phase. The regression is either fixed or logged in `DECISIONS.md` before the phase proceeds.

## Results
Values are copied from the phase documents; nothing is estimated. Seconds are single runs. Phase 1 to 4 "full" and "quick" are `node scripts/check.mjs` and `--quick`; the baseline row is the sum of the six separate commands.

|Metric|Baseline|Phase 1|Phase 2|Phase 3|Phase 4|
|---|---|---|---|---|---|
|Check wall-clock, full profile, cold (s)|about 4.8 (six sequential commands)|3.35|NOT MEASURED: only warm runs recorded|3.43 (clean throwaway)|4.49|
|Check wall-clock, full profile, warm (s)|NOT MEASURED: no runner existed|3.40|3.20, 3.31|4.03 (with the slice)|4.51|
|Check wall-clock, quick profile, cold (s)|NOT MEASURED: no quick profile existed|0.52|NOT MEASURED: only warm runs recorded|NOT MEASURED|1.61|
|Check wall-clock, quick profile, warm (s)|NOT MEASURED: no quick profile existed|0.34, 0.35|0.53, 0.54|NOT MEASURED|1.62, 1.65, 1.75|
|Fixed factory dispatch wall-clock|NOT MEASURED: needs an agent dispatch|NOT MEASURED: needs an agent dispatch|NOT MEASURED: no way to time subagent dispatches|about 88 s single-agent build of the reference slice (not the fixed dispatch)|0.39 s for the four generator commands; agent time NOT MEASURED|
|Tokens|NOT MEASURED: omp transcript counts unavailable|NOT MEASURED: omp transcript counts unavailable|NOT MEASURED: omp transcript counts unavailable|NOT MEASURED: omp transcript counts unavailable|NOT MEASURED: omp transcript counts unavailable|
|MCP calls|NOT MEASURED: no Studio session|NOT MEASURED: no Studio session|NOT MEASURED: no Studio session|39|39 (Phase 3 cited, not rerun)|
|Failed runs|NOT MEASURED: no workload run (check failures: 0)|NOT MEASURED: no workload run (check failures: 0)|NOT MEASURED: no workload run (check failures: 0)|check 2, MCP 4, playtest 0; reviewer, QA, blind NOT RUN|MCP 4, playtest 0 (Phase 3 cited); check and generator failures: 0|
|Time-to-H2|NOT MEASURED: needs the full H2 harness|NOT MEASURED: needs the full H2 harness|NOT MEASURED: needs the full H2 harness|NOT MEASURED: no reviewer, QA or blind run|NOT MEASURED: needs the full H2 harness and Studio|
|Escaped Critical/High defects|NOT MEASURED: needs reviewer and QA|NOT MEASURED: needs reviewer and QA|NOT MEASURED: needs reviewer and QA|NOT MEASURED: no reviewer or QA report|NOT MEASURED: no reviewer or QA report|

The primary metrics (time-to-H2, tokens) were never measured, so no phase regressed one; a full H2 run with Studio and the blind harness is still open. Check time: the full profile is near the baseline total; the quick profile grew from 0.34 s (Phase 1) to about 1.6 s as the Node script tests and skill-index check joined it.
