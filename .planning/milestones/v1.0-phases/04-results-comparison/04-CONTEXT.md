# Phase 4: Results & Comparison - Context

**Gathered:** 2026-04-05
**Status:** Ready for planning

<domain>
## Phase Boundary

User can view, compare, and review benchmark results across models and across runs. This phase delivers: ASCII comparison table displayed after each run, JSON file persistence per run, `llm-bench results` command to list and view past runs, category-level rollup scores, and detailed per-run output with full model responses. No new scoring methods, no run-to-run diff, no CSV/Markdown export -- those are v2.

</domain>

<decisions>
## Implementation Decisions

### Comparison Table Layout
- **D-01:** Models as columns, tasks as rows -- natural side-by-side comparison format
- **D-02:** Score cells show `X/5` format with color coding: green (5), yellow (3-4), red (0-2), gray (null/failed)
- **D-03:** Overall row at bottom shows mean score per model
- **D-04:** Comparison table prints automatically at the end of `llm-bench run` output -- immediate feedback after every run
- **D-05:** Use cli-table3 (already a dependency) for table rendering with chalk for color coding

### Result Persistence
- **D-06:** Each benchmark run persisted as a JSON file in `~/.llm-bench/runs/` directory
- **D-07:** Filename format: `{ISO-date}_{run-id}.json` (e.g., `2026-04-05_abc123.json`)
- **D-08:** JSON is a full self-contained snapshot: timestamp, model configs, all task results with scores + full responses, parameters, run status -- usable without the DB
- **D-09:** JSON written at run completion (after DB update), not incrementally

### Results Command UX
- **D-10:** `llm-bench results` (no args) lists last 10 runs in a table: row number, date, models tested, task count, status
- **D-11:** `llm-bench results <N>` or `llm-bench results <run-id>` views a specific run
- **D-12:** Row numbers are recency-based (1 = most recent) for quick access without copying UUIDs
- **D-13:** Detailed view shows: comparison table first, then per-model breakdown with responses truncated to 200 chars by default
- **D-14:** `--verbose` flag on results view shows full untruncated model responses

### Category Rollups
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

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Requirements
- `.planning/REQUIREMENTS.md` -- RSLT-01, RSLT-02, RSLT-03, RSLT-04, RSLT-05 (Phase 4 scope)

### Stack & Architecture
- `.planning/research/STACK.md` -- chalk, cli-table3 versions and usage patterns
- `.planning/research/ARCHITECTURE.md` -- Component boundaries, data flow

### Prior Phase Context
- `.planning/phases/01-cli-foundation-model-connectivity/01-CONTEXT.md` -- DB schema, CLI patterns, chalk/cli-table3 setup
- `.planning/phases/02-task-suite-scoring-engine/02-CONTEXT.md` -- Scoring scale 0-5, pass threshold, 4 categories, task YAML structure
- `.planning/phases/03-benchmark-orchestration-reliability/03-CONTEXT.md` -- Run status tri-state, failed task storage (score: null), progress display patterns

### Key Source Files
- `src/cli/commands/run.ts` -- Run command (add comparison table at end)
- `src/cli/index.ts` -- Register new `results` command
- `src/db/schema.ts` -- Runs and results tables (query source for results command)
- `src/db/client.ts` -- DB access patterns, getDb/initDb
- `src/types/index.ts` -- TaskResult interface, RunConfig interface

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `src/db/schema.ts`: `runs` table with id, startedAt, config (JSON), status; `results` table with model, taskName, score, response, scoringMethod, scoringDetails -- all data needed for comparison tables
- `src/db/client.ts`: `getDb()`, `initDb()` patterns -- reuse for results queries
- `src/cli/commands/run.ts`: chalk color patterns for pass/fail, cli-table3 not yet used directly but is a dependency
- `src/types/index.ts`: `TaskResult` interface already has all fields needed for JSON export
- `src/cli/commands/models.ts` and `tasks.ts`: Command registration patterns to follow for `results` command

### Established Patterns
- Commander.js subcommand registration in `cli/commands/*.ts` -- add `results.ts` following same pattern
- chalk color coding: green for pass, red for fail (run.ts lines 153-155) -- extend with yellow for mid-range
- Drizzle ORM queries with `eq()` for filtering (run.ts line 221) -- reuse for results queries
- Config stored as JSON string in `runs.config` column -- parse for display

### Integration Points
- `src/cli/commands/run.ts` line 193-223 -- Run summary section; add comparison table rendering after summary
- `src/cli/index.ts` -- Register `registerResultsCommand` alongside existing commands
- `src/db/schema.ts` -- No schema changes needed; existing tables have all required data
- `~/.llm-bench/` directory -- Add `runs/` subdirectory for JSON files

</code_context>

<specifics>
## Specific Ideas

- The comparison table should feel like a natural extension of the run output -- same chalk styling, same visual language
- Row numbers in `results` list (1 = most recent) avoid the friction of copying UUIDs for quick access
- JSON files are the "shareable artifact" -- self-contained enough to send to a colleague or archive
- Category summary as a separate table below per-task results keeps both views clean without requiring flags

</specifics>

<deferred>
## Deferred Ideas

None -- discussion stayed within phase scope

</deferred>

---

*Phase: 04-results-comparison*
*Context gathered: 2026-04-05*
