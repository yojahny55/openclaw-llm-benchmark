---
phase: 05-judge-foundation-engine
plan: 01
subsystem: database
tags: [sqlite, drizzle, zod, judge, migration]

# Dependency graph
requires:
  - phase: 03-persistence-layer
    provides: SQLite database schema with runs and results tables
provides:
  - Judge columns on runs (judge_model) and results (judge_score, judge_model, judge_details)
  - Idempotent ALTER TABLE migration for judge columns
  - Optional judge_rubric field on all task schemas
  - JudgeResult and JudgeRequest type definitions
affects: [05-02-judge-engine, 06-judge-integration, 07-display-layer]

# Tech tracking
tech-stack:
  added: []
  patterns: [safe-alter-table-with-duplicate-column-suppression, drizzle-error-cause-chain-handling]

key-files:
  created:
    - src/judge/types.ts
    - src/judge/index.ts
  modified:
    - src/db/schema.ts
    - src/db/client.ts
    - src/types/index.ts
    - src/tasks/schema.ts
    - src/db/__tests__/client.test.ts
    - src/tasks/__tests__/schema.test.ts

key-decisions:
  - "Drizzle wraps SQLite errors in DrizzleError with cause chain; duplicate column check inspects both message and cause.message"
  - "judge_rubric added to BaseTaskSchema so all 4 task types inherit it automatically"

patterns-established:
  - "addColumnSafe pattern: try ALTER TABLE, catch and check error cause chain for 'duplicate column'"
  - "Judge module barrel export at src/judge/index.ts for public API"

requirements-completed: [JUDGE-02, JUDGE-03]

# Metrics
duration: 3min
completed: 2026-04-06
---

# Phase 5 Plan 1: Judge Foundation Summary

**Nullable judge columns on DB tables with idempotent migration, judge_rubric on task schema, and JudgeResult/JudgeRequest types for downstream engine**

## Performance

- **Duration:** 3 min
- **Started:** 2026-04-06T00:09:23Z
- **Completed:** 2026-04-06T00:12:28Z
- **Tasks:** 2
- **Files modified:** 8

## Accomplishments
- Added 4 nullable judge columns across runs and results tables with idempotent ALTER TABLE migration
- Extended task schema with optional judge_rubric field inherited by all 4 scoring method types
- Created JudgeResult and JudgeRequest type definitions for downstream judge engine consumption
- All 169 tests pass (10 new DB migration tests + 7 new schema tests + 152 existing)

## Task Commits

Each task was committed atomically:

1. **Task 1: DB schema migration and Drizzle column definitions** - `9a222dc` (test) + `648abcf` (feat)
2. **Task 2: Task schema extension with judge_rubric and judge types** - `b7afa1f` (test) + `463d334` (feat)

_TDD tasks each have RED (test) and GREEN (feat) commits._

## Files Created/Modified
- `src/db/schema.ts` - Added judgeModel to runs, judgeScore/judgeModel/judgeDetails to results
- `src/db/client.ts` - Added addColumnSafe helper with ALTER TABLE migration for judge columns
- `src/types/index.ts` - Added optional judgeScore/judgeModel/judgeDetails to TaskResult interface
- `src/tasks/schema.ts` - Added optional judge_rubric to BaseTaskSchema
- `src/judge/types.ts` - JudgeResult and JudgeRequest interface definitions
- `src/judge/index.ts` - Barrel export for judge module
- `src/db/__tests__/client.test.ts` - 5 new migration tests (fresh DB, existing DB, idempotent, null, real values)
- `src/tasks/__tests__/schema.test.ts` - 7 new tests (with/without rubric, non-string rejection, all 4 task types)

## Decisions Made
- Drizzle wraps SQLite errors in DrizzleError with cause chain; addColumnSafe checks both `e.message` and `e.cause.message` for "duplicate column" to handle both raw and wrapped errors
- judge_rubric added to BaseTaskSchema (not per-type schemas) so all 4 discriminated union variants inherit it automatically

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Fixed Drizzle error wrapping in addColumnSafe**
- **Found during:** Task 1 (DB schema migration)
- **Issue:** Plan's error handling only checked `e.message` for "duplicate column", but Drizzle wraps SQLite errors in DrizzleError where the original message is in `e.cause.message`
- **Fix:** Added `isDuplicate()` helper that checks both `e.message` and the cause chain
- **Files modified:** src/db/client.ts
- **Verification:** Idempotency test passes (initDb called twice without error)
- **Committed in:** 648abcf (Task 1 feat commit)

---

**Total deviations:** 1 auto-fixed (1 bug)
**Impact on plan:** Essential for correctness. Without cause chain inspection, idempotent migration would fail.

## Issues Encountered
None beyond the Drizzle error wrapping deviation above.

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- Judge columns exist in DB, ready for Plan 02 (judge engine) to write scores
- JudgeRequest/JudgeResult types ready for engine implementation
- judge_rubric available on tasks for per-task rubric customization
- No blockers for Plan 02

## Self-Check: PASSED

- All 8 files exist
- All 4 commits verified (9a222dc, 648abcf, b7afa1f, 463d334)
- All acceptance criteria keywords present in target files
- Full test suite: 169/169 passing

---
*Phase: 05-judge-foundation-engine*
*Completed: 2026-04-06*
