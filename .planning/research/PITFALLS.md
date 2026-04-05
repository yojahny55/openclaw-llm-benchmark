# Pitfalls Research

**Domain:** LLM Benchmarking CLI
**Researched:** 2026-04-05
**Confidence:** HIGH

## Critical Pitfalls

### Pitfall 1: Non-Reproducible Results Due to LLM Non-Determinism

**What goes wrong:**
Benchmark scores change between runs even with identical prompts, models, and parameters. Users lose trust in the tool when Model A beats Model B on Monday but loses on Tuesday. Setting temperature=0 does NOT guarantee deterministic output -- GPU floating-point math, continuous batching, prefix caching, and Mixture-of-Experts routing all introduce variation. Studies show alarming variation across equivalent runs even under presumed deterministic settings.

**Why it happens:**
Developers assume temperature=0 plus a fixed seed equals deterministic output. In reality, parallel GPU operations use non-associative floating-point arithmetic where (a+b)+c can differ from a+(b+c). Different batch sizes, thread scheduling, and kernel fusion paths across runs shift logits enough to change token selection. API providers may also update model weights or infrastructure silently.

**How to avoid:**
- Run each benchmark task multiple times per model (minimum 3 runs, ideally 5) and report mean, min, max, and standard deviation.
- Store the raw response for every run, not just aggregated scores.
- Record model version/identifier from API response headers when available.
- Never report single-run scores as authoritative. Always show confidence intervals or variance.
- Treat runs with identical scores as suspicious -- verify they are not cached responses.

**Warning signs:**
- Score differences between models smaller than the within-model variance across runs.
- Users reporting different results when re-running the same benchmark.
- Scores that are suspiciously stable (possibly cached or memoized by the gateway).

**Phase to address:**
Phase 1 (Core Architecture) -- the data model and runner must support multi-run execution from day one. Retrofitting multi-run support is costly because it changes the fundamental data schema.

---

### Pitfall 2: Prompt Sensitivity Invalidating Comparisons

**What goes wrong:**
Small, semantically irrelevant changes to prompt wording cause accuracy swings of 45% or more between best and worst phrasings. A benchmark that uses prompts slightly favoring one model's training distribution produces misleading rankings. For example, "Solve this step by step" vs. "Think carefully and solve" can dramatically change which model wins.

**Why it happens:**
Each LLM is trained on different data with different instruction-tuning approaches. Some models respond better to system prompts, others to few-shot examples. Prompt format conventions differ (ChatML vs. Llama format vs. plain text). Developers write prompts that feel natural to them, unknowingly optimizing for whichever model they tested first.

**How to avoid:**
- Use identical prompts across all models -- no model-specific prompt tuning.
- Test each benchmark task with 2-3 prompt variations and report sensitivity range.
- Avoid overly specific formatting instructions that some models handle better than others.
- Keep prompts simple and declarative. Avoid "trick" phrasing.
- Document every prompt verbatim in the benchmark task definition.
- Store prompts as versioned data, not hardcoded strings.

**Warning signs:**
- A model that excels at one prompt variant but fails at a semantically equivalent variant.
- Rankings that flip when prompt wording is slightly changed.
- Prompts that contain model-specific keywords like "As an AI assistant" (favors ChatGPT-style training).

**Phase to address:**
Phase 2 (Benchmark Task Design) -- task definitions must include exact prompts and the project should include a prompt sensitivity check as a validation step.

---

### Pitfall 3: Unreliable Automated Scoring

**What goes wrong:**
Scoring LLM outputs is the hardest part of benchmarking. Exact-match scoring is too brittle (rejects correct answers with different formatting). LLM-as-judge scoring has 21-46% error rates on hard tasks. Regex-based scoring breaks on unexpected but valid output formats. The benchmark ends up measuring "how well the model matches expected output format" rather than actual capability.

**Why it happens:**
Developers start with exact string matching because it is simple, then discover that LLMs format answers differently (e.g., "42", "The answer is 42", "42.0", "forty-two"). They switch to LLM-as-judge but discover it introduces its own biases -- judge models prefer verbose answers, have position bias, and favor outputs similar to their own style.

**How to avoid:**
- Design a tiered scoring system:
  1. **Objective tasks** (math, coding, factual): Use deterministic verification (execute code, check numeric equality with tolerance, verify against fact database).
  2. **Structured output tasks**: Parse and compare structured data, not raw strings.
  3. **Subjective tasks** (creative writing, explanation quality): Use rubric-based scoring with explicit criteria, and flag these scores as lower confidence.
- For any automated scoring, include a "human override" mechanism to correct scores.
- Never use a single LLM as sole judge. If using LLM-as-judge, use multiple judge models and take consensus.
- Store raw outputs alongside scores so scoring can be re-run with improved logic.

**Warning signs:**
- Many "0 score" results that look correct when read by a human.
- One model scoring dramatically higher because it happens to match the expected format.
- Scores clustering at 0 and 1 with nothing in between (binary scoring hiding nuance).

**Phase to address:**
Phase 2 (Benchmark Task Design) for scoring strategy. Phase 3 (Scoring Engine) for implementation. This is the single highest-risk component -- plan for iteration.

---

### Pitfall 4: API Rate Limits and Cost Overruns

**What goes wrong:**
Benchmarking N models across M tasks with R runs each means N * M * R API calls. With 7 models, 20 tasks, and 3 runs, that is 420 API calls -- potentially $50-200+ depending on task complexity and model pricing. Rate limits cause silent failures, partial benchmarks, or corrupted results when the tool does not handle 429 responses gracefully. OpenClaw as a gateway adds its own rate limiting layer on top of provider limits.

**Why it happens:**
Developers test with 1-2 models and 3-5 tasks during development, then are shocked when full benchmark runs hit rate limits or cost real money. They don't account for retries (which double/triple call counts), long-context tasks (which cost 10-100x more tokens), or the fact that each model through OpenClaw may have different rate limits.

**How to avoid:**
- Implement a dry-run mode that calculates estimated token count and cost before executing.
- Add per-model rate limiting with configurable RPM/TPM limits in the CLI config.
- Implement exponential backoff with jitter for 429 responses (not just fixed retries).
- Support resumable benchmark runs -- if a run fails midway, resume from where it stopped rather than restarting.
- Store intermediate results after each task completion, not just at the end.
- Add a --budget-limit flag that stops execution when estimated cost exceeds threshold.

**Warning signs:**
- Frequent 429 errors in logs.
- Benchmark runs that take hours when they should take minutes.
- Incomplete result sets where some model-task combinations are missing.
- Unexpectedly high API bills after a benchmark run.

**Phase to address:**
Phase 1 (Core Architecture) -- rate limiting, retry logic, and incremental persistence must be in the runner from the start. Cost estimation can come in Phase 3.

---

### Pitfall 5: Unfair Comparisons Through Inconsistent Parameters

**What goes wrong:**
Models are compared using different effective parameters: different max token limits, different temperature settings, different system prompts, or different API timeout values. One model gets 4096 output tokens while another is capped at 1024. One model times out on complex tasks because the timeout is too short for its slower inference speed. The benchmark measures configuration differences, not model differences.

**Why it happens:**
Different models through OpenClaw may have different default parameters. Developers copy-paste API call code and adjust parameters per model without realizing they've introduced asymmetry. Some models support parameters others don't (e.g., top_k, frequency_penalty). Models have different context window sizes, making equal token limits impossible for some combinations.

**How to avoid:**
- Define a canonical parameter set per benchmark task, not per model.
- Log the exact parameters sent with every API call and include them in results.
- Use the lowest common denominator for shared parameters (e.g., max_tokens = min of all models' limits).
- Set generous timeouts (120s+) so slower models are not unfairly penalized.
- Normalize for output length when scoring -- a model should not win just because it produced more text.
- Document which parameters each model actually supports and flag any parameter mismatches.

**Warning signs:**
- One model consistently timing out while others complete quickly.
- Dramatic output length differences between models for the same task.
- Parameters hardcoded per-model rather than per-task in the codebase.

**Phase to address:**
Phase 1 (Core Architecture) -- the model configuration and task runner must enforce parameter consistency by design.

---

### Pitfall 6: Benchmark Tasks That Don't Reflect Real Usage

**What goes wrong:**
The benchmark suite tests academic-style tasks (trivia, MMLU-style multiple choice, HumanEval puzzles) that have little correlation with the user's actual workflow. The user picks a model based on benchmark results, then finds it performs poorly on their real tasks. Saturated benchmarks where all models score 90%+ provide no differentiation.

**Why it happens:**
It is much easier to score objective tasks (multiple choice, code execution) than subjective ones (writing quality, helpfulness). Developers gravitate toward tasks with clear right/wrong answers and avoid the hard problem of evaluating open-ended generation. They also copy existing benchmark suites without questioning relevance.

**How to avoid:**
- Start by defining the user's actual use cases (from PROJECT.md: reasoning, coding, creative writing, instruction following).
- Include at least 50% of tasks that mirror real workflows -- actual coding problems the user faces, writing tasks similar to their work, etc.
- Allow users to add custom benchmark tasks that reflect their specific needs.
- Include difficulty gradations per category (easy/medium/hard) to reveal where models diverge.
- Avoid saturated tasks where all models score 90%+. If a task doesn't differentiate, remove it.

**Warning signs:**
- All models scoring within 5% of each other on most tasks.
- Benchmark results that contradict the user's subjective experience with models.
- Task categories that don't map to any real use case.

**Phase to address:**
Phase 2 (Benchmark Task Design) -- this is the core design phase. Get this wrong and the entire tool is useless regardless of engineering quality.

---

### Pitfall 7: Data Contamination Giving False Confidence

**What goes wrong:**
Benchmark tasks use well-known problems that LLMs have seen during training (e.g., popular LeetCode problems, common riddles, widely-published benchmark questions). Models score well not because they can reason but because they have memorized answers. The benchmark tells you which model has the best memory, not which is the best reasoner.

**Why it happens:**
It is tempting to use established benchmark tasks because they have known correct answers and scoring rubrics. However, modern LLMs are trained on essentially the entire public internet, including most published benchmark datasets. Studies confirm that LLMs memorize large portions of benchmark data.

**How to avoid:**
- Create original tasks rather than copying from public benchmark suites.
- Use parameterized task templates that generate unique instances (e.g., math problems with random numbers, coding problems with shuffled variable names).
- Include "canary" tasks -- slightly modified versions of known benchmarks to detect memorization (if a model scores perfectly on the original but fails the modified version, it was memorizing).
- Date-stamp tasks and periodically refresh them with new content.
- For coding tasks, use novel problem descriptions rather than well-known algorithm challenges.

**Warning signs:**
- A model scoring 100% on tasks that should be difficult.
- Scores that don't correlate with task difficulty (hard tasks scored same as easy ones).
- Model outputs that match known solutions verbatim, including variable names and comments.

**Phase to address:**
Phase 2 (Benchmark Task Design) -- task originality must be a design principle from the start. Phase 4+ for ongoing task refresh.

---

## Technical Debt Patterns

Shortcuts that seem reasonable but create long-term problems.

| Shortcut | Immediate Benefit | Long-term Cost | When Acceptable |
|----------|-------------------|----------------|-----------------|
| Hardcoded prompts in source code | Fast to implement | Cannot version, A/B test, or iterate on prompts without code changes | Never -- use external task definition files from day one |
| Single-run scoring | 3-5x faster benchmark execution | Results are unreliable and non-reproducible | Only during development/debugging, never for actual benchmarking |
| Storing only scores, not raw outputs | Smaller storage footprint | Cannot re-score with improved logic, cannot debug scoring errors, cannot do post-hoc analysis | Never -- raw outputs are the ground truth |
| Synchronous sequential API calls | Simpler code, easier debugging | Full benchmark runs take hours instead of minutes with 7+ models | Only during initial development, parallelize before first real use |
| Using model's own output format as expected format | No need to define answer extraction | Locks scoring to one model's style, penalizes all others | Never |

## Integration Gotchas

Common mistakes when connecting to external services.

| Integration | Common Mistake | Correct Approach |
|-------------|----------------|------------------|
| OpenClaw API Gateway | Assuming all models have identical API behavior (same parameters, same response format, same error codes) | Build a model adapter layer that normalizes responses and handles model-specific quirks |
| OpenClaw Rate Limits | Not distinguishing between OpenClaw's rate limits and upstream provider rate limits (you can hit either) | Implement two-tier rate limiting: respect both OpenClaw limits and configure per-provider limits |
| Model Response Parsing | Assuming consistent JSON/structured output from all models | Always have a fallback text parser; some models through OpenClaw may not support structured output modes |
| API Timeouts | Using the same timeout for all models (some models are 5x slower than others) | Configure per-model timeouts based on observed latency, with generous defaults (120s minimum) |
| Token Counting | Using one tokenizer for all models (different models have different tokenizers) | Either use model-specific tokenizers for cost estimation or use rough character-based estimates and flag them as approximate |

## Performance Traps

Patterns that work at small scale but fail as usage grows.

| Trap | Symptoms | Prevention | When It Breaks |
|------|----------|------------|----------------|
| Sequential model execution | Benchmark of 7 models takes 7x as long as 1 model | Run models in parallel with per-model rate limiting | Immediately painful with 5+ models |
| Storing all results in a single JSON file | Slow reads, file corruption risk, no queryability | Use SQLite or structured file-per-run storage from the start | At 50+ benchmark runs |
| Loading entire result history into memory for comparison | Memory spikes, slow startup | Lazy load and query only what's needed for the current comparison | At 100+ stored results |
| No progress indication during long runs | User kills process thinking it's hung, losing partial results | Stream progress to terminal, persist after each task completion | First real benchmark run (can take 30+ minutes) |

## Security Mistakes

Domain-specific security issues beyond general web security.

| Mistake | Risk | Prevention |
|---------|------|------------|
| Storing API keys in benchmark config files that get shared | API key exposure, unauthorized usage, cost liability | Use environment variables or system keychain; never store keys in config files; add config files to .gitignore |
| Executing LLM-generated code without sandboxing (for coding benchmarks) | Arbitrary code execution on user's machine | Run generated code in isolated subprocess with timeout, restricted filesystem access, and no network access |
| Logging full API responses including potential PII in prompts | Privacy exposure if logs are shared | Sanitize logs; don't log full prompts/responses to console, only to persistent storage |
| Not validating OpenClaw API endpoint URL | MITM attacks, credential theft to rogue endpoints | Validate HTTPS, pin to expected domain, warn on non-standard endpoints |

## UX Pitfalls

Common user experience mistakes in this domain.

| Pitfall | User Impact | Better Approach |
|---------|-------------|-----------------|
| Showing only aggregate scores without breakdowns | User cannot understand WHY a model scored well or poorly | Show per-category and per-task scores alongside the aggregate |
| No estimated time or progress for benchmark runs | User stares at blank terminal for 30+ minutes | Show progress bar with ETA: "Task 7/20 - Model 3/7 - ~12 min remaining" |
| Presenting scores without confidence/variance info | User makes decisions on noise | Show score +/- variance, highlight when differences are not statistically significant |
| Dumping raw JSON as the default output format | Non-technical users get nothing useful | Default to formatted table output; JSON/CSV as export options |
| Requiring full re-run to add one new model | Adding a model means re-benchmarking everything | Support incremental runs that benchmark only new/missing model-task combinations |

## "Looks Done But Isn't" Checklist

Things that appear complete but are missing critical pieces.

- [ ] **Benchmark runner:** Often missing retry logic for transient API failures -- verify that 429, 500, and timeout errors are handled with backoff and that partial results are preserved
- [ ] **Scoring system:** Often missing edge case handling -- verify that empty responses, refusals ("I can't help with that"), and malformed outputs are scored as 0 rather than crashing the scorer
- [ ] **Result comparison:** Often missing statistical significance -- verify that score differences are larger than run-to-run variance before declaring a winner
- [ ] **Task suite:** Often missing difficulty calibration -- verify that tasks actually differentiate models (not all 90%+ or all 10%-)
- [ ] **CLI output:** Often missing machine-readable export -- verify that results can be exported to JSON/CSV for external analysis, not just pretty-printed tables
- [ ] **Resumability:** Often missing state tracking -- verify that a killed/crashed run can be resumed without re-running completed tasks or double-counting results

## Recovery Strategies

When pitfalls occur despite prevention, how to recover.

| Pitfall | Recovery Cost | Recovery Steps |
|---------|---------------|----------------|
| Non-reproducible results | LOW | Add multi-run support, re-run existing benchmarks with 3-5 repetitions, recalculate with variance |
| Prompt sensitivity | MEDIUM | Audit all prompts for model-specific bias, create prompt variants, re-run affected tasks |
| Unreliable scoring | HIGH | Store raw outputs from day one (critical!), redesign scoring rubrics, re-score all stored outputs with new logic |
| Rate limit failures | LOW | Add retry logic, replay failed tasks from the run log |
| Unfair parameters | MEDIUM | Audit parameter logs, identify asymmetries, re-run affected model-task pairs with corrected parameters |
| Irrelevant tasks | HIGH | Redesign task suite from scratch, discard previous results (they measured the wrong thing) |
| Data contamination | HIGH | Replace contaminated tasks with original ones, all previous scores on those tasks are invalid |

## Pitfall-to-Phase Mapping

How roadmap phases should address these pitfalls.

| Pitfall | Prevention Phase | Verification |
|---------|------------------|--------------|
| Non-reproducible results | Phase 1: Core Architecture | Multi-run execution works; variance is calculated and displayed; single-run mode is explicitly a "quick" option |
| Prompt sensitivity | Phase 2: Benchmark Task Design | Each task has been tested with 2+ prompt variants; sensitivity range documented |
| Unreliable scoring | Phase 2-3: Task Design + Scoring Engine | Human spot-check of 10+ scored outputs per task shows <10% disagreement |
| API rate limits / cost | Phase 1: Core Architecture | Dry-run mode shows accurate estimates; 429 errors are retried automatically; partial results are preserved |
| Unfair parameters | Phase 1: Core Architecture | Parameter audit log exists; all models receive identical parameters for each task |
| Irrelevant tasks | Phase 2: Benchmark Task Design | Task categories map 1:1 to documented user use cases; no "filler" academic tasks |
| Data contamination | Phase 2: Benchmark Task Design | Tasks are original or parameterized; canary tasks included for memorization detection |
| Missing progress/UX | Phase 3: CLI Polish | Progress indication during runs; formatted output by default; export options available |
| Code execution security | Phase 2-3: Coding Task Scoring | Sandbox tested with malicious inputs; timeout and resource limits enforced |

## Sources

- [Why Most LLM Benchmarks Are Misleading (And How to Do It Properly)](https://dasroot.net/posts/2026/02/llm-benchmark-misleading-accurate-evaluation/) -- benchmark saturation, data contamination, methodology issues
- [Avoiding Common Pitfalls in LLM Evaluation](https://www.honeyhive.ai/post/avoiding-common-pitfalls-in-llm-evaluation) -- evaluation methodology pitfalls
- [Non-Determinism of "Deterministic" LLM Settings](https://arxiv.org/html/2408.04667v5) -- temperature=0 non-determinism, floating-point sources of variation
- [Why Temperature=0 Doesn't Guarantee Determinism in LLMs](https://mbrenndoerfer.com/writing/why-llms-are-not-deterministic) -- GPU arithmetic, batch-dependent variation
- [Benchmarking Prompt Sensitivity in Large Language Models](https://arxiv.org/html/2502.06065v1) -- 45%+ accuracy swings from prompt variation
- [The LLM Benchmark Specification Gap](https://www.decryptd.co/the-llm-benchmark-specification-gap-why-model-comparisons) -- unfair comparison methodology
- [Line Goes Up? Inherent Limitations of Benchmarks for Evaluating LLMs](https://arxiv.org/html/2502.14318v1) -- construct validity, Goodhart's law
- [Rate Limiting in AI Gateway: The Ultimate Guide](https://www.truefoundry.com/blog/rate-limiting-in-llm-gateway) -- RPM/TPM strategies, cost caps
- [Defeating Nondeterminism in LLM Inference](https://thinkingmachines.ai/blog/defeating-nondeterminism-in-llm-inference/) -- practical reproducibility strategies

---
*Pitfalls research for: LLM Benchmarking CLI*
*Researched: 2026-04-05*
