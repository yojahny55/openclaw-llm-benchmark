# LLM Benchmark CLI

## What This Is

A CLI application that runs a standardized suite of 15 benchmark tasks against multiple LLM models via OpenClaw (open-source LLM gateway) to produce comparative benchmark results with color-coded ASCII comparison tables, category rollups, historical run tracking, and LLM-as-judge qualitative scoring.

## Core Value

Produce clear, comparable benchmark results across multiple LLM models so the user can make an informed decision about which model to use in OpenClaw.

## Current State

Shipped v1.1 with 5,720 LOC TypeScript (Node.js 20+).

**Tech stack:** Commander.js (CLI), openai SDK (OpenClaw API), Zod 4 (validation), better-sqlite3/Drizzle ORM (persistence), Vitest (testing), chalk/cli-table3 (output).

**Capabilities:**
- `llm-bench run` — Execute benchmark suite against configured models
- `llm-bench run --judge <model>` — Run with LLM-as-judge qualitative scoring
- `llm-bench models` — List configured models
- `llm-bench tasks` — List available benchmark tasks
- `llm-bench results` — View past runs with dual deterministic + judge scores
- `llm-bench judge <run-id>` — Re-judge a previous run without re-executing benchmarks
- 15 tasks across 4 categories (reasoning, coding, instruction following, general knowledge)
- 4 deterministic scoring methods + LLM judge scoring (1-5 scale with reasoning)
- Dual-column comparison tables showing both score types side by side
- Retry with exponential backoff, incremental persistence, progress indication
- README with quickstart, command reference, and task authoring guide

## Requirements

### Validated

- ✓ CLI application that accepts model selection and runs benchmark tasks — v1.0
- ✓ Support for multiple models via OpenClaw API integration — v1.0
- ✓ Task result persistence so benchmarks can be reviewed later — v1.0
- ✓ Predefined suite of benchmark tasks covering different LLM capabilities — v1.0
- ✓ Deterministic scoring engine with transparent scoring output — v1.0
- ✓ Configurable task sets (ability to add/remove benchmark tasks) — v1.0
- ✓ Reliable multi-model orchestration with retries, failure handling, and incremental persistence — v1.0
- ✓ Structured output with per-model scores and comparison tables — v1.0
- ✓ Human-readable report generation (terminal output) — v1.0

- ✓ LLM-as-judge scoring with configurable judge model — v1.1 (Phase 5+6)
- ✓ Dual score display (deterministic + LLM judge) in comparison tables — v1.1 (Phase 7)
- ✓ README and usage documentation — v1.1 (Phase 8)

### Active

(No active requirements — define next milestone with `/gsd-new-milestone`)

### Out of Scope

- Web UI or dashboard — CLI-first, keep it simple
- Real-time streaming comparison — batch evaluation only
- Model fine-tuning or training — evaluation only
- Cost tracking per API call — focus on quality metrics
- Automated model recommendation — present data, user decides
- Academic benchmark reproduction (MMLU, etc.) — lm-eval-harness covers this
- Leaderboard / ranking system — oversimplifies category-level differences

## Context

- User uses OpenClaw as an LLM gateway to access multiple models
- Claude (Anthropic) is reducing support for third-party integrations, prompting evaluation of alternatives
- Target models: GPT, Kimi, Xiaomi MiMo, Qwen, GLM, and others via OpenClaw
- Benchmarks test practical capabilities relevant to the user's workflow

## Constraints

- **API**: Must work through OpenClaw's API gateway — no direct provider integrations
- **Language**: TypeScript (Node.js 20+)
- **Environment**: Must run locally from terminal

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| OpenClaw as sole API gateway | User's existing infrastructure, unified interface | ✓ Good |
| CLI-only interface | Simplicity, speed to build, matches user workflow | ✓ Good |
| Batch evaluation over streaming | Simpler comparison logic, reproducible results | ✓ Good |
| TypeScript + Node.js 20+ | Best OpenAI SDK support, rapid prototyping with types | ✓ Good |
| Commander.js for CLI | Fastest startup (18-25ms), zero deps, excellent TS types | ✓ Good |
| Deterministic scoring only (v1) | Simpler, reproducible; LLM-as-judge deferred to v2 | ✓ Good |
| Task YAML at project root | Avoids tsup bundling issues with embedded assets | ✓ Good |
| SQLite + Drizzle for persistence | Type-safe queries, no external dependencies | ✓ Good — pin Drizzle versions (pre-1.0) |
| Scoring details as JSON string in SQLite | Flexible schema for varying scoring method outputs | ✓ Good |
| Zero new dependencies for v1.1 | Existing openai SDK handles judge calls natively | ✓ Good |
| Pointwise 1-5 scale (not pairwise) | Avoids cost explosion (90 vs 675+ judge calls for 6 models x 15 tasks) | ✓ Good |
| Judge scores as nullable columns | Non-destructive migration, backward compatible with v1.0 runs | ✓ Good |
| zodResponseFormat + regex fallback | Handles OpenClaw gateways that don't support structured output | ✓ Good |
| Task authoring guide in README | Single file for all docs, no separate docs/ folder | ✓ Good |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `/gsd-transition`):
1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions
5. "What This Is" still accurate? → Update if drifted

**After each milestone** (via `/gsd-complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state

---
*Last updated: 2026-04-06 after v1.1 milestone*
