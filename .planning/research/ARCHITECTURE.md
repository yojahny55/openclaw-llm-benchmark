# Architecture Research

**Domain:** LLM Benchmarking CLI Tool
**Researched:** 2026-04-05
**Confidence:** HIGH

## Standard Architecture

### System Overview

```
+---------------------------------------------------------------+
|                         CLI Layer                              |
|  +------------+  +--------------+  +------------------------+ |
|  | Arg Parser |  | Config Loader|  | Interactive Model      | |
|  |            |  | (YAML/JSON)  |  | Selector               | |
|  +-----+------+  +------+-------+  +-----------+------------+ |
|        |                |                       |              |
+--------+----------------+-----------------------+--------------+
         |                |                       |
+--------v----------------v-----------------------v--------------+
|                     Orchestrator                               |
|                                                                |
|  Resolves which tasks to run, which models to target,          |
|  coordinates execution order, manages concurrency              |
+--------+------------------------------------------------------+
         |
+--------v------------------------------------------------------+
|                     Task Registry                              |
|                                                                |
|  +----------+  +----------+  +----------+  +----------+       |
|  | Reasoning|  | Coding   |  | Creative |  | Instruct |       |
|  | Tasks    |  | Tasks    |  | Tasks    |  | Follow   |       |
|  +----------+  +----------+  +----------+  +----------+       |
|                                                                |
|  Each task: prompt template + evaluation criteria + metadata   |
+--------+------------------------------------------------------+
         |
+--------v------------------------------------------------------+
|                     Provider Adapter                           |
|                                                                |
|  +----------------------------------------------------------+ |
|  |  OpenClaw API Client (unified gateway to all models)     | |
|  +----------------------------------------------------------+ |
|                                                                |
+--------+------------------------------------------------------+
         |
+--------v------------------------------------------------------+
|                     Evaluator Pipeline                         |
|                                                                |
|  +----------------+  +-----------------+  +----------------+  |
|  | Deterministic  |  | LLM-as-Judge   |  | Composite      |  |
|  | (exact, regex, |  | (rubric-based  |  | (weighted      |  |
|  |  contains)     |  |  scoring)      |  |  combination)  |  |
|  +----------------+  +-----------------+  +----------------+  |
|                                                                |
+--------+------------------------------------------------------+
         |
+--------v------------------------------------------------------+
|                     Result Store                               |
|                                                                |
|  +------------------+  +------------------+                    |
|  | Run Results      |  | Historical Data  |                   |
|  | (JSON files)     |  | (comparison DB)  |                   |
|  +------------------+  +------------------+                    |
|                                                                |
+--------+------------------------------------------------------+
         |
+--------v------------------------------------------------------+
|                     Reporter                                   |
|                                                                |
|  +----------------+  +----------------+  +----------------+   |
|  | Terminal Table |  | JSON Export    |  | Markdown       |   |
|  | (live output)  |  | (machine use) |  | Report         |   |
|  +----------------+  +----------------+  +----------------+   |
+---------------------------------------------------------------+
```

### Component Responsibilities

| Component | Responsibility | Typical Implementation |
|-----------|----------------|------------------------|
| **CLI Layer** | Parse arguments, load config files, validate inputs, select models | Commander.js or yargs; YAML/JSON config parser |
| **Orchestrator** | Coordinate task execution across models, manage concurrency, handle retries, track progress | Custom async runner with concurrency limits |
| **Task Registry** | Store and discover benchmark tasks, each with prompt template + eval criteria | Directory of YAML/JSON task definitions loaded at startup |
| **Provider Adapter** | Translate task prompts into API calls, normalize responses across models | Single OpenClaw HTTP client with model-switching headers |
| **Evaluator Pipeline** | Score model outputs against task criteria using deterministic or LLM-based methods | Strategy pattern: each evaluator type implements a `score()` interface |
| **Result Store** | Persist raw outputs and computed scores for later comparison | JSON files on disk, one per benchmark run |
| **Reporter** | Format results for human consumption (terminal tables, markdown, JSON export) | Template-based formatters with pluggable output targets |

## Recommended Project Structure

```
src/
  cli/                    # CLI entry point and argument parsing
    index.ts              # Main entry, command definitions
    config.ts             # Config file loading and validation
  core/                   # Orchestration and pipeline
    orchestrator.ts       # Runs tasks across models, manages concurrency
    runner.ts             # Executes a single task against a single model
    types.ts              # Shared type definitions
  tasks/                  # Task registry and definitions
    registry.ts           # Discovers and loads task definitions
    types.ts              # Task interface definitions
  providers/              # API provider adapters
    openclaw.ts           # OpenClaw API client
    types.ts              # Provider interface (for future extensibility)
  evaluators/             # Scoring and evaluation logic
    deterministic.ts      # Exact match, contains, regex evaluators
    llm-judge.ts          # LLM-as-judge evaluator
    composite.ts          # Weighted combination of evaluators
    types.ts              # Evaluator interface
  store/                  # Result persistence
    writer.ts             # Write run results to disk
    reader.ts             # Load historical results for comparison
    types.ts              # Result data structures
  reporters/              # Output formatters
    terminal.ts           # CLI table output (e.g., cli-table3)
    json.ts               # Machine-readable JSON export
    markdown.ts           # Human-readable markdown report
    types.ts              # Reporter interface
  utils/                  # Shared utilities
    logger.ts             # Structured logging
    timer.ts              # Response time tracking
    retry.ts              # Retry with backoff for API calls
tasks/                    # Task definition files (YAML)
  reasoning/
    logic-puzzle.yaml
    math-word-problem.yaml
  coding/
    function-generation.yaml
    bug-fix.yaml
  creative/
    story-writing.yaml
  instruction-following/
    format-compliance.yaml
    constraint-adherence.yaml
results/                  # Output directory for benchmark runs
  .gitkeep
```

### Structure Rationale

- **`src/cli/`:** Thin layer that parses args and delegates to orchestrator. Keeps CLI concerns separate from core logic so the pipeline is testable without CLI.
- **`src/core/`:** The brain. Orchestrator owns the "run all tasks against all models" loop. Runner owns "run one task against one model." This separation makes concurrency control straightforward.
- **`src/tasks/`:** Registry pattern modeled after EleutherAI's lm-evaluation-harness. Task definitions live as YAML files outside of source code so users can add tasks without touching TypeScript.
- **`src/providers/`:** Even though OpenClaw is the only provider today, abstracting behind an interface costs almost nothing and allows direct-API fallback later.
- **`src/evaluators/`:** Strategy pattern. Each evaluator implements a common `score(taskDef, modelOutput) => Score` interface. Critical to get this interface right early because every task references an evaluator.
- **`src/store/`:** Simple JSON-file storage. No database. Each run produces a timestamped JSON file. Comparison reads multiple run files.
- **`src/reporters/`:** Formatters are the last step. Separate from store because reporting transforms stored data; it does not own it.
- **`tasks/`:** YAML files at project root (not in `src/`). This is the pattern used by promptfoo and lm-evaluation-harness. Users edit task definitions without touching application code.

## Architectural Patterns

### Pattern 1: YAML-Driven Task Definitions

**What:** Tasks are defined declaratively in YAML files, not in application code. Each file specifies the prompt template, evaluation criteria, expected behavior, and metadata.
**When to use:** Always for this project. This is the dominant pattern across all major evaluation frameworks (lm-evaluation-harness, promptfoo, deepeval).
**Trade-offs:** Slight startup cost to build a YAML loader and validator, but massive usability gain. Users can add benchmark tasks without writing code.

**Example:**
```yaml
# tasks/reasoning/logic-puzzle.yaml
name: logic-puzzle
category: reasoning
description: Tests logical deduction ability

prompt: |
  Three friends - Alice, Bob, and Carol - each have a different pet.
  Alice does not have a cat. Bob does not have a dog.
  Carol has a bird. Who has the cat?

evaluation:
  type: deterministic
  method: contains
  expected: "Bob"
  case_sensitive: false

metadata:
  difficulty: easy
  tokens_expected: 50-200
```

### Pattern 2: Provider Adapter with Unified Interface

**What:** A single interface abstracts all model interactions. OpenClaw already provides a unified gateway, so the adapter is thin -- but the interface boundary still matters for testability and future flexibility.
**When to use:** From day one. Even with a single provider, the interface lets you mock API calls in tests.
**Trade-offs:** Minimal overhead. The interface is ~5 methods. Worth it for testability alone.

**Example:**
```typescript
interface LLMProvider {
  complete(request: CompletionRequest): Promise<CompletionResponse>;
  listModels(): Promise<Model[]>;
  healthCheck(): Promise<boolean>;
}

interface CompletionRequest {
  model: string;
  prompt: string;
  maxTokens?: number;
  temperature?: number;
}

interface CompletionResponse {
  content: string;
  model: string;
  usage: { promptTokens: number; completionTokens: number };
  latencyMs: number;
}
```

### Pattern 3: Evaluator Strategy Pattern

**What:** Each evaluation method implements a common interface. Tasks reference evaluators by type name. The pipeline resolves the correct evaluator at runtime.
**When to use:** As soon as you have more than one way to score outputs (which is immediately -- some tasks have exact answers, others need subjective judgment).
**Trade-offs:** Adds one level of indirection, but prevents a monolithic scoring function that branches on task type.

**Example:**
```typescript
interface Evaluator {
  type: string;
  score(task: TaskDefinition, output: string): Promise<EvalResult>;
}

interface EvalResult {
  score: number;        // 0.0 to 1.0
  pass: boolean;        // score >= task threshold
  reasoning?: string;   // explanation (from LLM judge or rule)
  metadata?: Record<string, unknown>;
}

// Deterministic evaluator
class ContainsEvaluator implements Evaluator {
  type = 'contains';
  async score(task: TaskDefinition, output: string): Promise<EvalResult> {
    const found = output.toLowerCase().includes(task.evaluation.expected.toLowerCase());
    return { score: found ? 1.0 : 0.0, pass: found };
  }
}
```

### Pattern 4: Run-Based Result Storage

**What:** Each benchmark execution produces a self-contained "run" file with all inputs, outputs, scores, and metadata. Comparison is done by loading multiple run files.
**When to use:** Always. This is how lm-evaluation-harness and promptfoo both handle persistence. It provides natural versioning and reproducibility.
**Trade-offs:** Disk usage grows linearly with runs, but benchmark data is tiny (KB per run). No database dependency.

**Example:**
```typescript
interface BenchmarkRun {
  id: string;                    // UUID or timestamp
  timestamp: string;             // ISO 8601
  config: RunConfig;             // Which models, which tasks, parameters
  results: TaskResult[];         // Per-task, per-model results
  summary: RunSummary;           // Aggregated scores per model
}

interface TaskResult {
  taskName: string;
  category: string;
  model: string;
  prompt: string;
  output: string;
  score: number;
  pass: boolean;
  latencyMs: number;
  tokenUsage: { prompt: number; completion: number };
}
```

## Data Flow

### Primary Benchmark Flow

```
User invokes CLI
    |
    v
CLI parses args + loads config
    |
    v
Orchestrator resolves:
  - Which models? (from args/config or interactive selection)
  - Which tasks? (all, by category, or specific names)
    |
    v
For each (model, task) pair:
    |
    +---> Task Registry loads YAML definition
    |         |
    |         v
    |     Provider Adapter sends prompt to OpenClaw API
    |         |
    |         v
    |     Raw response received (content + latency + token counts)
    |         |
    |         v
    |     Evaluator Pipeline scores the output
    |         |
    |         v
    |     TaskResult record created
    |
    v
All TaskResults collected into BenchmarkRun
    |
    v
Result Store writes run to disk (JSON)
    |
    v
Reporter formats and displays:
  - Per-model score tables
  - Category breakdowns
  - Side-by-side comparisons
  - Optional file export (JSON/Markdown)
```

### Comparison Flow (Review Historical Results)

```
User invokes: benchmark compare <run-id-1> <run-id-2>
    |
    v
Result Store loads both run files
    |
    v
Reporter generates diff view:
  - Score deltas per model per task
  - Ranking changes
  - Regression/improvement highlights
```

### Key Data Flows

1. **Task Definition to Prompt:** YAML `prompt` field is loaded as-is (no template interpolation needed for static benchmarks). Future: Jinja2-style templates for parameterized tasks.
2. **API Response to Score:** Raw completion text flows through evaluator, producing a 0.0-1.0 score. The evaluator choice is declared in the task YAML, resolved at runtime via the strategy pattern.
3. **Scores to Report:** Individual TaskResult scores are aggregated by model (mean score per category, overall mean) and formatted by the selected reporter.

## Scaling Considerations

| Scale | Architecture Adjustments |
|-------|--------------------------|
| 5-10 models, 20 tasks | Sequential execution is fine. Single JSON result file. No optimization needed. |
| 20+ models, 50+ tasks | Concurrent API calls with rate limiting (configurable concurrency). Progress bar becomes important. |
| Repeated daily runs | Result store needs indexing (filename convention: `YYYY-MM-DD_HH-mm-ss.json`). Comparison tooling becomes essential. |

### Scaling Priorities

1. **First bottleneck: API latency.** A benchmark suite of 20 tasks x 10 models = 200 API calls. At ~2-5 seconds each, that is 7-17 minutes sequentially. Solution: concurrent execution with configurable parallelism (default: 3-5 concurrent calls to avoid rate limits).
2. **Second bottleneck: LLM-as-judge calls.** If subjective tasks use another LLM to evaluate, that doubles API calls. Solution: use deterministic evaluators wherever possible, reserve LLM-judge for creative/subjective tasks only.

## Anti-Patterns

### Anti-Pattern 1: Hardcoded Task Definitions

**What people do:** Define benchmark tasks as TypeScript objects or inline strings in source code.
**Why it's wrong:** Adding a new task requires code changes, rebuilds, and understanding TypeScript. Kills extensibility for non-developer users.
**Do this instead:** YAML task files in a dedicated directory. The application discovers them at startup. This is the universal pattern across lm-evaluation-harness, promptfoo, and deepeval.

### Anti-Pattern 2: Monolithic Evaluator

**What people do:** One giant `evaluate()` function with if/else branches for each scoring method.
**Why it's wrong:** Every new evaluation method touches the same function. Testing becomes painful. Coupling increases.
**Do this instead:** Strategy pattern. Each evaluator is its own module implementing a shared interface. Tasks declare which evaluator to use by name.

### Anti-Pattern 3: Storing Only Scores (Not Outputs)

**What people do:** Save final scores but discard the raw model outputs.
**Why it's wrong:** Cannot debug why a model scored low. Cannot re-evaluate with improved criteria. Cannot do manual review.
**Do this instead:** Store everything -- prompt, raw output, score, reasoning, latency, token usage. Disk is cheap. Debuggability is priceless.

### Anti-Pattern 4: Tight Coupling to Specific API Shape

**What people do:** Scatter OpenClaw API specifics (headers, endpoints, response parsing) throughout the codebase.
**Why it's wrong:** If OpenClaw changes their API or you add a second provider, refactoring touches every file.
**Do this instead:** Single provider adapter module. Everything else talks to the `LLMProvider` interface. Only one file knows about OpenClaw's HTTP specifics.

### Anti-Pattern 5: Synchronous-Only Execution

**What people do:** Run all model calls sequentially, waiting for each to complete before starting the next.
**Why it's wrong:** A 200-call benchmark takes 15+ minutes instead of 3-4 minutes.
**Do this instead:** Design the orchestrator for concurrent execution from the start, even if initial concurrency is 1. Use `Promise.all` with a concurrency limiter (p-limit or similar).

## Integration Points

### External Services

| Service | Integration Pattern | Notes |
|---------|---------------------|-------|
| OpenClaw API | REST HTTP client with Bearer token auth | Single gateway for all models. Model selection via request parameter. Rate limits apply per-model. |
| LLM Judge (via OpenClaw) | Same API client, different model parameter | Use a strong model (GPT-4 or equivalent) as judge. Keep judge model consistent across runs for comparable results. |

### Internal Boundaries

| Boundary | Communication | Notes |
|----------|---------------|-------|
| CLI to Orchestrator | Direct function call | CLI constructs a `RunConfig` object and passes to `orchestrator.run()` |
| Orchestrator to Provider | Async interface call | Orchestrator never constructs HTTP requests directly. Always goes through `LLMProvider` interface. |
| Orchestrator to Evaluator | Async interface call | Evaluator is resolved from task YAML `evaluation.type` field. Orchestrator does not know evaluator internals. |
| Evaluator to Provider | Optional async call | Only LLM-as-judge evaluator needs provider access. Deterministic evaluators are pure functions. |
| Orchestrator to Store | Direct function call | Store receives a complete `BenchmarkRun` object after all tasks complete. |
| Store to Reporter | Reporter reads from store | Reporter loads run files and formats them. Store does not trigger reporting. |

## Build Order (Dependencies Between Components)

The following build order respects component dependencies. Each phase can only begin after its prerequisites exist.

| Order | Component | Depends On | Rationale |
|-------|-----------|------------|-----------|
| 1 | **Core Types** (`types.ts` across modules) | Nothing | All other components reference these interfaces. Define `TaskDefinition`, `CompletionRequest/Response`, `EvalResult`, `BenchmarkRun`, `RunConfig` first. |
| 2 | **Provider Adapter** (OpenClaw client) | Core Types | Must be able to call the API before anything else works. This is the first thing to integration-test. |
| 3 | **Task Registry + YAML Loader** | Core Types | Load and validate task YAML files. Depends only on type definitions. Write 2-3 sample task YAMLs alongside. |
| 4 | **Deterministic Evaluators** | Core Types | Pure functions, easy to unit test. Start with `contains`, `exact-match`, `regex`. |
| 5 | **Runner** (single task + single model) | Provider, Tasks, Evaluators | The atomic unit: take a task, call a model, score the output. This is the integration point. |
| 6 | **Orchestrator** | Runner | Loop over models and tasks, manage concurrency. Uses Runner as its building block. |
| 7 | **Result Store** | Core Types | Write/read `BenchmarkRun` JSON files. Simple file I/O. |
| 8 | **CLI Layer** | Orchestrator, Store | Thin wrapper. Parse args, construct `RunConfig`, call orchestrator, trigger reporter. |
| 9 | **Terminal Reporter** | Store, Core Types | Format results as terminal tables. This is the minimum viable output. |
| 10 | **LLM-as-Judge Evaluator** | Provider, Core Types | Requires provider access. More complex than deterministic evaluators. Add after core pipeline works. |
| 11 | **Additional Reporters** (JSON, Markdown) | Store, Core Types | Nice-to-have. Add after terminal reporter proves the data model works. |
| 12 | **Comparison Command** | Store, Reporter | Loads two runs and diffs them. Requires store and reporter to exist. |

**Key insight:** Build the "single task, single model" path end-to-end first (types, provider, one task, one evaluator, runner). Then wrap it in orchestrator + CLI. This matches the pattern seen in promptfoo and lm-evaluation-harness where the atomic evaluation unit was built and proven before orchestration was added.

## Sources

- [EleutherAI lm-evaluation-harness architecture](https://slyracoon23.github.io/blog/posts/2025-03-21_eleutherai-evaluation-methods.html) -- detailed component breakdown, YAML task pattern, evaluator pipeline
- [EleutherAI lm-evaluation-harness DeepWiki](https://deepwiki.com/EleutherAI/lm-evaluation-harness) -- module interaction diagram, registry pattern, data flow lifecycle
- [promptfoo GitHub](https://github.com/promptfoo/promptfoo) -- TypeScript monorepo architecture, declarative config pattern, provider abstraction
- [Confident AI: Build LLM Evaluation Framework from Scratch](https://www.confident-ai.com/blog/how-to-build-an-llm-evaluation-framework-from-scratch) -- test case structure, evaluator design, async execution patterns
- [llm-benchmark-cli](https://github.com/Danmoreng/llm-benchmark-cli) -- minimal Node.js benchmark CLI, simple pipeline reference
- [Anthropic: Demystifying Evals for AI Agents](https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents) -- eval suite / agent harness / evaluation harness separation
- [Adaline LLM Evaluation Guide](https://www.adaline.ai/blog/llm-evaluation-guide) -- metric-based vs human vs LLM-as-judge evaluation approaches

---
*Architecture research for: LLM Benchmarking CLI Tool*
*Researched: 2026-04-05*
