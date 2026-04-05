# Phase 2: Task Suite & Scoring Engine - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md -- this log preserves the alternatives considered.

**Date:** 2026-04-05
**Phase:** 02-task-suite-scoring-engine
**Areas discussed:** Task Definition Format, Scoring Methods, Task Categories & Distribution, Task CLI Output
**Mode:** auto (all decisions auto-selected with recommended defaults)

---

## Task Definition Format

| Option | Description | Selected |
|--------|-------------|----------|
| Structured YAML in src/tasks/ | Individual YAML files with prompt, category, expected_output, scoring_method, constraints | auto |
| JSON task definitions | JSON files instead of YAML | |
| Inline task registry | Tasks defined in TypeScript source code | |

**User's choice:** [auto] Structured YAML in src/tasks/ — matches Phase 1 YAML config pattern, human-readable
**Notes:** Optional system_prompt field included for tasks needing persona/context setup. Zod validation on load consistent with config loading pattern.

---

## Scoring Methods

| Option | Description | Selected |
|--------|-------------|----------|
| 0-5 integer with normalization | Trim + case-insensitive default, strict mode opt-in, constraint scoring as ratio | auto |
| Binary pass/fail | Simpler but less granular | |
| 0-100 percentage | More granular but overkill for 12-16 tasks | |

**User's choice:** [auto] 0-5 integer scale with normalization — balances granularity with simplicity
**Notes:** Four methods: exact_match, contains, regex, constraint_check. Pass threshold >= 3. Constraint scoring proportional to passed/total.

---

## Task Categories & Distribution

| Option | Description | Selected |
|--------|-------------|----------|
| 4 categories, 3-4 each | Reasoning, Coding, Instruction Following, General Knowledge | auto |
| 3 categories, 4-5 each | Merge General Knowledge into Reasoning | |
| 5 categories, 2-3 each | Split Coding into generation and analysis | |

**User's choice:** [auto] 4 categories balanced at 3-4 tasks each — covers practical LLM capabilities without over-indexing
**Notes:** Total 12-16 tasks. Categories chosen to match practical evaluation needs from PROJECT.md.

---

## Task CLI Output

| Option | Description | Selected |
|--------|-------------|----------|
| Table grouped by category | cli-table3 table with name, category, scoring method columns | auto |
| Flat list | Simple list without grouping | |
| Tree view | Category headers with indented tasks | |

**User's choice:** [auto] Table grouped by category — consistent with Phase 1 chalk/cli-table3 patterns
**Notes:** Scoring transparency shows expected vs actual, method, and pass/fail per result.

---

## Claude's Discretion

- Exact task prompts and expected answers
- Regex pattern complexity
- Constraint definitions per task
- Scorer architecture (strategy dispatch vs separate functions)

## Deferred Ideas

None -- analysis stayed within phase scope
