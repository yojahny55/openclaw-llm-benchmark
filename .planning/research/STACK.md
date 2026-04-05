# Technology Stack

**Project:** LLM Benchmark CLI
**Researched:** 2026-04-05

## Language Decision: TypeScript (Node.js)

**Why TypeScript over Python or Go:**

- **OpenClaw uses an OpenAI-compatible API.** The `openai` npm SDK (v6.18.0) is the most mature, actively maintained client for this protocol. Python's openai SDK is comparable, but Go has no official SDK -- you'd hand-roll HTTP calls.
- **Rapid prototyping with type safety.** This is a developer tool, not a high-throughput service. TypeScript gives you the DX benefits of static typing and autocompletion without Go's boilerplate or Python's runtime type ambiguity.
- **ESM ecosystem is mature.** Node.js 20+ has stable ESM support. The entire modern toolchain (Vitest, tsup, Commander 14, Zod 4) works natively with ESM TypeScript.
- **Single ecosystem for CLI + HTTP + data.** No need to bridge language boundaries. Commander for CLI parsing, native fetch for HTTP, better-sqlite3 for persistence -- all TypeScript-native.

**Why NOT Python:** Python would work fine for this project. The ML ecosystem advantage is irrelevant here (we're calling APIs, not running models locally). Python's CLI tooling (Click, Typer) is good but the packaging/distribution story is worse than Node.js. The `openai` Python SDK is excellent, but TypeScript's type inference catches more bugs at compile time.

**Why NOT Go:** Overkill for a personal benchmarking tool. The compilation step adds friction during development. No official OpenAI SDK means writing a custom HTTP client layer. Go's strength (performance, single binary) is not needed -- this tool spends 99% of its time waiting for API responses.

**Confidence:** HIGH -- Language choice is well-suited to the project requirements and user's existing workflow.

## Recommended Stack

### Runtime & Build

| Technology | Version | Purpose | Why |
|------------|---------|---------|-----|
| Node.js | >= 20 LTS | Runtime | LTS with stable ESM, native fetch, required by Commander 14 |
| TypeScript | ~5.7 | Type system | Current stable, excellent inference, strict mode |
| tsup | ~8.x | Build/bundle | Zero-config esbuild-powered bundler; produces ESM output for CLI distribution |
| tsx | ~4.x | Dev runner | Run .ts files directly during development without compilation step |

**Confidence:** HIGH -- All versions verified via npm/official docs.

### CLI Framework

| Technology | Version | Purpose | Why |
|------------|---------|---------|-----|
| Commander.js | ^14.0.3 | CLI parsing | 500M+ weekly downloads, fastest startup (18-25ms), zero dependencies, excellent TypeScript types. Commander 15 (ESM-only) ships May 2026; v14 gets security updates until May 2027. |

**Why NOT yargs:** Slower startup (35-48ms), heavier API surface. The extra middleware and type coercion features are unnecessary for this project's straightforward command structure.

**Why NOT oclif:** 85-135ms startup, generates scaffolding designed for large enterprise CLIs with plugin systems. Massive overkill for a personal benchmarking tool.

**Why NOT Ink (React-based TUI):** We need batch output (tables, reports), not interactive terminal UIs. Ink adds React as a dependency for no benefit.

**Confidence:** HIGH -- Download stats, startup benchmarks, and API surface verified.

### HTTP Client / LLM Integration

| Technology | Version | Purpose | Why |
|------------|---------|---------|-----|
| openai | ^6.18.0 | OpenClaw API client | Official OpenAI TypeScript SDK; OpenClaw exposes an OpenAI-compatible API, so this SDK works directly by pointing `baseURL` at the OpenClaw gateway. Handles streaming, retries, types for all endpoints. |

**Why NOT raw fetch/axios/undici:** The `openai` SDK already wraps fetch internally, provides typed request/response objects for chat completions, handles error parsing, and supports automatic retries. Writing a raw HTTP client duplicates work the SDK already does.

**Why NOT @ai-sdk/openai-compatible (Vercel AI SDK):** Adds unnecessary abstraction layers designed for streaming UI use cases. The official `openai` package is simpler and more direct for batch benchmarking.

**Configuration approach:**
```typescript
import OpenAI from 'openai';

const client = new OpenAI({
  baseURL: 'http://localhost:PORT/v1', // OpenClaw gateway
  apiKey: process.env.OPENCLAW_API_KEY,
});
```

**Confidence:** HIGH -- OpenClaw's OpenAI-compatible API is documented; the SDK's baseURL override is a standard pattern.

### Validation & Configuration

| Technology | Version | Purpose | Why |
|------------|---------|---------|-----|
| Zod | ^4.3.6 | Schema validation | TypeScript-first, runtime validation for config files, API responses, benchmark task definitions. Zod 4 (released July 2025) is the current stable. |

**Why NOT io-ts or ArkType:** Zod has won the TypeScript validation ecosystem. 30M+ weekly downloads, first-class TypeScript inference, and the standard choice in the modern TS stack.

**Confidence:** HIGH -- Version verified on npm.

### Data Persistence

| Technology | Version | Purpose | Why |
|------------|---------|---------|-----|
| better-sqlite3 | ^12.8.0 | SQLite driver | Synchronous API (perfect for CLI -- no async overhead for simple reads/writes), fastest SQLite driver for Node.js, zero external dependencies beyond the native addon. |
| drizzle-orm | ^0.45.2 | ORM/query builder | Type-safe SQL queries, lightweight (no Prisma-style engine binary), native better-sqlite3 integration. Migration support via drizzle-kit. |
| drizzle-kit | latest | Migrations | CLI tool for generating and running schema migrations. |

**Why SQLite over JSON files:** Benchmark results are relational data (models, tasks, runs, scores). SQL queries make comparison reports trivial. SQLite is zero-config, single-file, and portable.

**Why NOT Prisma:** Prisma requires a binary engine (~15MB), has slower cold starts, and is heavier than needed for a CLI tool's simple schema. Drizzle is SQL-first and lighter.

**Why NOT raw better-sqlite3 without ORM:** Drizzle adds type safety to queries with minimal overhead. The schema-as-code approach means TypeScript catches query errors at compile time.

**Confidence:** MEDIUM -- Drizzle v1.0 is still in beta. The 0.45.x line is stable and production-used, but API changes are possible. Pin versions carefully.

### Output Formatting

| Technology | Version | Purpose | Why |
|------------|---------|---------|-----|
| chalk | ^5.4.1 | Terminal colors | Pure ESM (our project is ESM). Adds color to scores, pass/fail indicators, headers. |
| cli-table3 | ^0.6.x | Table rendering | Unicode tables with column alignment, cell spanning, ANSI color support. Battle-tested, actively maintained. |

**Why chalk 5.x and NOT 4.x:** Our project is ESM-native. Chalk 5 is pure ESM; Chalk 4 is CJS. No reason to use the legacy version.

**Why NOT console-table-printer:** cli-table3 has broader adoption and more flexible styling. console-table-printer is fine but less configurable.

**Confidence:** HIGH -- Both packages verified, widely used, stable APIs.

### Testing

| Technology | Version | Purpose | Why |
|------------|---------|---------|-----|
| Vitest | ^4.1.2 | Test runner | Native ESM + TypeScript support out of the box, 17M weekly downloads, fastest modern test runner. No configuration needed for TS projects. |

**Why NOT Jest:** Jest requires additional configuration for ESM and TypeScript (transform, moduleNameMapper). Vitest works with zero config in a modern TS project. It's faster and has better DX.

**Confidence:** HIGH -- Version verified, widely adopted for new TS projects.

### Development Tools

| Technology | Version | Purpose | Why |
|------------|---------|---------|-----|
| ESLint | ^9.x | Linting | Flat config format (eslint.config.js), typescript-eslint for type-aware rules |
| typescript-eslint | ^8.x | TS linting | Type-checked linting rules catch real bugs |
| Prettier | ^3.x | Formatting | Consistent code style, no debates |

**Confidence:** HIGH -- Standard tooling, stable.

## Alternatives Considered

| Category | Recommended | Alternative | Why Not |
|----------|-------------|-------------|---------|
| Language | TypeScript | Python | No type safety advantage, worse packaging/distribution |
| Language | TypeScript | Go | No official OpenAI SDK, overkill for API-bound tool |
| CLI Framework | Commander.js | yargs | Slower startup, unnecessary complexity |
| CLI Framework | Commander.js | oclif | Enterprise scaffolding overkill |
| HTTP/LLM | openai SDK | Raw fetch | Duplicates typed API client work |
| Database | SQLite + Drizzle | JSON files | No query capability for comparisons |
| Database | Drizzle | Prisma | Binary engine too heavy for CLI |
| Testing | Vitest | Jest | Poor ESM/TS support out of box |
| Colors | chalk 5 | picocolors | picocolors is smaller but chalk has richer API for formatted reports |

## Project Structure

```
llm-benchmark/
  src/
    cli/           # Commander command definitions
    benchmarks/    # Benchmark task definitions and runner
    models/        # OpenClaw/OpenAI client wrapper
    db/            # Drizzle schema, migrations, queries
    reports/       # Output formatting (tables, file export)
    config/        # Zod schemas for configuration
    index.ts       # CLI entry point
  tests/
  drizzle/         # Generated migrations
  tsup.config.ts
  vitest.config.ts
  tsconfig.json
  package.json
```

## Installation

```bash
# Core dependencies
npm install commander openai zod better-sqlite3 drizzle-orm chalk cli-table3

# Dev dependencies
npm install -D typescript tsx tsup vitest @types/better-sqlite3 drizzle-kit eslint @typescript-eslint/eslint-plugin prettier

# Type definitions
npm install -D @types/node
```

## Key Configuration Notes

1. **package.json** must set `"type": "module"` for ESM
2. **tsconfig.json** should use `"module": "NodeNext"` and `"moduleResolution": "NodeNext"`
3. **tsup.config.ts** should target `"node20"` and output format `["esm"]`
4. **Commander 14** is CJS-compatible but works fine when imported via ESM
5. **better-sqlite3** requires native compilation -- will need `node-gyp` and build tools on the system
6. **openai SDK** baseURL must point to OpenClaw gateway, not api.openai.com

## Sources

- Commander.js: https://www.npmjs.com/package/commander (v14.0.3, verified 2026-04-05)
- OpenAI Node SDK: https://www.npmjs.com/package/openai (v6.18.0, verified 2026-04-05)
- Vitest: https://vitest.dev/blog/vitest-4 (v4.1.2, verified 2026-04-05)
- Zod: https://www.npmjs.com/package/zod (v4.3.6, verified 2026-04-05)
- better-sqlite3: https://www.npmjs.com/package/better-sqlite3 (v12.8.0, verified 2026-04-05)
- drizzle-orm: https://www.npmjs.com/package/drizzle-orm (v0.45.2, verified 2026-04-05)
- chalk: https://www.npmjs.com/package/chalk (v5.4.1, verified 2026-04-05)
- cli-table3: https://github.com/cli-table/cli-table3 (v0.6.x, verified 2026-04-05)
- tsup: https://tsup.egoist.dev/ (verified 2026-04-05)
- CLI framework comparison: https://npm-compare.com/commander,oclif,vorpal,yargs
- HTTP client comparison: https://blog.logrocket.com/axios-vs-fetch-2025/
- OpenClaw API compatibility: https://docs.openclaw.ai/gateway/local-models
