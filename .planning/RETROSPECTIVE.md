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

## Cross-Milestone Trends

### Process Evolution

| Milestone | Sessions | Phases | Key Change |
|-----------|----------|--------|------------|
| v1.0 | 1 | 4 | Initial project — established 2-plan-per-phase pattern |

### Cumulative Quality

| Milestone | Tasks | Files | LOC |
|-----------|-------|-------|-----|
| v1.0 | 18 | 93 | 3,991 TS |

### Top Lessons (Verified Across Milestones)

1. Right-sized phases (2 plans each) enable rapid execution without losing structure
2. Test-first with real dependencies beats mocking for integration confidence
