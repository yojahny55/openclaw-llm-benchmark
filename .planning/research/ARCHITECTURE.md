# Architecture: LLM-as-Judge Integration

**Domain:** LLM benchmark CLI -- dual scoring (deterministic + LLM judge)
**Researched:** 2026-04-05
**Confidence:** HIGH (existing codebase fully inspected, LLM-as-judge patterns well-documented)

## Recommended Architecture

LLM-as-judge scoring integrates as a **parallel scoring layer** alongside the existing deterministic scoring engine. The judge runs after deterministic scoring completes for each task/model pair, reusing the same `OpenClawProvider` to call a configurable judge model. Results are stored in new DB columns on the existing `results` table and displayed as side-by-side columns in comparison tables.

**Key principle:** The deterministic score remains the primary score. The LLM judge score is supplementary. A run with judge failures still produces valid deterministic results.

### System Overview

```
Task YAML            Config (judge.model)     --judge CLI flag
   |                        |                       |
   v                        v                       v
Run Orchestrator --------> JudgeConfig resolution
   |                              |
   v                              v
scoreResponse()          judgeResponse()
(deterministic,           (NEW: async,
 synchronous)              LLM API call)
   |                              |
   v                              v
ScoringResult              JudgeResult
   |                              |
   +----------+-------------------+
              |
              v
   DB insert (results row with both scores)
              |
              v
   Formatter (dual-column tables)
```

### Component Inventory

| Component | Responsibility | Status | Communicates With |
|-----------|---------------|--------|-------------------|
| `src/config/schema.ts` | Config schema with `judge` section | MODIFY | Config loader |
| `src/tasks/schema.ts` | Task schema with optional `judge_rubric` | MODIFY | Task loader, judge engine |
| `src/scoring/engine.ts` | Deterministic scoring dispatch | NO CHANGE | Run command |
| `src/scoring/judge.ts` | LLM judge scoring engine | **NEW** | OpenClawProvider, run command |
| `src/scoring/judge-prompt.ts` | Judge prompt builder from rubric + response | **NEW** | Judge engine |
| `src/scoring/types.ts` | `ScoringResult` + `JudgeResult` types | MODIFY | All scoring consumers |
| `src/db/schema.ts` | DB schema with judge columns | MODIFY | All DB consumers |
| `src/cli/commands/run.ts` | Orchestration with judge phase | MODIFY | Judge engine, provider, DB |
| `src/results/formatter.ts` | Dual-score comparison tables | MODIFY | Run command, results command |
| `src/results/types.ts` | `RunSnapshot` with judge data | MODIFY | Repository, formatter |
| `src/results/repository.ts` | Snapshot builder with judge data | MODIFY | Run command |
| `src/providers/openclaw.ts` | LLM API calls (reused for judge) | NO CHANGE | Judge engine, run command |

## New Components

### NEW: `src/scoring/judge.ts` -- Judge Engine

The core new component. Handles the LLM call, response parsing, and error handling.

```typescript
import type { Task } from '../tasks/schema.js';
import type { LLMProvider } from '../providers/types.js';
import type { JudgeResult, JudgeConfig } from './types.js';
import { buildJudgePrompt } from './judge-prompt.js';

export async function judgeResponse(
  task: Task,
  response: string,
  provider: LLMProvider,
  config: JudgeConfig,
): Promise<JudgeResult> {
  const messages = buildJudgePrompt(task, response);

  const completion = await provider.complete({
    model: config.model,
    messages,
    temperature: 0,          // Deterministic judging
    maxTokens: config.maxTokens ?? 512,
  });

  return parseJudgeResponse(completion.content);
}

function parseJudgeResponse(raw: string): JudgeResult {
  // Extract JSON from response (handle markdown code fences)
  const jsonMatch = raw.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    return { score: null, reasoning: 'Failed to parse judge response as JSON', raw };
  }

  const parsed = JudgeResponseSchema.safeParse(JSON.parse(jsonMatch[0]));
  if (!parsed.success) {
    return { score: null, reasoning: `Invalid judge response: ${parsed.error.message}`, raw };
  }

  return { score: parsed.data.score, reasoning: parsed.data.reasoning, raw };
}
```

**Design decisions:**
- Temperature 0 for reproducibility.
- Extract JSON via regex rather than relying on structured output mode (not all OpenClaw models support it).
- Return `score: null` on parse failure rather than throwing -- judge failures must not crash runs.
- Wrap in the same `withRetry` used for model calls (caller's responsibility in run.ts).

### NEW: `src/scoring/judge-prompt.ts` -- Prompt Builder

Constructs the judge evaluation prompt from task metadata and model response.

```typescript
const JUDGE_SYSTEM_PROMPT = `You are an impartial judge evaluating an AI model's response to a task.
Score the response on a 1-5 integer scale:
  5 = Excellent, fully correct and complete
  4 = Good, mostly correct with minor issues
  3 = Acceptable, partially correct
  2 = Poor, significant issues
  1 = Failed, fundamentally wrong or irrelevant

Return ONLY a JSON object: { "score": <1-5>, "reasoning": "<explanation>" }`;

const DEFAULT_RUBRICS: Record<string, string> = {
  reasoning: 'Evaluate logical correctness, clarity of reasoning steps, and final answer accuracy.',
  coding: 'Evaluate code correctness, completeness, and adherence to the task requirements.',
  instruction_following: 'Evaluate strict adherence to all stated constraints and formatting requirements.',
  general_knowledge: 'Evaluate factual accuracy, completeness, and relevance of the answer.',
};

export function buildJudgePrompt(
  task: Task,
  response: string,
): Array<{ role: 'system' | 'user'; content: string }> {
  const rubric = task.judge_rubric ?? DEFAULT_RUBRICS[task.category] ?? DEFAULT_RUBRICS.reasoning;

  return [
    { role: 'system', content: JUDGE_SYSTEM_PROMPT },
    {
      role: 'user',
      content: `## Task\n${task.prompt}\n\n## Model Response\n${response}\n\n## Evaluation Criteria\n${rubric}`,
    },
  ];
}
```

**Where judge prompts live (three tiers):**

1. **System prompt** -- Hardcoded in `judge-prompt.ts`. Defines the judge role, the 1-5 scoring scale, and JSON output format. Same for all tasks.
2. **Default rubrics by category** -- Hardcoded in `judge-prompt.ts` as `DEFAULT_RUBRICS` map. Four entries (reasoning, coding, instruction_following, general_knowledge). Used when a task has no custom rubric.
3. **Per-task custom rubric** -- Optional `judge_rubric` field in task YAML. Overrides the category default when present. Only needed for tasks with unusual evaluation criteria.

## Modified Components

### MODIFY: `src/scoring/types.ts` -- Type Extensions

```typescript
// Existing -- NO CHANGE
export interface ScoringResult {
  score: number;
  pass: boolean;
  method: string;
  details: ScoringDetails;
}

export interface ScoringDetails {
  expected: string;
  actual: string;
  matchInfo: string;
}

// NEW types
export interface JudgeResult {
  score: number | null;   // 1-5 integer, null on parse failure
  reasoning: string;       // LLM's explanation of the score
  raw: string;             // Raw judge response for debugging
}

export interface JudgeConfig {
  model: string;           // Judge model ID (e.g., "gpt-4o")
  maxTokens?: number;      // Max tokens for judge response (default 512)
}
```

### MODIFY: `src/config/schema.ts` -- Judge Configuration

Add optional `judge` section:

```typescript
export const ConfigSchema = z.object({
  models: z.array(ModelSchema).min(1),
  openclaw: z.object({
    base_url: z.string().url(),
    api_key: z.string().optional(),
  }),
  defaults: z.object({
    temperature: z.number().min(0).max(2).default(0),
    max_tokens: z.number().positive().default(2048),
  }).default({ temperature: 0, max_tokens: 2048 }),
  // NEW
  judge: z.object({
    model: z.string().min(1),
    max_tokens: z.number().positive().default(512),
  }).optional(),
});
```

Config YAML example:

```yaml
models:
  - name: GPT-4o
    id: gpt-4o
  - name: Qwen-72B
    id: qwen-72b-chat

openclaw:
  base_url: http://localhost:8080/v1

judge:
  model: gpt-4o
  max_tokens: 512
```

The `--judge <model>` CLI flag overrides `judge.model` from config. If neither config nor flag provides a judge model, judge scoring is skipped entirely (fully backward compatible).

### MODIFY: `src/tasks/schema.ts` -- Optional Rubric Field

Add `judge_rubric` to `BaseTaskSchema`:

```typescript
const BaseTaskSchema = z.object({
  name: z.string().min(1),
  category: z.enum(['reasoning', 'coding', 'instruction_following', 'general_knowledge']),
  prompt: z.string().min(1),
  system_prompt: z.string().optional(),
  judge_rubric: z.string().optional(),  // NEW
});
```

On the base schema (not per scoring method) because any task can have a judge rubric regardless of its deterministic scoring method. The discriminated union structure is unchanged.

Example task YAML with custom rubric:

```yaml
name: fizzbuzz
category: coding
prompt: "Write a FizzBuzz solution in Python for 1-100."
scoring_method: constraint_check
constraints:
  - type: contains_text
    value: "def fizzbuzz"
judge_rubric: |
  Evaluate the code on:
  1. Correctness: Does it produce correct FizzBuzz output for 1-100?
  2. Code quality: Is it clean, idiomatic Python?
  3. Completeness: Does it handle all cases?
  Score 5 = excellent on all criteria, 1 = fundamentally broken.
```

### MODIFY: `src/db/schema.ts` -- Judge Columns

Add three nullable columns to `results` and one to `runs`:

```typescript
export const runs = sqliteTable('runs', {
  id: text('id').primaryKey(),
  startedAt: text('started_at').notNull(),
  completedAt: text('completed_at'),
  config: text('config').notNull(),
  status: text('status').notNull(),
  judgeModel: text('judge_model'),  // NEW: null if no judge used
});

export const results = sqliteTable('results', {
  // ... all existing columns unchanged ...
  // NEW columns (all nullable for backward compatibility)
  judgeScore: real('judge_score'),           // 1-5 or null
  judgeModel: text('judge_model'),           // Which model judged this result
  judgeDetails: text('judge_details'),       // JSON: { reasoning, raw }
});
```

**Migration strategy:** Use `drizzle-kit` to generate an ALTER TABLE migration adding nullable columns. Existing rows get NULL for all judge columns, which is correct (they were scored without a judge). No data migration needed.

### MODIFY: `src/types/index.ts` -- TaskResult Extension

```typescript
export interface TaskResult {
  // ... all existing fields unchanged ...
  judgeScore: number | null;      // NEW
  judgeModel?: string;            // NEW
  judgeDetails?: string;          // NEW: JSON string of { reasoning, raw }
}
```

### MODIFY: `src/cli/commands/run.ts` -- Orchestration

Three changes:

**1. New `--judge` option:**

```typescript
.option('-j, --judge <model>', 'Judge model for LLM-based scoring')
```

**2. Judge config resolution (after config load):**

```typescript
let judgeConfig: JudgeConfig | null = null;
if (options.judge) {
  judgeConfig = { model: options.judge, maxTokens: 512 };
} else if (config.judge) {
  judgeConfig = { model: config.judge.model, maxTokens: config.judge.max_tokens ?? 512 };
}

// Warn if judge model is same as an evaluated model
if (judgeConfig && modelsToRun.some(m => m.id === judgeConfig!.model)) {
  console.log(chalk.yellow('Warning:'), 'Judge model is also being evaluated. Self-evaluation bias may affect results.');
}
```

**3. Judge call inside the task loop (after deterministic scoring on current line ~129):**

```typescript
const scoringResult: ScoringResult = scoreResponse(task, response.content);

// NEW: Judge scoring
let judgeResult: JudgeResult | null = null;
if (judgeConfig) {
  try {
    judgeResult = await withRetry(
      () => judgeResponse(task, response.content, provider, judgeConfig!),
      { maxAttempts: 2, baseDelayMs: 1000 }
    );
  } catch (error) {
    // Judge failure is non-fatal
    console.log(chalk.dim(`    Judge error: ${error instanceof Error ? error.message : 'unknown'}`));
  }
}

// DB insert includes judge data
db.insert(results).values({
  // ... existing fields ...
  judgeScore: judgeResult?.score ?? null,
  judgeModel: judgeConfig?.model ?? null,
  judgeDetails: judgeResult ? JSON.stringify({
    reasoning: judgeResult.reasoning,
    raw: judgeResult.raw,
  }) : null,
}).run();

// Progress display with dual scoring
const scoreColor = scoringResult.pass ? chalk.green : chalk.red;
const passLabel = scoringResult.pass ? 'PASS' : 'FAIL';
let judgeSuffix = '';
if (judgeResult?.score !== null && judgeResult?.score !== undefined) {
  judgeSuffix = ` | ${chalk.cyan(`Judge: ${judgeResult.score}/5`)}`;
}
console.log(` ${scoreColor(`${scoringResult.score}/5`)} ${scoreColor(passLabel)} (${scoringResult.method})${judgeSuffix}`);
```

### MODIFY: `src/results/formatter.ts` -- Dual-Column Tables

The comparison table renders differently based on whether judge data exists.

**Without judge (backward compatible -- no visual change):**
```
| Task          | gpt-4o | qwen-72b |
|---------------|--------|----------|
| fizzbuzz      | 4/5    | 3/5      |
| Overall       | 4.2/5  | 3.8/5   |
```

**With judge (dual sub-columns per model):**
```
| Task          |    gpt-4o     |   qwen-72b    |
|               | Det  | Judge  | Det  | Judge  |
|---------------|------|--------|------|--------|
| fizzbuzz      | 4/5  | 5/5    | 3/5  | 4/5    |
| Overall       | 4.2  | 4.5    | 3.8  | 4.1    |
```

Implementation: `buildComparisonTable` and `buildCategorySummary` accept an optional `judgeResults` map parameter. When present, they use `cli-table3` `colSpan` for the model header spanning two sub-columns.

```typescript
export function buildComparisonTable(
  models: string[],
  taskResults: Map<string, Map<string, number | null>>,
  judgeResults?: Map<string, Map<string, number | null>>,  // NEW optional param
): string {
  const hasJudge = judgeResults && judgeResults.size > 0;

  if (!hasJudge) {
    // Existing single-column rendering -- NO CHANGE to current behavior
    // ...
  }

  // Dual-column rendering when judge data exists
  // Header row 1: model names with colSpan: 2
  // Header row 2: "Det" | "Judge" sub-headers
  // Data rows: formatScore(det) | formatScore(judge) per model
}
```

### MODIFY: `src/results/types.ts` -- Snapshot Extension

```typescript
export interface RunSnapshot {
  // ... existing fields unchanged ...
  results: Array<{
    // ... existing fields unchanged ...
    judgeScore: number | null;                       // NEW
    judgeModel: string | null;                       // NEW
    judgeDetails: Record<string, unknown> | null;    // NEW
  }>;
  summary: {
    perModel: Record<string, {
      meanScore: number;
      meanJudgeScore: number | null;                 // NEW
      tasksCompleted: number;
      tasksFailed: number;
    }>;
    perCategory: Record<string, Record<string, number | null>>;
    perCategoryJudge: Record<string, Record<string, number | null>>;  // NEW
  };
}
```

### MODIFY: `src/results/repository.ts` -- Snapshot Builder

`buildRunSnapshot` must include judge data in the snapshot. Changes are straightforward: read `judgeScore`, `judgeModel`, `judgeDetails` from result rows and include in snapshot results array. Compute `meanJudgeScore` in `perModel` summary. Compute `perCategoryJudge` rollups.

## Patterns to Follow

### Pattern 1: Non-Fatal Judge Failures

**What:** Judge scoring failures (API errors, parse failures, timeout) never prevent deterministic scoring or crash the run.

**Why:** The judge is supplementary. A run's deterministic scores must always be reliable. Users see judge failures in output but never lose benchmark data.

**Implementation:** Try/catch around every judge call with null fallback. Store NULL in DB on failure. Display "(judge failed)" in output.

### Pattern 2: Structured JSON with Fallback Parsing

**What:** Request JSON from the judge model but handle non-JSON responses gracefully.

**Why:** Not all models behind OpenClaw reliably produce JSON. The regex extraction handles markdown fences and preamble text. Zod validation catches malformed scores.

**Implementation:** Regex extract `\{[\s\S]*\}` from response, then Zod-validate the parsed object.

### Pattern 3: Same 1-5 Integer Scale

**What:** Use the same 1-5 integer scale for judge scores that deterministic scoring already uses.

**Why:** Scores are directly comparable. The existing `formatScore()` function and color coding work unchanged for judge scores. Literature confirms integer scales outperform float scales for LLM judges.

### Pattern 4: Reuse Existing Provider

**What:** Judge calls go through the same `OpenClawProvider` instance used for model evaluation.

**Why:** No new HTTP client code. Same retry logic, same error handling, same auth. The judge model is just another model accessible via OpenClaw.

### Pattern 5: Default Rubrics with Per-Task Override

**What:** Ship default rubrics per category. Allow task authors to override with `judge_rubric` in YAML.

**Why:** Most tasks work fine with category-level rubrics. Custom rubrics are only needed for unusual evaluation criteria. Keeps the common case zero-config.

## Anti-Patterns to Avoid

### Anti-Pattern 1: Separate Judge Run Phase

**What:** Running all deterministic scoring first, then all judge scoring in a second pass.

**Why bad:** Doubles wall-clock time perception. User sees tasks complete, then waits again. A crash between phases loses all judge results. Complicates incremental persistence.

**Instead:** Judge each response immediately after deterministic scoring, within the same task loop iteration. Single DB insert per (model, task) pair with both scores.

### Anti-Pattern 2: Judge as a Scoring Method Variant

**What:** Adding `llm_judge` as a variant in the `scoring_method` discriminated union (alongside `exact_match`, `contains`, etc.).

**Why bad:** Makes judge scoring mutually exclusive with deterministic scoring. A task would be either deterministic OR judge-scored, not both. Contradicts the dual-scoring requirement. Breaks the existing exhaustive switch statement in `engine.ts`.

**Instead:** Judge scoring is orthogonal to deterministic scoring. Every task has a deterministic `scoring_method`. It optionally also gets a judge score when judge is enabled at run time.

### Anti-Pattern 3: Self-Judging

**What:** Using an evaluated model as the judge for its own output.

**Why bad:** Self-evaluation bias. Models rate their own outputs 10-15% higher than independent judges.

**Instead:** Configure a separate judge model. Warn (do not block) if the judge model overlaps with evaluated models.

### Anti-Pattern 4: Separate Judge Results Table

**What:** Creating a `judge_results` table with a foreign key to `results`.

**Why bad:** Every query needs a JOIN. Comparison tables, category rollups, JSON snapshots, and detail views all need both scores. Judge results are strictly 1:1 with task results.

**Instead:** Add nullable columns to the existing `results` table. NULL means "not judged." Backward compatible with existing data.

## Build Order

Dependencies flow downward. Each phase uses components from previous phases.

### Phase 1: Foundation (Types + Schema + Config)

**New/modified files:**
- `src/scoring/types.ts` -- Add `JudgeResult`, `JudgeConfig` interfaces
- `src/config/schema.ts` -- Add optional `judge` section to `ConfigSchema`
- `src/tasks/schema.ts` -- Add optional `judge_rubric` to `BaseTaskSchema`
- `src/db/schema.ts` -- Add `judgeScore`, `judgeModel`, `judgeDetails` to results; `judgeModel` to runs
- `src/types/index.ts` -- Add judge fields to `TaskResult`
- DB migration via `drizzle-kit generate`

**Why first:** Everything else depends on these types and the DB columns. Migration must happen before any judge data can be stored.

**Tests:** Schema validation for new config fields, task YAML with/without `judge_rubric`, migration applies cleanly.

### Phase 2: Judge Engine (Core Logic)

**New files:**
- `src/scoring/judge-prompt.ts` -- Prompt builder with default rubrics per category
- `src/scoring/judge.ts` -- Judge engine (API call + response parsing + error handling)

**Why second:** Needs types from Phase 1. Required by orchestration in Phase 3. Can be fully unit-tested with a mocked provider before any integration work.

**Tests:** Prompt construction for each category. Prompt construction with custom rubric. JSON parsing: valid JSON, markdown-wrapped JSON, no JSON, score out of range, missing fields. Null-score fallback on every failure mode.

### Phase 3: Run Orchestration

**Modified files:**
- `src/cli/commands/run.ts` -- `--judge` flag, judge config resolution, judge call in task loop, dual-score progress display, DB insert with judge columns

**Why third:** Needs judge engine from Phase 2. Wires config, provider, judge, and DB together.

**Tests:** Integration test (mocked provider): judge called when configured, skipped when not, failure does not crash, both scores persisted, self-judge warning emitted.

### Phase 4: Display + Output

**Modified files:**
- `src/results/formatter.ts` -- Dual-column comparison tables and category summaries
- `src/results/types.ts` -- `RunSnapshot` with judge fields
- `src/results/repository.ts` -- Snapshot builder includes judge data
- `src/cli/commands/results.ts` -- Detail view shows judge scores

**Why last:** Needs data flowing from Phase 3. Display is the terminal consumer. Must handle both with-judge and without-judge data for backward compatibility.

**Tests:** Table rendering with and without judge data. Snapshot builder with judge fields. Backward compatibility: existing runs (no judge columns) render correctly.

### Phase Dependency Graph

```
Phase 1: Types + Schema + Config + Migration
    |
    v
Phase 2: Judge Engine (prompt builder + scorer + parser)
    |
    v
Phase 3: Run Orchestration (--judge flag, judge in task loop)
    |
    v
Phase 4: Display + Output (dual columns, snapshots, results view)
```

Each phase is independently testable and deliverable.

## Scalability Considerations

| Concern | 15 tasks x 3 models (current) | 50 tasks x 10 models | Mitigation |
|---------|-------------------------------|----------------------|------------|
| Extra API calls | +45 judge calls per run | +500 judge calls per run | Acceptable for CLI. Judge `maxTokens` capped at 512 (fast responses). |
| Run duration | ~2x with judge | ~2x with judge | Judge calls are I/O-bound on the same gateway. Future: parallel judge calls. |
| DB storage | +3 nullable columns, trivial | Same schema, more rows | SQLite handles this. JSON in `judge_details` keeps schema flexible. |
| Token cost | ~700 tokens per judge call (500 prompt + 200 response) | Same per-call | Print token usage summary when judge is enabled. |

## Sources

- [Promptfoo LLM Rubric Documentation](https://www.promptfoo.dev/docs/configuration/expected-outputs/model-graded/llm-rubric/) -- Structured judge output format (score, reasoning, pass), provider override, threshold support
- [Monte Carlo: LLM-As-Judge 7 Best Practices](https://www.montecarlodata.com/blog-llm-as-judge/) -- 1-5 integer scale, criteria decomposition, structured JSON, chain-of-thought reasoning
- [Evidently AI: LLM-as-a-Judge Complete Guide](https://www.evidentlyai.com/llm-guide/llm-as-a-judge) -- Direct assessment vs pairwise patterns, bias types and mitigation
- [Confident AI: G-Eval Guide](https://www.confident-ai.com/blog/g-eval-the-definitive-guide) -- Chain-of-thought in judge prompts improves human alignment
- Existing codebase: Full inspection of all source files in `src/scoring/`, `src/cli/commands/run.ts`, `src/db/schema.ts`, `src/results/`, `src/config/schema.ts`, `src/tasks/schema.ts`, `src/types/index.ts`, `src/providers/`

---
*Architecture research for: LLM-as-Judge integration into LLM Benchmark CLI*
*Researched: 2026-04-05*
