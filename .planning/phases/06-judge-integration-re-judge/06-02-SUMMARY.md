---
phase: 06-judge-integration-re-judge
plan: 02
subsystem: cli-judge
tags: [cli, judge, re-judge, command]
dependency_graph:
  requires: [05-01, 05-02, 06-01]
  provides: [judge-command, re-judge-cli]
  affects: [src/cli/index.ts]
tech_stack:
  added: []
  patterns: [vi.hoisted-for-mock-factories]
key_files:
  created:
    - src/cli/commands/judge.ts
    - src/cli/__tests__/judge.test.ts
  modified:
    - src/cli/index.ts
decisions:
  - Used vi.hoisted() for mock variable declarations to avoid Vitest factory hoisting issues
metrics:
  duration: 180s
  completed: "2026-04-06T02:04:16Z"
  tasks: 2
  files: 3
  tests_added: 11
  tests_total: 202
requirements:
  - DISP-03
---

# Phase 06 Plan 02: Re-judge Command Summary

Standalone `llm-bench judge <run-id> --judge <model>` command that re-judges stored responses without re-executing benchmarks.

## What Was Built

- **judge.ts** -- Full re-judge command implementation: resolves run ID (numeric shorthand or UUID), loads task definitions for rubric lookup, filters out failed results (score=null), calls judgeResponse for each valid result, overwrites existing judge scores in DB (idempotent), updates runs table judge_model column, displays per-task progress and Judge Summary with per-model averages.
- **judge.test.ts** -- 11 test cases covering command registration, option validation, run resolution, error handling, score filtering, DB updates, idempotent overwrites, progress output, and summary display.
- **index.ts** -- Registered registerJudgeCommand in CLI entry point (5th command).

## Commits

| Task | Commit | Description |
|------|--------|-------------|
| 1 | 29c3013 | TDD RED: 11 failing tests for judge command |
| 2 | 0211598 | TDD GREEN: implement judge command, register in CLI, all tests pass |

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Fixed vi.mock factory hoisting error**
- **Found during:** Task 2 (test execution)
- **Issue:** Test file used top-level `const` variables inside `vi.mock()` factory functions, causing `ReferenceError: Cannot access before initialization` due to Vitest's mock hoisting
- **Fix:** Restructured mock declarations using `vi.hoisted()` to properly hoist mock variables before factory execution
- **Files modified:** src/cli/__tests__/judge.test.ts
- **Commit:** 0211598

## Verification

- All 11 judge command tests pass
- Full test suite: 202 tests across 22 files, all passing
- Command registers correctly in CLI with required --judge option

## Self-Check: PASSED
