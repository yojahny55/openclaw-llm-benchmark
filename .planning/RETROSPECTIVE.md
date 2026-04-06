# Project Retrospective

*A living document updated after each milestone. Lessons feed forward into future planning.*

## Milestone: v1.0 — MVP

**Shipped:** 2026-04-05
**Phases:** 4 | **Plans:** 8 | **Tasks:** 18

### What Was Built
- Complete CLI benchmarking tool (`llm-bench`) with 4 commands: run, models, tasks, results
- 15 benchmark tasks across 4 categories with 4 deterministic scoring methods
- Multi-model orchestration with retries, progress indication, and incremental persistence
- ASCII comparison tables with color-coded scores, category rollups, and JSON snapshot persistence
- SQLite-backed result storage with historical run access

### What Worked
- 2-plan-per-phase structure kept each plan focused and completable in ~4 minutes
- Test-first approach (failing tests before implementation) caught issues early
- Task YAML files at project root avoided bundling complexity
- Shared normalize() utility prevented scoring inconsistencies across methods
- Incremental phase delivery — each phase was immediately testable

### What Was Inefficient
- Progress table in ROADMAP.md never updated plan completion status (showed 0/2 for all phases despite completion)
- STATE.md velocity metrics weren't maintained accurately during execution
- Some verification steps duplicated what was already covered by test suites

### Patterns Established
- Config loader tests use real temp files (mkdtempSync) instead of fs mocking
- OpenClaw errors wrapped with [model] prefix for multi-model debugging
- Scoring details stored as JSON string in SQLite text column for flexibility
- Task names sorted by category then alphabetically in all output views
- 3-tier color scheme: green (5), yellow (3-4), red (0-2), gray (null)

### Key Lessons
1. Zod 4 requires explicit default values in nested .default() calls — inner defaults not propagated through outer .default({})
2. Drizzle ORM pre-1.0 means pinning versions is critical; raw SQL fallback for schema creation works well in dev
3. Task filtering should normalize user input (hyphens to underscores) for ergonomic CLI usage
4. Entire MVP from scaffolding to shipped in a single session — the 4-phase structure with 2 plans each was right-sized

### Cost Observations
- Model mix: quality profile (opus-dominant)
- Sessions: 1 session, ~30 minutes total execution
- Notable: ~4min average per plan; later phases faster as patterns were established

---

## Milestone: v1.1 — LLM-as-Judge & Documentation

**Shipped:** 2026-04-06
**Phases:** 4 | **Plans:** 8 | **Tasks:** 12

### What Was Built
- Judge scoring engine with rubric-based prompts, structured output (zodResponseFormat), and regex fallback
- `--judge <model>` flag on run command with inline scoring and DB persistence
- Standalone `llm-bench judge <run-id>` re-judge command
- Dual-column comparison tables showing deterministic and judge scores side by side
- Category rollups with both score types; detail view with judge reasoning excerpts
- Comprehensive README with quickstart, command reference, config guide, and task authoring section
- `--help` text with examples and cross-references on all 5 CLI commands

### What Worked
- Zero new dependencies — existing openai SDK handled all judge calls natively
- Nullable column migration was non-destructive, backward compatible with v1.0 data
- zodResponseFormat + regex fallback handled OpenClaw gateways without structured output support
- Parallel worktree execution for Wave 1 plans (Phase 8) — both completed simultaneously
- 2-plan-per-phase pattern continued to work well from v1.0

### What Was Inefficient
- ROADMAP.md progress table still showed "Not started" / "0/2" for all v1.1 phases despite completion
- REQUIREMENTS.md checkboxes not auto-updated by phase completion tool — all 9 remained unchecked
- Some SUMMARY.md one-liner extractions returned malformed data (raw commit messages or test output)

### Patterns Established
- Judge engine as standalone module (`src/judge/`) with barrel export — clean separation
- Category default rubrics in code (not YAML) — keeps task files clean
- `hasJudgeData` boolean detection pattern — single check drives all dual-column rendering
- Commander.js `.addHelpText('after', ...)` for appending examples to help output

### Key Lessons
1. openai SDK's zodResponseFormat requires z.object() not z.discriminatedUnion() — this was caught in Phase 5 context
2. Judge temperature defaults to 0 for reproducibility across re-judge runs
3. Documentation phase (README + help text) parallelizes perfectly — no file overlap
4. Pointwise 1-5 scoring avoids quadratic cost explosion vs pairwise comparison (90 vs 675+ calls for 6 models x 15 tasks)

### Cost Observations
- Model mix: quality profile (opus executors, sonnet checkers/verifiers)
- Sessions: 2 sessions, ~5 hours total
- Notable: Phase 8 (docs) was the fastest — both plans completed in parallel in ~2 minutes

---

## Cross-Milestone Trends

### Process Evolution

| Milestone | Sessions | Phases | Key Change |
|-----------|----------|--------|------------|
| v1.0 | 1 | 4 | Initial project — established 2-plan-per-phase pattern |
| v1.1 | 2 | 4 | Added judge scoring + docs — zero new dependencies, parallel worktree execution |

### Cumulative Quality

| Milestone | Tasks | Files | LOC |
|-----------|-------|-------|-----|
| v1.0 | 18 | 93 | 3,991 TS |
| v1.1 | 30 | 100+ | 5,720 TS |

### Top Lessons (Verified Across Milestones)

1. Right-sized phases (2 plans each) enable rapid execution without losing structure
2. Test-first with real dependencies beats mocking for integration confidence
3. Zero-dependency additions keep the stack simple — reuse existing SDKs before adding new ones
4. ROADMAP.md progress table and REQUIREMENTS.md checkboxes need manual sync — automation gaps persist
