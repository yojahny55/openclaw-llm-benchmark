---
phase: 01-cli-foundation-model-connectivity
plan: 01
subsystem: config
tags: [typescript, esm, zod, yaml, vitest, tsup, project-scaffold]

requires: []
provides:
  - TypeScript ESM project with all core and dev dependencies installed
  - Shared type definitions (CompletionRequest, CompletionResponse, RunConfig, TaskResult, ModelConfig)
  - Zod-validated config schema for models[], openclaw settings, and defaults
  - YAML config loader with file discovery, env var API key fallback, and fail-fast errors
  - Vitest test infrastructure with 7 passing tests
affects: [01-02, providers, db, cli]

tech-stack:
  added: [commander@14, openai@6, zod@4, better-sqlite3@12, drizzle-orm@0.45, yaml@2, chalk@5, cli-table3@0.6, typescript@5.7, tsx@4, tsup@8, vitest@4, drizzle-kit@0.31]
  patterns: [ESM-only project, Zod schema validation on load, YAML config with env var fallback, TDD red-green-refactor]

key-files:
  created:
    - package.json
    - tsconfig.json
    - tsup.config.ts
    - vitest.config.ts
    - src/types/index.ts
    - src/config/schema.ts
    - src/config/loader.ts
    - src/config/__tests__/loader.test.ts
    - llm-bench.example.yaml
  modified:
    - .gitignore

key-decisions:
  - "Used explicit default values in Zod .default({temperature: 0, max_tokens: 2048}) due to Zod 4 not propagating inner defaults through outer .default({})"
  - "Config file search order: cwd/llm-bench.yaml first, then ~/.llm-bench/config.yaml"
  - "API key resolution: config file value takes precedence over OPENCLAW_API_KEY env var"

patterns-established:
  - "Config validation: parse YAML, validate with Zod schema, resolve env vars post-validation"
  - "Test pattern: use real temp files with mkdtempSync for config loader tests, no fs mocking"
  - "ESM imports: use .js extensions in import paths for NodeNext module resolution"

requirements-completed: [MODL-01, CLI-04]

duration: 5min
completed: 2026-04-05
---

# Phase 01 Plan 01: Project Scaffold & Config Foundation Summary

**TypeScript ESM project scaffolded with 15 dependencies, shared types, and Zod-validated YAML config loader with env var API key fallback and 7 passing tests**

## Performance

- **Duration:** 5 min
- **Started:** 2026-04-05T17:03:43Z
- **Completed:** 2026-04-05T17:08:50Z
- **Tasks:** 2
- **Files modified:** 11

## Accomplishments

- Initialized TypeScript ESM project with `"type": "module"`, NodeNext module resolution, and Node 20+ target
- Installed 8 core dependencies (commander, openai, zod, better-sqlite3, drizzle-orm, yaml, chalk, cli-table3) and 7 dev dependencies (typescript, tsx, tsup, vitest, drizzle-kit, @types/better-sqlite3, @types/node)
- Created shared type definitions: CompletionRequest, CompletionResponse, ModelConfig, RunConfig, TaskResult
- Created directory structure: src/cli/commands, src/config, src/providers, src/db, src/types
- Implemented Zod config schema validating models[], openclaw settings (base_url as URL, optional api_key), and defaults with proper default values
- Implemented async config loader with two-path file discovery, YAML parsing, Zod validation, and OPENCLAW_API_KEY env var fallback
- Created llm-bench.example.yaml as safe reference config (no real keys)
- All 7 config loader tests passing via TDD

## Files Created/Modified

- `package.json` - Project manifest with ESM type, bin entry, scripts, all dependencies
- `tsconfig.json` - TypeScript config with NodeNext module resolution, strict mode
- `tsup.config.ts` - Build config targeting ESM + node20 with CLI shebang banner
- `vitest.config.ts` - Test config with globals and node environment
- `.gitignore` - Updated with node_modules, dist, db files, llm-bench.yaml, .env
- `src/types/index.ts` - Shared type definitions for the entire project
- `src/config/schema.ts` - Zod schemas: ModelSchema, ConfigSchema, Config type export
- `src/config/loader.ts` - loadConfig() with file discovery, YAML parsing, validation, env var fallback
- `src/config/__tests__/loader.test.ts` - 7 test cases covering all loader behaviors
- `llm-bench.example.yaml` - Reference config with models and openclaw settings

## Decisions Made

- **Zod 4 default workaround:** Zod 4 does not propagate inner `.default()` values when the outer object uses `.default({})`. Fixed by providing explicit default values: `.default({ temperature: 0, max_tokens: 2048 })`. This is a Zod 4 behavior difference from Zod 3.
- **Real file tests over mocking:** Config loader tests use actual temp files (`mkdtempSync`) instead of mocking `fs`. This tests the real code path and avoids brittle mock setups.
- **Config search order:** `./llm-bench.yaml` (cwd) takes priority over `~/.llm-bench/config.yaml` (home dir), matching the principle of project-specific config overriding global.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Fixed Zod 4 nested default behavior**
- **Found during:** Task 2 GREEN phase
- **Issue:** Zod 4's `.default({})` on the `defaults` object does not trigger inner property defaults (`.default(0)`, `.default(2048)`), resulting in `undefined` values
- **Fix:** Changed to `.default({ temperature: 0, max_tokens: 2048 })` with explicit values
- **Files modified:** src/config/schema.ts
- **Commit:** 201fef4

---

**Total deviations:** 1 auto-fixed (bug in Zod 4 default behavior)
**Impact on plan:** Minor schema adjustment. No scope creep.

## Issues Encountered

- Vitest 4 exits with code 1 when no test files found (Task 1 verification). This is expected behavior -- framework works correctly once tests exist.

## Next Phase Readiness

- Project foundation complete with all dependencies, types, and config loading
- Ready for Plan 02: OpenClaw provider, DB schema, and CLI commands

## Self-Check: PASSED

- All 9 created files exist on disk
- All 3 commits verified in git log (a46bbe1, cc54d5d, 201fef4)

---
*Phase: 01-cli-foundation-model-connectivity*
*Plan: 01*
*Completed: 2026-04-05*
