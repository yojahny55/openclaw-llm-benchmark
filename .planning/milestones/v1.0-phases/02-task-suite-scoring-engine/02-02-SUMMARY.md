---
phase: 02-task-suite-scoring-engine
plan: 02
subsystem: cli, tasks, scoring, database
tags: [yaml, cli-table3, chalk, commander, sqlite, drizzle, zod]

requires:
  - phase: 02-task-suite-scoring-engine/plan-01
    provides: TaskSchema, loadTasks(), scoreResponse(), ScoringResult types
provides:
  - 15 benchmark task YAML files across 4 categories
  - tasks CLI command for listing available benchmarks
  - Scoring transparency in run output (pass/fail per task)
  - DB results table with scoring_method and scoring_details columns
  - Run command wired to real tasks and scoring engine
affects: [03-reporting-comparison, 04-polish-release]

tech-stack:
  added: []
  patterns: [Map.groupBy for category grouping, JSON-serialized scoring details in SQLite]

key-files:
  created:
    - tasks/definitions/reasoning/*.yaml
    - tasks/definitions/coding/*.yaml
    - tasks/definitions/instruction/*.yaml
    - tasks/definitions/general/*.yaml
    - src/cli/commands/tasks.ts
    - src/cli/__tests__/tasks.test.ts
  modified:
    - src/cli/index.ts
    - src/db/schema.ts
    - src/db/client.ts
    - src/types/index.ts
    - src/cli/commands/run.ts
    - src/cli/__tests__/run.test.ts

key-decisions:
  - "Run command iterates all loaded tasks per model instead of single hardcoded prompt"
  - "Scoring details stored as JSON string in SQLite text column for flexibility"
  - "Run test updated to mock loadTasks and scoreResponse for deterministic multi-task testing"

patterns-established:
  - "Task YAML files at tasks/definitions/{category}/ validated by Zod schema on load"
  - "CLI commands follow registerXCommand(program) pattern with cli-table3 + chalk output"
  - "Scoring transparency: color-coded pass/fail with matchInfo detail line per task"

requirements-completed: [TASK-01, TASK-03, TASK-04, SCOR-03, SCOR-04]

duration: 4min
completed: 2026-04-05
---

# Phase 2 Plan 2: Task Suite, Scoring Integration, and Tasks CLI Summary

**15 benchmark YAML tasks across 4 categories with tasks CLI command, DB scoring columns, and run command wired to real task loading and scoring engine**

## Performance

- **Duration:** 4 min
- **Started:** 2026-04-05T18:09:32Z
- **Completed:** 2026-04-05T18:13:04Z
- **Tasks:** 2
- **Files modified:** 23

## Accomplishments
- Created 15 benchmark task YAML files: 4 reasoning, 4 coding, 3 instruction-following, 4 general knowledge
- Built `llm-bench tasks` CLI command displaying grouped table with task names and scoring methods
- Extended DB results table with scoring_method and scoring_details columns
- Replaced hardcoded TEST_PROMPT in run command with full task suite + scoring engine integration
- Color-coded pass/fail scoring output with per-task transparency (score, method, matchInfo)

## Task Commits

Each task was committed atomically:

1. **Task 1: Create 15 benchmark task YAML files** - `5b585e3` (feat)
2. **Task 2: Tasks CLI, DB schema, run command scoring** - `745cff2` (feat)

## Files Created/Modified
- `tasks/definitions/reasoning/*.yaml` - 4 reasoning benchmark tasks (arithmetic, deduction, math, sequence)
- `tasks/definitions/coding/*.yaml` - 4 coding benchmark tasks (fizzbuzz, bug-id, explanation, generation)
- `tasks/definitions/instruction/*.yaml` - 3 instruction-following tasks (haiku, word-count, structured-json)
- `tasks/definitions/general/*.yaml` - 4 general knowledge tasks (capital, summarization, translation, history)
- `src/cli/commands/tasks.ts` - Tasks CLI command with Map.groupBy category grouping
- `src/cli/__tests__/tasks.test.ts` - Tasks command tests (category headers, task names, scoring methods)
- `src/cli/index.ts` - Registered tasks command
- `src/db/schema.ts` - Added scoringMethod and scoringDetails columns to results table
- `src/db/client.ts` - Added scoring_method and scoring_details to CREATE TABLE SQL
- `src/types/index.ts` - Added optional scoringMethod/scoringDetails to TaskResult
- `src/cli/commands/run.ts` - Replaced TEST_PROMPT with loadTasks + scoreResponse loop
- `src/cli/__tests__/run.test.ts` - Updated to mock loadTasks/scoreResponse for multi-task testing

## Decisions Made
- Run command iterates all loaded tasks per model instead of single hardcoded prompt
- Scoring details stored as JSON string in SQLite text column for flexibility and queryability
- Run tests updated to mock loadTasks and scoreResponse for deterministic multi-task behavior

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Updated run.test.ts for multi-task behavior**
- **Found during:** Task 2
- **Issue:** Existing run tests expected 1 complete() call (old single-prompt), but now each model runs all loaded tasks
- **Fix:** Added loadTasks and scoreResponse mocks, updated call count expectations to match task count
- **Files modified:** src/cli/__tests__/run.test.ts
- **Verification:** All 84 tests pass
- **Committed in:** 745cff2 (Task 2 commit)

---

**Total deviations:** 1 auto-fixed (1 bug)
**Impact on plan:** Essential fix for test correctness after behavior change. No scope creep.

## Issues Encountered
None

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- Full task suite loaded and scored during benchmark runs
- Results persist with scoring metadata for reporting/comparison in Phase 3
- All 84 tests pass across Phase 1 and Phase 2

---
*Phase: 02-task-suite-scoring-engine*
*Completed: 2026-04-05*

## Self-Check: PASSED

- All key files exist on disk
- Both task commits verified (5b585e3, 745cff2)
- All 84 tests pass
