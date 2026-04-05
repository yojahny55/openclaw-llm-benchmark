# Phase 1: CLI Foundation & Model Connectivity - Context

**Gathered:** 2026-04-05 (assumptions mode)
**Status:** Ready for planning

<domain>
## Phase Boundary

User can invoke the CLI, configure models, and execute a single task against a single model via OpenClaw. This phase delivers the foundation — project scaffolding, CLI skeleton, model config, and a working API round-trip through OpenClaw. No multi-model orchestration, no task suite, no comparison tables.

</domain>

<decisions>
## Implementation Decisions

### Project Structure
- **D-01:** TypeScript ESM project targeting Node.js 20+
- **D-02:** Build with `tsup` (esbuild-powered), dev with `tsx`
- **D-03:** Vitest for testing, Zod for runtime validation
- **D-04:** Package structure: `src/` with `cli/`, `config/`, `providers/`, `db/`, `types/` directories

### CLI Framework
- **D-05:** Commander.js v14 for CLI parsing
- **D-06:** Subcommands: `run`, `models`, `tasks` (Phase 2), `results` (Phase 4)
- **D-07:** Phase 1 implements `run` (single model + hardcoded test prompt), `models` (list configured), and `--help`
- **D-08:** Binary name: `llm-bench`

### OpenClaw Integration
- **D-09:** Use official `openai` SDK v6 with `baseURL` override for OpenClaw gateway
- **D-10:** Wrap in an `LLMProvider` interface for testability (strategy pattern from ARCHITECTURE.md)
- **D-11:** Enforce consistent parameters: `temperature`, `max_tokens` set via config, applied to every call

### Model Configuration
- **D-12:** YAML config file (`llm-bench.yaml`) in project root or `~/.llm-bench/config.yaml`
- **D-13:** Config schema: `models[]` array with `name`, `id` (API model identifier), `provider` (default: "openclaw")
- **D-14:** Config includes `openclaw.base_url` and `openclaw.api_key` (or env var `OPENCLAW_API_KEY`)
- **D-15:** Validate config with Zod on load — fail fast with clear errors

### Data Persistence
- **D-16:** SQLite via better-sqlite3 + Drizzle ORM from Phase 1
- **D-17:** DB location: `~/.llm-bench/data.db` (or configurable)
- **D-18:** Schema designed for multi-run support from day one (runs table, results table with run_id FK)
- **D-19:** Incremental writes — each task result saved immediately, not batched

### Claude's Discretion
- Exact directory structure within `src/`
- Drizzle schema column naming conventions
- Config file search order (cwd vs home dir)
- Error message wording and formatting

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Stack & Architecture
- `.planning/research/STACK.md` — Technology choices with versions, rationale, and alternatives
- `.planning/research/ARCHITECTURE.md` — Component boundaries, data flow, build order
- `.planning/research/PITFALLS.md` — Non-determinism mitigation, rate limiting, parameter consistency

### Requirements
- `.planning/REQUIREMENTS.md` — CLI-01, CLI-02, CLI-04, MODL-01, MODL-02, MODL-03 (Phase 1 scope)

### Project Context
- `.planning/PROJECT.md` — Core value, constraints, key decisions

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
No existing code — greenfield project. Phase 1 creates the foundation.

### Established Patterns
None yet — this phase establishes patterns for all subsequent phases:
- Provider adapter interface pattern (from ARCHITECTURE.md)
- YAML config loading with Zod validation
- CLI subcommand structure with Commander.js

### Integration Points
- OpenClaw API gateway (external) — the sole LLM provider interface
- File system — config file reading, SQLite database

</code_context>

<specifics>
## Specific Ideas

- The `openai` SDK's `baseURL` override eliminates custom HTTP client work — keep it simple
- Design the DB schema to accommodate multi-run from the start (PITFALLS.md: retrofitting is expensive)
- The `llm-bench run` command in Phase 1 uses a hardcoded test prompt — just enough to prove the API round-trip works

</specifics>

<deferred>
## Deferred Ideas

None — analysis stayed within phase scope

</deferred>

---

*Phase: 01-cli-foundation-model-connectivity*
*Context gathered: 2026-04-05*
