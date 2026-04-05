# Feature Research

**Domain:** LLM Benchmarking CLI Tool
**Researched:** 2026-04-05
**Confidence:** HIGH

## Feature Landscape

### Table Stakes (Users Expect These)

Features users assume exist. Missing these = product feels incomplete.

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| Multi-model execution | The entire point is comparing models side-by-side; every tool (promptfoo, lm-eval-harness, llmfit) does this | MEDIUM | Must support OpenClaw's unified API; model list should be configurable |
| Predefined task suite | Users need something to run out of the box; zero-config first run is critical | MEDIUM | Cover core categories: reasoning, coding, instruction following, creative writing, knowledge |
| Structured scoring per task | Without scores, results are just text blobs; every benchmark tool produces numeric scores | MEDIUM | Use simple integer scales (0-3 or 0-5) per task; categorical beats float for LLM-judged tasks |
| Comparison table output | Terminal table showing models as columns, tasks as rows, scores in cells; this IS the deliverable | LOW | ASCII table in terminal; use a library like `cli-table3` or equivalent |
| Result persistence | Users run benchmarks over days/weeks and need to revisit results; promptfoo and lm-eval both persist | LOW | JSON files on disk, one per benchmark run, with timestamps and metadata |
| CLI with sensible defaults | `benchmark run` should work with zero flags; power users add `--models`, `--tasks`, etc. | LOW | Follow CLI conventions: `--help`, `--verbose`, `--output` |
| Per-task response display | Users need to see what the model actually said, not just the score; trust requires transparency | LOW | Store full responses; show on demand with `benchmark show <run-id> <task>` |
| Configurable model list | Users have different models available in OpenClaw; hardcoded lists break immediately | LOW | Config file (YAML or JSON) listing models with names and API identifiers |
| Error handling and retries | API calls fail; rate limits hit; timeouts happen; tool must not crash mid-run | MEDIUM | Retry with exponential backoff; skip failed models gracefully; report partial results |
| Progress indication | Benchmarks take minutes to hours; silent CLI feels broken | LOW | Show which model/task is running, how many remain; spinner or progress bar |

### Differentiators (Competitive Advantage)

Features that set the product apart. Not required, but valuable.

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| LLM-as-judge automated scoring | Use a strong model (e.g., GPT-4o) to grade open-ended responses against rubrics; eliminates manual scoring for creative/reasoning tasks | HIGH | Requires a judge model config, rubric per task, and careful prompt engineering; use low temperature (0.1) for reproducibility |
| Custom task authoring via YAML | Users define their own benchmark tasks in YAML files matching their real workflow; promptfoo's killer feature | MEDIUM | Define: prompt template, evaluation criteria, expected output (optional), category tag |
| Historical run comparison | Compare results across runs to see if a model improved after provider updates; `benchmark diff <run-a> <run-b>` | MEDIUM | Requires consistent task IDs across runs; diff display showing score deltas |
| Multiple output formats | Export as JSON (for programmatic use), CSV (for spreadsheets), HTML (for sharing), Markdown (for docs) | LOW | JSON is already stored; CSV/MD/HTML are formatting layers on same data |
| Task categories with rollup scores | Group tasks by category (reasoning, coding, etc.) and show category-level aggregate scores | LOW | Tag tasks with categories in config; compute mean/median per category |
| Deterministic scoring for objective tasks | Exact-match, contains-check, regex-match for tasks with known answers (math, factual QA) | LOW | Much simpler than LLM-as-judge; implement first as it needs no judge model |
| Parallel model execution | Run multiple models concurrently instead of sequentially; cuts wall-clock time significantly | MEDIUM | Respect rate limits per-model; use configurable concurrency limit |
| Warm-up / consistency runs | Run each task N times and report mean + variance; single-shot results can be noisy | MEDIUM | Configurable `--runs N` flag; store all attempts; report stats |
| Report generation with commentary | Generate a human-readable summary report with winner declarations per category | LOW | Template-based; "Model X won 4/6 categories; Model Y led in coding tasks" |

### Anti-Features (Commonly Requested, Often Problematic)

Features that seem good but create problems.

| Feature | Why Requested | Why Problematic | Alternative |
|---------|---------------|-----------------|-------------|
| Web dashboard / UI | Visual appeal, easier to share results | Massive scope increase for a CLI tool; PROJECT.md explicitly out-of-scope; HTML/Markdown export covers sharing needs | Export to HTML report file; open in browser |
| Real-time streaming comparison | See model responses as they generate | Complicates comparison logic; responses arrive at different rates; batch is simpler and more reproducible | Batch evaluation with progress indicators |
| Automated model recommendation | "Just tell me which model to use" | Context-dependent; what matters varies by user workflow; false confidence from automated picks | Present data clearly; let user decide (per PROJECT.md) |
| Cost tracking per API call | Know how much each model costs | Cost structures change constantly; varies by provider; OpenClaw may not expose cost data | Out of scope per PROJECT.md; document token counts instead (free proxy for cost) |
| Leaderboard / ranking system | Gamification, quick comparison | Oversimplifies; a model winning on average may lose on the tasks you care about; hides nuance | Category-level scores + overall summary; no single "winner" ranking |
| Academic benchmark reproduction | Run MMLU, HellaSwag, etc. exactly | Massive dataset overhead; lm-eval-harness already does this better; user needs practical benchmarks, not academic ones | Focus on practical, workflow-relevant tasks; link to lm-eval-harness for academic needs |
| Direct provider API integration | Bypass OpenClaw for better features | Breaks the single-gateway constraint; multiplies integration complexity; user already has OpenClaw | OpenClaw-only; if a model is not in OpenClaw, it is not benchmarked |
| Fine-grained token-level analysis | Analyze token probabilities, logprobs | Most API providers do not reliably expose logprobs through gateways; adds complexity without actionable insight for model selection | Report token counts (input/output) as a lightweight alternative |

## Feature Dependencies

```
[Configurable Model List]
    |
    v
[Multi-Model Execution] ----requires----> [Error Handling & Retries]
    |                                           |
    v                                           v
[Predefined Task Suite] ----requires----> [Structured Scoring]
    |                                           |
    |                                           v
    |                                     [Comparison Table Output]
    |                                           |
    v                                           v
[Result Persistence] ----enables----> [Historical Run Comparison]
    |
    v
[Multiple Output Formats]

[Custom Task Authoring] ----enhances----> [Predefined Task Suite]

[Deterministic Scoring] ----enhances----> [Structured Scoring]
[LLM-as-Judge Scoring] ----enhances----> [Structured Scoring]

[Task Categories] ----enhances----> [Comparison Table Output]

[Parallel Execution] ----enhances----> [Multi-Model Execution]
    (conflicts with simple progress display; needs queue-based progress)

[Warm-up / Consistency Runs] ----enhances----> [Structured Scoring]
    (conflicts with fast single-run; make optional)
```

### Dependency Notes

- **Multi-Model Execution requires Configurable Model List:** Cannot run models without knowing which ones to run and their API identifiers.
- **Comparison Table requires Structured Scoring:** The table is a presentation of scores; scores must exist first.
- **Historical Run Comparison requires Result Persistence:** Cannot compare runs that were not saved.
- **LLM-as-Judge requires a judge model config:** The judge model itself must be callable through OpenClaw; adds a dependency on having a strong model available.
- **Custom Task Authoring enhances Predefined Tasks:** Uses the same task schema; custom tasks are loaded alongside built-in ones.
- **Parallel Execution conflicts with simple progress display:** Need to show multiple concurrent tasks; progress reporting becomes more complex.

## MVP Definition

### Launch With (v1)

Minimum viable product -- what is needed to validate the concept.

- [ ] CLI entry point with `run` command -- basic `benchmark run` that does something
- [ ] Configurable model list from YAML/JSON config -- specify which OpenClaw models to test
- [ ] 10-15 predefined benchmark tasks across 4 categories (reasoning, coding, instruction following, general knowledge) -- enough to be useful
- [ ] Deterministic scoring for objective tasks (exact match, contains) -- simplest scoring that works
- [ ] ASCII comparison table in terminal -- the core deliverable, models vs tasks
- [ ] Result persistence to JSON files -- save every run for later review
- [ ] Basic error handling -- retry failed API calls, skip unavailable models, report partial results
- [ ] Progress indication -- show what is running so the CLI does not feel frozen

### Add After Validation (v1.x)

Features to add once core is working.

- [ ] LLM-as-judge scoring for open-ended tasks -- once basic scoring works, add AI grading for creative/reasoning tasks
- [ ] Custom task authoring via YAML -- when predefined tasks are not enough for user's workflow
- [ ] Task categories with rollup scores -- group tasks and show category summaries
- [ ] Multiple output formats (JSON, CSV, Markdown) -- when results need to be shared outside terminal
- [ ] Historical run comparison (`benchmark diff`) -- when user has multiple runs to compare
- [ ] Parallel model execution -- when sequential runs take too long

### Future Consideration (v2+)

Features to defer until product-market fit is established.

- [ ] Warm-up / consistency runs with statistical reporting -- adds accuracy but multiplies runtime and complexity
- [ ] Report generation with narrative commentary -- nice polish but not essential
- [ ] Task difficulty calibration -- auto-adjust task difficulty based on model performance
- [ ] Plugin system for community tasks -- only if there is a community to serve

## Feature Prioritization Matrix

| Feature | User Value | Implementation Cost | Priority |
|---------|------------|---------------------|----------|
| Multi-model execution via OpenClaw | HIGH | MEDIUM | P1 |
| Predefined task suite (10-15 tasks) | HIGH | MEDIUM | P1 |
| Deterministic scoring (exact match, contains) | HIGH | LOW | P1 |
| Comparison table terminal output | HIGH | LOW | P1 |
| Result persistence (JSON) | HIGH | LOW | P1 |
| CLI with sensible defaults | HIGH | LOW | P1 |
| Error handling and retries | HIGH | MEDIUM | P1 |
| Progress indication | MEDIUM | LOW | P1 |
| Configurable model list | HIGH | LOW | P1 |
| Per-task response display | MEDIUM | LOW | P1 |
| LLM-as-judge scoring | HIGH | HIGH | P2 |
| Custom task authoring (YAML) | HIGH | MEDIUM | P2 |
| Task categories with rollups | MEDIUM | LOW | P2 |
| Multiple output formats | MEDIUM | LOW | P2 |
| Historical run comparison | MEDIUM | MEDIUM | P2 |
| Parallel model execution | MEDIUM | MEDIUM | P2 |
| Warm-up / consistency runs | LOW | MEDIUM | P3 |
| Report generation | LOW | LOW | P3 |

## Competitor Feature Analysis

| Feature | promptfoo | lm-eval-harness | llmfit | simple-evals | Our Approach |
|---------|-----------|-----------------|--------|--------------|--------------|
| CLI interface | Yes, excellent | Yes, Python-based | Yes | Script-based | Yes, primary interface |
| YAML config | Yes, core design | Yes, task configs | Yes | No | Yes, for models + custom tasks |
| Custom tasks | Yes, flexible | Yes, but complex | Yes | No | Yes, simple YAML schema |
| LLM-as-judge | Yes (llm-rubric, g-eval) | Limited | Unknown | No | Yes, with rubric per task |
| Deterministic scoring | Yes (contains, regex, JS) | Yes (accuracy, exact match) | Yes | Yes (exact match) | Yes (exact match, contains, regex) |
| Output formats | HTML, JSON, CSV | JSON, terminal | Terminal | Markdown table | JSON, CSV, Markdown, terminal |
| Historical comparison | Yes (via UI) | No | No | No (deprecated) | Yes, CLI-native diff command |
| Parallel execution | Yes | Yes | Unknown | No | Yes, with concurrency limits |
| Progress display | Yes, live reload | Yes | Unknown | No | Yes, spinner + task counter |
| Result persistence | Yes, SQLite | Yes, JSON | Unknown | No | Yes, JSON files |
| Academic benchmarks | No (practical focus) | Yes, 60+ benchmarks | Some | Yes (MMLU, MATH, etc.) | No; practical tasks only |
| Task categories | Via tags | Yes | Yes | Yes | Yes, with rollup scores |
| API gateway support | Yes (OpenAI-compatible) | Yes (multiple backends) | Unknown | OpenAI only | OpenClaw only (OpenAI-compatible) |

**Key insight:** promptfoo is the closest competitor in spirit (CLI-first, practical eval, YAML config), but it is a general-purpose eval tool. Our tool is purpose-built for the specific use case of comparing models through OpenClaw to pick a replacement. This narrower scope means we can be simpler and more opinionated.

## Recommended Task Categories and Examples

Based on research into what practical LLM benchmarks test, here are the recommended categories for the predefined task suite:

| Category | Task Count | Example Tasks | Scoring Method |
|----------|------------|---------------|----------------|
| Reasoning | 3-4 | Multi-step logic puzzle, causal reasoning, analogical reasoning | Deterministic (known answer) + LLM-judge for explanation quality |
| Coding | 3-4 | Write a function, debug code, explain code, refactor | Deterministic (output match) or regex (code structure) |
| Instruction Following | 2-3 | Follow format constraints ("respond in exactly 3 bullet points"), multi-constraint ("write 200+ words, include a list, end with a question") | Deterministic (verifiable constraints: word count, format) |
| General Knowledge | 2-3 | Factual QA, current events reasoning, domain knowledge | Deterministic (exact/contains match) |
| Creative Writing | 1-2 | Story continuation, persuasive writing | LLM-as-judge only (no deterministic answer) |

**Total: 12-16 tasks** covering the practical capabilities most relevant to choosing a daily-driver LLM.

## Scoring Method Summary

| Method | When to Use | Complexity | Reliability |
|--------|-------------|------------|-------------|
| Exact match | Math, factual QA with single correct answer | LOW | HIGH |
| Contains check | Tasks where answer must include specific content | LOW | HIGH |
| Regex match | Code output, structured format verification | LOW | MEDIUM (regex can be brittle) |
| Constraint verification | Instruction following (word count, format rules) | MEDIUM | HIGH |
| LLM-as-judge (rubric) | Creative, reasoning explanation, open-ended tasks | HIGH | MEDIUM (80% human agreement per research) |

**Recommendation:** Start with deterministic scoring only in v1. Add LLM-as-judge in v1.x once the pipeline is solid. This avoids the chicken-and-egg problem of needing a reliable judge model before you have even selected your models.

## Sources

- [promptfoo documentation and CLI](https://www.promptfoo.dev/docs/intro/)
- [EleutherAI lm-evaluation-harness](https://github.com/EleutherAI/lm-evaluation-harness)
- [OpenAI simple-evals](https://github.com/openai/simple-evals)
- [llmfit CLI tool](https://www.everydev.ai/tools/llmfit)
- [LLM evaluation metrics and approaches (Sebastian Raschka)](https://magazine.sebastianraschka.com/p/llm-evaluation-4-approaches)
- [LLM-as-a-Judge best practices (Monte Carlo Data)](https://www.montecarlodata.com/blog-llm-as-judge/)
- [LLM-as-a-Judge guide (Evidently AI)](https://www.evidentlyai.com/llm-guide/llm-as-a-judge)
- [LiveBench benchmark categories](https://livebench.ai/)
- [30 LLM evaluation benchmarks (Evidently AI)](https://www.evidentlyai.com/llm-guide/llm-benchmarks)
- [LLM Benchmark Rankings 2026](https://ianlpaterson.com/blog/llm-benchmark-2026-38-actual-tasks-15-models-for-2-29/)
- [promptfoo LLM rubric configuration](https://www.promptfoo.dev/docs/configuration/expected-outputs/model-graded/llm-rubric/)

---
*Feature research for: LLM Benchmarking CLI Tool*
*Researched: 2026-04-05*
