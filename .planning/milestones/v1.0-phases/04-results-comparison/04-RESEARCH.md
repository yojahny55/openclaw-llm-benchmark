# Phase 4: Results & Comparison - Research

**Researched:** 2026-04-05
**Domain:** CLI output formatting, JSON persistence, Drizzle ORM queries, ASCII table rendering
**Confidence:** HIGH

## Summary

Phase 4 adds the user-facing results layer: an ASCII comparison table displayed after each benchmark run, JSON file persistence per run, a `results` command for listing/viewing past runs, and category-level rollup scores. All required libraries (cli-table3, chalk, drizzle-orm, better-sqlite3) are already installed and used in prior phases. No new dependencies are needed.

The implementation is primarily a presentation/query layer on top of existing data. The `runs` and `results` DB tables already store all the data needed -- scores, responses, model IDs, task names. The work is: (1) query patterns with Drizzle, (2) table rendering with cli-table3 + chalk color coding, (3) JSON export to `~/.llm-bench/runs/`, and (4) a new Commander subcommand. The patterns for all of these exist in the codebase already.

**Primary recommendation:** Build three focused modules -- a results formatter (table rendering), a results repository (DB queries + JSON persistence), and a results command (CLI registration) -- following the exact patterns established in phases 1-3.

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01:** Models as columns, tasks as rows -- natural side-by-side comparison format
- **D-02:** Score cells show `X/5` format with color coding: green (5), yellow (3-4), red (0-2), gray (null/failed)
- **D-03:** Overall row at bottom shows mean score per model
- **D-04:** Comparison table prints automatically at the end of `llm-bench run` output -- immediate feedback after every run
- **D-05:** Use cli-table3 (already a dependency) for table rendering with chalk for color coding
- **D-06:** Each benchmark run persisted as a JSON file in `~/.llm-bench/runs/` directory
- **D-07:** Filename format: `{ISO-date}_{run-id}.json` (e.g., `2026-04-05_abc123.json`)
- **D-08:** JSON is a full self-contained snapshot: timestamp, model configs, all task results with scores + full responses, parameters, run status -- usable without the DB
- **D-09:** JSON written at run completion (after DB update), not incrementally
- **D-10:** `llm-bench results` (no args) lists last 10 runs in a table: row number, date, models tested, task count, status
- **D-11:** `llm-bench results <N>` or `llm-bench results <run-id>` views a specific run
- **D-12:** Row numbers are recency-based (1 = most recent) for quick access without copying UUIDs
- **D-13:** Detailed view shows: comparison table first, then per-model breakdown with responses truncated to 200 chars by default
- **D-14:** `--verbose` flag on results view shows full untruncated model responses
- **D-15:** Category rollup uses mean of non-null scores -- skip failed tasks in average
- **D-16:** Show completed task count per category (e.g., "Reasoning (4 tasks)") so user sees coverage
- **D-17:** Separate category summary table displayed below the per-task comparison table
- **D-18:** Category summary includes per-category mean per model plus an overall row
- **D-19:** Same green/yellow/red color coding applied to category scores

### Claude's Discretion
- JSON schema exact field names and nesting structure
- Whether to sort tasks alphabetically or by category in the comparison table
- Exact truncation strategy for long responses (word boundary vs hard cut)
- Error message formatting when run ID not found

### Deferred Ideas (OUT OF SCOPE)
None -- discussion stayed within phase scope
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| RSLT-01 | System displays an ASCII comparison table (models as columns, tasks as rows, scores in cells) | cli-table3 dynamic column construction, chalk color coding patterns, Drizzle query for results by runId |
| RSLT-02 | System persists each benchmark run as a JSON file with timestamp, model configs, task results, and scores | fs.writeFileSync to `~/.llm-bench/runs/`, JSON schema design, run completion hook in run.ts |
| RSLT-03 | User can view past runs with `llm-bench results` | Commander subcommand registration pattern, Drizzle query for runs ordered by startedAt DESC LIMIT 10 |
| RSLT-04 | User can view detailed results for a specific run including full model responses | Row-number-to-runId resolution, --verbose flag for full response display, truncation logic |
| RSLT-05 | System shows category-level rollup scores (mean per category per model) | Category grouping from task_name lookup, mean calculation skipping null scores, separate summary table |
</phase_requirements>

## Project Constraints (from CLAUDE.md)

- Use `bash -c` in all bash commands
- Must work through OpenClaw's API gateway only
- Must run locally from terminal
- TypeScript + Node.js 20+ with ESM
- Stack is locked: Commander 14, openai SDK, Zod 4, better-sqlite3/Drizzle, chalk 5, cli-table3, Vitest 4

## Standard Stack

No new dependencies needed. This phase uses existing installed packages only.

### Core (Already Installed)

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| cli-table3 | ^0.6.5 | ASCII table rendering | Already a dependency; supports dynamic columns, ANSI colors, cell spanning, column alignment [VERIFIED: package.json] |
| chalk | ^5.6.2 | Terminal color coding | Already used in run.ts for pass/fail colors; extend with yellow for mid-range [VERIFIED: package.json] |
| drizzle-orm | ^0.45.2 | DB queries for results | Already used in run.ts for inserts; add SELECT queries with ordering [VERIFIED: package.json] |
| better-sqlite3 | ^12.8.0 | SQLite driver | Already configured via db/client.ts [VERIFIED: package.json] |

### Supporting (Already Installed)

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| node:fs | built-in | JSON file write/read | writeFileSync for run JSON, mkdirSync for runs/ directory |
| node:path | built-in | Path construction | join(homedir(), '.llm-bench', 'runs') |
| node:os | built-in | Home directory | homedir() already used in db/client.ts |

**Installation:** None needed -- all packages already in package.json. [VERIFIED: package.json]

## Architecture Patterns

### Recommended Project Structure

```
src/
  cli/
    commands/
      results.ts       # NEW: Commander subcommand for `llm-bench results`
  results/
    formatter.ts       # NEW: Table rendering (comparison table, category summary, detail view)
    repository.ts      # NEW: DB queries + JSON persistence
    types.ts           # NEW: Interfaces for formatted result data
```

### Pattern 1: Commander Subcommand Registration

**What:** Register `results` command following the exact pattern from models.ts and tasks.ts
**When to use:** The results command with optional argument and --verbose flag

```typescript
// Source: Existing pattern in src/cli/commands/models.ts [VERIFIED: codebase]
import type { Command } from 'commander';

export function registerResultsCommand(program: Command): void {
  program
    .command('results')
    .description('List and view benchmark results')
    .argument('[run]', 'Run number (1=most recent) or run ID to view details')
    .option('--verbose', 'Show full untruncated model responses')
    .action(async (run?: string, options?: { verbose?: boolean }) => {
      // If no argument: list last 10 runs
      // If argument: show detailed results for that run
    });
}
```

### Pattern 2: Dynamic Column Table with cli-table3

**What:** Build comparison table where columns depend on which models were in the run
**When to use:** RSLT-01 -- the primary comparison table

```typescript
// Source: cli-table3 API [VERIFIED: npm docs + existing models.ts usage]
import Table from 'cli-table3';
import chalk from 'chalk';

function buildComparisonTable(models: string[], taskResults: Map<string, Map<string, number | null>>): string {
  const table = new Table({
    head: [chalk.bold('Task'), ...models.map(m => chalk.bold(m))],
    style: { head: [] }, // Disable default head coloring (we use chalk)
  });

  for (const [taskName, modelScores] of taskResults) {
    const row: string[] = [taskName];
    for (const model of models) {
      const score = modelScores.get(model);
      row.push(formatScore(score));
    }
    table.push(row);
  }

  return table.toString();
}
```

### Pattern 3: Score Color Coding

**What:** Consistent color mapping per D-02 decision
**When to use:** Every score cell in both per-task and category tables

```typescript
// Source: D-02 locked decision + existing chalk patterns in run.ts [VERIFIED: codebase]
function formatScore(score: number | null): string {
  if (score === null) return chalk.gray('--');
  const label = `${score}/5`;
  if (score === 5) return chalk.green(label);
  if (score >= 3) return chalk.yellow(label);
  return chalk.red(label);
}
```

### Pattern 4: Drizzle ORM Query Patterns

**What:** SELECT queries with ordering, filtering, and joins
**When to use:** All results repository queries

```typescript
// Source: Existing Drizzle patterns in run.ts [VERIFIED: codebase]
import { eq, desc } from 'drizzle-orm';
import { runs, results } from '../db/schema.js';

// List recent runs
function getRecentRuns(db: ReturnType<typeof getDb>, limit: number = 10) {
  return db.select().from(runs)
    .orderBy(desc(runs.startedAt))
    .limit(limit)
    .all();
}

// Get results for a specific run
function getRunResults(db: ReturnType<typeof getDb>, runId: string) {
  return db.select().from(results)
    .where(eq(results.runId, runId))
    .all();
}
```

### Pattern 5: JSON File Persistence

**What:** Write self-contained JSON snapshot after run completion
**When to use:** RSLT-02 -- called at end of run command, after DB status update

```typescript
// Source: db/client.ts pattern for ~/.llm-bench directory [VERIFIED: codebase]
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';

function getRunsDir(): string {
  const dir = join(homedir(), '.llm-bench', 'runs');
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }
  return dir;
}

function persistRunAsJson(runData: RunSnapshot): void {
  const date = runData.timestamp.split('T')[0]; // ISO date portion
  const shortId = runData.id.slice(0, 8);
  const filename = `${date}_${shortId}.json`;
  const filepath = join(getRunsDir(), filename);
  writeFileSync(filepath, JSON.stringify(runData, null, 2), 'utf-8');
}
```

### Pattern 6: Row Number Resolution

**What:** Map recency-based row numbers (1=most recent) to actual run IDs
**When to use:** D-11, D-12 -- `llm-bench results 3` means "3rd most recent run"

```typescript
// Row number is just an offset into the ordered results
function resolveRunIdentifier(db: ReturnType<typeof getDb>, input: string): string | null {
  const num = parseInt(input, 10);
  if (!isNaN(num) && num > 0) {
    // Treat as recency-based row number
    const recentRuns = db.select().from(runs)
      .orderBy(desc(runs.startedAt))
      .limit(num)
      .all();
    return recentRuns[num - 1]?.id ?? null;
  }
  // Treat as run ID (full or prefix)
  // ... UUID lookup logic
}
```

### Anti-Patterns to Avoid
- **Building tables manually with string concatenation:** cli-table3 handles column alignment, ANSI-aware width calculation, and unicode box characters. Hand-rolling this is a common source of misaligned output.
- **Computing category from task name string parsing:** The DB stores `task_name` but not `category`. Categories must come from the task definitions (loadTasks). Do NOT attempt to infer category from task_name prefixes.
- **Querying all results then filtering in JS:** Use Drizzle's `where(eq(...))` to filter at the SQL level. The results table could grow large over many runs.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| ASCII table alignment | String padding/concatenation | cli-table3 | ANSI color chars break naive width calculation; cli-table3 handles this correctly [VERIFIED: npm docs] |
| Terminal color codes | Raw ANSI escape sequences | chalk | Cross-platform, composable, handles nested styles [VERIFIED: codebase usage] |
| SQL query building | Raw SQL string concatenation | Drizzle ORM | Type-safe, prevents SQL injection, already configured [VERIFIED: codebase usage] |
| UUID generation | Custom ID functions | crypto.randomUUID() | Built into Node.js 20+, already used in run.ts [VERIFIED: codebase] |
| Directory creation | Manual stat + mkdir | mkdirSync with recursive:true | Already used in db/client.ts, handles nested paths [VERIFIED: codebase] |

## Common Pitfalls

### Pitfall 1: ANSI Colors Breaking Table Width
**What goes wrong:** chalk-colored strings are longer than their visible width, causing misaligned columns
**Why it happens:** ANSI escape codes are invisible characters that inflate string length
**How to avoid:** cli-table3 handles this automatically -- do NOT set explicit `colWidths` based on string.length of colored text. Let cli-table3 auto-calculate. [VERIFIED: cli-table3 README mentions "robust truncation of cell text that contains ansi color characters"]
**Warning signs:** Columns appear wider than expected, or text is truncated mid-word

### Pitfall 2: Category Lookup Requires Task Definitions
**What goes wrong:** The `results` table stores `task_name` but NOT `category`. If you try to compute category rollups from DB data alone, you have no category info.
**Why it happens:** Schema was designed for result storage, not categorization
**How to avoid:** Load task definitions via `loadTasks()` and build a `taskName -> category` map. For the JSON snapshot, include category in the exported data. [VERIFIED: schema.ts has no category column in results table]
**Warning signs:** Category rollup code has no category data source

### Pitfall 3: Division by Zero in Mean Calculations
**What goes wrong:** Category with all null scores (all tasks failed) produces NaN when computing mean
**Why it happens:** D-15 says skip null scores -- but if ALL are null, count is 0
**How to avoid:** Check for zero denominator; display "--" or "N/A" for categories with no successful scores
**Warning signs:** NaN appearing in output or comparison table

### Pitfall 4: Run Config JSON Parsing
**What goes wrong:** The `runs.config` column stores the full config as a JSON string. Forgetting to parse it or handling parse errors causes crashes.
**Why it happens:** Drizzle returns the raw text column value
**How to avoid:** Always `JSON.parse()` the config column with try/catch. The config contains model names needed for column headers in historical run display. [VERIFIED: run.ts line 55 stores JSON.stringify(config)]
**Warning signs:** "[object Object]" in output, or crash on JSON.parse

### Pitfall 5: Sorting Consistency Between Table and JSON
**What goes wrong:** Comparison table shows tasks in one order, JSON file has them in another
**Why it happens:** DB query order != loadTasks() sort order
**How to avoid:** Sort by category then task name consistently everywhere (this is what loadTasks() already does). [VERIFIED: loader.ts sorts by category then name]
**Warning signs:** Same data appears differently in live output vs stored JSON

## Code Examples

### Comparison Table Output (What User Sees)

```
+-----------------------------+--------+--------+--------+
| Task                        | GPT-4o | Qwen3  | Kimi   |
+-----------------------------+--------+--------+--------+
| arithmetic_word_problem     | 5/5    | 4/5    | 3/5    |
| logical_deduction           | 4/5    | 5/5    | --     |
| python_fibonacci            | 5/5    | 5/5    | 5/5    |
| ...                         | ...    | ...    | ...    |
+-----------------------------+--------+--------+--------+
| Overall                     | 4.2/5  | 4.0/5  | 3.5/5  |
+-----------------------------+--------+--------+--------+
```

### Category Summary Table

```
+----------------------------+--------+--------+--------+
| Category                   | GPT-4o | Qwen3  | Kimi   |
+----------------------------+--------+--------+--------+
| Reasoning (4 tasks)        | 4.5/5  | 4.0/5  | 3.5/5  |
| Coding (4 tasks)           | 4.8/5  | 4.5/5  | 4.0/5  |
| Instruction (4 tasks)      | 3.8/5  | 3.5/5  | 3.0/5  |
| General Knowledge (4 tasks)| 4.0/5  | 4.2/5  | 3.8/5  |
+----------------------------+--------+--------+--------+
| Overall                    | 4.3/5  | 4.1/5  | 3.6/5  |
+----------------------------+--------+--------+--------+
```

### Run List Output

```
+---+---------------------+------------------+-------+-----------+
| # | Date                | Models           | Tasks | Status    |
+---+---------------------+------------------+-------+-----------+
| 1 | 2026-04-05 14:30:00 | GPT-4o, Qwen3    | 16    | completed |
| 2 | 2026-04-05 10:15:00 | GPT-4o           | 8     | partial   |
| 3 | 2026-04-04 22:00:00 | Kimi, MiMo, GLM  | 16    | completed |
+---+---------------------+------------------+-------+-----------+
```

### JSON Snapshot Schema (Claude's Discretion)

```typescript
// Recommended JSON structure for run snapshots
interface RunSnapshot {
  id: string;
  timestamp: string;       // ISO 8601
  status: 'completed' | 'partial' | 'failed';
  config: {
    models: Array<{ name: string; id: string; provider: string }>;
    parameters: { temperature: number; maxTokens: number };
    openclawBaseUrl: string;
  };
  tasks: Array<{
    name: string;
    category: string;
    prompt: string;
    scoringMethod: string;
  }>;
  results: Array<{
    model: string;
    taskName: string;
    category: string;       // Denormalized for self-containment
    score: number | null;
    response: string;
    scoringMethod: string | null;
    scoringDetails: object | null;
    latencyMs: number | null;
    promptTokens: number | null;
    completionTokens: number | null;
  }>;
  summary: {
    perModel: Record<string, { meanScore: number; tasksCompleted: number; tasksFailed: number }>;
    perCategory: Record<string, Record<string, number>>; // category -> model -> mean
  };
}
```

### Truncation Strategy (Claude's Discretion)

```typescript
// Recommend: hard cut at 200 chars with ellipsis indicator
// Word boundary truncation is fragile with code responses (no word boundaries in long tokens)
function truncateResponse(response: string, maxLength: number = 200): string {
  if (response.length <= maxLength) return response;
  return response.slice(0, maxLength) + '...';
}
```

### Task Sort Order (Claude's Discretion)

Recommend sorting by category, then alphabetically within category. This matches `loadTasks()` sort order and groups related tasks visually in the comparison table. [VERIFIED: loader.ts line 60-63]

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| cli-table (unmaintained) | cli-table3 (0.6.x) | 2018+ | API-compatible drop-in with better ANSI handling [VERIFIED: npm] |
| Manual ANSI codes | chalk 5 (ESM) | 2022+ | Pure ESM, composable styles [VERIFIED: package.json] |
| Raw SQL in better-sqlite3 | Drizzle ORM queries | Project inception | Type-safe, prevents injection [VERIFIED: codebase] |

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | cli-table3 `style: { head: [] }` disables default head coloring to allow custom chalk | Architecture Patterns | Minor -- may need different property name; test visually |
| A2 | Drizzle `desc()` import works from `drizzle-orm` for ORDER BY DESC | Architecture Patterns | Low -- may need `sql` raw fallback; easily tested |
| A3 | cli-table3 auto-calculates column widths correctly with ANSI-colored content | Pitfall 1 | Medium -- if broken, would need explicit width calculation; unlikely given library claims |

**If this table is empty:** N/A -- three low-risk assumptions listed above.

## Open Questions

1. **How to map task_name to category for historical runs?**
   - What we know: DB results table has `task_name` but no `category` column. Task YAML files provide the category mapping.
   - What's unclear: If a task is renamed/removed between runs, historical runs would lose category info.
   - Recommendation: Include `category` in the JSON snapshot (D-08 requires self-contained). For DB queries, use `loadTasks()` as the lookup source. If a task is not found, display category as "unknown". This handles the edge case gracefully.

2. **Where exactly to hook the comparison table into run.ts?**
   - What we know: Line 193-223 in run.ts is the run summary section. D-04 says table prints at end of run.
   - What's unclear: Should it go before or after the run summary text?
   - Recommendation: After the summary (line 223), print the comparison table then the category summary. The summary gives quick pass/fail counts, then the table gives the full picture.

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
| RSLT-01 | Comparison table renders with correct structure (models as cols, tasks as rows) | unit | `npx vitest run src/results/__tests__/formatter.test.ts -t "comparison"` | Wave 0 |
| RSLT-01 | Score color coding: green(5), yellow(3-4), red(0-2), gray(null) | unit | `npx vitest run src/results/__tests__/formatter.test.ts -t "color"` | Wave 0 |
| RSLT-02 | JSON file written to ~/.llm-bench/runs/ with correct schema | unit | `npx vitest run src/results/__tests__/repository.test.ts -t "json"` | Wave 0 |
| RSLT-03 | List recent runs returns last 10 ordered by date | unit | `npx vitest run src/results/__tests__/repository.test.ts -t "list"` | Wave 0 |
| RSLT-04 | Row number resolves to correct run ID | unit | `npx vitest run src/results/__tests__/repository.test.ts -t "resolve"` | Wave 0 |
| RSLT-04 | Verbose flag shows full responses | unit | `npx vitest run src/results/__tests__/formatter.test.ts -t "verbose"` | Wave 0 |
| RSLT-05 | Category rollup computes mean of non-null scores | unit | `npx vitest run src/results/__tests__/formatter.test.ts -t "category"` | Wave 0 |
| RSLT-05 | Category with all-null scores shows N/A, not NaN | unit | `npx vitest run src/results/__tests__/formatter.test.ts -t "all-null"` | Wave 0 |

### Sampling Rate
- **Per task commit:** `npx vitest run`
- **Per wave merge:** `npx vitest run`
- **Phase gate:** Full suite green before verification

### Wave 0 Gaps
- [ ] `src/results/__tests__/formatter.test.ts` -- covers RSLT-01, RSLT-04 (verbose), RSLT-05
- [ ] `src/results/__tests__/repository.test.ts` -- covers RSLT-02, RSLT-03, RSLT-04 (resolve)
- [ ] `src/cli/__tests__/results.test.ts` -- covers command registration and argument parsing

## Security Domain

This phase has minimal security surface -- it reads from a local SQLite DB and writes JSON files to the user's home directory. No network calls, no user-supplied code execution.

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no | N/A |
| V3 Session Management | no | N/A |
| V4 Access Control | no | N/A -- local files only |
| V5 Input Validation | yes | Validate run ID argument (integer or UUID format) before DB query; use Drizzle parameterized queries |
| V6 Cryptography | no | N/A |

### Known Threat Patterns

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| SQL injection via run ID argument | Tampering | Drizzle ORM parameterized queries (already enforced by project stack) |
| Path traversal in JSON filename | Tampering | Sanitize run ID; use only the UUID portion from DB, never raw user input in file paths |

## Sources

### Primary (HIGH confidence)
- package.json -- verified all dependency versions are installed
- src/db/schema.ts -- verified table structure for runs and results
- src/cli/commands/run.ts -- verified run summary integration points, chalk patterns, Drizzle usage
- src/cli/commands/models.ts -- verified cli-table3 usage pattern and command registration
- src/tasks/loader.ts -- verified task sorting (category then name) and category source
- src/types/index.ts -- verified TaskResult and ModelConfig interfaces
- src/db/client.ts -- verified getDb/initDb patterns and ~/.llm-bench directory handling

### Secondary (MEDIUM confidence)
- [cli-table3 npm page](https://www.npmjs.com/package/cli-table3) -- ANSI-aware width calculation confirmed
- [cli-table3 GitHub](https://github.com/cli-table/cli-table3) -- API documentation and examples

### Tertiary (LOW confidence)
- None

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH -- all libraries already installed and used in codebase
- Architecture: HIGH -- follows established patterns from phases 1-3 exactly
- Pitfalls: HIGH -- identified from actual codebase analysis (schema gaps, data flow)

**Research date:** 2026-04-05
**Valid until:** 2026-05-05 (stable -- no moving parts, all dependencies locked)
