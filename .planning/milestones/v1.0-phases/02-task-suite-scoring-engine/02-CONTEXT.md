# Phase 2: Task Suite & Scoring Engine - Context

**Gathered:** 2026-04-05
**Status:** Ready for planning

<domain>
## Phase Boundary

User can inspect a full suite of benchmark tasks and see deterministic scores for model responses. This phase delivers: predefined YAML task files across 4 categories (12-16 tasks), a scoring engine with exact match / contains / regex / constraint verification methods, the `llm-bench tasks` command, and transparent scoring output. No multi-model orchestration, no retries, no comparison tables — those are Phase 3 and 4.

</domain>

<decisions>
## Implementation Decisions

### Task Definition Format
- **D-01:** Tasks defined as individual YAML files in `src/tasks/` directory, loaded at runtime
- **D-02:** Each task YAML includes: `name`, `category`, `prompt`, `expected_output` (or `expected_pattern`), `scoring_method`, and optional `constraints` and `system_prompt` fields
- **D-03:** Optional `system_prompt` field — omit for tasks that test raw model behavior, include when the task needs a persona or context setup
- **D-04:** Tasks validated with Zod schema on load — consistent with Phase 1's config validation pattern

### Scoring Methods
- **D-05:** Scoring scale is 0-5 integer: 0=wrong, 1=partially relevant, 3=correct but imprecise, 5=perfect match
- **D-06:** Supported scoring methods: `exact_match`, `contains`, `regex`, `constraint_check`
- **D-07:** `exact_match` normalizes by default: trim whitespace, case-insensitive. Tasks can set `strict: true` for exact byte comparison
- **D-08:** `contains` checks if expected substring appears in response (normalized same as exact_match)
- **D-09:** `regex` matches response against a pattern defined in `expected_pattern` field
- **D-10:** `constraint_check` verifies structural rules (word count, format, presence of elements). Score = (passed_constraints / total_constraints) * 5, rounded to nearest integer
- **D-11:** Each scored result includes: numeric score, scoring method used, what was expected vs received, and pass/fail boolean (pass = score >= 3)

### Task Categories & Distribution
- **D-12:** Four categories: Reasoning, Coding, Instruction Following, General Knowledge
- **D-13:** Target 12-16 tasks total, distributed ~3-4 per category for balanced coverage
- **D-14:** Reasoning tasks test: logical deduction, math, multi-step problem solving
- **D-15:** Coding tasks test: code generation, bug identification, code explanation
- **D-16:** Instruction Following tasks test: format compliance, word count constraints, structured output
- **D-17:** General Knowledge tasks test: factual recall, summarization, translation

### Task CLI Output
- **D-18:** `llm-bench tasks` displays a table grouped by category with columns: name, category, scoring method
- **D-19:** Scoring transparency: each task result shows the score, method used, expected vs actual match details, and pass/fail indicator
- **D-20:** Reuse chalk and cli-table3 from Phase 1 for consistent terminal formatting

### Claude's Discretion
- Exact task prompts and expected answers for each of the 12-16 tasks
- Regex pattern complexity for regex-scored tasks
- Specific constraint definitions per instruction-following task (exact word counts, format rules)
- Internal scoring function architecture (single scorer with strategy dispatch vs separate scorer per method)

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Requirements
- `.planning/REQUIREMENTS.md` — TASK-01, TASK-02, TASK-03, TASK-04, SCOR-01, SCOR-02, SCOR-03, SCOR-04 (Phase 2 scope)

### Stack & Architecture
- `.planning/research/STACK.md` — Technology choices, Zod for validation, chalk/cli-table3 for output
- `.planning/research/ARCHITECTURE.md` — Component boundaries, strategy pattern for providers (applicable to scorers)
- `.planning/research/PITFALLS.md` — Non-determinism mitigation, parameter consistency

### Prior Phase Context
- `.planning/phases/01-cli-foundation-model-connectivity/01-CONTEXT.md` — Phase 1 decisions on project structure, config validation, DB schema, CLI patterns

### Project Context
- `.planning/PROJECT.md` — Core value, constraints, key decisions

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `src/config/schema.ts`: Zod validation pattern — reuse for task YAML schema validation
- `src/db/schema.ts`: Drizzle schema with `results` table already has `taskName`, `score`, `response` columns — task results can be stored directly
- `src/types/index.ts`: `TaskResult` interface already defines `score`, `taskName`, `prompt`, `response` fields
- `src/cli/commands/run.ts`: Run command pattern with chalk/console output — reuse for `tasks` command
- `src/providers/types.ts`: `LLMProvider` interface with strategy pattern — applicable model for scorer dispatch

### Established Patterns
- Zod schema validation on load (config/schema.ts) — apply same pattern to task YAML validation
- Commander.js subcommand registration (cli/commands/*.ts) — add `tasks` command following same pattern
- Incremental DB writes per result (run.ts lines 73-86) — scoring writes fit this existing flow
- chalk + console.log for CLI output formatting

### Integration Points
- `src/cli/commands/run.ts` — Currently uses hardcoded `TEST_PROMPT`; Phase 2 replaces this with task-loaded prompts and adds scoring after each response
- `src/db/schema.ts` — May need `scoring_method` and `scoring_details` columns added to `results` table for transparency
- `src/cli/index.ts` — Register new `tasks` command alongside existing `run` and `models`

</code_context>

<specifics>
## Specific Ideas

- Task YAML files should be human-readable and self-documenting — a user should be able to open any task file and understand what it tests, how it's scored, and what a correct answer looks like
- Scoring normalization (trim + lowercase) prevents false negatives from trivial formatting differences — critical for fair benchmarking
- The pass threshold of score >= 3 (out of 5) means "good enough to be useful" not "perfect" — matches the practical evaluation focus from PROJECT.md

</specifics>

<deferred>
## Deferred Ideas

None -- analysis stayed within phase scope

</deferred>

---

*Phase: 02-task-suite-scoring-engine*
*Context gathered: 2026-04-05*
