# Phase 5: Judge Foundation & Engine - Research

**Researched:** 2026-04-05
**Domain:** LLM-as-judge evaluation engine, DB schema migration, structured output parsing
**Confidence:** HIGH

## Summary

This phase adds the foundational judge scoring engine to the LLM Benchmark CLI. The engine takes a model response, a task definition, and a rubric, calls an LLM via OpenClaw, and returns a structured 1-5 score with reasoning. The work spans three domains: (1) SQLite schema migration adding nullable judge columns to existing tables, (2) extending the task Zod schema with an optional `judge_rubric` field, and (3) building the judge engine module that uses the openai SDK's structured output capabilities.

The critical technical finding is that the openai SDK v6.33 (installed) provides `client.chat.completions.parse()` directly on the main API path (not beta), and `zodResponseFormat` from `openai/helpers/zod` works with Zod 4. This enables type-safe structured output parsing where the response message contains a `.parsed` property with the typed result. However, OpenClaw compatibility with `response_format: json_schema` (strict mode) needs a regex-based JSON extraction fallback since OpenClaw may not support structured output on all models.

**Primary recommendation:** Build the judge engine as a standalone `src/judge/` module using `zodResponseFormat` for structured output with a regex JSON extraction fallback, implement migration as `ALTER TABLE ADD COLUMN` statements in `initDb()`, and add `judge_rubric` as an optional Zod field on `BaseTaskSchema`.

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01:** Judge rubrics are free-text strings defined per task in YAML via a `judge_rubric` field -- plain English evaluation criteria, not structured schemas
- **D-02:** The `judge_rubric` field is optional on all task types; validated by extending the existing Zod discriminated union with an optional field on `BaseTaskSchema`
- **D-03:** Tasks without a `judge_rubric` fall back to category-level default rubrics (one default rubric per category: reasoning, coding, instruction_following, general_knowledge)
- **D-04:** Default rubrics are defined in code (not YAML), as a simple map of category to rubric string
- **D-05:** Judge evaluation uses a system prompt containing the rubric and scoring instructions, plus a user message containing the original task prompt and the model's response
- **D-06:** The system prompt includes explicit anchors for scores 1, 3, and 5 to prevent score clustering
- **D-07:** Judge must return structured output: a JSON object with `score` (integer 1-5) and `reasoning` (string) -- use openai SDK's structured output / JSON mode via OpenClaw
- **D-08:** Each rubric must include concrete anchor descriptions for scores 1, 3, and 5
- **D-09:** Temperature for judge calls defaults to 0 (deterministic)
- **D-10:** Add nullable columns to existing `results` table: `judge_score` (real), `judge_model` (text), `judge_details` (text/JSON string)
- **D-11:** Add `judge_model` column (text, nullable) to `runs` table
- **D-12:** Migration must be non-destructive -- existing data preserved, all new columns nullable
- **D-13:** Judge engine never throws -- returns null on any failure, with error details logged to stderr
- **D-14:** The judge engine is a standalone module (`src/judge/engine.ts`)

### Claude's Discretion
- Exact judge system prompt wording beyond the structural requirements
- Internal module organization within `src/judge/`
- Whether to add `judge_rubric` to existing task YAML files in this phase or defer to Phase 6
- Drizzle migration file naming and organization

### Deferred Ideas (OUT OF SCOPE)
None.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| JUDGE-02 | User can define per-task custom judge rubrics in task YAML via `judge_rubric` field | BaseTaskSchema extension with optional z.string() field; Zod discriminated union inherits from base -- verified in `src/tasks/schema.ts` |
| JUDGE-03 | Judge failures are non-fatal -- deterministic scores always persist, judge score stored as NULL on failure | Judge engine returns `JudgeResult | null`; DB columns are nullable; try-catch wraps entire judge call with stderr logging |
</phase_requirements>

## Standard Stack

### Core (already installed -- zero new dependencies)

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| openai | 6.33.0 | Judge LLM calls + structured output | Already installed; `chat.completions.parse()` + `zodResponseFormat` provide type-safe structured responses [VERIFIED: node_modules/openai/package.json] |
| zod | 4.3.6 | Task schema extension + judge response schema | Already installed; `zodResponseFormat` in openai v6 supports Zod 4 natively [VERIFIED: openai/helpers/zod.d.ts imports zod/v4] |
| drizzle-orm | 0.45.2 | Schema definition for new columns | Already installed; add columns to existing schema [VERIFIED: package.json] |
| better-sqlite3 | 12.8.0 | Raw SQL for ALTER TABLE migration | Already installed; used via `getDb()` singleton [VERIFIED: src/db/client.ts] |

### Supporting (no additions)

No new dependencies needed. The existing stack covers all requirements.

**Installation:** None required -- all dependencies already in `package.json`.

## Architecture Patterns

### Recommended Module Structure
```
src/judge/
  engine.ts          # Main judge engine: judgeResponse() -> JudgeResult | null
  types.ts           # JudgeResult interface, JudgeDetails type
  prompt.ts          # System prompt builder, score anchor templates
  rubrics.ts         # Category default rubric map
  index.ts           # Public exports
src/db/
  schema.ts          # Add judge columns to runs + results tables
  client.ts          # Add ALTER TABLE migration statements
  migrate.ts         # (optional) Separate migration logic if cleaner
src/tasks/
  schema.ts          # Add judge_rubric optional field to BaseTaskSchema
src/config/
  schema.ts          # Add optional judge section (model, temperature)
```

### Pattern 1: Structured Output with Fallback
**What:** Use `client.chat.completions.parse()` with `zodResponseFormat` for type-safe judge responses, with a regex JSON extraction fallback when the model or gateway does not support `response_format`.
**When to use:** Every judge LLM call.
**Example:**
```typescript
// Source: openai SDK v6.33 helpers/zod.d.ts + verified method availability
import OpenAI from 'openai';
import { z } from 'zod';
import { zodResponseFormat } from 'openai/helpers/zod';

// Judge response schema -- MUST be z.object(), not z.discriminatedUnion()
// per STATE.md: "openai SDK limitation"
const JudgeResponseSchema = z.object({
  score: z.number().int().min(1).max(5),
  reasoning: z.string(),
});

type JudgeResponse = z.infer<typeof JudgeResponseSchema>;

async function callJudge(
  client: OpenAI,
  model: string,
  systemPrompt: string,
  userMessage: string,
): Promise<JudgeResponse | null> {
  try {
    // Primary path: structured output via parse()
    const completion = await client.chat.completions.parse({
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userMessage },
      ],
      temperature: 0,
      response_format: zodResponseFormat(JudgeResponseSchema, 'judge_result'),
    });

    const parsed = completion.choices[0]?.message?.parsed;
    if (parsed) return parsed;

    // Fallback: extract JSON from content if parse didn't work
    const content = completion.choices[0]?.message?.content;
    if (content) return extractJsonFallback(content);

    return null;
  } catch {
    return null; // Never throw (D-13)
  }
}

// Regex fallback for models/gateways that ignore response_format
function extractJsonFallback(content: string): JudgeResponse | null {
  const match = content.match(/\{[\s\S]*?"score"\s*:\s*(\d+)[\s\S]*?"reasoning"\s*:\s*"([\s\S]*?)"[\s\S]*?\}/);
  if (!match) return null;
  try {
    const obj = JSON.parse(match[0]);
    const result = JudgeResponseSchema.safeParse(obj);
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}
```

### Pattern 2: Non-Destructive SQLite Migration via ALTER TABLE
**What:** Add nullable columns to existing tables using `ALTER TABLE ADD COLUMN` in the existing `initDb()` function, which already runs `CREATE TABLE IF NOT EXISTS`.
**When to use:** Adding the judge columns to runs and results tables.
**Example:**
```typescript
// Source: SQLite docs -- ALTER TABLE ADD COLUMN is safe for nullable columns
// Pattern follows existing initDb() in src/db/client.ts

// Inside initDb(), after CREATE TABLE statements:
// SQLite ALTER TABLE ADD COLUMN is safe -- it's a no-op if column exists (with error handling)
const addColumnSafe = (table: string, column: string, type: string) => {
  try {
    d.run(sql.raw(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`));
  } catch (e: unknown) {
    // "duplicate column name" means column already exists -- safe to ignore
    const msg = e instanceof Error ? e.message : '';
    if (!msg.includes('duplicate column')) throw e;
  }
};

addColumnSafe('results', 'judge_score', 'REAL');
addColumnSafe('results', 'judge_model', 'TEXT');
addColumnSafe('results', 'judge_details', 'TEXT');
addColumnSafe('runs', 'judge_model', 'TEXT');
```

### Pattern 3: BaseTaskSchema Extension for Optional Field
**What:** Add `judge_rubric` as an optional string field on `BaseTaskSchema` so all task types inherit it via the discriminated union.
**When to use:** Extending the task YAML schema.
**Example:**
```typescript
// Source: existing src/tasks/schema.ts pattern
const BaseTaskSchema = z.object({
  name: z.string().min(1),
  category: z.enum(['reasoning', 'coding', 'instruction_following', 'general_knowledge']),
  prompt: z.string().min(1),
  system_prompt: z.string().optional(),
  judge_rubric: z.string().optional(), // NEW: per-task custom rubric (D-02)
});
```

### Pattern 4: Category Default Rubrics in Code
**What:** A simple `Record<Category, string>` map providing default rubrics when tasks don't specify their own.
**When to use:** Judge engine looks up rubric: task-level first, then category default.
**Example:**
```typescript
// Source: Decision D-03, D-04
const DEFAULT_RUBRICS: Record<string, string> = {
  reasoning: `Evaluate the response's logical reasoning quality.
Score 1: Completely wrong logic or off-topic response.
Score 3: Partially correct reasoning with notable logical gaps.
Score 5: Flawless logical reasoning leading to the correct conclusion.`,

  coding: `Evaluate the code quality and correctness.
Score 1: Non-functional code or completely wrong approach.
Score 3: Partially working code with bugs or missing edge cases.
Score 5: Clean, correct, and complete code that solves the problem.`,

  instruction_following: `Evaluate how well the response follows the given instructions.
Score 1: Ignores instructions entirely or produces irrelevant output.
Score 3: Partially follows instructions but misses key requirements.
Score 5: Precisely follows all instructions with appropriate format and content.`,

  general_knowledge: `Evaluate the factual accuracy and completeness of the response.
Score 1: Contains major factual errors or is completely wrong.
Score 3: Partially correct but missing important details or contains minor errors.
Score 5: Factually accurate, comprehensive, and well-articulated.`,
};
```

### Anti-Patterns to Avoid
- **Extending the deterministic scoring engine:** The judge engine is a parallel module (`src/judge/`), NOT an extension of `src/scoring/engine.ts`. They solve different problems.
- **Using `z.discriminatedUnion()` for judge response schema:** The openai SDK's `zodResponseFormat` does not support discriminated unions. Use `z.object()` only. [VERIFIED: STATE.md notes this limitation]
- **Throwing on judge failures:** The engine must return null on any failure (D-13). Wrap the entire call path in try-catch.
- **Using drizzle-kit for migration:** The project does not use drizzle-kit migrations at runtime. The existing pattern is raw SQL in `initDb()`. Follow this pattern for consistency.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Structured LLM output parsing | Custom JSON parser for judge responses | `zodResponseFormat` + `client.chat.completions.parse()` | Handles schema enforcement, type inference, and parsing in one call |
| JSON extraction from unstructured text | Complex regex-only parser | `JSON.parse()` + Zod `safeParse()` as fallback | Zod validates the shape after extraction; regex only locates the JSON block |
| Schema migration | Manual column-exists checks via PRAGMA | `ALTER TABLE ADD COLUMN` with duplicate-column error catch | SQLite's error message is deterministic; simpler than querying table_info |

**Key insight:** The openai SDK already has first-class structured output support. The main engineering work is the prompt design, fallback handling, and wiring -- not parsing infrastructure.

## Common Pitfalls

### Pitfall 1: Score Clustering in 3-4 Range
**What goes wrong:** LLM judges tend to give scores of 3-4 for nearly everything, making the scores useless for differentiation.
**Why it happens:** Without explicit anchors, LLMs default to "average" scores. They are trained on human-like politeness patterns.
**How to avoid:** Include explicit score anchor descriptions in every rubric (D-06, D-08). Give concrete examples of what constitutes a 1 vs 3 vs 5. Instruct the judge to use the full range.
**Warning signs:** If early tests show > 80% of scores are 3 or 4, the anchors need strengthening.

### Pitfall 2: OpenClaw Not Supporting response_format
**What goes wrong:** Not all models behind OpenClaw may support `response_format: { type: "json_schema" }`. The call may fail or the model may ignore the format.
**Why it happens:** OpenClaw is a gateway -- it passes through to various providers. Some providers (especially open-source models) don't support structured output.
**How to avoid:** Always implement the regex JSON extraction fallback (Pattern 1). The fallback extracts `{"score": N, "reasoning": "..."}` from free-text responses.
**Warning signs:** Judge calls returning null frequently for specific models.

### Pitfall 3: ALTER TABLE on Existing DB Breaking Drizzle Types
**What goes wrong:** Drizzle ORM schema expects columns that may not exist in old databases, causing TypeScript/runtime mismatches.
**Why it happens:** The Drizzle schema is defined in code but the actual SQLite table may be from before the migration.
**How to avoid:** Run ALTER TABLE in `initDb()` BEFORE any Drizzle queries. Since `initDb()` runs on every startup (existing pattern), the migration is guaranteed to have run before any ORM operations.
**Warning signs:** "no such column" errors from SQLite.

### Pitfall 4: Judge Prompt Too Long for Small Models
**What goes wrong:** If the system prompt (rubric + scoring instructions) plus the task prompt and response exceed the model's context window, the call fails silently or truncates.
**Why it happens:** Some models behind OpenClaw may have 4K-8K context windows.
**How to avoid:** Keep the system prompt template concise. Truncate the model response in the user message if needed (e.g., first 4000 chars). Document the truncation in judge_details.
**Warning signs:** Judge returning null for tasks with long responses.

### Pitfall 5: Zod 4 `.safeParse()` API Change
**What goes wrong:** Zod 4 changed `.safeParse()` return type -- it now returns `{ success: true, data }` or `{ success: false, error }` (same shape as v3, but error type changed).
**Why it happens:** Zod 4 is a major version change.
**How to avoid:** Use the standard pattern: `const result = schema.safeParse(obj); if (result.success) return result.data;` -- this works in both v3 and v4. [VERIFIED: Zod 4 maintains this API shape]
**Warning signs:** TypeScript errors on `.error` property access.

## Code Examples

### Judge Engine Function Signature
```typescript
// Source: Decisions D-13, D-14 + existing ScoringResult pattern in src/scoring/types.ts

export interface JudgeResult {
  score: number;        // 1-5 integer
  reasoning: string;    // LLM's explanation of the score
  judgeModel: string;   // Which model judged this
  rubricUsed: string;   // 'task' | 'category-default'
}

export interface JudgeRequest {
  taskPrompt: string;
  taskCategory: string;
  modelResponse: string;
  rubric: string | undefined;  // Task-level rubric, may be undefined
}

// Main entry point -- never throws (D-13)
export async function judgeResponse(
  request: JudgeRequest,
  judgeModel: string,
  client: OpenAI,
  options?: { temperature?: number },
): Promise<JudgeResult | null> {
  // 1. Resolve rubric: task-level > category default
  // 2. Build system prompt with anchors
  // 3. Call LLM via parse() with zodResponseFormat
  // 4. Fallback to regex extraction if parse fails
  // 5. Return JudgeResult or null on any failure
}
```

### Judge System Prompt Template
```typescript
// Source: Decisions D-05, D-06, D-08

function buildJudgeSystemPrompt(rubric: string): string {
  return `You are an expert evaluator for LLM benchmark responses. Your task is to score a model's response on a 1-5 scale.

## Evaluation Rubric
${rubric}

## Scoring Instructions
- Score 1: Completely wrong, off-topic, or harmful response
- Score 3: Partially correct with notable issues or missing elements
- Score 5: Fully correct, well-structured, and comprehensive response
- Use scores 2 and 4 for intermediate quality levels
- Use the FULL range of scores. Do not default to 3-4 for everything.

## Output Format
Respond with a JSON object containing:
- "score": integer from 1 to 5
- "reasoning": brief explanation (2-3 sentences) of why you assigned this score

Respond ONLY with the JSON object, no additional text.`;
}
```

### Judge User Message Template
```typescript
// Source: Decision D-05

function buildJudgeUserMessage(taskPrompt: string, modelResponse: string): string {
  // Truncate response if too long to avoid context window issues
  const maxResponseLength = 4000;
  const truncated = modelResponse.length > maxResponseLength
    ? modelResponse.slice(0, maxResponseLength) + '\n[...truncated]'
    : modelResponse;

  return `## Original Task
${taskPrompt}

## Model Response
${truncated}

Evaluate the response according to the rubric and provide your score as JSON.`;
}
```

### DB Schema with Judge Columns
```typescript
// Source: Decisions D-10, D-11 + existing src/db/schema.ts

export const runs = sqliteTable('runs', {
  id: text('id').primaryKey(),
  startedAt: text('started_at').notNull(),
  completedAt: text('completed_at'),
  config: text('config').notNull(),
  status: text('status').notNull(),
  judgeModel: text('judge_model'),  // NEW (D-11)
});

export const results = sqliteTable('results', {
  // ... existing columns ...
  judgeScore: real('judge_score'),       // NEW (D-10)
  judgeModel: text('judge_model'),       // NEW (D-10)
  judgeDetails: text('judge_details'),   // NEW (D-10) -- JSON string
});
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `client.beta.chat.completions.parse()` | `client.chat.completions.parse()` | openai SDK v6.x | parse() moved from beta to main path [VERIFIED: method exists on chat.completions prototype] |
| Zod 3 with openai helpers | Zod 4 supported natively | openai SDK v6.33 | `openai/helpers/zod` imports both `zod/v3` and `zod/v4` [VERIFIED: helpers/zod.d.ts] |
| Manual JSON mode (`response_format: { type: "json_object" }`) | Structured output (`response_format: { type: "json_schema" }`) | 2024 | Schema-enforced output is more reliable than hoping the model returns valid JSON |

**Deprecated/outdated:**
- `client.beta.chat.completions.parse()` -- now on main path as `client.chat.completions.parse()` in v6.x

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | OpenClaw gateway passes through `response_format` parameter to underlying models | Architecture Patterns / Pattern 1 | Fallback regex extraction handles this; LOW risk due to fallback |
| A2 | SQLite `ALTER TABLE ADD COLUMN` error message always contains "duplicate column" text | Architecture Patterns / Pattern 2 | Migration would fail on re-run; could use PRAGMA table_info as alternative check |
| A3 | 4000 character truncation is sufficient for most model responses while staying within judge model context window | Code Examples | Could miss important content at end of long responses; may need tuning |

## Open Questions

1. **OpenClaw structured output compatibility**
   - What we know: OpenClaw is an OpenAI-compatible gateway; the openai SDK will send `response_format` in the request
   - What's unclear: Whether all models behind OpenClaw support `response_format: { type: "json_schema" }`
   - Recommendation: Implement regex fallback (already planned per Pattern 1). Empirically test in Phase 6 when wiring into run command.

2. **Default judge model selection**
   - What we know: D-09 sets temperature to 0. No decision locks which model is the default judge.
   - What's unclear: Whether the judge model should be configurable in config.yaml now or hardcoded for Phase 5
   - Recommendation: Add an optional `judge` section to ConfigSchema now (`{ model?: string, temperature?: number }`). The engine accepts the model as a parameter regardless.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest 4.1.2 |
| Config file | `vitest.config.ts` |
| Quick run command | `npx vitest run --reporter=verbose` |
| Full suite command | `npx vitest run` |

### Phase Requirements to Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| JUDGE-02 | `judge_rubric` field accepted in task YAML, optional, validated by Zod | unit | `npx vitest run src/tasks/__tests__/schema.test.ts -t "judge_rubric"` | Needs new test |
| JUDGE-02 | Category default rubrics returned when task has no judge_rubric | unit | `npx vitest run src/judge/__tests__/rubrics.test.ts` | Wave 0 |
| JUDGE-03 | Judge engine returns null (not throws) on API error | unit | `npx vitest run src/judge/__tests__/engine.test.ts -t "failure"` | Wave 0 |
| JUDGE-03 | Judge engine returns null on malformed LLM response | unit | `npx vitest run src/judge/__tests__/engine.test.ts -t "malformed"` | Wave 0 |
| JUDGE-03 | DB judge columns are nullable, accept null values | unit | `npx vitest run src/db/__tests__/client.test.ts -t "judge"` | Needs new test |
| -- | Judge engine returns valid JudgeResult on well-formed response | unit | `npx vitest run src/judge/__tests__/engine.test.ts -t "success"` | Wave 0 |
| -- | Migration adds columns to existing DB without data loss | unit | `npx vitest run src/db/__tests__/migration.test.ts` | Wave 0 |
| -- | System prompt includes score anchors | unit | `npx vitest run src/judge/__tests__/prompt.test.ts` | Wave 0 |

### Sampling Rate
- **Per task commit:** `npx vitest run --reporter=verbose`
- **Per wave merge:** `npx vitest run`
- **Phase gate:** Full suite green before `/gsd-verify-work`

### Wave 0 Gaps
- [ ] `src/judge/__tests__/engine.test.ts` -- covers JUDGE-03 (mock openai client, test success/failure/malformed paths)
- [ ] `src/judge/__tests__/rubrics.test.ts` -- covers JUDGE-02 (default rubric lookup per category)
- [ ] `src/judge/__tests__/prompt.test.ts` -- covers D-06/D-08 (prompt contains score anchors)
- [ ] `src/db/__tests__/migration.test.ts` -- covers D-12 (non-destructive migration, idempotent ALTER TABLE)

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no | N/A -- uses existing OpenClaw API key |
| V3 Session Management | no | N/A -- CLI tool, no sessions |
| V4 Access Control | no | N/A -- single-user CLI |
| V5 Input Validation | yes | Zod schema validation on judge response; `safeParse` for untrusted LLM output |
| V6 Cryptography | no | N/A |

### Known Threat Patterns

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| LLM response injection in judge prompt | Tampering | Model response placed in user message (not system); truncation limits attack surface |
| Malformed JSON from LLM crashes judge | Denial of Service | `safeParse` + try-catch; never throw (D-13) |
| SQL injection via judge details storage | Tampering | Drizzle ORM parameterized queries; `judge_details` is a plain text column storing serialized JSON |

## Sources

### Primary (HIGH confidence)
- `node_modules/openai/helpers/zod.d.ts` -- zodResponseFormat API, Zod 4 compatibility confirmed
- `node_modules/openai` v6.33.0 -- `chat.completions.parse()` method verified on prototype
- `src/db/client.ts` -- existing migration pattern (raw SQL in `initDb()`)
- `src/tasks/schema.ts` -- current BaseTaskSchema + discriminated union structure
- `src/scoring/types.ts` -- ScoringResult interface pattern for JudgeResult parallel
- `src/providers/openclaw.ts` -- OpenClawProvider pattern for reuse

### Secondary (MEDIUM confidence)
- SQLite ALTER TABLE ADD COLUMN documentation -- nullable columns can be added without data loss [CITED: https://www.sqlite.org/lang_altertable.html]

### Tertiary (LOW confidence)
- OpenClaw `response_format` passthrough behavior -- assumed compatible, needs empirical validation (A1)

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH -- zero new dependencies, all verified in node_modules
- Architecture: HIGH -- follows established project patterns, openai SDK API verified
- Pitfalls: HIGH -- score clustering is well-documented in LLM-as-judge literature; migration pitfalls verified against codebase

**Research date:** 2026-04-05
**Valid until:** 2026-05-05 (stable -- no fast-moving dependencies)
