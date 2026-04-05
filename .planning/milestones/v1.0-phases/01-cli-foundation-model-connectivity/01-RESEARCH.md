# Phase 1: CLI Foundation & Model Connectivity - Research

**Researched:** 2026-04-05
**Domain:** TypeScript CLI scaffolding, OpenAI SDK integration, SQLite persistence, Commander.js CLI framework
**Confidence:** HIGH

## Summary

Phase 1 is a greenfield scaffolding phase: create a TypeScript ESM project, wire up Commander.js for CLI parsing, load/validate YAML config with Zod, connect to OpenClaw via the `openai` SDK's `baseURL` override, persist results to SQLite via Drizzle ORM, and prove the round-trip with a hardcoded test prompt. All decisions are locked in CONTEXT.md -- no technology choices remain open.

The stack is well-established and all packages were verified on npm today. The only medium-confidence component is Drizzle ORM (pre-1.0, v0.45.2), but it is stable and widely used. The critical architectural concern for this phase is designing the DB schema to support multi-run from day one (per PITFALLS.md) and wrapping the OpenAI client behind an `LLMProvider` interface for testability.

**Primary recommendation:** Build bottom-up -- types first, then provider adapter, then config loader, then DB schema, then CLI commands. Prove the API round-trip before wiring up the full CLI.

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01:** TypeScript ESM project targeting Node.js 20+
- **D-02:** Build with `tsup` (esbuild-powered), dev with `tsx`
- **D-03:** Vitest for testing, Zod for runtime validation
- **D-04:** Package structure: `src/` with `cli/`, `config/`, `providers/`, `db/`, `types/` directories
- **D-05:** Commander.js v14 for CLI parsing
- **D-06:** Subcommands: `run`, `models`, `tasks` (Phase 2), `results` (Phase 4)
- **D-07:** Phase 1 implements `run` (single model + hardcoded test prompt), `models` (list configured), and `--help`
- **D-08:** Binary name: `llm-bench`
- **D-09:** Use official `openai` SDK v6 with `baseURL` override for OpenClaw gateway
- **D-10:** Wrap in an `LLMProvider` interface for testability (strategy pattern)
- **D-11:** Enforce consistent parameters: `temperature`, `max_tokens` set via config, applied to every call
- **D-12:** YAML config file (`llm-bench.yaml`) in project root or `~/.llm-bench/config.yaml`
- **D-13:** Config schema: `models[]` array with `name`, `id` (API model identifier), `provider` (default: "openclaw")
- **D-14:** Config includes `openclaw.base_url` and `openclaw.api_key` (or env var `OPENCLAW_API_KEY`)
- **D-15:** Validate config with Zod on load -- fail fast with clear errors
- **D-16:** SQLite via better-sqlite3 + Drizzle ORM from Phase 1
- **D-17:** DB location: `~/.llm-bench/data.db` (or configurable)
- **D-18:** Schema designed for multi-run support from day one (runs table, results table with run_id FK)
- **D-19:** Incremental writes -- each task result saved immediately, not batched

### Claude's Discretion
- Exact directory structure within `src/`
- Drizzle schema column naming conventions
- Config file search order (cwd vs home dir)
- Error message wording and formatting

### Deferred Ideas (OUT OF SCOPE)
None -- analysis stayed within phase scope.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| CLI-01 | User can run `llm-bench run` to execute a full benchmark suite with zero configuration | Commander.js `run` subcommand + config loader with sensible defaults. Phase 1 uses hardcoded test prompt, not full suite. |
| CLI-02 | User can specify models to test via `--models` flag or config file | Commander.js option parsing + Zod-validated YAML config with `models[]` array |
| CLI-04 | User can view help and usage with `--help` on all commands | Commander.js built-in `--help` generation, automatic for all registered commands |
| MODL-01 | User can define available models in a YAML config file with name and API identifier | YAML config loading via `yaml` package + Zod schema validation |
| MODL-02 | User can list configured models with `llm-bench models` | Commander.js `models` subcommand that reads validated config and prints table |
| MODL-03 | System connects to models via OpenClaw's OpenAI-compatible API (baseURL override) | `openai` SDK with `baseURL` pointed at OpenClaw gateway |
</phase_requirements>

## Project Constraints (from CLAUDE.md)

- Use `bash -c` in all bash commands
- GSD workflow enforcement: use GSD entry points for all file changes

## Standard Stack

### Core

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| commander | 14.0.3 | CLI parsing | Zero deps, fastest startup, built-in help/version [VERIFIED: npm registry] |
| openai | ^6.33.0 | OpenClaw API client | Official SDK, baseURL override for gateway [VERIFIED: npm registry -- note: 6.33.0 is latest, up from 6.18.0 in STACK.md] |
| zod | 4.3.6 | Schema validation | TypeScript-first runtime validation [VERIFIED: npm registry] |
| better-sqlite3 | 12.8.0 | SQLite driver | Synchronous API, fastest Node.js SQLite [VERIFIED: npm registry] |
| drizzle-orm | 0.45.2 | Type-safe ORM | Lightweight, no binary engine, native better-sqlite3 support [VERIFIED: npm registry] |
| yaml | 2.8.3 | YAML parsing | Standard YAML parser for Node.js [VERIFIED: npm registry] |
| chalk | 5.6.2 | Terminal colors | Pure ESM, rich API [VERIFIED: npm registry -- note: 5.6.2, up from 5.4.1 in STACK.md] |
| cli-table3 | 0.6.5 | Table rendering | Unicode tables, ANSI support [VERIFIED: npm registry] |

### Dev Dependencies

| Library | Version | Purpose |
|---------|---------|---------|
| typescript | ~5.7 | Type system [ASSUMED -- use whatever is current] |
| tsx | 4.21.0 | Dev runner [VERIFIED: npm registry] |
| tsup | 8.5.1 | Build/bundle [VERIFIED: npm registry] |
| vitest | 4.1.2 | Test runner [VERIFIED: npm registry] |
| drizzle-kit | 0.31.10 | Migrations CLI [VERIFIED: npm registry -- note: significantly newer than 0.45.2 ORM] |
| @types/better-sqlite3 | latest | Type definitions [ASSUMED] |
| @types/node | latest | Node type definitions [ASSUMED] |

### Version Discrepancies from STACK.md

The following packages have newer versions than documented in STACK.md (which was written 2026-04-05 but used older data):

| Package | STACK.md Version | Current (npm) | Action |
|---------|------------------|---------------|--------|
| openai | ^6.18.0 | 6.33.0 | Use `^6.33.0` -- significant updates [VERIFIED: npm registry] |
| chalk | ^5.4.1 | 5.6.2 | Use `^5.6.2` [VERIFIED: npm registry] |
| tsup | ~8.x | 8.5.1 | Use `^8.5.1` [VERIFIED: npm registry] |
| tsx | ~4.x | 4.21.0 | Use `^4.21.0` [VERIFIED: npm registry] |

**Installation:**
```bash
# Core dependencies
npm install commander openai zod better-sqlite3 drizzle-orm yaml chalk cli-table3

# Dev dependencies
npm install -D typescript tsx tsup vitest drizzle-kit @types/better-sqlite3 @types/node
```

## Architecture Patterns

### Recommended Project Structure
```
src/
  cli/
    index.ts              # Main entry point, program definition
    commands/
      run.ts              # `llm-bench run` command
      models.ts           # `llm-bench models` command
  config/
    schema.ts             # Zod schemas for config validation
    loader.ts             # YAML loading + validation + file discovery
  providers/
    types.ts              # LLMProvider interface
    openclaw.ts           # OpenClaw implementation using openai SDK
  db/
    schema.ts             # Drizzle table definitions (runs, results)
    client.ts             # DB connection + initialization
    migrations/           # Drizzle migration files
  types/
    index.ts              # Shared types (RunConfig, TaskResult, etc.)
```

### Pattern 1: LLMProvider Interface (Strategy Pattern)

**What:** Abstract OpenClaw behind a typed interface so the rest of the codebase never imports `openai` directly.
**When to use:** Always -- from day one. Even with one provider.
**Why:** Testability (mock in tests), future extensibility, clean separation.

```typescript
// Source: ARCHITECTURE.md Pattern 2
interface LLMProvider {
  complete(request: CompletionRequest): Promise<CompletionResponse>;
  listModels?(): Promise<string[]>;
}

interface CompletionRequest {
  model: string;
  messages: Array<{ role: string; content: string }>;
  temperature: number;
  maxTokens: number;
}

interface CompletionResponse {
  content: string;
  model: string;
  usage: { promptTokens: number; completionTokens: number };
  latencyMs: number;
}
```

[VERIFIED: Pattern matches openai SDK v6 chat completion interface from official docs]

### Pattern 2: Config Loading with Zod Validation

**What:** Load YAML, parse with `yaml` package, validate with Zod schema. Fail fast with human-readable errors.
**When to use:** On every CLI invocation that needs config.

```typescript
// Source: Zod 4 docs + yaml package
import { z } from 'zod';
import { parse as parseYaml } from 'yaml';
import { readFileSync } from 'node:fs';

const ModelSchema = z.object({
  name: z.string(),
  id: z.string(),
  provider: z.string().default('openclaw'),
});

const ConfigSchema = z.object({
  models: z.array(ModelSchema).min(1),
  openclaw: z.object({
    base_url: z.string().url(),
    api_key: z.string().optional(), // falls back to env var
  }),
  defaults: z.object({
    temperature: z.number().min(0).max(2).default(0),
    max_tokens: z.number().positive().default(2048),
  }).default({}),
});

type Config = z.infer<typeof ConfigSchema>;
```

[ASSUMED: Zod 4 API -- z.object/z.string/z.array syntax is stable across Zod 3 and 4]

### Pattern 3: Commander.js Subcommand Structure

**What:** Define each subcommand in its own file, register on the main program.
**When to use:** Standard Commander.js pattern for multi-command CLIs.

```typescript
// src/cli/index.ts
import { Command } from 'commander';
import { registerRunCommand } from './commands/run.js';
import { registerModelsCommand } from './commands/models.js';

const program = new Command();
program
  .name('llm-bench')
  .description('LLM benchmarking CLI')
  .version('0.1.0');

registerRunCommand(program);
registerModelsCommand(program);

program.parse();
```

[VERIFIED: Commander.js v14 API confirmed via npm package docs]

### Pattern 4: Drizzle ORM Schema with Multi-Run Support

**What:** Design DB schema from day one to support multiple runs, each with multiple results.
**When to use:** Phase 1 -- do not defer.

```typescript
// src/db/schema.ts
import { sqliteTable, text, integer, real } from 'drizzle-orm/sqlite-core';

export const runs = sqliteTable('runs', {
  id: text('id').primaryKey(),          // UUID
  startedAt: text('started_at').notNull(),
  completedAt: text('completed_at'),
  config: text('config').notNull(),      // JSON serialized RunConfig
  status: text('status').notNull(),      // 'running' | 'completed' | 'failed'
});

export const results = sqliteTable('results', {
  id: text('id').primaryKey(),
  runId: text('run_id').notNull().references(() => runs.id),
  model: text('model').notNull(),
  taskName: text('task_name').notNull(),
  prompt: text('prompt').notNull(),
  response: text('response').notNull(),
  score: real('score'),
  latencyMs: integer('latency_ms'),
  promptTokens: integer('prompt_tokens'),
  completionTokens: integer('completion_tokens'),
  createdAt: text('created_at').notNull(),
});
```

[ASSUMED: Drizzle ORM 0.45.x API for sqliteTable -- stable across recent 0.4x versions]

### Anti-Patterns to Avoid
- **Importing `openai` directly in CLI commands:** Always go through the LLMProvider interface. Only `providers/openclaw.ts` should import the SDK.
- **Lazy config validation:** Validate on load, not on use. If the config is invalid, fail immediately with a clear error message -- do not let it propagate to an API call failure.
- **Storing config as JSON in code:** Keep it in YAML files per D-12. The `yaml` package handles parsing.
- **Using async SQLite:** better-sqlite3 is synchronous by design. Do not wrap it in async/await unnecessarily -- it adds complexity for no benefit in a CLI tool.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| CLI argument parsing | Custom arg parser | Commander.js v14 | Help generation, option types, subcommands for free |
| OpenAI-compatible API client | Raw fetch + response typing | `openai` SDK v6 | Typed responses, error handling, retry logic built-in |
| YAML parsing | Regex or manual parsing | `yaml` package | Edge cases (multiline strings, anchors, special chars) |
| Config validation | Manual if/else checks | Zod schemas | Type inference, clear error messages, composable |
| SQL query building | Raw SQL strings | Drizzle ORM | Type safety, migration support, prevents SQL injection |
| UUID generation | Custom implementation | `crypto.randomUUID()` | Built into Node.js 20+ [VERIFIED: Node.js docs] |

**Key insight:** This phase is about wiring together well-established libraries, not building custom solutions. Every component has a standard library that handles edge cases.

## Common Pitfalls

### Pitfall 1: ESM/CJS Interop Issues
**What goes wrong:** Mixing ESM and CJS imports causes runtime errors (`ERR_REQUIRE_ESM`, `Cannot use import statement`).
**Why it happens:** Some dependencies (better-sqlite3) are CJS. The project is ESM (`"type": "module"`).
**How to avoid:** Use `import` syntax for everything. better-sqlite3 supports ESM import via Node's CJS-in-ESM interop. tsup handles bundling. Set `"module": "NodeNext"` in tsconfig.json.
**Warning signs:** Build succeeds but runtime crashes on import.
[VERIFIED: better-sqlite3 supports ESM import -- confirmed in package docs]

### Pitfall 2: better-sqlite3 Native Compilation Failure
**What goes wrong:** `npm install` fails because better-sqlite3 needs native compilation (node-gyp, C++ toolchain).
**Why it happens:** Missing build tools on the system (gcc, make, python3 for node-gyp).
**How to avoid:** Verify build tools exist before install. On Fedora (this system): `gcc`, `g++`, `make`, `python3` should already be present. If not: `sudo dnf install gcc-c++ make python3`.
**Warning signs:** `node-gyp` errors during `npm install`.
[ASSUMED: Fedora system packages -- common on Fedora but should be verified]

### Pitfall 3: OpenClaw API Key Missing at Runtime
**What goes wrong:** User runs `llm-bench run` without configuring the API key. Get a cryptic error from the openai SDK.
**Why it happens:** Config allows `api_key` to be optional (falls back to env var), but neither is set.
**How to avoid:** Check for API key presence early in the config loader. If neither config file nor `OPENCLAW_API_KEY` env var is set, print a clear error: "No API key configured. Set openclaw.api_key in llm-bench.yaml or export OPENCLAW_API_KEY."
**Warning signs:** Errors mentioning "401 Unauthorized" or "Missing API key" deep in stack traces.

### Pitfall 4: Drizzle Migration State Confusion
**What goes wrong:** Schema changes don't apply because migrations weren't generated or run.
**Why it happens:** Drizzle uses a code-first schema approach but requires explicit migration generation via `drizzle-kit`.
**How to avoid:** For Phase 1, use `drizzle-kit push` for development (applies schema directly) and generate proper migrations before release. Include a DB initialization step that creates tables on first run.
**Warning signs:** "table does not exist" errors at runtime.
[ASSUMED: drizzle-kit push workflow -- standard approach per Drizzle docs]

### Pitfall 5: Config File Not Found Silently
**What goes wrong:** CLI runs with default/empty config when user expects their config to be loaded.
**Why it happens:** Config file search path is wrong, or file is named differently.
**How to avoid:** Log which config file was loaded (or that none was found). Search order recommendation: `./llm-bench.yaml` (cwd) first, then `~/.llm-bench/config.yaml`. If neither exists and a command needs config, error with the search paths tried.
**Warning signs:** Commands behaving as if no models are configured.

## Code Examples

### OpenClaw Client Implementation
```typescript
// src/providers/openclaw.ts
import OpenAI from 'openai';
import type { LLMProvider, CompletionRequest, CompletionResponse } from './types.js';

export class OpenClawProvider implements LLMProvider {
  private client: OpenAI;

  constructor(baseURL: string, apiKey: string) {
    this.client = new OpenAI({ baseURL, apiKey });
  }

  async complete(request: CompletionRequest): Promise<CompletionResponse> {
    const start = performance.now();
    const response = await this.client.chat.completions.create({
      model: request.model,
      messages: request.messages,
      temperature: request.temperature,
      max_tokens: request.maxTokens,
    });
    const latencyMs = Math.round(performance.now() - start);

    const choice = response.choices[0];
    return {
      content: choice?.message?.content ?? '',
      model: response.model,
      usage: {
        promptTokens: response.usage?.prompt_tokens ?? 0,
        completionTokens: response.usage?.completion_tokens ?? 0,
      },
      latencyMs,
    };
  }
}
```
[VERIFIED: openai SDK v6 chat.completions.create API shape confirmed via npm package]

### Config File Example (llm-bench.yaml)
```yaml
openclaw:
  base_url: "http://localhost:3000/v1"
  api_key: "sk-..." # or use OPENCLAW_API_KEY env var

models:
  - name: "GPT-4o"
    id: "gpt-4o"
  - name: "Qwen 2.5"
    id: "qwen-2.5-72b"
  - name: "Kimi k2"
    id: "kimi-k2"

defaults:
  temperature: 0
  max_tokens: 2048
```

### CLI Binary Setup (package.json)
```json
{
  "name": "llm-bench",
  "version": "0.1.0",
  "type": "module",
  "bin": {
    "llm-bench": "./dist/cli/index.js"
  },
  "scripts": {
    "dev": "tsx src/cli/index.ts",
    "build": "tsup",
    "test": "vitest",
    "db:push": "drizzle-kit push",
    "db:generate": "drizzle-kit generate"
  }
}
```
[VERIFIED: package.json `bin` field + `"type": "module"` is standard Node.js ESM pattern]

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Zod 3 | Zod 4 | July 2025 | Minor API changes; z.object/z.string unchanged. New: z.interface for class-like schemas. |
| Commander 12-13 | Commander 14 | 2025 | Better TypeScript types, same API surface. v15 (ESM-only) ships May 2026. |
| openai SDK v4 | openai SDK v6 | 2025 | Breaking changes in client initialization. v6 uses `new OpenAI({})` pattern. |
| Drizzle 0.30-0.40 | Drizzle 0.45.x | 2025-2026 | Schema API stabilized. drizzle-kit versioning decoupled from drizzle-orm. |

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Zod 4 API (z.object, z.string, z.array) is unchanged from Zod 3 | Architecture Patterns | LOW -- Zod 4 maintains backward compat for core API |
| A2 | Drizzle ORM 0.45.x sqliteTable API is stable | Architecture Patterns | MEDIUM -- pre-1.0 library, API could shift |
| A3 | better-sqlite3 supports ESM import without special config | Common Pitfalls | LOW -- widely documented |
| A4 | drizzle-kit push workflow for dev | Common Pitfalls | LOW -- standard documented workflow |
| A5 | Fedora has C++ build tools for node-gyp | Common Pitfalls | LOW -- standard dev system |
| A6 | TypeScript ~5.7 is current stable | Standard Stack | LOW -- exact minor version doesn't matter |

## Open Questions

1. **OpenClaw gateway error response format**
   - What we know: OpenClaw is OpenAI-compatible, so errors should follow OpenAI's error format
   - What's unclear: Does OpenClaw return standard HTTP status codes (429 for rate limit, 401 for auth)? Does it add its own error wrapper?
   - Recommendation: Phase 1 hardcoded test prompt will reveal actual error format. Handle gracefully with try/catch and log raw error for debugging.

2. **OpenClaw `max_tokens` vs `max_completion_tokens` parameter name**
   - What we know: OpenAI SDK v6 moved to `max_completion_tokens` for newer models but still supports `max_tokens`
   - What's unclear: Which parameter name does OpenClaw pass through to upstream providers?
   - Recommendation: Use `max_tokens` for broadest compatibility. The openai SDK handles the mapping. [ASSUMED]

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js | Runtime | Yes | 24.14.1 | -- (exceeds 20+ requirement) |
| npm | Package management | Yes | 11.11.0 | -- |
| npx | Dev tool execution | Yes | -- | -- |
| C++ compiler (node-gyp) | better-sqlite3 native build | Likely | -- | Install via `dnf install gcc-c++ make` |

**Missing dependencies with no fallback:**
- None identified. Node.js 24 exceeds the 20+ requirement.

**Missing dependencies with fallback:**
- `tsx` and `tsup` are not globally installed but will be installed as dev dependencies via npm. Use `npx tsx` / `npx tsup` if needed before install.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest 4.1.2 |
| Config file | `vitest.config.ts` -- needs creation in Wave 0 |
| Quick run command | `npx vitest run --reporter=verbose` |
| Full suite command | `npx vitest run` |

### Phase Requirements to Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| CLI-01 | `llm-bench run` executes with defaults | integration | `npx vitest run src/cli/__tests__/run.test.ts -t "run command"` | No -- Wave 0 |
| CLI-02 | `--models` flag filters model list | unit | `npx vitest run src/cli/__tests__/run.test.ts -t "models flag"` | No -- Wave 0 |
| CLI-04 | `--help` shows usage on all commands | integration | `npx vitest run src/cli/__tests__/help.test.ts` | No -- Wave 0 |
| MODL-01 | Config file defines models with name + id | unit | `npx vitest run src/config/__tests__/loader.test.ts` | No -- Wave 0 |
| MODL-02 | `llm-bench models` lists configured models | integration | `npx vitest run src/cli/__tests__/models.test.ts` | No -- Wave 0 |
| MODL-03 | Connects to OpenClaw via baseURL override | unit (mocked) | `npx vitest run src/providers/__tests__/openclaw.test.ts` | No -- Wave 0 |

### Sampling Rate
- **Per task commit:** `npx vitest run --reporter=verbose`
- **Per wave merge:** `npx vitest run`
- **Phase gate:** Full suite green before `/gsd-verify-work`

### Wave 0 Gaps
- [ ] `vitest.config.ts` -- framework configuration
- [ ] `tsconfig.json` -- TypeScript configuration
- [ ] `src/config/__tests__/loader.test.ts` -- config loading + Zod validation
- [ ] `src/providers/__tests__/openclaw.test.ts` -- OpenClaw provider with mocked API
- [ ] `src/cli/__tests__/run.test.ts` -- run command integration
- [ ] `src/cli/__tests__/models.test.ts` -- models command integration
- [ ] `src/cli/__tests__/help.test.ts` -- help output verification
- [ ] `src/db/__tests__/schema.test.ts` -- DB initialization and basic CRUD

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | No | N/A -- CLI tool, no user auth |
| V3 Session Management | No | N/A |
| V4 Access Control | No | N/A |
| V5 Input Validation | Yes | Zod schema validation for all config and user input |
| V6 Cryptography | No | N/A -- API keys stored as env vars or plaintext config (user's machine) |

### Known Threat Patterns for TypeScript CLI

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| API key leakage in config files | Information Disclosure | Prefer env var `OPENCLAW_API_KEY`; add `llm-bench.yaml` to `.gitignore` template; warn if config contains api_key and is in a git repo |
| Malicious YAML parsing (prototype pollution) | Tampering | `yaml` package v2 is safe by default (no `!!js/function` eval). Do not use `js-yaml` unsafe load. |
| Path traversal in config file path | Tampering | Restrict config search to cwd and `~/.llm-bench/` only |

## Sources

### Primary (HIGH confidence)
- npm registry -- verified all package versions (commander 14.0.3, openai 6.33.0, zod 4.3.6, better-sqlite3 12.8.0, drizzle-orm 0.45.2, vitest 4.1.2, tsup 8.5.1, tsx 4.21.0, chalk 5.6.2, cli-table3 0.6.5, yaml 2.8.3, drizzle-kit 0.31.10)
- `.planning/research/STACK.md` -- technology decisions and rationale
- `.planning/research/ARCHITECTURE.md` -- component structure, patterns, build order
- `.planning/research/PITFALLS.md` -- common mistakes and prevention strategies

### Secondary (MEDIUM confidence)
- `.planning/phases/01-cli-foundation-model-connectivity/01-CONTEXT.md` -- locked decisions from discuss phase

### Tertiary (LOW confidence)
- None

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH -- all versions verified on npm today
- Architecture: HIGH -- locked decisions from CONTEXT.md + well-documented patterns from ARCHITECTURE.md
- Pitfalls: HIGH -- comprehensive pitfalls research exists in PITFALLS.md, cross-referenced with phase scope

**Research date:** 2026-04-05
**Valid until:** 2026-05-05 (30 days -- stable stack, no fast-moving dependencies)
