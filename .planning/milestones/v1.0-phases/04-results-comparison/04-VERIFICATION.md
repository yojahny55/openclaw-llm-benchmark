---
phase: 04-results-comparison
verified: 2026-04-05T17:15:00Z
status: human_needed
score: 8/8 must-haves verified
human_verification:
  - test: "Run llm-bench run against a real OpenClaw endpoint and confirm comparison table and category summary render with correct chalk colors (green/yellow/red) in terminal"
    expected: "ASCII comparison table appears after run completes with models as columns, tasks as rows, X/5 scores color-coded by tier, and an Overall row with means. Category summary appears below with per-category means and task counts."
    why_human: "Color rendering depends on terminal ANSI support and chalk level detection. Automated tests assert chalk function output but cannot verify actual terminal color display. The visual formatting of cli-table3 borders also requires human inspection."
  - test: "After running llm-bench run, verify a JSON file is written to ~/.llm-bench/runs/ with correct filename and structure"
    expected: "File named {date}_{8-char-runId}.json exists in ~/.llm-bench/runs/ and contains all fields from RunSnapshot (id, timestamp, status, config, tasks, results, summary)."
    why_human: "Requires a real OpenClaw connection to execute a run. Unit tests cover the persistence logic in isolation, but end-to-end persistence via the run command needs live verification."
  - test: "Run llm-bench results 1 after a completed run and confirm the detail view shows comparison table, category summary, and per-model breakdown"
    expected: "Output shows === Run Details ===, === Comparison Table ===, === Category Summary ===, and === Per-Model Details === sections with populated data."
    why_human: "Requires a populated DB from a prior run. The results command is wired correctly (verified) but the quality of the display requires human assessment with real data."
  - test: "Run llm-bench results 1 --verbose and confirm responses are shown in full without truncation, then run without --verbose and confirm truncation at 200 chars"
    expected: "With --verbose: full model responses visible. Without --verbose: responses cut to 200 chars with '...' appended."
    why_human: "Requires a real run with actual model responses of varying lengths."
---

# Phase 4: Results & Comparison Verification Report

**Phase Goal:** User can view, compare, and review benchmark results across models and across runs
**Verified:** 2026-04-05T17:15:00Z
**Status:** human_needed
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|---------|
| 1 | User sees comparison table and category summary automatically after llm-bench run completes | VERIFIED | `run.ts` lines 249-255: `buildComparisonTable` and `buildCategorySummary` called and printed with chalk.bold headers. `buildComparisonTable` confirmed imported from results/formatter.js (line 13). |
| 2 | Each benchmark run is persisted as a JSON file with timestamp, model configs, task results, and scores | VERIFIED | `run.ts` lines 258-265: `buildRunSnapshot` + `persistRunAsJson` called after DB update. `repository.ts` lines 65-75: writes `{date}_{shortId}.json` to `~/.llm-bench/runs/`. `buildRunSnapshot` assembles full RunSnapshot (220 lines of implementation). |
| 3 | User can list past runs with llm-bench results | VERIFIED | `results.ts` list mode (lines 28-63): calls `getRecentRuns(db, 10)`, maps to `RunListEntry[]`, prints `buildRunListTable(entries)`. CLI spot-check: `npx tsx src/cli/index.ts results` returned "No benchmark runs found." (correct empty-state). |
| 4 | User can view detailed results for a specific run including full model responses | VERIFIED | `results.ts` detail mode (lines 65-151): resolves run by row number or UUID, builds taskResults map, prints comparison table + category summary + `buildDetailView`. `--verbose` flag wired via `options?.verbose ?? false`. |
| 5 | System shows category-level rollup scores (mean per category per model) | VERIFIED | `computeCategoryRollups` in `formatter.ts` (lines 121-168): groups tasks by category, computes mean of non-null scores per model, returns sorted `CategoryRollup[]`. `buildCategorySummary` renders per-category means with task counts and Overall row. |
| 6 | Comparison table renders models as columns and tasks as rows with X/5 color-coded scores | VERIFIED | `buildComparisonTable` in `formatter.ts` (lines 34-71): cli-table3 head with model names as columns, task names as rows, `formatScore` applied per cell. 3-tier color: green(5), yellow(3-4), red(0-2), gray(null). |
| 7 | DB queries return recent runs and results for a specific run | VERIFIED | `getRecentRuns`: `db.select().from(runs).orderBy(desc(runs.startedAt)).limit(limit).all()`. `getRunResults`: `db.select().from(results).where(eq(results.runId, runId)).all()`. 13 repository tests pass. |
| 8 | JSON snapshot file is written to ~/.llm-bench/runs/ with full self-contained data | VERIFIED | `persistRunAsJson` in `repository.ts` (lines 65-75): `getRunsDir` creates dir with `mkdirSync({recursive:true})`, writes `JSON.stringify(snapshot, null, 2)`. Tests confirm filename pattern and JSON structure validity. |

**Score:** 8/8 truths verified

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `src/results/types.ts` | RunSnapshot, FormattedRun, CategoryRollup interfaces | VERIFIED | Exports `RunSnapshot` (lines 1-32), `RunListEntry` (lines 34-41), `CategoryRollup` (lines 43-47). All fields match plan spec. |
| `src/results/formatter.ts` | Table rendering functions for comparison, category summary, run list, detail view | VERIFIED | 226 lines. Exports: `formatScore`, `truncateResponse`, `buildComparisonTable`, `buildCategorySummary`, `computeCategoryRollups`, `buildRunListTable`, `buildDetailView`. Imports `cli-table3` and `chalk`. |
| `src/results/repository.ts` | DB query functions and JSON persistence | VERIFIED | 221 lines. Exports: `getRecentRuns`, `getRunResults`, `resolveRunIdentifier`, `getRunsDir`, `persistRunAsJson`, `buildRunSnapshot`. Uses Drizzle `desc`, `eq` operators. |
| `src/results/__tests__/formatter.test.ts` | Tests for comparison table, color coding, category rollups | VERIFIED | 185 lines, 22 tests covering all 7 exported functions. Includes: formatScore color tiers (green/yellow/red/gray), buildComparisonTable with Overall row, buildCategorySummary with NaN guard, computeCategoryRollups with null handling. |
| `src/results/__tests__/repository.test.ts` | Tests for DB queries, JSON persistence, run resolution | VERIFIED | 250 lines, 13 tests. Covers: getRecentRuns ordering, getRunResults filtering, resolveRunIdentifier numeric and UUID modes, getRunsDir creation, persistRunAsJson file pattern, buildRunSnapshot assembly. |
| `src/cli/commands/results.ts` | Results CLI command with list and detail view | VERIFIED | 153 lines. Exports `registerResultsCommand`. Registers `.command('results')`, `.argument('[run]')`, `.option('--verbose')`. Implements list mode and detail mode with full display chain. |
| `src/cli/commands/run.ts` | Run command with comparison table at end | VERIFIED | Contains `import { buildComparisonTable, buildCategorySummary, computeCategoryRollups }` (line 13) and `import { buildRunSnapshot, persistRunAsJson }` (line 14). Comparison table printed lines 249-255, JSON persistence lines 258-265. |
| `src/cli/index.ts` | CLI entry point with results command registered | VERIFIED | Line 5: `import { registerResultsCommand } from './commands/results.js'`. Line 17: `registerResultsCommand(program)`. |

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| `src/results/formatter.ts` | `src/results/types.ts` | imports RunListEntry, CategoryRollup | VERIFIED | Line 3: `import type { RunListEntry, CategoryRollup } from './types.js'` |
| `src/results/repository.ts` | `src/db/schema.ts` | Drizzle queries against runs and results tables | VERIFIED | Line 2: `import { runs, results } from '../db/schema.js'` |
| `src/results/repository.ts` | `src/results/types.ts` | imports RunSnapshot for JSON export | VERIFIED | Line 7: `import type { RunSnapshot } from './types.js'` |
| `src/cli/commands/results.ts` | `src/results/repository.ts` | imports getRecentRuns, getRunResults, resolveRunIdentifier | VERIFIED | Line 6: `import { getRecentRuns, getRunResults, resolveRunIdentifier } from '../../results/repository.js'` |
| `src/cli/commands/results.ts` | `src/results/formatter.ts` | imports buildRunListTable, buildComparisonTable, buildDetailView, buildCategorySummary | VERIFIED | Lines 8-13: all 5 formatter functions imported and called in action handler |
| `src/cli/commands/run.ts` | `src/results/formatter.ts` | imports buildComparisonTable, buildCategorySummary, computeCategoryRollups | VERIFIED | Line 13: import confirmed; all 3 functions called in post-run output block (lines 249-255) |
| `src/cli/commands/run.ts` | `src/results/repository.ts` | imports persistRunAsJson, buildRunSnapshot | VERIFIED | Line 14: import confirmed; both called in JSON persistence block (lines 259-265) |
| `src/cli/index.ts` | `src/cli/commands/results.ts` | imports registerResultsCommand | VERIFIED | Line 5: import confirmed; called line 17 before `program.parse()` |

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|----------|--------------|--------|-------------------|--------|
| `src/cli/commands/results.ts` list mode | `recentRuns` | `getRecentRuns(db, 10)` → `db.select().from(runs).orderBy(desc).limit(10).all()` | Yes — Drizzle query against SQLite DB | FLOWING |
| `src/cli/commands/results.ts` detail mode | `resultRows` | `getRunResults(db, resolvedId)` → `db.select().from(results).where(eq).all()` | Yes — Drizzle parameterized query | FLOWING |
| `src/cli/commands/results.ts` detail mode | `taskResults` (Map) | Built from `resultRows` via loop (lines 107-115) | Yes — populated from DB result rows | FLOWING |
| `src/cli/commands/run.ts` | `runResults` | `db.select().from(results).where(eq(results.runId, runId)).all()` (line 226) | Yes — Drizzle query for current run's results | FLOWING |
| `src/cli/commands/run.ts` JSON snapshot | `snapshot` | `buildRunSnapshot(runRow, runResults, filteredTasks)` (line 260) | Yes — assembled from live DB rows and task definitions | FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| `results` command registered in CLI help | `npx tsx src/cli/index.ts --help` | Shows `results [options] [run]  List and view benchmark results` | PASS |
| `results` subcommand help shows argument and option | `npx tsx src/cli/index.ts results --help` | Shows `[run]` argument and `--verbose` option | PASS |
| Empty DB handled gracefully | `npx tsx src/cli/index.ts results` | Prints "No benchmark runs found." | PASS |
| All 157 tests pass | `npx vitest run` | 18 files, 157 tests passed in 557ms | PASS |

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|------------|-------------|--------|---------|
| RSLT-01 | 04-01, 04-02 | System displays an ASCII comparison table (models as columns, tasks as rows, scores in cells) | SATISFIED | `buildComparisonTable` implemented in formatter.ts with cli-table3. Called in run.ts (post-run) and results.ts (detail mode). 3 tests verify table structure including Overall row. |
| RSLT-02 | 04-01 | System persists each benchmark run as a JSON file with timestamp, model configs, task results, and scores | SATISFIED | `persistRunAsJson` + `buildRunSnapshot` in repository.ts. Called in run.ts lines 258-265. Tests confirm filename pattern and JSON structure including all required fields. |
| RSLT-03 | 04-02 | User can view past runs with `llm-bench results` | SATISFIED | `results.ts` list mode: queries `getRecentRuns(db, 10)`, renders `buildRunListTable`. CLI spot-check confirms empty-state message. Command registered in index.ts. |
| RSLT-04 | 04-02 | User can view detailed results for a specific run including full model responses | SATISFIED | `results.ts` detail mode: resolves run by index or UUID, renders comparison table + category summary + `buildDetailView`. `--verbose` flag passes `true` to `buildDetailView`. |
| RSLT-05 | 04-01, 04-02 | System shows category-level rollup scores (mean per category per model) | SATISFIED | `computeCategoryRollups` + `buildCategorySummary` implemented and wired. Called in both run.ts (post-run) and results.ts (detail mode). Tests cover all-null guard (no NaN), task count labels, Overall row. |

All 5 phase requirements (RSLT-01 through RSLT-05) are satisfied. No orphaned requirements found — REQUIREMENTS.md traceability table maps exactly RSLT-01 through RSLT-05 to Phase 4.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| None found | — | — | — | — |

No TODOs, FIXMEs, placeholders, stub returns, or hardcoded empty data found in any phase 4 files. All state variables that are initialized empty (Maps, arrays) are subsequently populated by real DB queries or loop construction from live data.

### Human Verification Required

#### 1. Terminal Color Rendering of Comparison Table

**Test:** Execute `npx tsx src/cli/index.ts run --models <any-model>` against a configured OpenClaw endpoint. Observe the comparison table printed after run completes.
**Expected:** Table uses ANSI colors: green for 5/5, yellow for 3/5 and 4/5, red for 0/5 through 2/5, gray for unattempted tasks (--). cli-table3 borders render cleanly with Unicode box-drawing characters.
**Why human:** Chalk color output depends on terminal ANSI level detection. Automated tests assert chalk function return values, but cannot verify how colors render in an actual terminal. cli-table3 table formatting requires visual inspection.

#### 2. JSON Snapshot Written Correctly After Run

**Test:** After running `llm-bench run`, check `ls ~/.llm-bench/runs/` and `cat` the most recent file.
**Expected:** File named `{YYYY-MM-DD}_{8chars}.json` exists. Contents are valid JSON with fields: `id`, `timestamp`, `status`, `config.models`, `tasks[]`, `results[]`, `summary.perModel`, `summary.perCategory`.
**Why human:** Requires live OpenClaw connection to execute a real run. Unit test coverage for `persistRunAsJson` and `buildRunSnapshot` is comprehensive, but end-to-end persistence through the run command requires a real execution.

#### 3. Results Detail View with Real Data

**Test:** After a completed run, run `npx tsx src/cli/index.ts results 1`. Review the full output.
**Expected:** Sections: `=== Run Details ===` (date, status, models), `=== Comparison Table ===` (populated table), `=== Category Summary ===` (per-category means with task counts), `=== Per-Model Details ===` (per-model breakdown with truncated responses).
**Why human:** Requires populated DB from a prior run. The display wiring is verified, but quality and completeness of the multi-section output format requires human assessment with real benchmark data.

#### 4. Verbose Flag Effect on Response Display

**Test:** Compare output of `llm-bench results 1` vs `llm-bench results 1 --verbose` when a run has model responses longer than 200 characters.
**Expected:** Without `--verbose`: responses truncated to 200 chars with `...` suffix. With `--verbose`: full responses shown without truncation.
**Why human:** Requires real run data with long responses. Unit tests cover `truncateResponse` and `buildDetailView` logic, but the end-to-end `--verbose` effect on real model output needs confirmation.

### Gaps Summary

No blocking gaps found. All 8 must-have truths are verified with substantive, wired, and data-flowing implementations. All 5 requirements (RSLT-01 through RSLT-05) are satisfied. The 4 human verification items are non-blocking quality checks that require a live OpenClaw environment to confirm visual rendering and end-to-end persistence behavior.

---

_Verified: 2026-04-05T17:15:00Z_
_Verifier: Claude (gsd-verifier)_
