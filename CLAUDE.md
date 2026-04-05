<!-- GSD:project-start source:PROJECT.md -->
## Project

**LLM Benchmark CLI**

A CLI application that runs a standardized suite of tasks against multiple LLM models via OpenClaw (open-source LLM gateway) to produce comparative benchmark results. It helps the user decide which model to use as a replacement now that Claude is reducing third-party support, by testing models like GPT, Kimi, Xiaomi MiMo, Qwen, GLM, and others through a consistent evaluation framework.

**Core Value:** Produce clear, comparable benchmark results across multiple LLM models so the user can make an informed decision about which model to use in OpenClaw.

### Constraints

- **API**: Must work through OpenClaw's API gateway — no direct provider integrations
- **Language**: CLI application (language TBD by research phase)
- **Environment**: Must run locally from terminal
<!-- GSD:project-end -->

<!-- GSD:stack-start source:research/STACK.md -->
## Technology Stack

## Language Decision: TypeScript (Node.js)
- **OpenClaw uses an OpenAI-compatible API.** The `openai` npm SDK (v6.18.0) is the most mature, actively maintained client for this protocol. Python's openai SDK is comparable, but Go has no official SDK -- you'd hand-roll HTTP calls.
- **Rapid prototyping with type safety.** This is a developer tool, not a high-throughput service. TypeScript gives you the DX benefits of static typing and autocompletion without Go's boilerplate or Python's runtime type ambiguity.
- **ESM ecosystem is mature.** Node.js 20+ has stable ESM support. The entire modern toolchain (Vitest, tsup, Commander 14, Zod 4) works natively with ESM TypeScript.
- **Single ecosystem for CLI + HTTP + data.** No need to bridge language boundaries. Commander for CLI parsing, native fetch for HTTP, better-sqlite3 for persistence -- all TypeScript-native.
## Recommended Stack
### Runtime & Build
| Technology | Version | Purpose | Why |
|------------|---------|---------|-----|
| Node.js | >= 20 LTS | Runtime | LTS with stable ESM, native fetch, required by Commander 14 |
| TypeScript | ~5.7 | Type system | Current stable, excellent inference, strict mode |
| tsup | ~8.x | Build/bundle | Zero-config esbuild-powered bundler; produces ESM output for CLI distribution |
| tsx | ~4.x | Dev runner | Run .ts files directly during development without compilation step |
### CLI Framework
| Technology | Version | Purpose | Why |
|------------|---------|---------|-----|
| Commander.js | ^14.0.3 | CLI parsing | 500M+ weekly downloads, fastest startup (18-25ms), zero dependencies, excellent TypeScript types. Commander 15 (ESM-only) ships May 2026; v14 gets security updates until May 2027. |
### HTTP Client / LLM Integration
| Technology | Version | Purpose | Why |
|------------|---------|---------|-----|
| openai | ^6.18.0 | OpenClaw API client | Official OpenAI TypeScript SDK; OpenClaw exposes an OpenAI-compatible API, so this SDK works directly by pointing `baseURL` at the OpenClaw gateway. Handles streaming, retries, types for all endpoints. |
### Validation & Configuration
| Technology | Version | Purpose | Why |
|------------|---------|---------|-----|
| Zod | ^4.3.6 | Schema validation | TypeScript-first, runtime validation for config files, API responses, benchmark task definitions. Zod 4 (released July 2025) is the current stable. |
### Data Persistence
| Technology | Version | Purpose | Why |
|------------|---------|---------|-----|
| better-sqlite3 | ^12.8.0 | SQLite driver | Synchronous API (perfect for CLI -- no async overhead for simple reads/writes), fastest SQLite driver for Node.js, zero external dependencies beyond the native addon. |
| drizzle-orm | ^0.45.2 | ORM/query builder | Type-safe SQL queries, lightweight (no Prisma-style engine binary), native better-sqlite3 integration. Migration support via drizzle-kit. |
| drizzle-kit | latest | Migrations | CLI tool for generating and running schema migrations. |
### Output Formatting
| Technology | Version | Purpose | Why |
|------------|---------|---------|-----|
| chalk | ^5.4.1 | Terminal colors | Pure ESM (our project is ESM). Adds color to scores, pass/fail indicators, headers. |
| cli-table3 | ^0.6.x | Table rendering | Unicode tables with column alignment, cell spanning, ANSI color support. Battle-tested, actively maintained. |
### Testing
| Technology | Version | Purpose | Why |
|------------|---------|---------|-----|
| Vitest | ^4.1.2 | Test runner | Native ESM + TypeScript support out of the box, 17M weekly downloads, fastest modern test runner. No configuration needed for TS projects. |
### Development Tools
| Technology | Version | Purpose | Why |
|------------|---------|---------|-----|
| ESLint | ^9.x | Linting | Flat config format (eslint.config.js), typescript-eslint for type-aware rules |
| typescript-eslint | ^8.x | TS linting | Type-checked linting rules catch real bugs |
| Prettier | ^3.x | Formatting | Consistent code style, no debates |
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
## Installation
# Core dependencies
# Dev dependencies
# Type definitions
## Key Configuration Notes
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
<!-- GSD:stack-end -->

<!-- GSD:conventions-start source:CONVENTIONS.md -->
## Conventions

Conventions not yet established. Will populate as patterns emerge during development.
<!-- GSD:conventions-end -->

<!-- GSD:architecture-start source:ARCHITECTURE.md -->
## Architecture

Architecture not yet mapped. Follow existing patterns found in the codebase.
<!-- GSD:architecture-end -->

<!-- GSD:skills-start source:skills/ -->
## Project Skills

No project skills found. Add skills to any of: `.claude/skills/`, `.agents/skills/`, `.cursor/skills/`, or `.github/skills/` with a `SKILL.md` index file.
<!-- GSD:skills-end -->

<!-- GSD:workflow-start source:GSD defaults -->
## GSD Workflow Enforcement

Before using Edit, Write, or other file-changing tools, start work through a GSD command so planning artifacts and execution context stay in sync.

Use these entry points:
- `/gsd-quick` for small fixes, doc updates, and ad-hoc tasks
- `/gsd-debug` for investigation and bug fixing
- `/gsd-execute-phase` for planned phase work

Do not make direct repo edits outside a GSD workflow unless the user explicitly asks to bypass it.
<!-- GSD:workflow-end -->



<!-- GSD:profile-start -->
## Developer Profile

> Profile not yet configured. Run `/gsd-profile-user` to generate your developer profile.
> This section is managed by `generate-claude-profile` -- do not edit manually.
<!-- GSD:profile-end -->
