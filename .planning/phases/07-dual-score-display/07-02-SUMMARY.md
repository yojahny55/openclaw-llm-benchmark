---
phase: 07-dual-score-display
plan: 02
subsystem: cli/commands, results/formatter
tags: [display, dual-column, judge-wiring, detail-view]
dependency_graph:
  requires: [dual-column-formatter, judge-score-rollups]
  provides: [judge-data-wiring, detail-view-judge-display]
  affects: [src/results/formatter.ts, src/cli/commands/results.ts, src/cli/commands/run.ts]
tech_stack:
  added: []
  patterns: [judge-data-detection-D09, reasoning-truncation, JSON-parse-graceful-degradation]
key_files:
  created: []
  modified:
    - src/results/formatter.ts
    - src/results/__tests__/formatter.test.ts
    - src/cli/commands/results.ts
    - src/cli/commands/run.ts
decisions:
  - "Judge reasoning extracted from judgeDetails JSON with try/catch for graceful degradation on malformed data"
  - "buildDetailView signature extended with optional judgeScore/judgeReasoning fields for backward compatibility"
  - "Reasoning truncated to 120 chars in detail view per D-07 spec"
metrics:
  duration: "1m 56s"
  completed: "2026-04-06T03:18:28Z"
  tasks_completed: 2
  tasks_total: 2
  test_count: 223
  test_pass: 223
requirements:
  - DISP-01
  - DISP-02
---

# Phase 07 Plan 02: Judge Data Wiring & Detail View Summary

Wire judge data from DB and run results through to all formatter calls, and extend buildDetailView with judge score and reasoning display.

## What Was Done

### Task 1: Extend buildDetailView for judge data (TDD)

**RED:** Added 5 failing tests for buildDetailView judge data display -- judge score with reasoning, judge score without reasoning, dim "--" for null judge scores, no Judge line without judge fields, and reasoning truncation at 120 chars.
- **Commit:** `9a53530`

**GREEN:** Extended buildDetailView signature with optional `judgeScore` and `judgeReasoning` fields. Implemented D-09 pattern for judge data detection, D-07 for score+reasoning display, D-08 for dim "--" on null scores.
- **Commit:** `9b630d4`

### Task 2: Wire judge data in results.ts and run.ts

- **results.ts:** Added `hasJudgeData` detection from DB rows, built `judgeTaskResults` map parallel to taskResults, passed to `buildComparisonTable` and `computeCategoryRollups`. Extended detail view data to include `judgeScore` and `judgeReasoning` parsed from `judgeDetails` JSON.
- **run.ts:** Added `judgeTaskResultsMap` construction when `--judge` flag used, passed to `buildComparisonTable` and `computeCategoryRollups`.
- Both commands render identically to v1.0 when no judge data exists.
- **Commit:** `ab4376a`

## Deviations from Plan

None - plan executed exactly as written.

## Decisions Made

1. **Graceful JSON parsing for judgeDetails:** Used try/catch around JSON.parse of judgeDetails field, falling back to null reasoning on parse errors. This matches threat model T-07-03 (accept disposition).
2. **Backward-compatible signature extension:** buildDetailView uses optional fields on the result object type, so existing callers passing `{score, response}` continue to work without changes.

## Verification

- `npx vitest run src/results/__tests__/formatter.test.ts` -- 35/35 tests pass
- `npx vitest run` -- 223/223 full suite tests pass
- grep confirms `judgeTaskResults` in results.ts, `judgeTaskResultsMap` in run.ts
- grep confirms `judgeScore`, `judgeReasoning`, `hasJudgeData` in results.ts

## Self-Check: PASSED

All files exist, all commits verified, all content markers present.
