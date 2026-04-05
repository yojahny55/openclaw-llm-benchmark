# Milestones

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
