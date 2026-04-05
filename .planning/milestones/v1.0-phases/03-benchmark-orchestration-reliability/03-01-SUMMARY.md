---
phase: 03-benchmark-orchestration-reliability
plan: 01
subsystem: api
tags: [retry, exponential-backoff, openai-sdk, task-filtering, error-classification]

# Dependency graph
requires:
  - phase: 02-task-scoring-engine
    provides: Task schema, loader, scoring engine
provides:
  - Task filtering by category name and task name with normalization
  - Generic retry utility with transient error classification
  - OpenClaw SDK double-retry prevention (maxRetries: 0)
affects: [03-02, run-command, benchmark-orchestration]

# Tech tracking
tech-stack:
  added: []
  patterns: [exponential-backoff-retry, error-classification-by-sdk-type, hyphen-underscore-normalization]

key-files:
  created:
    - src/tasks/filter.ts
    - src/tasks/__tests__/filter.test.ts
    - src/utils/retry.ts
    - src/utils/__tests__/retry.test.ts
  modified:
    - src/providers/openclaw.ts
    - src/providers/__tests__/openclaw.test.ts

key-decisions:
  - "isTransientError uses instanceof checks against openai SDK error classes rather than status code ranges for precision"
  - "filterTasks normalizes hyphens to underscores for category matching, enabling user-friendly CLI input"

patterns-established:
  - "Retry pattern: withRetry generic function with RetryOptions interface for all retriable operations"
  - "Error classification: isTransientError as standalone function for reuse in logging/metrics"

requirements-completed: [CLI-03, RLBL-01]

# Metrics
duration: 3min
completed: 2026-04-05
---

# Phase 03 Plan 01: Task Filtering and Retry Utility Summary

**Task filtering with category/name normalization and generic retry with openai error classification and exponential backoff**

## Performance

- **Duration:** 3 min
- **Started:** 2026-04-05T20:17:04Z
- **Completed:** 2026-04-05T20:20:20Z
- **Tasks:** 2
- **Files modified:** 6

## Accomplishments
- filterTasks module supporting category match (with hyphen/underscore normalization) and exact task name match (case-insensitive)
- getAvailableFilters helper returning sorted names and categories for error messages
- withRetry generic utility with exponential backoff (baseDelayMs * 2^(attempt-1))
- isTransientError classifying openai SDK errors (APIConnectionError, RateLimitError, InternalServerError, 500-503)
- OpenClaw provider disabled SDK built-in retries (maxRetries: 0) to prevent double-retry

## Task Commits

Each task was committed atomically:

1. **Task 1: Create task filtering module with tests** - `a74dcc4` (feat)
2. **Task 2: Create retry utility with error classification and disable SDK retries** - `57eef33` (feat)

_Both tasks followed TDD: RED (failing tests) then GREEN (implementation)._

## Files Created/Modified
- `src/tasks/filter.ts` - Task filtering by category and name with normalization
- `src/tasks/__tests__/filter.test.ts` - 11 tests for filter behaviors
- `src/utils/retry.ts` - Generic retry with exponential backoff and error classification
- `src/utils/__tests__/retry.test.ts` - 16 tests for retry and isTransientError
- `src/providers/openclaw.ts` - Added maxRetries: 0 to prevent SDK double-retry
- `src/providers/__tests__/openclaw.test.ts` - Updated test expectation for maxRetries: 0

## Decisions Made
- isTransientError uses instanceof checks against openai SDK error classes rather than status code ranges for precision
- filterTasks normalizes hyphens to underscores for category matching, enabling user-friendly CLI input (e.g. `--tasks instruction-following`)

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Fixed unhandled promise rejection in retry test**
- **Found during:** Task 2
- **Issue:** Vitest reported unhandled rejection when fake timers advanced before catch handler attached
- **Fix:** Attached `.catch()` handler to promise before advancing timers
- **Files modified:** src/utils/__tests__/retry.test.ts
- **Committed in:** 57eef33 (part of Task 2 commit)

**2. [Rule 1 - Bug] Updated openclaw test for maxRetries: 0**
- **Found during:** Task 2
- **Issue:** Existing openclaw.test.ts expected constructor args without maxRetries, failing after the fix
- **Fix:** Added maxRetries: 0 to expected constructor args in test
- **Files modified:** src/providers/__tests__/openclaw.test.ts
- **Committed in:** 57eef33 (part of Task 2 commit)

---

**Total deviations:** 2 auto-fixed (2 bug fixes)
**Impact on plan:** Both auto-fixes necessary for test correctness. No scope creep.

## Issues Encountered
- Vitest v4 uses `--bail` instead of `-x` flag (plan referenced `-x`); adjusted command accordingly

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness
- filterTasks and withRetry are tested, independent modules ready for Plan 02 to wire into run.ts
- OpenClaw provider already has maxRetries: 0, so Plan 02 can wrap API calls with withRetry without double-retry risk

---
*Phase: 03-benchmark-orchestration-reliability*
*Completed: 2026-04-05*
