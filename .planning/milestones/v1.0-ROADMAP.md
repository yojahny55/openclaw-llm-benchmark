# Roadmap: LLM Benchmark CLI

## Overview

This roadmap delivers a CLI benchmarking tool in four phases: first a working CLI skeleton with OpenClaw connectivity, then a complete task suite with deterministic scoring, then reliable multi-model orchestration, and finally comparison tables and result persistence. Each phase delivers a coherent, testable capability. By Phase 4 completion, the user can benchmark any configured model set and compare results across runs.

## Phases

**Phase Numbering:**
- Integer phases (1, 2, 3): Planned milestone work
- Decimal phases (2.1, 2.2): Urgent insertions (marked with INSERTED)

Decimal phases appear between their surrounding integers in numeric order.

- [ ] **Phase 1: CLI Foundation & Model Connectivity** - Working CLI with model configuration and single-model API execution
- [ ] **Phase 2: Task Suite & Scoring Engine** - Predefined benchmark tasks with deterministic scoring methods
- [ ] **Phase 3: Benchmark Orchestration & Reliability** - Full multi-model benchmark runs with progress, retries, and incremental persistence
- [ ] **Phase 4: Results & Comparison** - ASCII comparison tables, result persistence, historical run access, and category rollups

## Phase Details

### Phase 1: CLI Foundation & Model Connectivity
**Goal**: User can invoke the CLI, configure models, and execute a single task against a single model via OpenClaw
**Depends on**: Nothing (first phase)
**Requirements**: CLI-01, CLI-02, CLI-04, MODL-01, MODL-02, MODL-03
**Success Criteria** (what must be TRUE):
  1. User can run `llm-bench --help` and see usage information for all commands
  2. User can define models in a config file and list them with `llm-bench models`
  3. User can run `llm-bench run --models <model>` and get a response from OpenClaw for a hardcoded test prompt
  4. User can specify which models to test via `--models` flag or config file default
**Plans**: 2 plans

Plans:
- [x] 01-01-PLAN.md — Project scaffolding, shared types, and YAML config loading with Zod validation
- [x] 01-02-PLAN.md — LLMProvider/OpenClaw adapter, SQLite persistence, and CLI commands (run, models, --help)

### Phase 2: Task Suite & Scoring Engine
**Goal**: User can inspect a full suite of benchmark tasks and see deterministic scores for model responses
**Depends on**: Phase 1
**Requirements**: TASK-01, TASK-02, TASK-03, TASK-04, SCOR-01, SCOR-02, SCOR-03, SCOR-04
**Success Criteria** (what must be TRUE):
  1. User can list available tasks with `llm-bench tasks` and see 12-16 tasks across 4 categories
  2. User can inspect any task YAML file and understand its prompt, category, expected output, and scoring method
  3. System scores a model response using exact match, contains check, or regex match and produces a 0-5 score with pass/fail
  4. User can see why a specific score was assigned (scoring method and match details visible in output)
  5. System verifies constraint-based tasks (word count, format rules) and scores them accordingly
**Plans**: 2 plans

Plans:
- [x] 02-01-PLAN.md — Task schema, loader, and scoring engine with four scoring methods
- [x] 02-02-PLAN.md — 15 benchmark task YAML files, tasks CLI command, DB schema extension, run command scoring integration

### Phase 3: Benchmark Orchestration & Reliability
**Goal**: User can run a complete benchmark across multiple models with reliable execution and graceful failure handling
**Depends on**: Phase 2
**Requirements**: CLI-03, CLI-05, RLBL-01, RLBL-02, RLBL-03, RLBL-04
**Success Criteria** (what must be TRUE):
  1. User can select specific tasks via `--tasks` flag to run a subset of the benchmark
  2. User sees progress indication showing current model, current task, and count remaining during execution
  3. System retries failed API calls (up to 3 attempts with backoff) and skips unavailable models while reporting partial results
  4. System saves results incrementally so a crash mid-run does not lose completed task results
  5. System enforces identical parameters (temperature, max_tokens) across all models for fair comparison
**Plans**: 2 plans

Plans:
- [x] 03-01-PLAN.md — Task filtering module and generic retry utility with error classification
- [x] 03-02-PLAN.md — Wire filtering, progress, retry, failure handling, and run summary into run command

### Phase 4: Results & Comparison
**Goal**: User can view, compare, and review benchmark results across models and across runs
**Depends on**: Phase 3
**Requirements**: RSLT-01, RSLT-02, RSLT-03, RSLT-04, RSLT-05
**Success Criteria** (what must be TRUE):
  1. User sees an ASCII comparison table after a run completes (models as columns, tasks as rows, scores in cells)
  2. Each benchmark run is persisted as a JSON file with timestamp, model configs, task results, and scores
  3. User can list past runs with `llm-bench results` and view detailed results for a specific run including full model responses
  4. User can see category-level rollup scores (mean score per category per model)
**Plans**: 2 plans
**UI hint**: yes

Plans:
- [x] 04-01-PLAN.md — Results types, formatter module (comparison table, category summary, detail view), and repository module (DB queries, JSON persistence)
- [x] 04-02-PLAN.md — Results CLI command, wire comparison table and JSON persistence into run command, human verification

## Progress

**Execution Order:**
Phases execute in numeric order: 1 -> 2 -> 3 -> 4

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. CLI Foundation & Model Connectivity | 0/2 | Planning complete | - |
| 2. Task Suite & Scoring Engine | 0/2 | Planning complete | - |
| 3. Benchmark Orchestration & Reliability | 0/2 | Planning complete | - |
| 4. Results & Comparison | 0/2 | Planning complete | - |
