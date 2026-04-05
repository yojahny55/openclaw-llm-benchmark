# Phase 4: Results & Comparison - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md -- this log preserves the alternatives considered.

**Date:** 2026-04-05
**Phase:** 04-results-comparison
**Areas discussed:** Comparison table layout, Result persistence format, Results command UX, Category rollups & scoring

---

## Comparison Table Layout

| Option | Description | Selected |
|--------|-------------|----------|
| Models as columns | Tasks as rows, each model gets a column. Natural for side-by-side comparison. | ✓ |
| Models as rows | Models as rows, tasks as columns. Better with many models, few tasks. | |
| Both views available | Default models-as-columns, --transpose flag to flip. | |

**User's choice:** Models as columns
**Notes:** Preview mockup confirmed the layout preference.

| Option | Description | Selected |
|--------|-------------|----------|
| Green/yellow/red by score | 5=green, 3-4=yellow, 0-2=red, null=gray | ✓ |
| Green/red pass/fail only | Binary pass/fail coloring | |
| No colors | Plain scores only | |

**User's choice:** Green/yellow/red by score

| Option | Description | Selected |
|--------|-------------|----------|
| Yes, always show after run | Comparison table at end of `llm-bench run` | ✓ |
| Only via results command | Run shows summary only | |

**User's choice:** Always show after run

---

## Result Persistence Format

| Option | Description | Selected |
|--------|-------------|----------|
| ~/.llm-bench/runs/ directory | Alongside existing data.db, named by timestamp + run ID | ✓ |
| Current working directory | Write to ./benchmark-results/ | |
| Configurable via config file | Default ~/.llm-bench/runs/ with override | |

**User's choice:** ~/.llm-bench/runs/ directory

| Option | Description | Selected |
|--------|-------------|----------|
| Full snapshot | Timestamp, configs, all results + full responses, parameters, status | ✓ |
| Summary only | Scores and metadata without full responses | |
| DB export mirror | Exact SQLite row data as JSON | |

**User's choice:** Full snapshot

---

## Results Command UX

| Option | Description | Selected |
|--------|-------------|----------|
| Table with recent runs | Last 10 runs in table: date, models, task count, status | ✓ |
| Simple list with IDs | One line per run: date + ID + status | |
| Grouped by date | Runs under date headers | |

**User's choice:** Table with recent runs

| Option | Description | Selected |
|--------|-------------|----------|
| By row number or run ID | `results 1` (most recent) or `results abc123` | ✓ |
| By run ID only | Must copy UUID from list | |
| Interactive picker | Select from list interactively | |

**User's choice:** By row number or run ID

| Option | Description | Selected |
|--------|-------------|----------|
| Comparison table + expandable responses | Table first, then per-model breakdown. --verbose for full responses | ✓ |
| Full dump everything | Always show full responses inline | |
| Comparison table only | Full responses only in JSON file | |

**User's choice:** Comparison table + expandable responses

---

## Category Rollups & Scoring

| Option | Description | Selected |
|--------|-------------|----------|
| Mean of non-null scores | Skip null scores, show completed count per category | ✓ |
| Count null as 0 | Treat failures as 0/5 | |
| Show both | Mean of completed + separate failure count column | |

**User's choice:** Mean of non-null scores

| Option | Description | Selected |
|--------|-------------|----------|
| Separate category summary table | Second table below per-task table | ✓ |
| Inline category headers | Group tasks by category with subtotal rows | |
| Category view only | Default to category summary, per-task with --detailed | |

**User's choice:** Separate category summary table

---

## Claude's Discretion

- JSON schema exact field names and nesting
- Task sort order in comparison table
- Response truncation strategy
- Error formatting for missing run IDs

## Deferred Ideas

None -- discussion stayed within phase scope
