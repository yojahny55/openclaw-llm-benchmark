# Project Research Summary

**Project:** LLM Benchmark CLI
**Domain:** LLM Evaluation / Developer Tooling
**Researched:** 2026-04-05
**Confidence:** HIGH

## Executive Summary

This project is a CLI tool for comparing LLM models through an OpenClaw gateway to help the user select a daily-driver model. The domain is well-established: tools like promptfoo, lm-evaluation-harness, and deepeval have proven the architecture patterns. The standard approach is a pipeline of YAML-defined tasks fed through a provider adapter, scored by pluggable evaluators, and persisted as self-contained run files. Our tool differentiates by being narrowly scoped to OpenClaw and opinionated about simplicity -- no web UI, no plugin system, no academic benchmarks.

The recommended stack is TypeScript on Node.js 20+ with Commander.js for CLI, the official `openai` SDK pointed at OpenClaw's compatible API, Zod for validation, better-sqlite3/Drizzle for persistence, and Vitest for testing. This is a mature, well-documented stack with no risky bets except Drizzle ORM (pre-1.0 but stable in practice). The architecture follows established patterns from lm-evaluation-harness and promptfoo: YAML task definitions, strategy-pattern evaluators, a provider adapter interface, and run-based result storage.

The highest risks are non-reproducible results (LLM non-determinism), unreliable automated scoring (the hardest unsolved problem in LLM evaluation), and benchmark tasks that do not reflect real usage. Mitigation requires multi-run execution with variance reporting from day one, a tiered scoring system that starts with deterministic methods before adding LLM-as-judge, and original task content designed around the user's actual workflows rather than copied academic benchmarks. Rate limiting and incremental result persistence are also critical -- a 420-call benchmark run must handle failures gracefully.

## Key Findings

### Recommended Stack

TypeScript on Node.js is the right choice: the `openai` SDK is the most mature client for OpenAI-compatible APIs, the CLI toolchain (Commander, chalk, cli-table3) is battle-tested, and the ESM ecosystem is fully stable on Node 20+. The entire stack is a single language with no bridging required. See [STACK.md](./STACK.md) for full rationale and alternatives considered.

**Core technologies:**
- **TypeScript 5.7 + Node.js 20+**: Runtime with stable ESM, native fetch, type safety
- **Commander.js 14**: CLI framework -- fastest startup (18-25ms), zero dependencies, excellent TS types
- **openai SDK 6.18**: OpenClaw API client via `baseURL` override -- handles streaming, retries, typed responses
- **Zod 4.3**: Runtime validation for config files, task definitions, API responses
- **better-sqlite3 + Drizzle ORM**: Type-safe SQLite persistence; lightweight alternative to Prisma
- **Vitest 4.1**: Zero-config testing for ESM TypeScript projects
- **chalk 5 + cli-table3**: Terminal output formatting (colors, tables)

**Version note:** Drizzle ORM is at 0.45.x (pre-1.0). Pin versions carefully. All other dependencies are stable releases.

### Expected Features

See [FEATURES.md](./FEATURES.md) for full feature landscape, dependency graph, and competitor analysis.

**Must have (table stakes -- v1):**
- Multi-model execution via OpenClaw with configurable model list
- 10-15 predefined benchmark tasks across 4 categories (reasoning, coding, instruction following, general knowledge)
- Deterministic scoring (exact match, contains, regex)
- ASCII comparison table in terminal
- Result persistence (SQLite via Drizzle)
- CLI with sensible defaults, error handling with retries, progress indication
- Per-task response display for transparency

**Should have (differentiators -- v1.x):**
- LLM-as-judge scoring for open-ended tasks (rubric-based, using a strong model)
- Custom task authoring via YAML
- Task categories with rollup scores
- Multiple output formats (JSON, CSV, Markdown)
- Historical run comparison (`benchmark diff`)
- Parallel model execution with concurrency limits

**Defer (v2+):**
- Warm-up / consistency runs with statistical reporting
- Report generation with narrative commentary
- Plugin system, web dashboard, cost tracking, academic benchmark reproduction

### Architecture Approach

The architecture follows a clean pipeline: CLI Layer -> Orchestrator -> Task Registry + Provider Adapter -> Evaluator Pipeline -> Result Store -> Reporter. The key insight from lm-evaluation-harness and promptfoo is to build the atomic "single task, single model" path end-to-end first, then wrap it in orchestration. Tasks are YAML files outside source code. Evaluators use the strategy pattern. Results are self-contained run records. See [ARCHITECTURE.md](./ARCHITECTURE.md) for component diagrams, data flow, and build order.

**Major components:**
1. **CLI Layer** -- Argument parsing, config loading, model selection (Commander.js)
2. **Orchestrator** -- Coordinates task execution across models, manages concurrency, handles retries
3. **Task Registry** -- Discovers and validates YAML task definitions at startup
4. **Provider Adapter** -- Single OpenClaw client behind an `LLMProvider` interface for testability
5. **Evaluator Pipeline** -- Strategy pattern: deterministic evaluators first, LLM-as-judge later
6. **Result Store** -- SQLite database via Drizzle for structured persistence and querying
7. **Reporter** -- Terminal tables (default), JSON/Markdown/CSV export

### Critical Pitfalls

See [PITFALLS.md](./PITFALLS.md) for the full list with recovery strategies and phase mappings.

1. **Non-reproducible results** -- LLM outputs vary even at temperature=0. Must support multi-run execution (3-5 runs) with variance reporting from day one. The data model must accommodate this from Phase 1 or retrofitting is expensive.
2. **Unreliable automated scoring** -- Exact match is too brittle; LLM-as-judge has 21-46% error rates on hard tasks. Start with deterministic scoring only, add LLM-as-judge later with rubric-based criteria and multiple judge consensus.
3. **Benchmark tasks that do not reflect real usage** -- Academic tasks do not predict real-world performance. Design tasks around user's actual workflows. Include difficulty gradations. Allow custom tasks.
4. **API rate limits and cost overruns** -- 420+ API calls per full run. Must implement exponential backoff, per-model rate limiting, incremental persistence, and resumable runs.
5. **Prompt sensitivity** -- 45%+ accuracy swings from prompt wording changes. Use identical prompts across all models, test with prompt variants, avoid model-specific phrasing.

## Implications for Roadmap

Based on combined research, here is the suggested phase structure. The ordering follows the architecture build order and dependency graph from ARCHITECTURE.md, addresses pitfalls at the earliest possible phase, and groups features that belong together.

### Phase 1: Foundation and Core Pipeline
**Rationale:** Architecture research identifies core types, provider adapter, and the single-task runner as the foundation everything depends on. Pitfalls research demands that multi-run support, rate limiting, and incremental persistence be designed in from the start -- not retrofitted.
**Delivers:** Working "single task, single model" execution path with proper error handling, retry logic, and result storage.
**Features:** CLI entry point, configurable model list, OpenClaw provider adapter, basic task loading, deterministic scoring (contains/exact-match), SQLite result persistence, progress indication, error handling with retries.
**Avoids:** Non-reproducible results (data model supports multiple runs per task), API rate limit failures (exponential backoff built in), unfair comparisons (parameter consistency enforced by design).

### Phase 2: Task Suite and Scoring Engine
**Rationale:** This is the highest-risk phase per pitfalls research. The benchmark is only as good as its tasks. Architecture research shows the task registry and evaluator pipeline are independent of the orchestrator and can be built in parallel with Phase 1 completion.
**Delivers:** Complete predefined task suite (12-16 tasks across 4 categories) with deterministic scoring, YAML task schema, and task validation.
**Features:** Predefined task suite (reasoning, coding, instruction following, general knowledge), YAML task definition schema, regex scoring, constraint verification scoring, task categories with metadata.
**Avoids:** Irrelevant tasks (designed around real use cases), data contamination (original tasks, not copied benchmarks), prompt sensitivity (tested with prompt variants).

### Phase 3: Orchestration and Multi-Model Execution
**Rationale:** With the single-task runner and task suite proven, the orchestrator wraps them in the "all tasks x all models" loop. Architecture research shows this is a clean layer on top of the runner.
**Delivers:** Full benchmark runs across multiple models with comparison table output.
**Features:** Multi-model orchestration, comparison table terminal output, per-task response display, multi-run execution with variance reporting.
**Avoids:** Sequential-only execution (design for concurrency from the start, even if initial concurrency is 1).

### Phase 4: Reporting and Export
**Rationale:** Reporter components depend on the result store and data model being stable. This is low-risk formatting work.
**Delivers:** Multiple output formats and historical run comparison.
**Features:** JSON/CSV/Markdown export, historical run comparison (`benchmark diff`), task category rollup scores, report generation.
**Avoids:** Dumping raw JSON as default (formatted table is always the default).

### Phase 5: Advanced Scoring and Optimization
**Rationale:** LLM-as-judge is the most complex feature and depends on the scoring pipeline being proven with deterministic methods first. Parallel execution is an optimization that should not complicate the initial implementation.
**Delivers:** LLM-as-judge for open-ended tasks, parallel model execution, custom task authoring.
**Features:** LLM-as-judge scoring (rubric-based), custom task authoring via YAML, parallel model execution with concurrency limits.
**Avoids:** Unreliable scoring (deterministic methods proven first; LLM-judge uses rubrics and flags scores as lower confidence).

### Phase Ordering Rationale

- **Phases 1-2 can partially overlap:** Core types and provider adapter (Phase 1) must exist before task definitions reference them, but task YAML design can begin in parallel with provider implementation.
- **Phase 3 depends on both 1 and 2:** The orchestrator needs both the runner and the task suite.
- **Phase 4 is intentionally late:** Reporting is the easiest part and benefits from a stable data model. Doing it early risks rework.
- **Phase 5 is last because LLM-as-judge is high complexity and optional for v1.** The tool delivers value with deterministic scoring alone. LLM-as-judge is a v1.x enhancement.

### Research Flags

Phases likely needing deeper research during planning:
- **Phase 2 (Task Suite):** Task design is domain-specific and cannot be fully templated. Needs research into what makes effective benchmark tasks for the user's specific workflows. Prompt sensitivity testing methodology needs investigation.
- **Phase 5 (LLM-as-Judge):** Rubric design, judge model selection, scoring calibration, and bias mitigation are active research areas. Multiple implementation approaches exist (single judge, panel of judges, reference-guided).

Phases with standard patterns (skip research-phase):
- **Phase 1 (Foundation):** Well-documented patterns. Commander.js CLI, openai SDK with baseURL, Drizzle ORM, retry logic -- all have extensive documentation and examples.
- **Phase 3 (Orchestration):** Standard async concurrency patterns. p-limit or similar for concurrency control. Nothing novel.
- **Phase 4 (Reporting):** Straightforward data formatting. cli-table3 for terminal, string templates for Markdown/CSV.

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | HIGH | All versions verified on npm. Mature ecosystem. Only risk is Drizzle ORM pre-1.0 status. |
| Features | HIGH | Competitor analysis covers 4 major tools. Feature prioritization is well-supported by market evidence. |
| Architecture | HIGH | Patterns validated against lm-evaluation-harness, promptfoo, and deepeval. Build order is dependency-sound. |
| Pitfalls | HIGH | Backed by academic papers and practitioner reports. Specific studies cited for non-determinism and prompt sensitivity. |

**Overall confidence:** HIGH

### Gaps to Address

- **Drizzle ORM stability:** v0.45.x is pre-1.0. Monitor for breaking changes. Have a fallback plan (raw better-sqlite3 queries) if Drizzle causes issues during implementation.
- **OpenClaw-specific behavior:** Research assumes standard OpenAI-compatible API. Need to validate during Phase 1 that model listing, error codes, and rate limit headers work as expected through the OpenClaw gateway.
- **Task effectiveness:** No way to validate that benchmark tasks actually differentiate models until they are run against real models. Plan for task iteration after first real benchmark run.
- **LLM-as-judge calibration:** The 21-46% error rate cited is from general research. Actual reliability for this project's specific rubrics is unknown until tested. Plan for human validation of judge outputs.
- **STACK.md suggests JSON file storage; ARCHITECTURE.md suggests JSON files; but STACK.md recommends SQLite + Drizzle.** Recommendation: Use SQLite for the primary result store (better for querying and comparison) but support JSON export as an output format. The architecture's "run-based result storage" pattern maps naturally to database rows.

## Sources

### Primary (HIGH confidence)
- Commander.js npm (v14.0.3) -- CLI framework selection and startup benchmarks
- OpenAI Node SDK npm (v6.18.0) -- LLM API client capabilities and baseURL pattern
- EleutherAI lm-evaluation-harness architecture docs -- pipeline patterns, YAML task definitions, evaluator design
- promptfoo GitHub and documentation -- TypeScript CLI architecture, YAML config pattern, provider abstraction
- ArXiv papers on LLM non-determinism (2408.04667v5) and prompt sensitivity (2502.06065v1) -- pitfall quantification

### Secondary (MEDIUM confidence)
- Vitest v4.1.2, Zod v4.3.6, Drizzle v0.45.2, better-sqlite3 v12.8.0 -- npm version verification
- Confident AI blog on building LLM evaluation frameworks -- architecture patterns
- Anthropic engineering blog on demystifying evals -- eval suite design principles
- LLM benchmark methodology critiques (dasroot.net, decryptd.co) -- pitfall identification

### Tertiary (LOW confidence)
- LLM-as-judge error rates (21-46%) -- cited from general research; actual rates for this project's task types are unknown
- OpenClaw gateway behavior -- assumed standard OpenAI-compatible; needs validation during implementation

---
*Research completed: 2026-04-05*
*Ready for roadmap: yes*
