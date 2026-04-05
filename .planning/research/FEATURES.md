# Feature Research: LLM-as-Judge & Documentation

**Domain:** LLM Benchmarking CLI -- v1.1 milestone features
**Researched:** 2026-04-05
**Confidence:** HIGH (LLM-as-judge patterns well documented), MEDIUM (documentation scope is judgment call)

## Context

v1.0 shipped with 15 tasks and 4 deterministic scoring methods (exact_match, contains, regex, constraint_check). Scores are 0-5 integers stored in SQLite with `scoringDetails` as JSON string. The existing `scoreResponse(task, response)` function dispatches on `task.scoring_method` via a discriminated union. Comparison tables already display per-task and category-rollup scores.

This research covers what v1.1 needs: LLM-as-judge scoring layered alongside deterministic scoring, and user-facing documentation (README, --help).

---

## Feature Landscape

### Table Stakes (Users Expect These)

Features that any LLM-as-judge implementation must have. Missing these = the feature feels broken or untrustworthy.

| Feature | Why Expected | Complexity | Dependency on Existing System |
|---------|--------------|------------|-------------------------------|
| Rubric-based judge prompt per task | Without a rubric, the judge is just "rate this" -- produces inconsistent, uninterpretable scores. Every production system (promptfoo, Langfuse, Evidently) uses rubrics. | MEDIUM | Extends task YAML schema with `judge_rubric` field. Existing `TaskSchema` discriminated union needs a new scoring_method variant or an optional overlay. |
| Integer scoring scale (1-5) matching existing scores | Float scores from LLM judges are noisy and unreliable. Research consensus: categorical integer scales with behavioral anchors produce the most consistent results. 1-5 aligns with existing 0-5 deterministic scale. | LOW | Maps directly to existing `score: real` column in results table. Use 1-5 (not 0-5) since LLMs struggle with "zero" as a meaningful category. |
| Chain-of-thought reasoning in judge output | The judge must explain WHY it gave a score. Without reasoning: (a) scores are unauditable, (b) the judge itself produces lower-quality evaluations (G-Eval research). | LOW | Store reasoning in `scoringDetails` JSON, same as deterministic `matchInfo`. |
| Structured JSON output from judge | Judge must return parseable JSON (`{score, reasoning}`) not free text. Free text requires fragile regex parsing. | LOW | Use OpenAI SDK's `response_format: { type: "json_object" }` or a Zod schema for structured output. Already using openai SDK v6. |
| Configurable judge model | Users must choose which model judges. Default should be the strongest available model, but must be overridable. Hard-coding a judge model breaks when that model is unavailable. | LOW | New `judge` section in config YAML + `--judge` CLI flag on `run` command. Judge model must be callable through OpenClaw like any other model. |
| Low temperature for judge calls | Judge needs reproducibility, not creativity. Temperature 0 or 0.1 is standard practice. | LOW | Separate `judge_temperature` config, defaulting to 0. Do not reuse the benchmark `defaults.temperature`. |
| Dual score display in comparison tables | Users need to see BOTH deterministic and judge scores side-by-side to calibrate trust. Showing only one defeats the purpose of having both. | MEDIUM | Extends `buildComparisonTable` and `buildCategorySummary` formatters. Needs a second score column per model, or a combined cell like "4/5 (det) 3/5 (judge)". |
| Judge score stored separately from deterministic score | Must not overwrite deterministic scores. Both must be queryable independently. | LOW | Add `judgeScore`, `judgeDetails` columns to results table (or a separate `judge_results` table). Existing `score` column stays as deterministic. |
| README with installation, configuration, and usage | A CLI tool without a README is undiscoverable. The README is the entry point; --help is the reference. | MEDIUM | No code dependency. Content depends on all existing features + v1.1 additions. |
| --help text on every command | The most important documentation for a CLI tool. Users type `--help` before they read a README. Commander.js generates this from `.description()` and `.option()` calls. | LOW | Already partially present. Audit and improve descriptions on all commands and options. |

### Differentiators (Competitive Advantage)

Features that make this implementation notably better than "basic LLM-as-judge."

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| Per-criterion rubric decomposition | Instead of one holistic score, define 2-4 criteria per task (e.g., "correctness", "completeness", "clarity") with individual scores. Monte Carlo Data's best practice #3: "each evaluation should monitor a single criterion." Produces richer signal than a single number. | HIGH | Each criterion gets its own score; task-level score is the mean. Significantly more complex prompt engineering and storage. Defer to v1.2 unless scope allows. |
| Few-shot calibration examples in rubrics | Including 1-2 example responses with their expected scores in the judge prompt dramatically improves consistency. Research shows one good example outperforms multiple mediocre ones. | MEDIUM | Adds `examples` array to task YAML rubric. Each example: `{response, score, reasoning}`. Increases prompt length but improves reliability. |
| Opt-in judge scoring per task | Not every task needs a judge. Factual QA with exact_match does not benefit from LLM judgment. Let task authors opt in with `judge: true` or by providing a rubric. Tasks without rubrics skip judging. | LOW | Clean separation: deterministic scoring runs always; judge scoring runs only when rubric exists AND judge is configured. No wasted API calls. |
| Judge-only scoring method | New `scoring_method: "llm_judge"` for tasks that ONLY make sense with LLM evaluation (creative writing, open-ended reasoning). These tasks have no deterministic answer. | MEDIUM | New variant in the `TaskSchema` discriminated union. `scoreResponse` returns null/skip for these; only judge scoring applies. |
| Score agreement tracking | Show when deterministic and judge scores agree vs. disagree. Disagreements flag interesting cases: either the rubric is wrong, the deterministic check is too strict/lenient, or the response is an edge case. | LOW | Computed at display time, not stored. Simple comparison in formatter. |
| Quick start guide with copy-paste commands | Most CLI README docs fail because they explain concepts before showing commands. A "run your first benchmark in 60 seconds" section with literal copy-paste commands converts readers to users. | LOW | Documentation structure choice, no code complexity. |
| Usage examples in --help output | Commander.js supports `.addHelpText('after', ...)` for examples. `llm-bench run --help` should show `Examples:\n  llm-bench run\n  llm-bench run -m "GPT-4o" -t coding\n  llm-bench run --judge "GPT-4o"` | LOW | Small addition to each command registration. High impact on discoverability. |
| Task authoring guide | Document how to write custom tasks with rubrics. The YAML schema is simple but undocumented. Users who can write their own tasks get 10x more value. | LOW | Documentation only. Include annotated examples for each scoring method including the new judge method. |

### Anti-Features (Commonly Requested, Often Problematic)

| Feature | Why Requested | Why Problematic | Alternative |
|---------|---------------|-----------------|-------------|
| Pairwise comparison judging | Academic gold standard; used in MT-Bench and Chatbot Arena. Judge sees two responses and picks the better one. | Quadratic complexity: N models means N*(N-1)/2 comparisons per task. For 6 models and 15 tasks = 675 judge calls vs 90 for pointwise. Also introduces position bias requiring swap-and-average (doubling to 1350 calls). Massive cost increase for a personal CLI tool. | Pointwise evaluation with rubric. Each response scored independently. 6 models x 15 tasks = 90 judge calls. Linear, predictable cost. |
| Multi-judge ensemble | Use 3+ judge models and average/vote. Reduces single-judge variance. | Triples API cost and latency. Diminishing returns when the primary judge is already a strong model (GPT-4o class). Adds complexity in aggregation logic. | Single configurable judge model. User can re-run with different judge if they want to compare. |
| Auto-generated rubrics | LLM generates the rubric from the task prompt automatically. "Just figure out how to score it." | Circular reasoning: the LLM decides what good looks like AND scores against it. Produces inconsistent criteria across runs. Rubrics should be human-authored to encode what the USER values. | Require explicit rubrics in task YAML. Provide templates and examples to make authoring easy. |
| Judge model self-evaluation | Use the same model as both candidate and judge. | Self-preference bias is well-documented: models rate their own outputs 10-15% higher than equivalent outputs from other models. Defeats the purpose of independent evaluation. | Judge model must be different from candidate models. Enforce this with a warning or error. |
| Comprehensive API reference docs | Full JSDoc-generated API documentation for every function and type. | This is a CLI tool, not a library. Users interact via commands, not code. API docs add maintenance burden with zero user value. | Document CLI commands and YAML schemas. Internal code is for contributors, not users. |
| Man pages | Traditional Unix documentation format. | Almost no modern CLI tool ships man pages. Users expect --help and README. Man page generation adds build complexity. | Good --help output + README covers 99% of needs. |
| Documentation site (Docusaurus/Mintlify) | Professional hosted docs with search, versioning. | Massive overhead for a personal/small-team CLI tool. The README IS the docs. A docs site becomes stale immediately if not maintained. | Single README.md with clear sections. Link to it from --help. |

## Feature Dependencies

```
[Judge Model Config]
    |
    v
[Judge Prompt Construction] ----requires----> [Rubric in Task YAML]
    |                                              |
    v                                              v
[Judge API Call] ----requires----> [Structured JSON Parsing]
    |                                              |
    v                                              v
[Judge Score Storage] ----requires----> [DB Schema Extension]
    |
    v
[Dual Score Display] ----requires----> [Existing Comparison Table]
    |
    v
[Score Agreement Tracking] ----enhances----> [Dual Score Display]

[README] ----requires----> [All features finalized]
[--help improvements] ----independent----> [Can ship anytime]
[Task authoring guide] ----requires----> [Judge scoring method finalized]
```

### Dependency Notes

- **Judge API Call requires Judge Model Config:** The judge model itself must be callable through OpenClaw. If user has not configured a judge, judge scoring is silently skipped (not an error).
- **Judge Prompt Construction requires Rubric in Task YAML:** No rubric = no judge scoring for that task. This is by design -- opt-in per task.
- **Dual Score Display requires DB Schema Extension:** Cannot display judge scores that have not been stored. Schema migration must happen before any judge scoring runs.
- **README requires all features finalized:** Write documentation last. Documenting unfinished features wastes time and produces inaccurate docs.
- **--help improvements are independent:** Can improve help text at any time. No dependency on judge features.
- **Judge-only tasks conflict with deterministic scoring:** Tasks with `scoring_method: "llm_judge"` have no deterministic score. Display must handle null deterministic scores gracefully (already does -- shows "--").

## MVP Definition (v1.1 Scope)

### Must Ship (v1.1)

- [x] Judge model configuration in YAML + `--judge` CLI flag -- gate for all judge features
- [x] Rubric field in task YAML schema -- defines what "good" looks like per task
- [x] Judge prompt template with chain-of-thought -- the core evaluation prompt
- [x] Structured JSON output parsing from judge -- reliable score extraction
- [x] Judge score storage in DB alongside deterministic scores -- separate columns, not overwriting
- [x] Dual score display in comparison tables -- the visible deliverable
- [x] Opt-in judge scoring (only tasks with rubrics) -- no wasted API calls
- [x] README with install, config, usage, task authoring -- the documentation deliverable
- [x] Improved --help on all commands -- low effort, high impact

### Add After v1.1 (v1.2+)

- [ ] Per-criterion rubric decomposition -- richer signal, but significantly more complex
- [ ] Few-shot calibration examples in rubrics -- improves consistency, adds YAML complexity
- [ ] Judge-only scoring method (`scoring_method: "llm_judge"`) -- for creative/open-ended tasks with no deterministic answer
- [ ] Score agreement tracking display -- surface disagreements between deterministic and judge
- [ ] Task authoring guide (detailed) -- full tutorial with annotated examples for all scoring methods

### Future Consideration (v2+)

- [ ] Pairwise comparison mode -- only if pointwise proves insufficient
- [ ] Multi-judge ensemble -- only if single-judge variance is problematic in practice
- [ ] Per-task judge model override -- different judge for different task types

## Feature Prioritization Matrix

| Feature | User Value | Implementation Cost | Priority |
|---------|------------|---------------------|----------|
| Judge model config (YAML + --judge) | HIGH | LOW | P1 |
| Rubric field in task YAML | HIGH | LOW | P1 |
| Judge prompt with chain-of-thought | HIGH | MEDIUM | P1 |
| Structured JSON output parsing | HIGH | LOW | P1 |
| Judge score DB storage | HIGH | LOW | P1 |
| Dual score display | HIGH | MEDIUM | P1 |
| Opt-in per-task judge scoring | MEDIUM | LOW | P1 |
| Low temperature judge config | MEDIUM | LOW | P1 |
| README (install, config, usage) | HIGH | MEDIUM | P1 |
| --help improvements | MEDIUM | LOW | P1 |
| Judge-only scoring method | MEDIUM | MEDIUM | P2 |
| Few-shot examples in rubrics | MEDIUM | MEDIUM | P2 |
| Per-criterion decomposition | MEDIUM | HIGH | P2 |
| Score agreement tracking | LOW | LOW | P2 |
| Task authoring guide | MEDIUM | LOW | P2 |

## Rubric Design Guidance

### Recommended Rubric Structure

Based on research (Monte Carlo Data, Evidently AI, promptfoo), rubrics should:

1. **Use behavioral anchors** -- describe what each score level looks like concretely
2. **Specify a 1-5 integer scale** -- LLMs are more consistent with integers than floats
3. **Include the task context** -- the judge needs the original prompt to evaluate relevance
4. **Request reasoning before score** -- chain-of-thought improves evaluation quality (G-Eval pattern)

### Recommended Judge Prompt Template

```
You are an expert evaluator. Score the following LLM response based on the rubric provided.

## Task
The model was asked: {task_prompt}

## Response
{model_response}

## Rubric
{task_rubric}

## Scoring Scale
5 = Excellent: Fully meets all criteria with no issues
4 = Good: Meets criteria with minor issues
3 = Acceptable: Partially meets criteria, some notable gaps
2 = Poor: Barely addresses criteria, significant issues
1 = Failing: Does not meet criteria

## Instructions
1. Analyze the response against each rubric criterion
2. Explain your reasoning step by step
3. Assign a single integer score from 1-5

Respond in JSON format:
{"reasoning": "your step-by-step analysis", "score": <integer 1-5>}
```

### Example Rubric in Task YAML

```yaml
name: code-explanation
category: coding
prompt: "Explain what this code does in one sentence: arr.reduce((a, b) => a + b, 0)"
scoring_method: contains
expected_output: "sum"
judge_rubric: |
  Evaluate whether the explanation:
  - Correctly identifies the operation (summing/adding array elements)
  - Is concise (one sentence as requested)
  - Uses clear, non-jargon language appropriate for the question
  - Mentions the initial value of 0 (bonus, not required)
```

### Key Implementation Decisions

| Decision | Recommendation | Rationale |
|----------|---------------|-----------|
| Score scale | 1-5 integers | Matches research consensus. Map to existing 0-5 by storing as-is (1-5 range within the 0-5 column). A judge score of 0 means "not judged." |
| Judge temperature | 0 (configurable) | Reproducibility. Low temperature = consistent scores for same input. |
| Output format | JSON with `{reasoning, score}` | Minimal structured output. Easy to parse, easy to store in `judgeDetails`. |
| Rubric location | Inline in task YAML as `judge_rubric` string | Keeps rubric co-located with the task. No separate rubric files to manage. |
| Judge failure handling | Store null judge score, log warning, continue | Judge failures should not block the benchmark run. Deterministic scores still apply. |
| Self-evaluation guard | Warn (not error) when judge model equals candidate model | User might only have one model available. Warn about self-preference bias but allow it. |

## Documentation Scope

### README Structure (Recommended)

Based on CLI documentation best practices:

1. **One-line description** -- what this tool does
2. **Quick Start** -- 4 commands: install, configure, run, view results (copy-paste ready)
3. **Installation** -- prerequisites (Node.js 20+), npm install steps
4. **Configuration** -- annotated `llm-bench.yaml` example with all options
5. **Usage** -- each command with flags and examples
6. **Task Format** -- YAML schema for custom tasks, one example per scoring method
7. **Judge Configuration** -- how to enable LLM-as-judge, what the rubric format looks like
8. **Scoring Methods** -- table of all methods with when to use each
9. **Examples** -- real terminal output screenshots or code blocks showing comparison tables

### --help Improvements Needed

| Command | Current State | Needed |
|---------|---------------|--------|
| `llm-bench` (root) | Basic program description | Add version, link to README |
| `llm-bench run` | Has -m, -t, -c flags | Add --judge flag, add usage examples via `.addHelpText()` |
| `llm-bench models` | Minimal | Add example output description |
| `llm-bench tasks` | Minimal | Add example output description |
| `llm-bench results` | Has subcommands | Add examples for list and detail views |

## Sources

- [Monte Carlo Data: LLM-As-Judge 7 Best Practices & Templates](https://www.montecarlodata.com/blog-llm-as-judge/)
- [Confident AI: LLM-as-a-Judge Complete Guide](https://www.confident-ai.com/blog/why-llm-as-a-judge-is-the-best-llm-evaluation-method)
- [Evidently AI: LLM-as-a-Judge Complete Guide](https://www.evidentlyai.com/llm-guide/llm-as-a-judge)
- [Towards Data Science: LLM-as-a-Judge Practical Guide](https://towardsdatascience.com/llm-as-a-judge-a-practical-guide/)
- [Promptfoo LLM Rubric Documentation](https://www.promptfoo.dev/docs/configuration/expected-outputs/model-graded/llm-rubric/)
- [Langfuse: LLM-as-a-Judge Evaluation Methods](https://langfuse.com/docs/evaluation/evaluation-methods/llm-as-a-judge)
- [Position Bias Swapping Technique (Chauzov 2025)](https://avchauzov.github.io/blog/2025/llm-judge-position-bias-swapping/)
- [Sebastian Sigl: 5 Biases in LLM Evaluations](https://www.sebastiansigl.com/blog/llm-judge-biases-and-how-to-fix-them)
- [Tilburg Science Hub: README Best Practices](https://www.tilburgsciencehub.com/topics/collaborate-share/share-your-work/content-creation/readme-best-practices/)
- [Autorubric: Unified Framework for Rubric-Based LLM Evaluation](https://arxiv.org/html/2603.00077v1)

---
*Feature research for: LLM-as-Judge & Documentation (v1.1 milestone)*
*Researched: 2026-04-05*
