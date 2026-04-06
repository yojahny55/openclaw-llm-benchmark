# Milestones

## v1.1 LLM-as-Judge & Documentation (Shipped: 2026-04-06)

**Phases completed:** 4 phases, 8 plans, 12 tasks

**Key accomplishments:**

- Nullable judge columns on DB tables with idempotent migration, judge_rubric on task schema, and JudgeResult/JudgeRequest types for downstream engine
- Judge scoring engine with category rubrics, prompt builder, zodResponseFormat structured output, regex fallback, and never-throwing error handling
- --judge <model> option wired into run command with inline judge scoring, DB persistence, failure handling, and summary table
- 1. [Rule 1 - Bug] Fixed vi.mock factory hoisting error
- RED:
- Quickstart-first README with full command reference for 5 commands, configuration guide, and task authoring section with scoring methods table and judge rubrics
- Commit:

---

## v1.0 MVP (Shipped: 2026-04-05)

**Phases completed:** 4 phases, 8 plans, 18 tasks

**Key accomplishments:**

- TypeScript ESM project scaffolded with 15 dependencies, shared types, and Zod-validated YAML config loader with env var API key fallback and 7 passing tests
- OpenClaw provider wrapping openai SDK with baseURL override, SQLite persistence via Drizzle with multi-run schema, and Commander.js CLI with run and models subcommands -- 27 tests passing across 5 test files
- Zod discriminated union task schema with four scoring methods (exact_match, contains, regex, constraint_check) and strategy-dispatch engine
- 15 benchmark YAML tasks across 4 categories with tasks CLI command, DB scoring columns, and run command wired to real task loading and scoring engine
- Task filtering with category/name normalization and generic retry with openai error classification and exponential backoff
- Extended run command with --tasks filtering, inline progress, retry wrapping, failure-to-DB recording, model skip detection, run summary, and tri-state status
- ASCII comparison tables with chalk color-coded scores, category rollups, and JSON snapshot persistence via Drizzle DB queries
- Results CLI command with list/detail views, comparison table and category summary wired into run output, and JSON snapshot persistence at run completion

---
