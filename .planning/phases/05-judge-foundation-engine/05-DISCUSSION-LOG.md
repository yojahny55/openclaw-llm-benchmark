# Phase 5: Judge Foundation & Engine - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-04-05
**Phase:** 05-Judge Foundation & Engine
**Mode:** auto (all decisions auto-selected)
**Areas discussed:** Rubric design, Default rubric strategy, Judge prompt structure, Score calibration, DB schema migration, Error handling

---

## Rubric Design

| Option | Description | Selected |
|--------|-------------|----------|
| Free-text rubric string | Plain English evaluation criteria in task YAML | ✓ |
| Structured rubric schema | Zod-validated rubric with typed criteria/weights | |
| External rubric files | Separate .rubric files referenced from YAML | |

**User's choice:** Free-text rubric string (auto-selected — simplest approach, aligns with JUDGE-02)
**Notes:** Structured rubrics add complexity without clear benefit for 15 tasks. Free-text lets users write natural language criteria.

---

## Default Rubric Strategy

| Option | Description | Selected |
|--------|-------------|----------|
| Category-level defaults in code | Map of category → default rubric string | ✓ |
| No default — require rubric on all tasks | Explicit but forces YAML changes | |
| Global single default rubric | One generic rubric for all categories | |

**User's choice:** Category-level defaults in code (auto-selected — matches success criteria #2)
**Notes:** Category defaults capture that reasoning tasks should be judged differently from coding tasks. Defining in code keeps task YAML clean.

---

## Judge Prompt Structure

| Option | Description | Selected |
|--------|-------------|----------|
| System prompt (rubric) + user message (task+response) | Clean separation of concerns | ✓ |
| Single user message with everything | Simpler but less structured | |
| Multi-message conversation format | Simulates evaluation dialogue | |

**User's choice:** System prompt + user message (auto-selected — recommended default)
**Notes:** System prompt for rubric/instructions, user message for the actual content to evaluate. Standard pattern for LLM-as-judge implementations.

---

## Score Calibration

| Option | Description | Selected |
|--------|-------------|----------|
| Explicit anchor descriptions for 1, 3, 5 | Concrete examples of each score level | ✓ |
| Full 1-5 descriptions | Describe all 5 levels | |
| Relative anchoring (better/worse than) | Comparative rather than absolute | |

**User's choice:** Explicit anchors for 1, 3, 5 (auto-selected — addresses STATE.md concern about score clustering)
**Notes:** Three anchors (1, 3, 5) are sufficient to establish the scale without over-constraining intermediate scores.

---

## DB Schema Migration

| Option | Description | Selected |
|--------|-------------|----------|
| Nullable columns on existing tables | Non-destructive, backward compatible | ✓ |
| Separate judge_results table | Normalized but requires joins | |
| JSON blob column on results | Flexible but unqueryable | |

**User's choice:** Nullable columns on existing tables (auto-selected — matches STATE.md decision and success criteria #1)
**Notes:** STATE.md already decided "Judge scores stored as nullable columns on existing results table (not separate table)".

---

## Error Handling

| Option | Description | Selected |
|--------|-------------|----------|
| Never throw, return null | Non-fatal, matches JUDGE-03 | ✓ |
| Throw with catch at call site | Standard error pattern | |
| Return Result<JudgeResult, Error> | Type-safe errors | |

**User's choice:** Never throw, return null (auto-selected — directly implements JUDGE-03 requirement)
**Notes:** JUDGE-03 explicitly requires judge failures be non-fatal. Returning null is the simplest contract.

---

## Claude's Discretion

- Exact judge system prompt wording
- Internal module organization within src/judge/
- Whether to add judge_rubric to existing task YAML files now or in Phase 6
- Drizzle migration file naming

## Deferred Ideas

None — analysis stayed within phase scope.
