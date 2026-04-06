---
phase: 06-judge-integration-re-judge
plan: 01
subsystem: cli
tags: [judge, openai, cli-table3, commander]

# Dependency graph
requires:
  - phase: 05-judge-foundation-engine
    provides: judgeResponse engine, JudgeResult/JudgeRequest types, rubrics, prompt builder
provides:
  - "--judge <model> CLI option on run command"
  - "Inline judge scoring after deterministic scoring per task"
  - "Judge result persistence (judgeScore, judgeModel, judgeDetails)"
  - "Judge summary table at end of run"
affects: [07-report-tables, re-judge-command]

# Tech tracking
tech-stack:
  added: []
  patterns: [conditional-spread-for-optional-db-fields, inline-judge-scoring-after-deterministic]

key-files:
  created: []
  modified:
    - src/cli/commands/run.ts
    - src/cli/__tests__/run.test.ts

key-decisions:
  - "Judge fields conditionally spread into result insert only when --judge is active (no null pollution when judge not used)"
  - "Judge client reuses same OpenClaw base_url and apiKey as benchmark provider"

patterns-established:
  - "Conditional DB field pattern: spread judge fields only when judge is active to keep non-judge runs clean"
  - "Inline scoring pattern: judge scoring happens in same task loop after deterministic scoring, before DB insert"

requirements-completed: [JUDGE-01]

# Metrics
duration: 3min
completed: 2026-04-06
---

# Phase 06 Plan 01: Judge Integration into Run Command Summary

**--judge <model> option wired into run command with inline judge scoring, DB persistence, failure handling, and summary table**

## Performance

- **Duration:** 3 min
- **Started:** 2026-04-06T02:01:11Z
- **Completed:** 2026-04-06T02:04:29Z
- **Tasks:** 2
- **Files modified:** 2

## Accomplishments
- Wired judge engine into run command via --judge <model> CLI option
- Judge scoring happens inline after deterministic scoring for each task/model pair
- Judge results persisted to DB with judgeScore, judgeModel, judgeDetails columns
- Judge failures gracefully stored as null without aborting the run
- Inline display shows "Judge: N/5" or "Judge: FAILED" alongside deterministic scores
- Judge summary table with per-model average scores displayed at end of run
- 8 new test cases covering all judge integration behaviors

## Task Commits

Each task was committed atomically:

1. **Task 1: Add --judge tests to run command test file** - `adea31d` (test) - TDD RED phase
2. **Task 2: Wire judge engine into run command with --judge option** - `9a2bed3` (feat) - TDD GREEN phase

## Files Created/Modified
- `src/cli/commands/run.ts` - Added --judge option, judge client creation, inline judge scoring, DB persistence, display, and summary table
- `src/cli/__tests__/run.test.ts` - Added 8 new test cases for judge integration behavior with mocks for judge module, openai, and cli-table3

## Decisions Made
- Used conditional spread (`...(judgeModel ? {...} : {})`) for judge DB fields so non-judge runs produce clean inserts without null judge columns
- Judge client reuses same OpenClaw config (base_url, apiKey) as the benchmark provider

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Used vi.hoisted() for mockJudgeResponse**
- **Found during:** Task 1 (test writing)
- **Issue:** vi.mock factory cannot reference outer variables due to hoisting -- mockJudgeResponse was not initialized when mock factory ran
- **Fix:** Wrapped mockJudgeResponse creation in vi.hoisted() to ensure availability before mock factories execute
- **Files modified:** src/cli/__tests__/run.test.ts
- **Verification:** All tests run without initialization errors
- **Committed in:** 9a2bed3 (Task 2 commit)

**2. [Rule 1 - Bug] Conditional judge field insertion**
- **Found during:** Task 2 (implementation)
- **Issue:** Plan showed unconditional `judgeScore: judgeResult?.score ?? null` which sets null on all non-judge runs, but test expected undefined
- **Fix:** Used conditional spread to only include judge fields when --judge is active
- **Files modified:** src/cli/commands/run.ts
- **Verification:** "does not call judgeResponse when --judge is omitted" test passes with undefined check
- **Committed in:** 9a2bed3 (Task 2 commit)

---

**Total deviations:** 2 auto-fixed (1 blocking, 1 bug)
**Impact on plan:** Both fixes necessary for correct test infrastructure and clean DB semantics. No scope creep.

## Issues Encountered
None beyond the auto-fixed deviations above.

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- Run command fully supports --judge flag, ready for re-judge command implementation
- Judge summary display ready, can be extended with comparison tables in Phase 07

---
*Phase: 06-judge-integration-re-judge*
*Completed: 2026-04-06*
