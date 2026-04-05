# Project Research Summary

**Project:** LLM Benchmark CLI — v1.1 (LLM-as-Judge & Documentation)
**Domain:** CLI developer tooling / LLM evaluation framework
**Researched:** 2026-04-05
**Confidence:** HIGH

## Executive Summary

v1.0 delivered a working benchmark CLI with 15 tasks and 4 deterministic scoring methods (exact_match, contains, regex, constraint_check). v1.1 adds LLM-as-judge scoring as a parallel, supplementary scoring layer alongside the existing deterministic engine. The established pattern from promptfoo, Langfuse, and Evidently AI is pointwise evaluation: each (model, task, response) tuple gets an independent judge score using a rubric-anchored prompt, stored separately from deterministic scores and displayed side-by-side in comparison tables. No new dependencies are required — the existing openai SDK (^6.33.0) with Zod 4 structured output support handles judge API calls natively.

The recommended architecture keeps judge scoring strictly orthogonal to deterministic scoring. Every task still gets a deterministic score. Judge scoring activates only when a judge model is configured (`--judge` flag or `judge.model` in config) and only for tasks that have a `judge_rubric` field or fall back to category-level default rubrics. This opt-in design prevents cost explosion, preserves backward compatibility with existing configs and databases, and ensures deterministic scores remain the reliable primary signal even when judge calls fail.

The highest-risk pitfalls are cost explosion from unintended judge API calls, self-preference bias when a benchmarked model also serves as judge, and prompt sensitivity causing non-comparable scores across runs. All three are preventable by design decisions made during Phase 1 (opt-in judge config, schema extension) and Phase 2 (prompt versioning, self-judge detection). The architecture research confirms a 4-phase build order — types/schema, judge engine, run orchestration, display — where each phase is independently testable and deliverable.

## Key Findings

### Recommended Stack

The existing stack requires zero additions for v1.1. The `openai` SDK's `client.beta.chat.completions.parse()` with `zodResponseFormat()` provides native structured judge output. The critical constraint is that judge response schemas must use `z.object()` — not `z.discriminatedUnion()` — because Zod 4.1.13+ generates `oneOf` for discriminated unions, which the OpenAI API rejects in strict structured output mode (open issue openai/openai-node#1709). The existing task schema's discriminated union is unaffected because it is never sent to the API as a response format. All other v1.0 stack decisions remain valid and unchanged.

**Core technologies (unchanged from v1.0, extended for v1.1 use cases):**
- `openai ^6.33.0`: Judge API calls via OpenClaw; `zodResponseFormat` for structured output — Zod 4 support verified in v6.7.0+
- `zod ^4.3.6`: Judge response schema validation — use simple `z.object()`, NOT `z.discriminatedUnion()` for judge schemas sent to API
- `better-sqlite3 ^12.8.0` + `drizzle-orm ^0.45.2`: Extend results table with nullable judge columns via drizzle-kit migration
- `chalk ^5.4.1` + `cli-table3 ^0.6.x`: Dual-column comparison tables — existing components support this with optional judge parameter
- `commander ^14.0.3`: Add `--judge <model>` flag to run command — backward compatible

### Expected Features

Research from Monte Carlo Data, Evidently AI, Confident AI (G-Eval), and promptfoo establishes clear consensus on what constitutes a working LLM-as-judge implementation.

**Must have (table stakes):**
- Rubric-based judge prompt per task — without rubrics, scores are uninterpretable and inconsistent
- Integer 1-5 scoring scale — LLMs are more consistent with integers; central tendency bias is smaller on 1-5 than 1-10
- Chain-of-thought reasoning field in judge output — improves score quality and auditability (G-Eval research)
- Structured JSON output from judge — reliable score extraction via `zodResponseFormat`; regex fallback for models that ignore response_format
- Configurable judge model — YAML config + `--judge` CLI flag; judge model does NOT need to be in the benchmarked models list
- Temperature 0 for judge calls — separate from benchmark temperature; maximizes reproducibility
- Dual score display in comparison tables — Det. and Judge columns side-by-side, never blended
- Judge score stored in separate DB columns — `judgeScore`, `judgeModel`, `judgeDetails`; never overwrites deterministic score
- Opt-in judge scoring — no judge calls unless explicitly configured; deterministic scoring always runs
- README with install, config, usage, and task authoring guide — the entry-point documentation artifact
- Improved `--help` on all commands — add examples via Commander.js `.addHelpText('after', ...)`

**Should have (competitive differentiators):**
- Opt-in per-task judge scoring via `judge_rubric` field in task YAML — tasks without rubrics use category defaults
- Default rubrics per category (reasoning, coding, instruction_following, general_knowledge) — zero-config path for all existing tasks
- Self-judge detection warning — warn (not block) when judge model overlaps with benchmarked models
- Score agreement tracking — surface disagreements between deterministic and judge scores (computed at display time, no storage cost)
- Quick start guide with copy-paste commands in README — "run your first benchmark in 60 seconds" section
- Usage examples in `--help` output via Commander.js `.addHelpText()`
- Distinct judge status indicators — `ERR` for failed judge call vs `--` for judge not configured

**Defer (v1.2+):**
- Per-criterion rubric decomposition — 2-4 scored criteria per task; significantly more complex prompt and storage
- Few-shot calibration examples in task YAML rubrics — improves consistency but adds YAML complexity
- Judge-only scoring method (`scoring_method: "llm_judge"`) — for creative/open-ended tasks with no deterministic answer
- `llm-bench judge <run-id>` subcommand — re-judge existing runs with a different model
- Score agreement tracking display — surface deterministic vs judge disagreements
- Task authoring detailed tutorial — full annotated walkthrough for all scoring methods

**Never build (anti-features):**
- Pairwise comparison judging — O(n^2) API calls; 6 models x 15 tasks = 1,350 calls vs 90 for pointwise
- Multi-judge ensemble — triples cost, diminishing returns when primary judge is a strong model
- Auto-generated rubrics — circular reasoning; rubrics must be human-authored
- Documentation site (Docusaurus/Mintlify) — massive overhead for a CLI with 4 commands

### Architecture Approach

LLM-as-judge is a parallel scoring layer running after deterministic scoring within the same task loop iteration (inline, per task/model pair — not a separate second pass). The judge reuses the existing `OpenClawProvider` instance. Two new source files are created (`src/scoring/judge.ts`, `src/scoring/judge-prompt.ts`) and five existing files are modified. The key architectural principle is that judge scoring is orthogonal — it never replaces or modifies deterministic scoring, it only adds supplementary data to the same results row via new nullable columns.

**Major components (new and modified):**
1. `src/scoring/judge.ts` (NEW) — judge engine: API call, JSON extraction via regex, Zod validation, null-score fallback; contract is never-throws so judge failures cannot crash runs
2. `src/scoring/judge-prompt.ts` (NEW) — prompt builder: hardcoded system prompt, default rubrics per category, per-task `judge_rubric` override from YAML
3. `src/cli/commands/run.ts` (MODIFY) — add `--judge` flag, resolve judge config (flag overrides YAML config), call judge after deterministic scoring per task, dual-score progress output, DB insert with judge columns
4. `src/results/formatter.ts` (MODIFY) — `buildComparisonTable` gains optional `judgeResults` parameter; renders dual Det/Judge sub-columns per model using `cli-table3` colSpan when judge data present; backward-compatible when judge data absent
5. `src/db/schema.ts` (MODIFY) — add nullable `judgeScore`, `judgeModel`, `judgeDetails` to `results` table; `judgeModel` to `runs` table; drizzle-kit migration generates the ALTER TABLE statements

**Architecture anti-patterns confirmed by research (do not build):**
- Separate judge run phase (second pass after all benchmarks) — doubles wall-clock perception, complicates progress display, risks losing results on mid-phase crash
- Judge as a scoring_method variant in the discriminated union — makes judge mutually exclusive with deterministic scoring, breaks the exhaustive switch in engine.ts
- Separate `judge_results` table — every query needs a JOIN; 1:1 relationship with results rows makes nullable columns the correct design

### Critical Pitfalls

1. **Circular evaluation (self-judging)** — compare judge model ID against all benchmarked model IDs at run start; emit a prominent `WARNING` to console; annotate the self-judged model's judge column in output with an asterisk. Do NOT block execution.

2. **Cost explosion from unintended judge API calls** — make judge strictly opt-in; `llm-bench run` with no `--judge` flag and no `judge` config section must make zero judge API calls. Display pre-run summary ("Judge scoring: 90 evaluations via gpt-4o") when judge is enabled.

3. **Prompt sensitivity destroying cross-run comparability** — treat the judge prompt template as a versioned artifact; store a hash of the judge prompt in the `runs` table. The prompt must be locked before first release — changing it invalidates historical comparisons.

4. **Verbosity and position bias** — place rubric criteria BEFORE the model response in the judge prompt; include explicit instruction to score on correctness, not response length. Use pointwise evaluation only (never pairwise).

5. **Zod 4 discriminated union in structured output** — judge response schema must be `z.object({ score, reasoning })` — a simple flat object. Using `z.discriminatedUnion()` with `zodResponseFormat` triggers an API rejection due to `oneOf` vs `anyOf` JSON Schema generation (open issue openai/openai-node#1709 as of 2026-04-05).

6. **Score scale confusion** — never blend deterministic and judge scores into a single "overall" number. Always display in separate labeled columns. Document that judge scores cluster 2-4 while deterministic scores often hit 0 or 5 — different distributions, different meanings.

7. **Judge model drift** — persist the actual model ID returned by the API response (`response.model`), not just the configured model string, since rolling aliases like `gpt-4o` may point to different checkpoints over time.

## Implications for Roadmap

The architecture's 4-phase dependency graph maps directly to 4 roadmap phases. Each phase is independently shippable and testable. The build order is non-negotiable: types must exist before engine, engine before orchestration, orchestration before display.

### Phase 1: Foundation — Types, Schema, Config, DB Migration

**Rationale:** Every downstream component depends on TypeScript types, Zod schema extensions, and DB columns being in place. The drizzle-kit migration must run before any judge data can be stored. Config schema extension must be backward-compatible so existing `llm-bench.yaml` files continue to load without error.

**Delivers:** `JudgeResult` and `JudgeConfig` types in `src/scoring/types.ts`; optional `judge` block in `ConfigSchema`; optional `judge_rubric` field on `BaseTaskSchema`; nullable `judgeScore`, `judgeModel`, `judgeDetails` columns on `results` table; `judgeModel` on `runs` table; drizzle-kit migration applied; backward compatibility verified for existing DB and config files.

**Addresses:** Judge score DB storage (table stakes), backward compatibility with existing configs and databases.

**Avoids:** DB schema migration failure (nullable columns, no data migration needed); config backward-compat breakage (add `judge` as `.optional()` in Zod schema).

**Research flag:** Standard patterns. Drizzle-kit nullable column migration and Zod optional schema extension are well-documented. No phase research needed.

---

### Phase 2: Judge Engine — Core Scoring Logic

**Rationale:** The judge engine and prompt builder are self-contained modules with no dependency on the CLI layer. They can be fully unit-tested with a mocked provider before any integration work begins. Building in isolation validates the scoring logic and lets prompt calibration happen independently.

**Delivers:** `src/scoring/judge.ts` (API call via existing `OpenClawProvider`, JSON extraction via regex, Zod validation, null-score fallback on any failure, never-throws contract); `src/scoring/judge-prompt.ts` (hardcoded system prompt, default rubrics for 4 categories, per-task rubric override); unit test suite covering all parse failure modes (valid JSON, markdown-fenced JSON, no JSON, score out of range, missing fields).

**Addresses:** Rubric-based judge prompt, chain-of-thought reasoning output, structured JSON parsing with fallback, opt-in per-task scoring via `judge_rubric` field, default rubrics per category.

**Avoids:** Verbosity/position bias (rubric-before-response ordering); prompt injection via model response (system prompt instructs judge to ignore instructions in response text); Zod discriminated union pitfall (flat `z.object()` for judge response schema); using a templating library (TypeScript template literals handle 4-5 variables cleanly with no additional dependency).

**Research flag:** Standard patterns for judge prompt construction and JSON extraction. One execution concern: the judge prompt must be calibrated against known-good and known-bad responses before Phase 3 integration. If all scores cluster in 3-4, rubric anchors for scores 1 and 5 need more concrete behavioral descriptions.

---

### Phase 3: Run Orchestration — CLI Integration

**Rationale:** Wires the judge engine into the existing run command. Depends on Phase 2 (judge engine) and Phase 1 (DB schema). This phase establishes all user-visible behavior: the `--judge` flag, pre-run summary, real-time progress display with dual scores, self-judge detection, and non-fatal judge failure handling.

**Delivers:** `--judge <model>` flag on `run` command (flag overrides `judge.model` in config); judge config resolution logic; self-judge detection warning; judge call in task loop after deterministic scoring; dual-score progress line per task; DB insert with judge columns populated; pre-run summary of judge call count when judge enabled; integration tests (mocked provider): judge called when configured, skipped when not configured, one-task failure does not abort remaining judge calls, both scores persisted, self-judge warning emitted.

**Addresses:** Configurable judge model, temperature 0 for judge calls, judge score stored separately, opt-in judge scoring, cost explosion prevention (opt-in + pre-run count display), self-judge warning, judge failure isolation.

**Avoids:** Rate limiting conflict (judge calls are sequential and interleaved with benchmark calls — one judge call per task iteration, not a separate burst pass); sending judge calls for benchmark-failed results (check for null response before judging); judge opt-in (zero judge API calls without explicit configuration).

**Research flag:** Standard patterns. Commander.js option handling, `withRetry` usage, and SQLite insert patterns are all established in the existing codebase. One integration concern: verify that `zodResponseFormat` structured output actually works through OpenClaw for at least one judge model. The regex fallback handles non-compliant models but the primary path needs empirical confirmation.

---

### Phase 4: Display and Documentation

**Rationale:** Display is the terminal consumer of data produced by Phases 1-3. Must handle both with-judge and without-judge data for full backward compatibility with existing run history. Documentation is written last so it accurately reflects the final feature set without rework.

**Delivers:** Updated `src/results/formatter.ts` with dual Det/Judge sub-columns per model when judge data present (backward compatible: no visual change when judge data absent); extended `RunSnapshot` type and `repository.ts` snapshot builder with judge fields; updated `results` command detail view showing judge scores with reasoning; improved `--help` on all commands with usage examples via `.addHelpText()`; README (installation, configuration, usage, task format, judge configuration, scoring methods reference, quick-start with copy-paste commands, terminal output examples).

**Addresses:** Dual score display in comparison tables (table stakes), README with install/config/usage/task authoring, improved `--help`, distinct indicators for judge-failed vs judge-not-configured (`ERR` vs `--`).

**Avoids:** Score scale confusion (separate labeled columns, never blended into overall); blending scores into a single "overall" metric that destroys the value of two independent signals.

**Research flag:** Standard patterns. `cli-table3` colSpan and Commander.js `addHelpText` are covered in library docs. README structure follows established CLI documentation conventions. One layout concern: with 6+ models and dual score columns, the comparison table may exceed 120-char terminal width. Test at expected model count; consider stacked cell format ("4/3") as fallback if table wraps.

---

### Phase Ordering Rationale

- **Types first:** TypeScript enforces them at compile time. You cannot write `judge.ts` without `JudgeResult`, cannot write `run.ts` without `JudgeConfig`, cannot write the formatter without the extended `RunSnapshot`.
- **Engine before orchestration:** `judgeResponse()` must exist before `run.ts` can call it. Isolating the engine enables complete unit testing before integration complexity is introduced.
- **Orchestration before display:** The formatter and snapshot builder need real data shapes flowing from the run command to validate rendering logic. Writing display code against hypothetical data shapes causes rework.
- **Display and docs last:** Both depend on all upstream features being finalized. Documenting unfinished features wastes effort and produces inaccurate docs.

### Research Flags

Phases with standard patterns — no `/gsd-research-phase` needed:
- **Phase 1:** Drizzle-kit nullable column migration and Zod optional schema extension are well-documented.
- **Phase 2:** Judge prompt construction patterns are documented in Evidently AI, Monte Carlo, and promptfoo guides already consumed by this research.
- **Phase 3:** Commander.js option handling, `withRetry` usage, and the existing run command structure are established in the current codebase.
- **Phase 4:** `cli-table3` colSpan and Commander.js `addHelpText` are covered in library docs. README structure follows established CLI conventions.

Execution concerns to validate during implementation (not research gaps — empirical tests):
- **Phase 2:** Calibrate judge prompt against known-good/bad responses before Phase 3 integration. If score spread is too narrow, revise behavioral anchors for scores 1 and 5.
- **Phase 3:** Verify `zodResponseFormat` structured output works through OpenClaw for at least one target judge model. Regex fallback handles non-compliant models but primary path needs confirmation.

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | HIGH | Zero new dependencies. All existing packages verified at pinned versions. Zod 4 discriminated union issue confirmed open with known workaround. `zodResponseFormat` with Zod 4 verified working in openai SDK v6.7.0+. |
| Features | HIGH | LLM-as-judge patterns heavily researched across promptfoo, Langfuse, G-Eval, Monte Carlo, Evidently AI. Feature boundaries between v1.1 and v1.2+ are opinion-based but grounded in complexity analysis. |
| Architecture | HIGH | Existing codebase fully inspected. Component boundaries, file locations, and modification scope are specific and concrete. Build order dependencies are sound. Anti-patterns confirmed by architecture analysis. |
| Pitfalls | HIGH | 7 pitfalls identified from peer-reviewed research (ICLR 2025 self-preference paper, CALM bias framework) and multiple practitioner sources. Prevention strategies are concrete and mapped to specific implementation phases. |

**Overall confidence:** HIGH

### Gaps to Address

- **OpenClaw structured output compatibility:** `zodResponseFormat` requires model support for `response_format`. Not all OpenClaw-proxied models comply. The regex fallback in `judge.ts` handles this, but success rate of the primary path needs empirical confirmation against actual target models during Phase 3. Not a blocker — fallback is implemented.

- **Judge prompt score distribution:** The default rubrics for 4 categories have not been empirically tested. If score distribution clusters in a narrow range (all 3-4), behavioral anchors for scores 1 and 5 need to be made more concrete. This is a Phase 2 calibration concern, not a design gap.

- **Terminal width with dual-column tables:** With 6+ models and 2 score columns each (12+ data columns), the comparison table may exceed typical terminal widths (80-120 chars). `cli-table3` wraps gracefully but layout needs testing at expected scale. A stacked cell format ("4/3.2") is an available alternative if wrapping is a problem. Defer `--score-type` flag to v1.2.

## Sources

### Primary (HIGH confidence)
- OpenAI Structured Outputs guide: https://platform.openai.com/docs/guides/structured-outputs — `zodResponseFormat` usage pattern verified
- Zod 4 discriminated union open issue: https://github.com/openai/openai-node/issues/1709 — confirmed open; workaround is `z.object()` for judge schemas
- Zod 4 support fix (openai-node v6.7.0): https://github.com/openai/openai-node/issues/1602 — RESOLVED; current project on ^6.33.0
- Promptfoo LLM Rubric Documentation: https://www.promptfoo.dev/docs/configuration/expected-outputs/model-graded/llm-rubric/ — rubric structure, score format, provider override
- Evidently AI LLM-as-a-Judge Guide: https://www.evidentlyai.com/llm-guide/llm-as-a-judge — pointwise vs pairwise patterns, bias types and mitigation
- Confident AI G-Eval Guide: https://www.confident-ai.com/blog/g-eval-the-definitive-guide — chain-of-thought in judge prompts improves human alignment
- Monte Carlo Data LLM-as-Judge Best Practices: https://www.montecarlodata.com/blog-llm-as-judge/ — integer scale, criteria decomposition, structured JSON
- Self-Preference Bias in LLM-as-a-Judge (ICLR 2025): https://arxiv.org/abs/2410.21819 — 10-25% score inflation quantified with mechanism explained

### Secondary (MEDIUM confidence)
- Langfuse LLM-as-a-Judge Methods: https://langfuse.com/docs/evaluation/evaluation-methods/llm-as-a-judge — implementation patterns
- Position Bias Swapping Technique (Chauzov 2025): https://avchauzov.github.io/blog/2025/llm-judge-position-bias-swapping/ — bias mitigation for pairwise (confirms pointwise is lower-risk)
- Calibrating Scores of LLM-as-a-Judge (GoDaddy): https://www.godaddy.com/resources/news/calibrating-scores-of-llm-as-a-judge — practical calibration techniques
- Justice or Prejudice — CALM Bias Framework: https://llm-judge-bias.github.io/ — 12 distinct bias types identified
- Autorubric Unified Framework: https://arxiv.org/html/2603.00077v1 — rubric design patterns and validation

### Tertiary (LOW confidence — single practitioner sources)
- LLM as Judge: What AI Engineers Get Wrong (vadim.blog): https://vadim.blog/llm-as-judge — engineering anti-patterns; single practitioner, not peer-reviewed
- Avoiding Common Pitfalls in LLM Evaluation (HoneyHive): https://www.honeyhive.ai/post/avoiding-common-pitfalls-in-llm-evaluation — practitioner-focused; corroborated by primary sources

---
*Research completed: 2026-04-05*
*Ready for roadmap: yes*
