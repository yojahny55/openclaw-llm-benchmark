# Phase 3: Benchmark Orchestration & Reliability - Research

**Researched:** 2026-04-05
**Domain:** CLI orchestration, retry/backoff patterns, error classification, incremental persistence
**Confidence:** HIGH

## Summary

Phase 3 extends the existing `run.ts` command with task filtering (`--tasks` flag), progress display, retry logic with exponential backoff, graceful model skipping, and incremental result persistence. The codebase already has the core loop (models x tasks with per-result DB inserts), so this phase is primarily about wrapping that loop with reliability and UX features.

The key technical challenge is coordinating our custom retry logic with the openai SDK's built-in retry mechanism. The SDK defaults to 2 retries on transient errors (5xx, network). We must disable the SDK's retries (`maxRetries: 0`) to implement our own `withRetry()` that provides user-visible logging and the exact backoff schedule specified in decisions (1s, 2s, 4s). The error classification is straightforward because the openai SDK exports typed error classes (`RateLimitError`, `InternalServerError`, `APIConnectionError`, etc.) that map directly to the transient/permanent distinction.

**Primary recommendation:** Disable openai SDK built-in retries, implement a generic `withRetry()` utility in `src/utils/retry.ts`, extend `run.ts` with task filtering and progress display, and add `'partial'` as a valid run status.

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01:** `--tasks` flag accepts comma-separated task names or category names (e.g., `--tasks reasoning` or `--tasks math-word-problem,code-generation`)
- **D-02:** Category match returns all tasks in that category; task name match is exact (case-insensitive)
- **D-03:** Invalid task/category names produce a clear error listing available options (consistent with `--models` error pattern in run.ts)
- **D-04:** Inline status line printed per task: `[model 2/4] [task 5/15] task-name...` followed by score result on completion
- **D-05:** Run start prints a summary header: models being tested, total tasks, parameters being used
- **D-06:** No progress bar library -- use chalk formatting consistent with existing output patterns
- **D-07:** Shared `withRetry()` utility function (not in provider -- retry is a caller concern)
- **D-08:** 3 attempts maximum with exponential backoff: 1s, 2s, 4s delays between attempts
- **D-09:** Retry only on transient errors (network failures, 429, 500-503). Do not retry on 400/401/403/404 (client errors, auth failures)
- **D-10:** Each retry attempt logged with chalk.dim: `  Retry 2/3 for [task-name] on [model]...`
- **D-11:** After retries exhausted for a task, record a failed result (score: null, error message in response field) and continue to next task
- **D-12:** After all tasks fail for a model (or model unreachable), mark model as skipped and continue with remaining models
- **D-13:** Run summary at end lists: models completed, models skipped (with reason), total pass/fail counts
- **D-14:** Run status in DB: 'completed' if any model succeeded, 'partial' if some models skipped, 'failed' if all models failed
- **D-15:** Log temperature and max_tokens once at run start in the summary header (D-05) for auditability
- **D-16:** Parameters come from config.defaults (already enforced by existing code) -- no per-model overrides in v1

### Claude's Discretion
- Exact retry delay implementation (setTimeout vs sleep utility)
- Error classification logic for transient vs permanent errors
- Whether to use stderr for progress output vs stdout
- Exact formatting of the summary report at run end

### Deferred Ideas (OUT OF SCOPE)
None -- analysis stayed within phase scope
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| CLI-03 | User can specify tasks to run via `--tasks` flag | Task filtering via `loadTasks()` post-filter using task name and category matching (D-01, D-02, D-03) |
| CLI-05 | User sees progress indication (current model/task, count remaining) during benchmark execution | Inline chalk-formatted status lines (D-04, D-05, D-06) -- no external library needed |
| RLBL-01 | System retries failed API calls with exponential backoff (3 attempts) | Generic `withRetry()` utility using openai SDK error classes for classification (D-07, D-08, D-09) |
| RLBL-02 | System skips unavailable models gracefully and reports partial results | Model-level error tracking with skip detection and end-of-run summary (D-11, D-12, D-13) |
| RLBL-03 | System saves results incrementally so a crash does not lose completed work | Already implemented -- per-task `db.insert(results)` in existing `run.ts` loop. Failed tasks also get a DB row (D-11) |
| RLBL-04 | System enforces consistent parameters across models (temperature, max_tokens) for fair comparison | Already enforced via `config.defaults` -- add auditability via summary header logging (D-15, D-16) |
</phase_requirements>

## Standard Stack

No new dependencies needed. This phase uses only existing stack components.

### Core (already installed)
| Library | Version | Purpose | Phase Use |
|---------|---------|---------|-----------|
| openai | ^6.33.0 | LLM API client | Error class imports for classification; disable built-in retries |
| chalk | ^5.6.2 | Terminal colors | Progress lines, retry logging, summary formatting |
| commander | ^14.0.3 | CLI parsing | Add `--tasks` option to run command |
| better-sqlite3 / drizzle-orm | ^12.8.0 / ^0.45.2 | Persistence | Incremental result writes, run status updates |

### No New Dependencies
This phase is entirely implementable with existing packages. The retry utility uses `setTimeout` (Node.js built-in). Progress display uses `chalk` (already installed). Task filtering extends `loadTasks()` with no new libraries.

## Architecture Patterns

### Recommended File Structure
```
src/
  utils/
    retry.ts            # Generic withRetry() utility
  tasks/
    loader.ts           # Extended with filterTasks() or filter parameter
    filter.ts           # (alternative) Separate filter module
  cli/
    commands/
      run.ts            # Extended with --tasks, progress, retry wrapping, summary
```

### Pattern 1: Generic Retry Utility
**What:** A reusable `withRetry<T>()` function that wraps any async operation with configurable retry logic.
**When to use:** Around `provider.complete()` call in the task execution loop.

```typescript
// src/utils/retry.ts
import {
  APIError,
  APIConnectionError,
  RateLimitError,
  InternalServerError,
} from 'openai';

export interface RetryOptions {
  maxAttempts: number;
  baseDelayMs: number;
  onRetry?: (attempt: number, error: Error) => void;
}

/**
 * Returns true for errors that are worth retrying:
 * - Network/connection errors (no HTTP status)
 * - 429 Rate limit
 * - 500-503 Server errors
 */
export function isTransientError(error: unknown): boolean {
  if (error instanceof APIConnectionError) return true;
  if (error instanceof RateLimitError) return true;
  if (error instanceof InternalServerError) return true;
  // Catch-all for APIError with 5xx status
  if (error instanceof APIError && error.status !== undefined && error.status >= 500 && error.status <= 503) {
    return true;
  }
  return false;
}

export async function withRetry<T>(
  fn: () => Promise<T>,
  options: RetryOptions,
): Promise<T> {
  let lastError: Error | undefined;
  for (let attempt = 1; attempt <= options.maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      if (attempt === options.maxAttempts || !isTransientError(error)) {
        throw lastError;
      }
      const delay = options.baseDelayMs * Math.pow(2, attempt - 1);
      options.onRetry?.(attempt, lastError);
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }
  throw lastError!;
}
```
**Source:** [VERIFIED: openai SDK error classes inspected in node_modules/openai/core/error.d.ts]

### Pattern 2: Task Filtering
**What:** Filter loaded tasks by name or category, case-insensitive.
**When to use:** After `loadTasks()`, before the execution loop.

```typescript
// Can be added to src/tasks/loader.ts or a separate filter module
export function filterTasks(
  tasks: Task[],
  filters: string[],
): Task[] {
  const lowerFilters = filters.map(f => f.toLowerCase());
  const categoryValues = new Set(['reasoning', 'coding', 'instruction_following', 'general_knowledge']);

  const filtered = tasks.filter(task => {
    return lowerFilters.some(filter => {
      // Category match
      if (categoryValues.has(filter) || filter === 'instruction') {
        const categoryNorm = task.category.toLowerCase().replace('_', '-');
        return task.category.toLowerCase() === filter ||
               categoryNorm === filter ||
               task.category.toLowerCase().startsWith(filter);
      }
      // Exact task name match (case-insensitive)
      return task.name.toLowerCase() === filter;
    });
  });

  return filtered;
}
```
**Source:** [VERIFIED: Task schema category enum inspected in src/tasks/schema.ts -- values are 'reasoning', 'coding', 'instruction_following', 'general_knowledge']

### Pattern 3: Progress Display
**What:** Inline status line showing model/task progress counts.
**When to use:** Before each task execution in the loop.

```typescript
// Inside the model x task loop
const modelIndex = modelsToRun.indexOf(model) + 1;
const taskIndex = tasks.indexOf(task) + 1;
const prefix = chalk.dim(`[model ${modelIndex}/${modelsToRun.length}] [task ${taskIndex}/${tasks.length}]`);
process.stdout.write(`${prefix} ${task.name}...`);
// After completion:
console.log(` ${scoreColor(`${scoringResult.score}/5`)} ${scoreColor(passLabel)}`);
```

### Pattern 4: Disable SDK Built-in Retries
**What:** Set `maxRetries: 0` on the OpenAI client to prevent double-retry.
**Why critical:** The openai SDK defaults to 2 retries on transient errors. Combined with our 3-attempt withRetry(), a single task could make up to 9 API calls (3 x 3) if both retry layers are active.

```typescript
// In src/providers/openclaw.ts constructor
this.client = new OpenAI({ baseURL, apiKey, maxRetries: 0 });
```
**Source:** [VERIFIED: openai SDK client.d.ts shows maxRetries defaults to 2, accepts 0 to disable]

### Anti-Patterns to Avoid
- **Retrying in the provider:** Retry is a caller concern (D-07). The provider should throw raw errors so the caller can classify and log retries with task/model context.
- **Swallowing errors silently:** Failed tasks must still get a DB row with score: null (D-11) so Phase 4 can show complete results.
- **Using process.exit on partial failure:** The run should continue through all models even if some fail (D-12).
- **Progress bar libraries:** Decision D-06 explicitly rejects these. Use simple chalk-formatted inline text.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| HTTP error classification | Custom status code parsing | openai SDK error classes (`RateLimitError`, `APIConnectionError`, `InternalServerError`) | SDK already maps HTTP status codes to typed error classes |
| Delay/sleep | Complex timer management | `new Promise(resolve => setTimeout(resolve, ms))` | Native Node.js, no library needed for simple delays |
| Terminal colors | ANSI escape codes | chalk (already installed) | Consistent with existing codebase patterns |

## Common Pitfalls

### Pitfall 1: Double Retry (SDK + Custom)
**What goes wrong:** The openai SDK retries transient errors by default (2 retries). If `withRetry()` wraps the `provider.complete()` call, each retry attempt triggers the SDK's own retries, creating a multiplicative effect.
**Why it happens:** The SDK's `maxRetries: 2` default is not obvious.
**How to avoid:** Set `maxRetries: 0` in the OpenAI client constructor.
**Warning signs:** Tasks taking 3x longer than expected on failures; API rate limit triggered more aggressively than expected.

### Pitfall 2: Category Name Mismatch
**What goes wrong:** Task categories use underscores (`instruction_following`, `general_knowledge`) but users may type hyphens or shorthand (`instruction-following`, `instruction`, `general`).
**Why it happens:** YAML schema uses enum with underscores; CLI convention uses hyphens.
**How to avoid:** Normalize both filter input and category values before comparison. Accept common variations (underscore, hyphen, shorthand).
**Warning signs:** `--tasks instruction-following` returns "no matching tasks" despite tasks existing.

### Pitfall 3: Lost Error Context in Retry
**What goes wrong:** After 3 retry attempts, the error message just says "Request failed" without indicating which model/task or that retries were exhausted.
**Why it happens:** Generic error propagation without context enrichment.
**How to avoid:** The `onRetry` callback handles per-attempt logging. After all retries exhausted, include attempt count in the error that gets recorded in the DB result row.

### Pitfall 4: Run Status Logic Edge Cases
**What goes wrong:** Run status set incorrectly when some tasks fail but model is not fully skipped.
**Why it happens:** Confusing "model skipped" (all tasks failed / unreachable) with "some tasks failed on a model."
**How to avoid:** Track per-model success count. A model is "completed" if at least one task succeeded. Only mark as "skipped" if zero tasks succeeded. Run is 'completed' if all models completed, 'partial' if any skipped, 'failed' if all skipped.

### Pitfall 5: Incremental Writes Already Work -- Don't Break Them
**What goes wrong:** Refactoring the run loop to add retry/progress breaks the existing per-result DB insert.
**Why it happens:** Overly aggressive restructuring of `run.ts`.
**How to avoid:** The existing loop already does incremental DB writes (line 95-109 in run.ts). Extend it; don't rewrite it. Wrap the `provider.complete()` call with `withRetry()` and add a catch block for exhausted retries that inserts a failed result row.

## Code Examples

### Complete withRetry Usage in Run Loop
```typescript
// Inside the task loop in run.ts
for (const task of filteredTasks) {
  const modelIdx = modelsToRun.indexOf(model) + 1;
  const taskIdx = filteredTasks.indexOf(task) + 1;
  process.stdout.write(
    chalk.dim(`[model ${modelIdx}/${modelsToRun.length}] [task ${taskIdx}/${filteredTasks.length}] `) +
    `${task.name}...`
  );

  try {
    const response = await withRetry(
      () => provider.complete({ model: model.id, messages, temperature: config.defaults.temperature, maxTokens: config.defaults.max_tokens }),
      {
        maxAttempts: 3,
        baseDelayMs: 1000,
        onRetry: (attempt, error) => {
          console.log(chalk.dim(`  Retry ${attempt + 1}/3 for ${task.name} on ${model.name}...`));
        },
      }
    );
    // Score and save result (existing logic)
  } catch (error) {
    // Record failed result with score: null
    db.insert(results).values({
      id: crypto.randomUUID(),
      runId,
      model: model.id,
      taskName: task.name,
      prompt: task.prompt,
      response: error instanceof Error ? error.message : String(error),
      score: null,
      scoringMethod: null,
      scoringDetails: null,
      latencyMs: null,
      promptTokens: null,
      completionTokens: null,
      createdAt: new Date().toISOString(),
    }).run();
    modelFailCount++;
    console.log(chalk.red(` FAILED (${error instanceof Error ? error.message : 'unknown error'})`));
  }
}
```
**Source:** [VERIFIED: existing run.ts loop structure and DB schema inspected]

### OpenAI Error Class Import Pattern
```typescript
// Import specific error classes for type-safe classification
import {
  APIError,
  APIConnectionError,
  APIConnectionTimeoutError,
  RateLimitError,
  InternalServerError,
  BadRequestError,
  AuthenticationError,
  PermissionDeniedError,
  NotFoundError,
} from 'openai';
```
**Source:** [VERIFIED: node_modules/openai/core/error.d.ts inspected -- these are the exported error classes]

### Summary Header Format
```typescript
console.log(chalk.bold('\n=== Benchmark Run ==='));
console.log(`Models: ${modelsToRun.map(m => m.name).join(', ')}`);
console.log(`Tasks:  ${filteredTasks.length} tasks across ${categoryCount} categories`);
console.log(`Params: temperature=${config.defaults.temperature}, max_tokens=${config.defaults.max_tokens}`);
console.log();
```

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest 4.1.2 |
| Config file | vitest.config.ts |
| Quick run command | `npx vitest run --reporter=verbose` |
| Full suite command | `npx vitest run` |

### Phase Requirements to Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| CLI-03 | `--tasks` flag filters tasks by name and category | unit | `npx vitest run src/tasks/__tests__/filter.test.ts -x` | Wave 0 |
| CLI-03 | Invalid `--tasks` value shows error with available options | unit | `npx vitest run src/cli/__tests__/run.test.ts -x` | Extend existing |
| CLI-05 | Progress output shows model/task counts | unit | `npx vitest run src/cli/__tests__/run.test.ts -x` | Extend existing |
| RLBL-01 | withRetry retries on transient errors, skips on permanent | unit | `npx vitest run src/utils/__tests__/retry.test.ts -x` | Wave 0 |
| RLBL-01 | isTransientError classifies openai SDK errors correctly | unit | `npx vitest run src/utils/__tests__/retry.test.ts -x` | Wave 0 |
| RLBL-02 | Run continues after model failure, reports partial results | unit | `npx vitest run src/cli/__tests__/run.test.ts -x` | Extend existing |
| RLBL-03 | Failed tasks get DB row with score: null | unit | `npx vitest run src/cli/__tests__/run.test.ts -x` | Extend existing |
| RLBL-04 | Summary header logs temperature and max_tokens | unit | `npx vitest run src/cli/__tests__/run.test.ts -x` | Extend existing |

### Wave 0 Gaps
- [ ] `src/utils/__tests__/retry.test.ts` -- covers RLBL-01 (withRetry behavior, isTransientError classification)
- [ ] `src/tasks/__tests__/filter.test.ts` -- covers CLI-03 (task filtering by name and category)
- [ ] Existing `src/cli/__tests__/run.test.ts` needs new test cases for: --tasks flag, progress output, retry integration, failed result recording, run summary, partial status

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no | N/A (API key handling unchanged from Phase 1) |
| V3 Session Management | no | N/A |
| V4 Access Control | no | N/A |
| V5 Input Validation | yes | Zod validation on `--tasks` input; reject invalid task/category names with clear error |
| V6 Cryptography | no | N/A |

### Known Threat Patterns for This Phase

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Malicious `--tasks` input | Tampering | Validate against known task names and category enum; no shell execution of user input |
| Error message information leakage | Information Disclosure | Error messages from API are written to result `response` field; avoid logging full stack traces with API keys |

**Note:** The existing provider already strips API keys from errors. The retry utility should not add any new credential exposure paths.

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| openai SDK v4 manual error checking | v6 typed error classes | 2025 | Error classification uses `instanceof` checks instead of status code parsing |
| SDK no built-in retry | SDK maxRetries: 2 default | openai v4.x+ | Must explicitly disable to avoid double-retry |

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `process.stdout.write()` works correctly in the project's terminal environment for inline progress | Progress Display | LOW -- would just need to use `console.log` instead |
| A2 | OpenClaw gateway returns standard HTTP error codes (429, 500-503) that map to openai SDK error classes | Error Classification | MEDIUM -- if OpenClaw returns non-standard errors, transient detection may miss some retryable cases |

## Open Questions

1. **OpenClaw error code fidelity**
   - What we know: OpenClaw exposes an OpenAI-compatible API, so it should return standard HTTP error codes
   - What's unclear: Whether OpenClaw passes through provider-specific error codes or normalizes them
   - Recommendation: The error classification covers the standard cases. If OpenClaw returns unexpected codes, they'll fall through to "permanent error" (no retry), which is the safe default. Can be tuned later based on real usage.

2. **Category name normalization**
   - What we know: Categories in schema are `instruction_following` and `general_knowledge` (underscores)
   - What's unclear: Whether users will type `instruction-following`, `instruction`, `general`, etc.
   - Recommendation: Accept both underscore and hyphen forms. Accept category prefix matching (e.g., `instruction` matches `instruction_following`). This is Claude's discretion area.

## Environment Availability

Step 2.6: SKIPPED (no external dependencies identified -- phase is code/config changes only using existing stack)

## Sources

### Primary (HIGH confidence)
- openai SDK error classes: inspected at `node_modules/openai/core/error.d.ts` -- typed error hierarchy with status codes
- openai SDK maxRetries: inspected at `node_modules/openai/client.d.ts` line 97 -- defaults to 2, accepts 0
- Existing run.ts: inspected at `src/cli/commands/run.ts` -- current loop structure, DB writes, model filtering pattern
- Task schema: inspected at `src/tasks/schema.ts` -- category enum values, discriminated union structure
- Task loader: inspected at `src/tasks/loader.ts` -- `loadTasks()` signature, optional `tasksDir` parameter
- DB schema: inspected at `src/db/schema.ts` -- `results` table has nullable `score` (real type), `runs` has `status` text field
- Provider: inspected at `src/providers/openclaw.ts` -- OpenAI client construction, error wrapping pattern
- Existing tests: inspected at `src/cli/__tests__/run.test.ts` -- mock patterns for provider, DB, config

### Secondary (MEDIUM confidence)
- None needed -- all claims verified against local codebase and installed packages

### Tertiary (LOW confidence)
- None

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH -- no new dependencies; all verified in package.json and node_modules
- Architecture: HIGH -- extending well-understood existing patterns in run.ts
- Pitfalls: HIGH -- double-retry pitfall verified by inspecting SDK defaults; error classes verified in SDK source
- Error classification: HIGH -- openai SDK error hierarchy inspected directly

**Research date:** 2026-04-05
**Valid until:** 2026-05-05 (stable -- no fast-moving dependencies)
