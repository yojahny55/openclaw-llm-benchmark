---
phase: 01-cli-foundation-model-connectivity
plan: 02
subsystem: providers, db, cli
tags: [openai-sdk, sqlite, drizzle-orm, commander, cli-table3, tdd]

requires:
  - 01-01 (project scaffold, types, config loader)
provides:
  - LLMProvider interface and OpenClaw implementation wrapping openai SDK
  - SQLite schema with runs and results tables (multi-run FK design)
  - Singleton DB client with WAL mode and foreign key enforcement
  - CLI entry point with run and models subcommands
  - Incremental result persistence on each model completion
affects: [02-01, benchmark-tasks, results-display]

tech-stack:
  added: []
  patterns: [OpenAI SDK baseURL override for OpenClaw gateway, Drizzle raw SQL table creation for dev, Commander.js subcommand registration pattern, crypto.randomUUID for run/result IDs]

key-files:
  created:
    - src/providers/types.ts
    - src/providers/openclaw.ts
    - src/providers/__tests__/openclaw.test.ts
    - src/db/schema.ts
    - src/db/client.ts
    - src/db/__tests__/client.test.ts
    - src/cli/index.ts
    - src/cli/commands/run.ts
    - src/cli/commands/models.ts
    - src/cli/__tests__/models.test.ts
    - src/cli/__tests__/run.test.ts
    - drizzle.config.ts
  modified: []

key-decisions:
  - "OpenClawProvider wraps errors with model name prefix for debuggability: [model] error message"
  - "DB uses raw SQL CREATE TABLE IF NOT EXISTS for dev simplicity; drizzle-kit available for production migrations"
  - "Run command uses hardcoded test prompt for Phase 1 API round-trip proof; full benchmark suite deferred to Phase 2"
  - "API key never logged or included in error output (threat mitigation T-02-01)"

patterns-established:
  - "Provider pattern: LLMProvider interface with single complete() method, OpenClawProvider as sole openai SDK consumer"
  - "DB singleton: getDb() returns cached instance, resetDb() for test isolation"
  - "CLI registration: registerXCommand(program) pattern for modular subcommand setup"
  - "Test mocking: class-based vi.mock for constructor-heavy dependencies (OpenAI), vi.fn() for simpler mocks"

requirements-completed: [CLI-01, CLI-02, CLI-04, MODL-02, MODL-03]

duration: 4min
completed: 2026-04-05
---

# Phase 01 Plan 02: LLM Provider, Database & CLI Commands Summary

**OpenClaw provider wrapping openai SDK with baseURL override, SQLite persistence via Drizzle with multi-run schema, and Commander.js CLI with run and models subcommands -- 27 tests passing across 5 test files**

## Performance

- **Duration:** 4 min
- **Started:** 2026-04-05T17:11:08Z
- **Completed:** 2026-04-05T17:16:00Z
- **Tasks:** 3
- **Files created:** 12

## Accomplishments

- Defined LLMProvider interface with complete() method returning typed CompletionResponse
- Implemented OpenClawProvider that wraps openai SDK with baseURL override for gateway connectivity
- Created Drizzle schema with runs (id, started_at, completed_at, config, status) and results (with run_id FK) tables
- Implemented singleton DB client with WAL journal mode and foreign key enforcement
- Built CLI entry point with Commander.js: `llm-bench --help` shows run and models subcommands
- `models` command loads config and displays formatted table via cli-table3
- `run` command accepts `--models` filter, creates OpenClawProvider, persists results incrementally to SQLite
- Run lifecycle tracking: running -> completed status with UUID run IDs
- Error handling: model name in provider errors, graceful null content/usage handling
- API key is never logged or exposed in error messages (T-02-01)
- All 27 tests passing (6 provider, 5 DB, 9 CLI, 7 config from Plan 01)

## Files Created/Modified

- `src/providers/types.ts` - LLMProvider interface definition
- `src/providers/openclaw.ts` - OpenClaw provider implementation wrapping openai SDK
- `src/providers/__tests__/openclaw.test.ts` - 6 tests for provider with mocked OpenAI client
- `src/db/schema.ts` - Drizzle table definitions for runs and results
- `src/db/client.ts` - DB connection singleton with WAL mode, table creation, reset
- `src/db/__tests__/client.test.ts` - 5 tests with isolated temp databases
- `src/cli/index.ts` - Main CLI entry point with Commander.js
- `src/cli/commands/models.ts` - models subcommand implementation
- `src/cli/commands/run.ts` - run subcommand with --models filter and DB persistence
- `src/cli/__tests__/models.test.ts` - 4 tests for models command
- `src/cli/__tests__/run.test.ts` - 5 tests for run command
- `drizzle.config.ts` - Drizzle Kit configuration for SQLite migrations

## Decisions Made

- **Error wrapping with model name:** OpenClawProvider catches API errors and re-throws with `[model-id] original message` format, making it clear which model failed in multi-model runs.
- **Raw SQL for table creation:** Using `CREATE TABLE IF NOT EXISTS` via `drizzle-orm`'s `sql` template instead of drizzle-kit push for development. drizzle-kit is configured and available for production migration workflows.
- **Hardcoded test prompt:** Phase 1 `run` command uses a fixed "What is 2 + 2?" prompt to prove the API round-trip. Full benchmark task suite is Phase 2 scope.
- **Class-based mock pattern:** Vitest `vi.mock` with actual class definitions instead of `vi.fn().mockImplementation` for constructor-heavy dependencies like OpenAI SDK.

## Deviations from Plan

None - plan executed exactly as written.

## Threat Surface

No new threat surfaces beyond what was documented in the plan's threat model. API key handling follows T-02-01 mitigation (never logged, passed only to OpenAI constructor).

## Self-Check: PASSED

- All 12 created files exist on disk
- All 3 commits verified in git log (8d11b7b, 78a642d, d1d537a)

---
*Phase: 01-cli-foundation-model-connectivity*
*Plan: 02*
*Completed: 2026-04-05*
