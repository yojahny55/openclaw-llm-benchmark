# Requirements: LLM Benchmark CLI

**Defined:** 2026-04-05
**Core Value:** Produce clear, comparable benchmark results across multiple LLM models so the user can make an informed decision about which model to use in OpenClaw.

## v1 Requirements

Requirements for initial release. Each maps to roadmap phases.

### CLI Foundation

- [x] **CLI-01**: User can run `llm-bench run` to execute a full benchmark suite with zero configuration
- [x] **CLI-02**: User can specify models to test via `--models` flag or config file
- [x] **CLI-03**: User can specify tasks to run via `--tasks` flag
- [x] **CLI-04**: User can view help and usage with `--help` on all commands
- [x] **CLI-05**: User sees progress indication (current model/task, count remaining) during benchmark execution

### Model Configuration

- [x] **MODL-01**: User can define available models in a YAML/JSON config file with name and API identifier
- [x] **MODL-02**: User can list configured models with `llm-bench models`
- [x] **MODL-03**: System connects to models via OpenClaw's OpenAI-compatible API (baseURL override)

### Benchmark Tasks

- [x] **TASK-01**: System includes 12-16 predefined tasks across 4 categories (reasoning, coding, instruction following, general knowledge)
- [x] **TASK-02**: Each task defines: prompt, category, expected output or evaluation criteria, and scoring method
- [x] **TASK-03**: Tasks are defined as YAML files that can be inspected and understood by the user
- [x] **TASK-04**: User can list available tasks with `llm-bench tasks`

### Scoring Engine

- [x] **SCOR-01**: System scores tasks using deterministic methods: exact match, contains check, regex match
- [x] **SCOR-02**: System supports constraint verification for instruction-following tasks (word count, format rules)
- [x] **SCOR-03**: Each task result includes: score (0-5), raw model response, scoring method used, and pass/fail
- [x] **SCOR-04**: Scoring is transparent — user can see why a score was assigned

### Results & Comparison

- [x] **RSLT-01**: System displays an ASCII comparison table (models as columns, tasks as rows, scores in cells)
- [x] **RSLT-02**: System persists each benchmark run as a JSON file with timestamp, model configs, task results, and scores
- [x] **RSLT-03**: User can view past runs with `llm-bench results`
- [x] **RSLT-04**: User can view detailed results for a specific run including full model responses
- [x] **RSLT-05**: System shows category-level rollup scores (mean per category per model)

### Reliability

- [x] **RLBL-01**: System retries failed API calls with exponential backoff (3 attempts)
- [x] **RLBL-02**: System skips unavailable models gracefully and reports partial results
- [x] **RLBL-03**: System saves results incrementally so a crash does not lose completed work
- [x] **RLBL-04**: System enforces consistent parameters across models (temperature, max_tokens) for fair comparison

## v2 Requirements

Deferred to future release. Tracked but not in current roadmap.

### Advanced Scoring

- **ASCR-01**: System uses LLM-as-judge to score open-ended tasks (creative writing, reasoning explanations)
- **ASCR-02**: Judge model is configurable and uses rubric-based evaluation per task
- **ASCR-03**: System supports multi-run execution (N runs per task) with variance reporting

### Custom Tasks

- **CSTM-01**: User can author custom benchmark tasks via YAML matching the predefined task schema
- **CSTM-02**: Custom tasks are loaded alongside predefined tasks automatically

### Advanced Comparison

- **ACMP-01**: User can compare two benchmark runs side-by-side with `llm-bench diff <run-a> <run-b>`
- **ACMP-02**: System exports results as CSV and Markdown in addition to JSON
- **ACMP-03**: System generates a human-readable summary report with per-category winners

### Performance

- **PERF-01**: System supports parallel model execution with configurable concurrency limit
- **PERF-02**: System estimates run duration and token cost before execution (dry-run mode)

## Out of Scope

Explicitly excluded. Documented to prevent scope creep.

| Feature | Reason |
|---------|--------|
| Web UI or dashboard | CLI-first; HTML/Markdown export covers sharing needs |
| Real-time streaming comparison | Batch evaluation is simpler and more reproducible |
| Automated model recommendation | Context-dependent; present data, user decides |
| Cost tracking per API call | Cost structures change; token counts are a free proxy |
| Academic benchmark reproduction (MMLU, etc.) | lm-eval-harness already does this; focus on practical tasks |
| Direct provider API integration | Must work through OpenClaw only |
| Leaderboard / ranking system | Oversimplifies; hides nuance in category-level differences |
| Fine-grained token-level analysis | Most gateways don't expose logprobs reliably |

## Traceability

Which phases cover which requirements. Updated during roadmap creation.

| Requirement | Phase | Status |
|-------------|-------|--------|
| CLI-01 | Phase 1 | Complete |
| CLI-02 | Phase 1 | Complete |
| CLI-03 | Phase 3 | Complete |
| CLI-04 | Phase 1 | Complete |
| CLI-05 | Phase 3 | Complete |
| MODL-01 | Phase 1 | Complete |
| MODL-02 | Phase 1 | Complete |
| MODL-03 | Phase 1 | Complete |
| TASK-01 | Phase 2 | Complete |
| TASK-02 | Phase 2 | Complete |
| TASK-03 | Phase 2 | Complete |
| TASK-04 | Phase 2 | Complete |
| SCOR-01 | Phase 2 | Complete |
| SCOR-02 | Phase 2 | Complete |
| SCOR-03 | Phase 2 | Complete |
| SCOR-04 | Phase 2 | Complete |
| RSLT-01 | Phase 4 | Complete |
| RSLT-02 | Phase 4 | Complete |
| RSLT-03 | Phase 4 | Complete |
| RSLT-04 | Phase 4 | Complete |
| RSLT-05 | Phase 4 | Complete |
| RLBL-01 | Phase 3 | Complete |
| RLBL-02 | Phase 3 | Complete |
| RLBL-03 | Phase 3 | Complete |
| RLBL-04 | Phase 3 | Complete |

**Coverage:**
- v1 requirements: 25 total
- Mapped to phases: 25
- Unmapped: 0

---
*Requirements defined: 2026-04-05*
*Last updated: 2026-04-05 after roadmap creation*
