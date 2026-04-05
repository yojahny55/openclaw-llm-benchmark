# Phase 3: Benchmark Orchestration & Reliability - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-04-05
**Phase:** 03-benchmark-orchestration-reliability
**Mode:** auto
**Areas discussed:** Task filtering, Progress display, Retry strategy, Failure handling, Parameter enforcement

---

## Task Filtering

| Option | Description | Selected |
|--------|-------------|----------|
| By name or category, comma-separated | Matches --models pattern, simple and predictable | ✓ |
| Glob patterns | More flexible but adds complexity | |
| Tag-based filtering | Requires adding tags to task YAML schema | |

**User's choice:** [auto] By name or category, comma-separated (recommended default)
**Notes:** Mirrors existing --models flag UX for consistency

---

## Progress Display

| Option | Description | Selected |
|--------|-------------|----------|
| Inline status per task with counts | `[model 2/4] [task 5/15] name...` — minimal, informative | ✓ |
| Progress bar with library | Visual bar but adds dependency | |
| Silent with summary only | Less feedback during long runs | |

**User's choice:** [auto] Inline status per task with counts (recommended default)
**Notes:** No new dependencies, extends existing chalk output pattern

---

## Retry Strategy

| Option | Description | Selected |
|--------|-------------|----------|
| Shared withRetry() utility | Reusable, keeps provider simple | ✓ |
| Built into provider | Encapsulated but less flexible | |
| openai SDK built-in retries | SDK has retry support but less control | |

**User's choice:** [auto] Shared withRetry() utility (recommended default)
**Notes:** 3 attempts, exponential backoff (1s, 2s, 4s), transient errors only

---

## Failure Handling

| Option | Description | Selected |
|--------|-------------|----------|
| Skip and continue with summary | Partial results are valid, user sees what failed | ✓ |
| Abort entire run | Strict but loses completed work | |
| Prompt user for action | Not suitable for batch CLI tool | |

**User's choice:** [auto] Skip and continue with summary (recommended default)
**Notes:** Failed tasks get DB rows with null score for Phase 4 visibility

---

## Parameter Enforcement

| Option | Description | Selected |
|--------|-------------|----------|
| Log at start, enforce from config | Auditable, already mostly implemented | ✓ |
| Per-model overrides | More flexible but complicates fair comparison | |
| Strict validation with warnings | Overkill for v1 | |

**User's choice:** [auto] Log at start, enforce from config (recommended default)
**Notes:** Existing code already enforces via config.defaults

---

## Claude's Discretion

- Exact retry delay implementation
- Error classification logic
- stderr vs stdout for progress
- Summary report formatting

## Deferred Ideas

None — analysis stayed within phase scope
