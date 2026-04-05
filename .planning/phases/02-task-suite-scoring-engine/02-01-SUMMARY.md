---
phase: 02-task-suite-scoring-engine
plan: 01
subsystem: scoring
tags: [zod, yaml, scoring-engine, discriminated-union, tdd]

requires:
  - phase: 01-project-setup
    provides: Zod validation patterns, YAML parsing, project structure
provides:
  - Task Zod schema with discriminated union on scoring_method
  - Task YAML loader with recursive discovery and validation
  - Scoring engine with four methods (exact_match, contains, regex, constraint_check)
  - ScoringResult and ScoringDetails types for transparency
affects: [02-02, task-commands, run-command, db-scoring-columns]

tech-stack:
  added: []
  patterns: [discriminated-union-dispatch, shared-normalize, tdd-red-green, ratio-scoring]

key-files:
  created:
    - src/tasks/schema.ts
    - src/tasks/loader.ts
    - src/scoring/types.ts
    - src/scoring/normalize.ts
    - src/scoring/engine.ts
    - src/scoring/methods/exact-match.ts
    - src/scoring/methods/contains.ts
    - src/scoring/methods/regex.ts
    - src/scoring/methods/constraint-check.ts
  modified: []

key-decisions:
  - "Shared normalize() in src/scoring/normalize.ts used by exact_match and contains for consistency"
  - "Task YAML files stored at project root tasks/definitions/ not inside src/ to avoid tsup bundling issues"
  - "ConstraintRule type exported from schema.ts for use by constraint-check scorer"

patterns-established:
  - "Discriminated union dispatch: switch on scoring_method with exhaustive never default"
  - "Ratio scoring: Math.round((passed/total) * 5) for constraint_check"
  - "ReDoS prevention: wrap new RegExp() in try/catch, return score 0 on invalid pattern"
  - "Loader accepts optional directory parameter for testability"

requirements-completed: [TASK-02, SCOR-01, SCOR-02]

duration: 4min
completed: 2026-04-05
---

# Phase 2 Plan 1: Task Schema, Loader & Scoring Engine Summary

**Zod discriminated union task schema with four scoring methods (exact_match, contains, regex, constraint_check) and strategy-dispatch engine**

## Performance

- **Duration:** 4 min
- **Started:** 2026-04-05T18:03:26Z
- **Completed:** 2026-04-05T18:07:29Z
- **Tasks:** 2
- **Files modified:** 16

## Accomplishments
- Task Zod schema validates all four scoring method variants with correct required/optional fields via discriminated union
- Task loader discovers YAML files recursively from tasks/definitions/ with path traversal prevention
- Scoring engine produces correct 0-5 integer scores with pass/fail for all four methods
- All 81 tests pass including 54 new tests (17 schema/loader + 37 scoring)

## Task Commits

Each task was committed atomically (TDD: test then implementation):

1. **Task 1: Task schema and loader** - `8be1bad` (test: RED) + `df48260` (feat: GREEN)
2. **Task 2: Scoring engine with four methods** - `9cf6ca3` (test: RED) + `3e7f527` (feat: GREEN)

## Files Created/Modified
- `src/tasks/schema.ts` - Zod discriminated union schema for task YAML validation
- `src/tasks/loader.ts` - loadTasks() discovers and validates YAML files from tasks/definitions/
- `src/scoring/types.ts` - ScoringResult and ScoringDetails interfaces
- `src/scoring/normalize.ts` - Shared trim+lowercase normalization for text comparison methods
- `src/scoring/engine.ts` - scoreResponse() entry point with exhaustive switch dispatch
- `src/scoring/methods/exact-match.ts` - scoreExactMatch with normalized and strict modes
- `src/scoring/methods/contains.ts` - scoreContains with normalized substring check
- `src/scoring/methods/regex.ts` - scoreRegex with try/catch ReDoS prevention
- `src/scoring/methods/constraint-check.ts` - scoreConstraintCheck with 6 constraint types and ratio scoring
- `src/tasks/__tests__/schema.test.ts` - 12 tests for schema validation
- `src/tasks/__tests__/loader.test.ts` - 5 tests for loader behavior
- `src/scoring/__tests__/exact-match.test.ts` - 8 tests for exact match scoring
- `src/scoring/__tests__/contains.test.ts` - 4 tests for contains scoring
- `src/scoring/__tests__/regex.test.ts` - 5 tests for regex scoring
- `src/scoring/__tests__/constraint-check.test.ts` - 14 tests for constraint checking
- `src/scoring/__tests__/engine.test.ts` - 6 tests for engine dispatch

## Decisions Made
- Shared `normalize()` function in `src/scoring/normalize.ts` used by both exact_match and contains, preventing normalization inconsistency (Pitfall 3)
- Task YAML files stored at project root `tasks/definitions/` to avoid tsup bundling issues (Pitfall 1)
- ConstraintRule type exported from schema.ts for reuse by constraint-check scorer
- Loader accepts optional `tasksDir` parameter for test isolation (matches config loader pattern)

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness
- Task schema and scoring engine ready for Plan 02 (task YAML files, tasks command, DB extensions)
- scoreResponse() is the integration point for the run command to use when scoring model responses
- loadTasks() is the integration point for the tasks list command

---
## Self-Check: PASSED

All 9 created files verified on disk. All 4 commit hashes verified in git log.

---
*Phase: 02-task-suite-scoring-engine*
*Completed: 2026-04-05*
