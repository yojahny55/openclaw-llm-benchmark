# Phase 3: Benchmark Orchestration & Reliability - Context

**Gathered:** 2026-04-05 (auto mode)
**Status:** Ready for planning

<domain>
## Phase Boundary

User can run a complete benchmark across multiple models with reliable execution and graceful failure handling. This phase delivers: `--tasks` flag for task selection, progress indication during execution, retry with exponential backoff, graceful model skipping on failure, and incremental result persistence. No comparison tables, no result viewing, no report generation — those are Phase 4.

</domain>

<decisions>
## Implementation Decisions

### Task Filtering
- **D-01:** `--tasks` flag accepts comma-separated task names or category names (e.g., `--tasks reasoning` or `--tasks math-word-problem,code-generation`)
- **D-02:** Category match returns all tasks in that category; task name match is exact (case-insensitive)
- **D-03:** Invalid task/category names produce a clear error listing available options (consistent with `--models` error pattern in run.ts)

### Progress Display
- **D-04:** Inline status line printed per task: `[model 2/4] [task 5/15] task-name...` followed by score result on completion
- **D-05:** Run start prints a summary header: models being tested, total tasks, parameters being used
- **D-06:** No progress bar library — use chalk formatting consistent with existing output patterns

### Retry Strategy
- **D-07:** Shared `withRetry()` utility function (not in provider — retry is a caller concern)
- **D-08:** 3 attempts maximum with exponential backoff: 1s, 2s, 4s delays between attempts
- **D-09:** Retry only on transient errors (network failures, 429, 500-503). Do not retry on 400/401/403/404 (client errors, auth failures)
- **D-10:** Each retry attempt logged with chalk.dim: `  Retry 2/3 for [task-name] on [model]...`

### Failure Handling
- **D-11:** After retries exhausted for a task, record a failed result (score: null, error message in response field) and continue to next task
- **D-12:** After all tasks fail for a model (or model unreachable), mark model as skipped and continue with remaining models
- **D-13:** Run summary at end lists: models completed, models skipped (with reason), total pass/fail counts
- **D-14:** Run status in DB: 'completed' if any model succeeded, 'partial' if some models skipped, 'failed' if all models failed

### Parameter Enforcement
- **D-15:** Log temperature and max_tokens once at run start in the summary header (D-05) for auditability
- **D-16:** Parameters come from config.defaults (already enforced by existing code) — no per-model overrides in v1

### Claude's Discretion
- Exact retry delay implementation (setTimeout vs sleep utility)
- Error classification logic for transient vs permanent errors
- Whether to use stderr for progress output vs stdout
- Exact formatting of the summary report at run end

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Requirements
- `.planning/REQUIREMENTS.md` — CLI-03, CLI-05, RLBL-01, RLBL-02, RLBL-03, RLBL-04 (Phase 3 scope)

### Stack & Architecture
- `.planning/research/STACK.md` — Technology choices, openai SDK retry behavior
- `.planning/research/ARCHITECTURE.md` — Component boundaries, provider adapter pattern
- `.planning/research/PITFALLS.md` — Non-determinism mitigation, rate limiting, error handling

### Prior Phase Context
- `.planning/phases/01-cli-foundation-model-connectivity/01-CONTEXT.md` — Provider pattern, config validation, DB schema, incremental writes
- `.planning/phases/02-task-suite-scoring-engine/02-CONTEXT.md` — Task loading, scoring engine, task categories

### Key Source Files
- `src/cli/commands/run.ts` — Current run command (primary file to extend)
- `src/providers/openclaw.ts` — Provider implementation (error handling context)
- `src/providers/types.ts` — LLMProvider interface
- `src/db/schema.ts` — Runs and results tables
- `src/tasks/loader.ts` — Task loading logic (for --tasks filtering)

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `src/cli/commands/run.ts`: Already iterates models × tasks with incremental DB inserts — extend rather than rewrite
- `src/providers/openclaw.ts`: Error wrapping with `[model]` prefix — useful for retry logging
- `src/db/schema.ts`: `runs` table has `status` field, `results` table saves per-task — incremental persistence already works
- `src/tasks/loader.ts`: `loadTasks()` returns full task array — add filtering capability
- `src/scoring/engine.ts`: `scoreResponse()` — no changes needed, scoring is independent of orchestration

### Established Patterns
- Chalk-based console output with color-coded pass/fail (run.ts lines 112-119)
- Config-driven model resolution with `--models` flag filtering (run.ts lines 24-35) — same pattern for `--tasks`
- Incremental DB writes per result (run.ts lines 95-109) — already handles RLBL-03
- Zod validation on config load — extend to validate --tasks input

### Integration Points
- `run.ts` action handler — primary extension point for retries, progress, and task filtering
- `loadTasks()` return value — add filter parameter or post-filter
- `provider.complete()` call site — wrap with retry utility
- `runs` table status field — add 'partial' status for mixed success/failure runs

</code_context>

<specifics>
## Specific Ideas

- The `--tasks` flag should mirror the `--models` flag UX: comma-separated, case-insensitive, clear error on mismatch
- Retry utility should be generic enough to reuse for any async operation (not OpenClaw-specific)
- Progress counts give the user confidence the benchmark is progressing, especially for large task suites with slow models
- Failed tasks still get a DB row (score: null) so Phase 4 can show complete results including failures

</specifics>

<deferred>
## Deferred Ideas

None — analysis stayed within phase scope

</deferred>

---

*Phase: 03-benchmark-orchestration-reliability*
*Context gathered: 2026-04-05*
