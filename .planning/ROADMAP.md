# Roadmap: LLM Benchmark CLI

## Milestones

- v1.0 MVP - Phases 1-4 (shipped 2026-04-05) - [Archive](milestones/v1.0-ROADMAP.md)
- v1.1 LLM-as-Judge & Documentation - Phases 5-8 (in progress)

## Phases

<details>
<summary>v1.0 MVP (Phases 1-4) - SHIPPED 2026-04-05</summary>

- [x] Phase 1: CLI Foundation & Model Connectivity (2/2 plans) - completed 2026-04-05
- [x] Phase 2: Task Suite & Scoring Engine (2/2 plans) - completed 2026-04-05
- [x] Phase 3: Benchmark Orchestration & Reliability (2/2 plans) - completed 2026-04-05
- [x] Phase 4: Results & Comparison (2/2 plans) - completed 2026-04-05

</details>

### v1.1 LLM-as-Judge & Documentation (In Progress)

**Milestone Goal:** Add LLM-based evaluation scoring alongside deterministic scoring, and create user-facing documentation.

- [ ] **Phase 5: Judge Foundation & Engine** - Schema migration, types, judge scoring engine with rubric-based prompts
- [ ] **Phase 6: Judge Integration & Re-judge** - Wire judge into run command with --judge flag and standalone re-judge command
- [ ] **Phase 7: Dual Score Display** - Side-by-side deterministic and judge scores in comparison tables and category rollups
- [ ] **Phase 8: Documentation & Help** - README, task authoring guide, and comprehensive --help text on all commands

## Phase Details

### Phase 5: Judge Foundation & Engine
**Goal**: Judge scoring engine exists and can evaluate any model response against a rubric, producing a structured score
**Depends on**: Phase 4 (v1.0 complete)
**Requirements**: JUDGE-02, JUDGE-03
**Success Criteria** (what must be TRUE):
  1. DB schema has nullable judge columns (judgeScore, judgeModel, judgeDetails) on results table and judgeModel on runs table, with migration applied without breaking existing data
  2. Task YAML files can include an optional `judge_rubric` field that is validated by Zod schema; tasks without rubrics fall back to category-level default rubrics
  3. Judge engine accepts a model response, task, and rubric, calls the LLM via OpenClaw, and returns a structured result (1-5 score with reasoning) or null on failure -- it never throws
  4. Existing `llm-bench run` (without --judge) continues to work identically with no behavior change
**Plans**: 2 plans

Plans:
- [x] 05-01-PLAN.md — DB schema migration, task schema extension, judge type definitions
- [x] 05-02-PLAN.md — Judge engine with rubric resolution, prompt building, structured output + fallback

### Phase 6: Judge Integration & Re-judge
**Goal**: Users can trigger judge scoring during benchmark runs and re-judge previous runs without re-executing benchmarks
**Depends on**: Phase 5
**Requirements**: JUDGE-01, DISP-03
**Success Criteria** (what must be TRUE):
  1. User can run `llm-bench run --judge <model>` and see judge scores computed alongside deterministic scores for each task/model pair
  2. Judge scores are persisted to DB with the actual judge model ID and chain-of-thought reasoning
  3. User can run `llm-bench judge <run-id>` to score a previous run's stored responses without re-running benchmarks
  4. A failed judge call for one task does not abort remaining judge evaluations or affect deterministic scores
**Plans**: 2 plans

Plans:
- [x] 06-01-PLAN.md — Wire judge engine into run command with --judge option and inline scoring
- [x] 06-02-PLAN.md — Standalone re-judge command (llm-bench judge <run-id>) and CLI registration

### Phase 7: Dual Score Display
**Goal**: Users can see both deterministic and judge scores side by side in all result views
**Depends on**: Phase 6
**Requirements**: DISP-01, DISP-02
**Success Criteria** (what must be TRUE):
  1. Comparison table shows deterministic and judge score columns side by side for each model when judge data exists
  2. Category rollup summaries include both deterministic and judge averages when judge data exists
  3. Results detail view shows judge score and reasoning alongside deterministic score for each task
  4. When no judge data exists (older runs or runs without --judge), display renders identically to v1.0 output
**Plans**: 2 plans
**UI hint**: yes

Plans:
- [x] 07-01-PLAN.md — Extend formatter functions for dual-column (Det/Judge) rendering in comparison tables and category summaries
- [x] 07-02-PLAN.md — Wire judge data through call sites and extend detail view with judge score + reasoning

### Phase 8: Documentation & Help
**Goal**: New users can install, configure, and run their first benchmark without external guidance
**Depends on**: Phase 7
**Requirements**: DOCS-01, DOCS-02, DOCS-03
**Success Criteria** (what must be TRUE):
  1. README contains installation steps, OpenClaw API key configuration, model setup, and usage examples for all commands including the new judge command
  2. Task authoring guide explains how to write custom benchmark tasks including all scoring methods, judge rubrics, and a complete annotated example
  3. Every command (run, models, tasks, results, judge) has --help output that includes usage examples and descriptions of all flags
**Plans**: 2 plans

Plans:
- [ ] 08-01-PLAN.md — README with quickstart, configuration, command reference, and task authoring guide
- [ ] 08-02-PLAN.md — Comprehensive --help text with examples and cross-references on all 5 commands

## Progress

**Execution Order:**
Phases execute in numeric order: 5 -> 6 -> 7 -> 8

| Phase | Milestone | Plans Complete | Status | Completed |
|-------|-----------|----------------|--------|-----------|
| 1. CLI Foundation & Model Connectivity | v1.0 | 2/2 | Complete | 2026-04-05 |
| 2. Task Suite & Scoring Engine | v1.0 | 2/2 | Complete | 2026-04-05 |
| 3. Benchmark Orchestration & Reliability | v1.0 | 2/2 | Complete | 2026-04-05 |
| 4. Results & Comparison | v1.0 | 2/2 | Complete | 2026-04-05 |
| 5. Judge Foundation & Engine | v1.1 | 0/2 | Not started | - |
| 6. Judge Integration & Re-judge | v1.1 | 0/2 | Not started | - |
| 7. Dual Score Display | v1.1 | 0/2 | Not started | - |
| 8. Documentation & Help | v1.1 | 0/2 | Not started | - |
