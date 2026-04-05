# Phase 2: Task Suite & Scoring Engine - Research

**Researched:** 2026-04-05
**Domain:** YAML task definitions, deterministic scoring engine, CLI command
**Confidence:** HIGH

## Summary

Phase 2 builds on a solid Phase 1 foundation: Commander.js CLI with subcommands, Zod schema validation, YAML parsing, chalk/cli-table3 output, and a Drizzle ORM + SQLite persistence layer. The existing codebase already has: a `yaml` package (v2.8.3), Zod (v4.3.6), the `TaskResult` interface with `score`/`taskName` fields, and a `results` DB table with `score` column. The `run.ts` command uses a hardcoded `TEST_PROMPT` that Phase 2 replaces with task-loaded prompts.

The core work is: (1) define 12-16 YAML task files with Zod-validated schemas, (2) build a scoring engine with strategy-dispatched methods (exact_match, contains, regex, constraint_check), (3) add the `llm-bench tasks` CLI command, and (4) extend the DB schema and types to include scoring metadata for transparency. All libraries needed are already installed -- no new dependencies required.

**Primary recommendation:** Use a discriminated scoring strategy pattern (dispatch on `scoring_method` field) with a single `scoreResponse()` entry point. Keep task YAML files in `src/tasks/` as embedded assets loaded via `fs.readFileSync` relative to `__dirname` or import.meta.url. Extend the existing `results` table with `scoring_method` and `scoring_details` columns.

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01:** Tasks defined as individual YAML files in `src/tasks/` directory, loaded at runtime
- **D-02:** Each task YAML includes: `name`, `category`, `prompt`, `expected_output` (or `expected_pattern`), `scoring_method`, and optional `constraints` and `system_prompt` fields
- **D-03:** Optional `system_prompt` field -- omit for tasks that test raw model behavior, include when the task needs a persona or context setup
- **D-04:** Tasks validated with Zod schema on load -- consistent with Phase 1's config validation pattern
- **D-05:** Scoring scale is 0-5 integer: 0=wrong, 1=partially relevant, 3=correct but imprecise, 5=perfect match
- **D-06:** Supported scoring methods: `exact_match`, `contains`, `regex`, `constraint_check`
- **D-07:** `exact_match` normalizes by default: trim whitespace, case-insensitive. Tasks can set `strict: true` for exact byte comparison
- **D-08:** `contains` checks if expected substring appears in response (normalized same as exact_match)
- **D-09:** `regex` matches response against a pattern defined in `expected_pattern` field
- **D-10:** `constraint_check` verifies structural rules (word count, format, presence of elements). Score = (passed_constraints / total_constraints) * 5, rounded to nearest integer
- **D-11:** Each scored result includes: numeric score, scoring method used, what was expected vs received, and pass/fail boolean (pass = score >= 3)
- **D-12:** Four categories: Reasoning, Coding, Instruction Following, General Knowledge
- **D-13:** Target 12-16 tasks total, distributed ~3-4 per category for balanced coverage
- **D-14:** Reasoning tasks test: logical deduction, math, multi-step problem solving
- **D-15:** Coding tasks test: code generation, bug identification, code explanation
- **D-16:** Instruction Following tasks test: format compliance, word count constraints, structured output
- **D-17:** General Knowledge tasks test: factual recall, summarization, translation
- **D-18:** `llm-bench tasks` displays a table grouped by category with columns: name, category, scoring method
- **D-19:** Scoring transparency: each task result shows the score, method used, expected vs actual match details, and pass/fail indicator
- **D-20:** Reuse chalk and cli-table3 from Phase 1 for consistent terminal formatting

### Claude's Discretion
- Exact task prompts and expected answers for each of the 12-16 tasks
- Regex pattern complexity for regex-scored tasks
- Specific constraint definitions per instruction-following task (exact word counts, format rules)
- Internal scoring function architecture (single scorer with strategy dispatch vs separate scorer per method)

### Deferred Ideas (OUT OF SCOPE)
None -- analysis stayed within phase scope
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| TASK-01 | System includes 12-16 predefined tasks across 4 categories | Task YAML schema design, category distribution strategy, example tasks per category |
| TASK-02 | Each task defines: prompt, category, expected output or evaluation criteria, and scoring method | Zod schema with discriminated union on scoring_method, YAML field structure |
| TASK-03 | Tasks are defined as YAML files that can be inspected and understood by the user | YAML format with human-readable fields, self-documenting task files in src/tasks/ |
| TASK-04 | User can list available tasks with `llm-bench tasks` | Commander.js subcommand pattern from models.ts, cli-table3 grouped output |
| SCOR-01 | System scores tasks using deterministic methods: exact match, contains check, regex match | Scoring strategy pattern, normalization rules, scoring function architecture |
| SCOR-02 | System supports constraint verification for instruction-following tasks | Constraint schema definition, ratio-based scoring formula |
| SCOR-03 | Each task result includes: score (0-5), raw model response, scoring method used, and pass/fail | Extended TaskResult type, DB schema additions for scoring_method/scoring_details |
| SCOR-04 | Scoring is transparent -- user can see why a score was assigned | ScoringDetails type with expected/actual/method/matchInfo fields |
</phase_requirements>

## Standard Stack

### Core (already installed -- no new dependencies)
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| yaml | 2.8.3 | Parse task YAML files | Already in project, used by config loader [VERIFIED: package.json] |
| zod | 4.3.6 | Validate task schemas on load | Already in project, established validation pattern [VERIFIED: package.json] |
| chalk | 5.6.2 | Color output for scores/pass/fail | Already in project [VERIFIED: package.json] |
| cli-table3 | 0.6.5 | Table rendering for task list | Already in project, used by models command [VERIFIED: package.json] |
| commander | 14.0.3 | CLI subcommand for `tasks` | Already in project [VERIFIED: package.json] |

### Supporting (already installed)
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| drizzle-orm | 0.45.2 | Persist scoring results | When saving task results with scoring metadata [VERIFIED: package.json] |
| better-sqlite3 | 12.8.0 | SQLite driver | Underlying persistence [VERIFIED: package.json] |

**No new packages needed.** All required functionality is covered by the existing dependency set.

## Architecture Patterns

### Recommended Project Structure
```
src/
├── tasks/                    # Task YAML files + loader
│   ├── definitions/          # Individual YAML task files
│   │   ├── reasoning/        # 3-4 reasoning tasks
│   │   ├── coding/           # 3-4 coding tasks
│   │   ├── instruction/      # 3-4 instruction-following tasks
│   │   └── general/          # 3-4 general knowledge tasks
│   ├── schema.ts             # Zod schema for task validation
│   ├── loader.ts             # Load + validate all task YAMLs
│   └── __tests__/
│       ├── schema.test.ts
│       └── loader.test.ts
├── scoring/                  # Scoring engine
│   ├── engine.ts             # Main scoreResponse() entry point
│   ├── methods/              # Individual scoring strategies
│   │   ├── exact-match.ts
│   │   ├── contains.ts
│   │   ├── regex.ts
│   │   └── constraint-check.ts
│   ├── types.ts              # ScoringResult, ScoringDetails types
│   └── __tests__/
│       ├── engine.test.ts
│       ├── exact-match.test.ts
│       ├── contains.test.ts
│       ├── regex.test.ts
│       └── constraint-check.test.ts
├── cli/commands/
│   └── tasks.ts              # `llm-bench tasks` command
└── types/index.ts            # Extended TaskResult with scoring fields
```

### Pattern 1: Task YAML Schema with Zod Discriminated Union

**What:** Define the task schema using Zod with `scoring_method` as a discriminator, so different scoring methods require different fields.

**When to use:** Task validation on load -- every YAML file is parsed and validated before use.

**Example:**
```typescript
// src/tasks/schema.ts
import { z } from 'zod';

const BaseTaskSchema = z.object({
  name: z.string().min(1),
  category: z.enum(['reasoning', 'coding', 'instruction_following', 'general_knowledge']),
  prompt: z.string().min(1),
  system_prompt: z.string().optional(),
});

const ExactMatchTask = BaseTaskSchema.extend({
  scoring_method: z.literal('exact_match'),
  expected_output: z.string().min(1),
  strict: z.boolean().default(false),
});

const ContainsTask = BaseTaskSchema.extend({
  scoring_method: z.literal('contains'),
  expected_output: z.string().min(1),
});

const RegexTask = BaseTaskSchema.extend({
  scoring_method: z.literal('regex'),
  expected_pattern: z.string().min(1),
});

const ConstraintRule = z.object({
  type: z.enum(['word_count_min', 'word_count_max', 'contains_text', 'format_regex', 'line_count_min', 'line_count_max']),
  value: z.union([z.string(), z.number()]),
  description: z.string().optional(),
});

const ConstraintCheckTask = BaseTaskSchema.extend({
  scoring_method: z.literal('constraint_check'),
  constraints: z.array(ConstraintRule).min(1),
});

export const TaskSchema = z.discriminatedUnion('scoring_method', [
  ExactMatchTask,
  ContainsTask,
  RegexTask,
  ConstraintCheckTask,
]);

export type Task = z.infer<typeof TaskSchema>;
```
[VERIFIED: Zod 4 supports z.discriminatedUnion -- confirmed in project's existing Zod usage and Zod docs]

### Pattern 2: Scoring Strategy Dispatch

**What:** Single entry point `scoreResponse()` that dispatches to the appropriate scoring method based on the task's `scoring_method` field.

**When to use:** After receiving a model response, before persisting the result.

**Example:**
```typescript
// src/scoring/engine.ts
import type { Task } from '../tasks/schema.js';
import type { ScoringResult } from './types.js';
import { scoreExactMatch } from './methods/exact-match.js';
import { scoreContains } from './methods/contains.js';
import { scoreRegex } from './methods/regex.js';
import { scoreConstraintCheck } from './methods/constraint-check.js';

export function scoreResponse(task: Task, response: string): ScoringResult {
  switch (task.scoring_method) {
    case 'exact_match':
      return scoreExactMatch(response, task.expected_output, task.strict ?? false);
    case 'contains':
      return scoreContains(response, task.expected_output);
    case 'regex':
      return scoreRegex(response, task.expected_pattern);
    case 'constraint_check':
      return scoreConstraintCheck(response, task.constraints);
    default: {
      const _exhaustive: never = task;
      throw new Error(`Unknown scoring method: ${(task as any).scoring_method}`);
    }
  }
}
```
[VERIFIED: TypeScript exhaustive switch with `never` is the standard discriminated union pattern]

### Pattern 3: Task Loader (matching config loader pattern)

**What:** Load all YAML files from `src/tasks/definitions/` directory tree, parse with `yaml` package, validate with Zod.

**When to use:** At CLI startup when tasks are needed (lazy -- only when `tasks` or `run` commands execute).

**Example:**
```typescript
// src/tasks/loader.ts
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { TaskSchema, type Task } from './schema.js';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const TASKS_DIR = resolve(__dirname, 'definitions');

function findYamlFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...findYamlFiles(fullPath));
    } else if (entry.name.endsWith('.yaml') || entry.name.endsWith('.yml')) {
      files.push(fullPath);
    }
  }
  return files;
}

export function loadTasks(): Task[] {
  const yamlFiles = findYamlFiles(TASKS_DIR);
  const tasks: Task[] = [];

  for (const file of yamlFiles) {
    const raw = readFileSync(file, 'utf-8');
    const parsed = YAML.parse(raw);
    const task = TaskSchema.parse(parsed); // Throws ZodError on invalid
    tasks.push(task);
  }

  return tasks.sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
}
```
[VERIFIED: This pattern mirrors the existing `config/loader.ts` approach using `readFileSync` + YAML.parse + Zod .parse()]

**Important note on file resolution in ESM:** When the project is built with `tsup`, YAML files in `src/tasks/definitions/` will NOT be bundled automatically. The task files need to be copied to the dist output or loaded relative to the project root rather than `import.meta.url`. Two options:
1. Store tasks in a `tasks/` directory at project root (not inside `src/`) and resolve relative to `process.cwd()` or a known base path
2. Keep in `src/tasks/definitions/` and configure `tsup` to copy them, or use a build script

**Recommendation:** Store YAML files at project root level (`tasks/definitions/`) since they are data, not code. Load relative to a discoverable path (package root or configurable). This also makes them easier for users to inspect (TASK-03). [ASSUMED]

### Pattern 4: Task Command (matching models command)

**What:** Register `llm-bench tasks` command following the exact same pattern as `models.ts`.

**Example:**
```typescript
// src/cli/commands/tasks.ts
import type { Command } from 'commander';
import { loadTasks } from '../../tasks/loader.js';
import Table from 'cli-table3';
import chalk from 'chalk';

export function registerTasksCommand(program: Command): void {
  program
    .command('tasks')
    .description('List available benchmark tasks')
    .action(async () => {
      try {
        const tasks = loadTasks();
        // Group by category
        const byCategory = Map.groupBy(tasks, t => t.category);

        for (const [category, categoryTasks] of byCategory) {
          console.log(chalk.bold(`\n${formatCategory(category)}`));
          const table = new Table({
            head: [chalk.bold('Name'), chalk.bold('Scoring Method')],
          });
          for (const task of categoryTasks) {
            table.push([task.name, task.scoring_method]);
          }
          console.log(table.toString());
        }

        console.log(chalk.dim(`\n${tasks.length} task(s) across ${byCategory.size} categories`));
      } catch (error) {
        console.error(chalk.red('Error:'), error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });
}
```
[VERIFIED: `Map.groupBy` is available in Node.js 21+ and the project targets Node 24.14.1]

### Anti-Patterns to Avoid
- **Embedding expected answers in code:** Keep all task data in YAML files. Do not hardcode prompts or expected outputs in TypeScript. The YAML files ARE the source of truth.
- **Non-deterministic scoring:** All v1 scoring methods must be purely deterministic. No LLM-as-judge, no fuzzy matching, no embeddings similarity. This is an explicit v2 deferral.
- **Over-engineering the constraint system:** Start with a small set of constraint types (word count, contains text, format regex). The schema is extensible -- add more constraint types later if needed.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| YAML parsing | Custom parser | `yaml` package (already installed) | Edge cases with multiline strings, anchors, special chars |
| Schema validation | Manual field checking | Zod discriminated union | Type inference, error messages, consistent with Phase 1 |
| Table rendering | Manual string formatting | cli-table3 (already installed) | Unicode alignment, ANSI color support, column widths |
| Regex validation | Custom regex engine | Native RegExp with try/catch | Just validate the pattern compiles, then use it |
| File discovery | Manual path manipulation | `readdirSync` recursive walk | Simple enough natively, no glob library needed |

## Common Pitfalls

### Pitfall 1: YAML Files Not Found After Build
**What goes wrong:** Tasks stored in `src/tasks/definitions/` are not included in the `tsup` bundle. At runtime, `import.meta.url` resolves to the `dist/` directory where no YAML files exist.
**Why it happens:** `tsup` (esbuild) only bundles JavaScript/TypeScript. Data files like YAML are not copied.
**How to avoid:** Store task YAML files outside `src/` (e.g., `tasks/` at project root) and resolve from a known base path. Or add a `postbuild` script that copies YAML files to dist.
**Warning signs:** Tests pass in dev (`tsx`) but fail after `tsup` build.

### Pitfall 2: Regex Patterns in YAML Need Escaping Care
**What goes wrong:** YAML has its own special characters. A regex like `^\d+\.\s` in YAML might need quoting to avoid YAML parser interpretation.
**Why it happens:** YAML interprets backslashes and certain sequences.
**How to avoid:** Always quote regex patterns in YAML with single quotes (`'^\d+\.\s'`) or double quotes with escaped backslashes. Validate that the stored pattern compiles to a valid RegExp.
**Warning signs:** `SyntaxError: Invalid regular expression` at runtime, or patterns matching differently than expected.

### Pitfall 3: Normalization Inconsistency Between Scoring Methods
**What goes wrong:** `exact_match` normalizes (trim + lowercase) but a future developer adds a new method that doesn't normalize, creating inconsistent scoring.
**Why it happens:** Normalization logic scattered across methods rather than centralized.
**How to avoid:** Create a shared `normalize(text: string): string` function used by all text-comparison methods (`exact_match`, `contains`). Document that `regex` and `constraint_check` operate on raw text by design.
**Warning signs:** Same response scores differently across methods when it shouldn't.

### Pitfall 4: Score Rounding in Constraint Check
**What goes wrong:** `(passed / total) * 5` produces fractional scores (e.g., 2 of 3 constraints = 3.33). Decision D-05 says integer scale.
**Why it happens:** Not rounding or using wrong rounding strategy.
**How to avoid:** Use `Math.round()` as specified in D-10. Document the rounding behavior. Test edge cases: 0/N=0, N/N=5, 1/3=2, 2/3=3, 1/2=3.
**Warning signs:** Non-integer scores in output, inconsistent pass/fail at boundary.

### Pitfall 5: Zod 4 Discriminated Union Error Messages
**What goes wrong:** When a YAML file has an invalid `scoring_method`, the Zod error message lists all union variants, which is confusing.
**Why it happens:** Zod's discriminated union reports all branches that failed.
**How to avoid:** Catch ZodError and produce a user-friendly message: `"Invalid task file: scoring_method must be one of: exact_match, contains, regex, constraint_check"`. Include the filename in the error.
**Warning signs:** Massive error output with multiple union branch failures for a single typo.

## Code Examples

### Example Task YAML (exact_match -- Reasoning)
```yaml
# tasks/definitions/reasoning/basic-arithmetic.yaml
name: basic-arithmetic
category: reasoning
prompt: "What is 15 * 23? Reply with just the number."
scoring_method: exact_match
expected_output: "345"
```

### Example Task YAML (regex -- Coding)
```yaml
# tasks/definitions/coding/fizzbuzz.yaml
name: fizzbuzz-function
category: coding
prompt: "Write a JavaScript function called fizzbuzz that takes a number n and returns 'Fizz' if divisible by 3, 'Buzz' if divisible by 5, 'FizzBuzz' if divisible by both, or the number as a string otherwise. Return only the function code."
scoring_method: regex
expected_pattern: 'function\s+fizzbuzz\s*\(.*\)[\s\S]*Fizz[\s\S]*Buzz'
system_prompt: "You are a code generator. Return only code, no explanations."
```

### Example Task YAML (constraint_check -- Instruction Following)
```yaml
# tasks/definitions/instruction/haiku-format.yaml
name: haiku-format
category: instruction_following
prompt: "Write a haiku about programming. Follow the 5-7-5 syllable structure. Output only the three lines of the haiku, nothing else."
scoring_method: constraint_check
constraints:
  - type: line_count_min
    value: 3
    description: "Must have at least 3 lines"
  - type: line_count_max
    value: 3
    description: "Must have exactly 3 lines"
  - type: word_count_min
    value: 8
    description: "Must have at least 8 words (haiku minimum)"
  - type: word_count_max
    value: 20
    description: "Must not exceed 20 words"
```

### Example Task YAML (contains -- General Knowledge)
```yaml
# tasks/definitions/general/capital-france.yaml
name: capital-of-france
category: general_knowledge
prompt: "What is the capital of France?"
scoring_method: contains
expected_output: "Paris"
```

### Scoring Result Type
```typescript
// src/scoring/types.ts
export interface ScoringResult {
  score: number;           // 0-5 integer
  pass: boolean;           // score >= 3
  method: string;          // scoring method used
  details: ScoringDetails; // transparency info
}

export interface ScoringDetails {
  expected: string;        // what was expected (pattern, text, or constraint summary)
  actual: string;          // the model's response (or relevant excerpt)
  matchInfo: string;       // human-readable explanation of why this score
}
```

### Exact Match Scorer
```typescript
// src/scoring/methods/exact-match.ts
import type { ScoringResult } from '../types.js';

function normalize(text: string): string {
  return text.trim().toLowerCase();
}

export function scoreExactMatch(response: string, expected: string, strict: boolean): ScoringResult {
  const actual = strict ? response : normalize(response);
  const target = strict ? expected : normalize(expected);

  const isMatch = actual === target;
  const score = isMatch ? 5 : 0;

  return {
    score,
    pass: score >= 3,
    method: 'exact_match',
    details: {
      expected: expected,
      actual: response.substring(0, 200), // Truncate for display
      matchInfo: isMatch
        ? `Exact match${strict ? ' (strict)' : ' (normalized)'}`
        : `No match${strict ? ' (strict)' : ' (normalized)'}. Expected "${expected}", got "${response.substring(0, 100)}"`,
    },
  };
}
```

### DB Schema Extension
```typescript
// Addition to src/db/schema.ts -- add columns to results table
export const results = sqliteTable('results', {
  // ... existing columns ...
  scoringMethod: text('scoring_method'),    // NEW: which method scored this
  scoringDetails: text('scoring_details'),  // NEW: JSON string of ScoringDetails
});
```
[VERIFIED: Drizzle ORM supports adding nullable text columns to existing tables]

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Hardcoded test prompt in run.ts | YAML-defined task files with structured scoring | Phase 2 | Enables real benchmarking instead of smoke test |
| score: null in results | Deterministic 0-5 scoring with method metadata | Phase 2 | Results become meaningful and comparable |

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Store YAML task files at project root (`tasks/`) rather than inside `src/` for build compatibility | Architecture Patterns | Low -- easy to relocate; the key concern is tsup not bundling data files |
| A2 | `Map.groupBy` available in project's Node.js runtime | Architecture Patterns | Low -- verified Node 24.14.1 which supports it; fallback is manual grouping |
| A3 | Binary scoring (0 or 5) is appropriate for exact_match and contains methods | Code Examples | Medium -- user may want partial credit for near-matches, but D-05 defines the scale and v1 is deterministic only |

## Open Questions

1. **Task file location after build**
   - What we know: `tsup` bundles JS only; YAML files won't be in `dist/`
   - What's unclear: Whether the CLI will always run from source (tsx) or also from built dist
   - Recommendation: Store tasks at project root (`tasks/`) and resolve from package root. Add a `postbuild` copy step if dist execution is needed. For now, dev mode with `tsx` is the primary usage.

2. **Partial credit for exact_match**
   - What we know: D-05 defines 0-5 scale with 1=partially relevant, 3=correct but imprecise
   - What's unclear: Should `exact_match` only return 0 or 5, or also intermediate scores?
   - Recommendation: For v1, `exact_match` returns 0 (no match) or 5 (match). `contains` can return 0 or 5 similarly. `constraint_check` naturally produces intermediate scores. If partial matching is needed later, add a `fuzzy_match` scoring method in v2. The 0-5 granularity is most useful for `constraint_check`.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest 4.1.2 |
| Config file | vitest.config.ts |
| Quick run command | `npx vitest run --reporter=verbose` |
| Full suite command | `npx vitest run` |

### Phase Requirements to Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| TASK-01 | 12-16 tasks load across 4 categories | unit | `npx vitest run src/tasks/__tests__/loader.test.ts -x` | Wave 0 |
| TASK-02 | Each task has prompt, category, expected output, scoring method | unit | `npx vitest run src/tasks/__tests__/schema.test.ts -x` | Wave 0 |
| TASK-03 | Task YAML files are parseable and self-documenting | unit | `npx vitest run src/tasks/__tests__/loader.test.ts -x` | Wave 0 |
| TASK-04 | `llm-bench tasks` lists tasks in table | unit | `npx vitest run src/cli/__tests__/tasks.test.ts -x` | Wave 0 |
| SCOR-01 | Deterministic scoring (exact, contains, regex) | unit | `npx vitest run src/scoring/__tests__/ -x` | Wave 0 |
| SCOR-02 | Constraint verification scoring | unit | `npx vitest run src/scoring/__tests__/constraint-check.test.ts -x` | Wave 0 |
| SCOR-03 | Result includes score, response, method, pass/fail | unit | `npx vitest run src/scoring/__tests__/engine.test.ts -x` | Wave 0 |
| SCOR-04 | Scoring transparency (expected vs actual visible) | unit | `npx vitest run src/scoring/__tests__/engine.test.ts -x` | Wave 0 |

### Sampling Rate
- **Per task commit:** `npx vitest run --reporter=verbose`
- **Per wave merge:** `npx vitest run`
- **Phase gate:** Full suite green before /gsd-verify-work

### Wave 0 Gaps
- [ ] `src/tasks/__tests__/schema.test.ts` -- covers TASK-02
- [ ] `src/tasks/__tests__/loader.test.ts` -- covers TASK-01, TASK-03
- [ ] `src/cli/__tests__/tasks.test.ts` -- covers TASK-04
- [ ] `src/scoring/__tests__/engine.test.ts` -- covers SCOR-01, SCOR-03, SCOR-04
- [ ] `src/scoring/__tests__/exact-match.test.ts` -- covers SCOR-01
- [ ] `src/scoring/__tests__/contains.test.ts` -- covers SCOR-01
- [ ] `src/scoring/__tests__/regex.test.ts` -- covers SCOR-01
- [ ] `src/scoring/__tests__/constraint-check.test.ts` -- covers SCOR-02

## Security Domain

This phase handles user-defined regex patterns and file system reads. Minimal attack surface but worth noting.

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no | N/A |
| V3 Session Management | no | N/A |
| V4 Access Control | no | N/A |
| V5 Input Validation | yes | Zod schema validation on all YAML input; RegExp compilation in try/catch |
| V6 Cryptography | no | N/A |

### Known Threat Patterns

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| ReDoS via malicious regex pattern | Denial of Service | Wrap `new RegExp(pattern)` in try/catch; consider timeout for regex execution on large responses |
| Path traversal in task file loading | Information Disclosure | Use `readdirSync` on fixed known directory; never accept user-supplied file paths for task loading |

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js | Runtime | Yes | 24.14.1 | -- |
| yaml (npm) | YAML parsing | Yes | 2.8.3 | -- |
| zod (npm) | Schema validation | Yes | 4.3.6 | -- |
| chalk (npm) | CLI colors | Yes | 5.6.2 | -- |
| cli-table3 (npm) | Table output | Yes | 0.6.5 | -- |

No missing dependencies. All packages already installed from Phase 1.

## Sources

### Primary (HIGH confidence)
- Project `package.json` -- verified all dependency versions
- Project source files -- verified existing patterns (config loader, models command, DB schema, types)
- `vitest.config.ts` -- confirmed test infrastructure
- Phase 1 and Phase 2 CONTEXT.md -- locked decisions

### Secondary (MEDIUM confidence)
- Zod discriminated union documentation -- standard API, well-documented [VERIFIED: working Zod 4 in project]
- Node.js `Map.groupBy` -- verified via `node --version` showing v24.14.1 which supports it

### Tertiary (LOW confidence)
- None

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH -- all packages already installed and verified in package.json
- Architecture: HIGH -- patterns directly extend established Phase 1 patterns (config loader, models command, Zod schema)
- Pitfalls: HIGH -- identified from direct codebase analysis (tsup bundling, YAML escaping, Zod errors)

**Research date:** 2026-04-05
**Valid until:** 2026-05-05 (stable -- no moving targets, all dependencies locked)
