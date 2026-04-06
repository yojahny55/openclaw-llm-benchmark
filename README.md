# LLM Bench

A CLI tool that runs standardized benchmark tasks against multiple LLM models via OpenClaw to produce comparative results.

## Quickstart

1. **Install**

   ```bash
   git clone <repo-url>
   cd llm-benchmark
   npm install
   npm run build
   npm link    # makes llm-bench available globally
   ```

2. **Configure** -- create `llm-bench.yaml` in the project directory:

   ```yaml
   models:
     - name: GPT-4o
       id: gpt-4o
       provider: openclaw
     - name: Qwen Plus
       id: qwen-plus
       provider: openclaw
     - name: Kimi K2
       id: kimi-k2
       provider: openclaw

   openclaw:
     base_url: http://localhost:3000/v1
     api_key: your-api-key-here   # Or set OPENCLAW_API_KEY env var

   defaults:
     temperature: 0
     max_tokens: 2048
   ```

3. **Run benchmarks**

   ```bash
   llm-bench run
   ```

4. **View results**

   ```bash
   llm-bench results 1    # View most recent run
   ```

5. **Judge with LLM** (optional)

   ```bash
   llm-bench run --judge qwen-plus
   ```

## Configuration

### Config file locations

llm-bench searches for config in this order:

1. `./llm-bench.yaml` (current working directory)
2. `~/.llm-bench/config.yaml` (home directory)

Override with `--config <path>` on any command.

### Config schema

```yaml
models:                              # Array, at least one required
  - name: GPT-4o                     # Display name (shown in output tables)
    id: gpt-4o                       # Model identifier sent to the API
    provider: openclaw               # Provider name (defaults to "openclaw")
  - name: Qwen Plus
    id: qwen-plus
    provider: openclaw
  - name: Kimi K2
    id: kimi-k2
    provider: openclaw

openclaw:
  base_url: http://localhost:3000/v1 # Required, must be a valid URL
  api_key: your-api-key-here         # Optional if OPENCLAW_API_KEY env var is set

defaults:
  temperature: 0                     # 0-2, default 0
  max_tokens: 2048                   # Positive integer, default 2048
```

### API key

Set via config file (`openclaw.api_key`) or environment variable:

```bash
export OPENCLAW_API_KEY=your-key-here
```

The environment variable takes effect when `api_key` is omitted from the config file.

## Commands

### `llm-bench run`

Run benchmarks against configured models.

**Flags:**

| Flag | Description |
|------|-------------|
| `-m, --models <models...>` | Models to test (by name or ID from config) |
| `-t, --tasks <tasks>` | Tasks or categories to run (comma-separated) |
| `-c, --config <path>` | Path to config file |
| `--judge <model>` | Model to use as LLM judge for scoring |

**Examples:**

```bash
llm-bench run                           # All tasks, all models
llm-bench run -m gpt-4o -m kimi-k2     # Specific models
llm-bench run -t coding                 # Only coding tasks
llm-bench run -t coding,reasoning       # Multiple categories
llm-bench run --judge qwen-plus         # With LLM judge scoring
```

### `llm-bench models`

List configured models.

**Flags:**

| Flag | Description |
|------|-------------|
| `-c, --config <path>` | Path to config file |

**Examples:**

```bash
llm-bench models
llm-bench models -c ./my-config.yaml
```

### `llm-bench tasks`

List available benchmark tasks grouped by category.

No additional flags. Shows all tasks from `tasks/definitions/` directory.

**Examples:**

```bash
llm-bench tasks
```

### `llm-bench results`

List recent runs or view details for a specific run.

**Arguments:**

| Argument | Description |
|----------|-------------|
| `[run]` | Optional. Run number (1=most recent) or full run ID |

**Flags:**

| Flag | Description |
|------|-------------|
| `--verbose` | Show full untruncated model responses |

**Examples:**

```bash
llm-bench results                # List recent runs
llm-bench results 1              # View most recent run
llm-bench results 2 --verbose    # Second most recent, full responses
```

### `llm-bench judge`

Re-judge a previous run's stored responses with an LLM judge, without re-running benchmarks.

**Arguments:**

| Argument | Description |
|----------|-------------|
| `<run-id>` | Required. Run number or ID to re-judge |

**Flags:**

| Flag | Description |
|------|-------------|
| `--judge <model>` | Required. Model to use as judge |
| `-c, --config <path>` | Path to config file |

**Examples:**

```bash
llm-bench judge 1 --judge kimi-k2        # Re-judge most recent run
llm-bench judge 2 --judge qwen-plus      # Re-judge second most recent
```

## Terminal Output

After a run completes, llm-bench prints a comparison table and category summary. When a judge model is used, both deterministic (Det) and judge scores are shown side by side.

**Comparison table** (3 models, with judge):

```
+-----------------------+--------+--------+--------+--------+--------+--------+
| Task                  | gpt-4o | gpt-4o | qwen-  | qwen-  | kimi-  | kimi-  |
|                       | Det    | Judge  | plus   | plus   | k2     | k2     |
|                       |        |        | Det    | Judge  | Det    | Judge  |
+-----------------------+--------+--------+--------+--------+--------+--------+
| basic-arithmetic      | 5/5    | 5/5    | 5/5    | 4/5    | 5/5    | 5/5    |
| logical-deduction     | 5/5    | 4/5    | 3/5    | 3/5    | 5/5    | 4/5    |
| fizzbuzz-function     | 5/5    | 5/5    | 5/5    | 5/5    | 3/5    | 4/5    |
| code-explanation      | 3/5    | 4/5    | 5/5    | 4/5    | 5/5    | 5/5    |
+-----------------------+--------+--------+--------+--------+--------+--------+
| Overall               | 4.5/5  | 4.5/5  | 4.5/5  | 4/5    | 4.5/5  | 4.5/5  |
+-----------------------+--------+--------+--------+--------+--------+--------+
```

**Category summary:**

```
+----------------------------+--------+--------+--------+--------+--------+--------+
| Category                   | gpt-4o | gpt-4o | qwen-  | qwen-  | kimi-  | kimi-  |
|                            | Det    | Judge  | plus   | plus   | k2     | k2     |
|                            |        |        | Det    | Judge  | Det    | Judge  |
+----------------------------+--------+--------+--------+--------+--------+--------+
| coding (2 tasks)           | 4/5    | 4.5/5  | 5/5    | 4.5/5  | 4/5    | 4.5/5  |
| reasoning (2 tasks)        | 5/5    | 4.5/5  | 4/5    | 3.5/5  | 5/5    | 4.5/5  |
+----------------------------+--------+--------+--------+--------+--------+--------+
| Overall                    | 4.5/5  | 4.5/5  | 4.5/5  | 4/5    | 4.5/5  | 4.5/5  |
+----------------------------+--------+--------+--------+--------+--------+--------+
```

> Output is illustrative -- actual formatting depends on terminal width and number of models.

## Writing Custom Tasks

### Task file location

Place YAML files in `tasks/definitions/<category>/` where category is one of: `coding`, `reasoning`, `instruction_following`, `general_knowledge`.

### Annotated example

```yaml
name: my-custom-task              # Unique identifier (required)
category: coding                  # One of: reasoning, coding, instruction_following, general_knowledge
prompt: "Write a function..."     # The prompt sent to the model (required)
system_prompt: "You are a..."     # Optional system message prepended to conversation
scoring_method: regex             # One of: exact_match, contains, regex, constraint_check
expected_pattern: 'function\s+'   # Required for regex scoring method
judge_rubric: |                   # Optional: custom rubric overrides category default
  Evaluate the code for correctness and style.
  Score 1: Non-functional code.
  Score 3: Works but has issues.
  Score 5: Clean, correct, complete.
```

### Scoring methods reference

| Method | Required Field(s) | Description |
|--------|-------------------|-------------|
| `exact_match` | `expected_output`, optional `strict` (default: false) | Response must match expected output (case-insensitive by default) |
| `contains` | `expected_output` | Response must contain the expected string |
| `regex` | `expected_pattern` | Response must match the regex pattern |
| `constraint_check` | `constraints` array | Response must pass all constraint rules |

### Constraint rules

For `constraint_check`, the `constraints` array contains objects with `type` and `value`:

- `word_count_min` / `word_count_max` -- value: number
- `contains_text` -- value: string
- `format_regex` -- value: string (regex pattern)
- `line_count_min` / `line_count_max` -- value: number

Example:

```yaml
name: short-summary
category: instruction_following
prompt: "Summarize the concept of gravity in 50-100 words."
scoring_method: constraint_check
constraints:
  - type: word_count_min
    value: 50
  - type: word_count_max
    value: 100
  - type: contains_text
    value: gravity
```

### Judge rubrics

If a task has no `judge_rubric` field, the judge uses a default rubric based on the task's category. The 4 category defaults are: reasoning, coding, instruction_following, general_knowledge. Custom rubrics in the task YAML override these defaults.

Judge scoring uses a 1-5 pointwise scale:

- 1: Completely wrong or irrelevant
- 3: Partially correct with notable issues
- 5: Fully correct, well-structured response

## Requirements

- Node.js >= 20
- OpenClaw instance running (for API access)
