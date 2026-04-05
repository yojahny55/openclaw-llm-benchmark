# Phase 5: Judge Foundation & Engine - Context

**Gathered:** 2026-04-05
**Status:** Ready for planning

<domain>
## Phase Boundary

Judge scoring engine exists and can evaluate any model response against a rubric, producing a structured score. Includes DB schema migration with nullable judge columns, optional judge_rubric field in task YAML, and a judge engine that calls the LLM via OpenClaw and returns a 1-5 score with reasoning (or null on failure). Does NOT include wiring the judge into the run command or creating the re-judge command (Phase 6).

</domain>

<decisions>
## Implementation Decisions

### Rubric Design
- **D-01:** Judge rubrics are free-text strings defined per task in YAML via a `judge_rubric` field — plain English evaluation criteria, not structured schemas
- **D-02:** The `judge_rubric` field is optional on all task types; validated by extending the existing Zod discriminated union with an optional field on `BaseTaskSchema`

### Default Rubric Strategy
- **D-03:** Tasks without a `judge_rubric` fall back to category-level default rubrics (one default rubric per category: reasoning, coding, instruction_following, general_knowledge)
- **D-04:** Default rubrics are defined in code (not YAML), as a simple map of category to rubric string — keeps task YAML clean and avoids a separate config file

### Judge Prompt Structure
- **D-05:** Judge evaluation uses a system prompt containing the rubric and scoring instructions, plus a user message containing the original task prompt and the model's response
- **D-06:** The system prompt includes explicit anchors for scores 1, 3, and 5 to prevent score clustering in the 3-4 range
- **D-07:** Judge must return structured output: a JSON object with `score` (integer 1-5) and `reasoning` (string) — use openai SDK's structured output / JSON mode via OpenClaw

### Score Calibration
- **D-08:** Each rubric (whether task-specific or category default) must include concrete anchor descriptions — score 1 = completely wrong/off-topic, score 3 = partially correct with notable issues, score 5 = fully correct and well-executed
- **D-09:** Temperature for judge calls defaults to 0 (deterministic) to maximize reproducibility across re-judge runs

### DB Schema Migration
- **D-10:** Add nullable columns to existing `results` table: `judge_score` (real), `judge_model` (text), `judge_details` (text/JSON string with reasoning and metadata)
- **D-11:** Add `judge_model` column (text, nullable) to `runs` table for tracking which judge model was used for the run
- **D-12:** Migration must be non-destructive — existing data preserved, all new columns nullable

### Error Handling
- **D-13:** Judge engine never throws — returns null on any failure (API error, malformed response, timeout), with error details logged to stderr
- **D-14:** The judge engine is a standalone module (`src/judge/engine.ts`) that takes a response, task, and rubric, calls the LLM, and returns a `JudgeResult | null`

### Claude's Discretion
- Exact judge system prompt wording beyond the structural requirements above
- Internal module organization within `src/judge/`
- Whether to add a `judge_rubric` to any existing task YAML files in this phase or defer to Phase 6
- Drizzle migration file naming and organization

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Requirements
- `.planning/REQUIREMENTS.md` — JUDGE-02 (per-task rubrics), JUDGE-03 (non-fatal judge failures)

### Existing Schema & Types
- `src/db/schema.ts` — Current Drizzle schema (runs + results tables) that needs judge columns added
- `src/tasks/schema.ts` — Zod discriminated union for task types; needs `judge_rubric` optional field
- `src/scoring/types.ts` — Existing ScoringResult interface; judge result type should parallel this
- `src/types/index.ts` — TaskResult interface that will need judge fields

### Integration Points
- `src/providers/openclaw.ts` — OpenClaw provider using openai SDK; judge engine reuses this for LLM calls
- `src/scoring/engine.ts` — Existing deterministic scoring engine; judge engine is a separate parallel module, not an extension of this
- `src/config/schema.ts` — Config schema; may need judge-related defaults (judge model, temperature)

### Task Definitions
- `tasks/definitions/` — All 15 task YAML files; will gain optional `judge_rubric` field

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `OpenClawProvider` (`src/providers/openclaw.ts`): Already wraps the openai SDK with OpenClaw baseURL — judge engine can instantiate or reuse this for judge LLM calls
- `ConfigSchema` (`src/config/schema.ts`): Zod config validation — extend with optional judge defaults
- `BaseTaskSchema` (`src/tasks/schema.ts`): Shared base for all task types — add `judge_rubric` here so all task types inherit it

### Established Patterns
- Zod discriminated union for task types with shared base schema
- Drizzle ORM with SQLite for persistence; columns are typed in `src/db/schema.ts`
- ScoringResult pattern: `{ score, pass, method, details }` — judge result should follow similar structure
- Error details stored as JSON strings in text columns (see `scoringDetails`)
- The openai SDK is initialized with `maxRetries: 0` — retry logic is handled externally (`src/utils/retry.ts`)

### Integration Points
- Judge engine will be a new `src/judge/` module alongside `src/scoring/`
- DB migration needs to run on first access after update (existing pattern in `src/db/client.ts`)
- Config may need a `judge` section for default model and temperature
- Task schema change affects all 15 YAML files (but field is optional, so no breaking change)

</code_context>

<specifics>
## Specific Ideas

No specific requirements — open to standard approaches.

Notes from STATE.md: "Judge prompt score distribution may cluster narrowly; calibrate anchors for scores 1 and 5" — addressed by D-06 and D-08.

</specifics>

<deferred>
## Deferred Ideas

None — analysis stayed within phase scope.

</deferred>

---

*Phase: 05-judge-foundation-engine*
*Context gathered: 2026-04-05*
