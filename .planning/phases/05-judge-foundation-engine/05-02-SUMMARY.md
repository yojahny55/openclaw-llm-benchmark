---
phase: 05-judge-foundation-engine
plan: 02
subsystem: judge
tags: [openai, zod, structured-output, llm-as-judge, rubrics]

# Dependency graph
requires:
  - phase: 05-judge-foundation-engine
    provides: JudgeResult/JudgeRequest types, judge_rubric on task schema, judge DB columns
provides:
  - Category default rubrics with score 1/3/5 anchors for all 4 task categories
  - Rubric resolution with task-level override and category fallback
  - Judge prompt builder (system + user messages with truncation)
  - Judge engine with zodResponseFormat structured output and regex JSON fallback
  - Never-throwing engine returning JudgeResult | null
affects: [06-judge-integration, 07-display-layer]

# Tech tracking
tech-stack:
  added: []
  patterns: [zodResponseFormat-structured-output-with-regex-fallback, never-throwing-engine-pattern]

key-files:
  created:
    - src/judge/rubrics.ts
    - src/judge/prompt.ts
    - src/judge/engine.ts
  modified:
    - src/judge/index.ts
    - src/judge/__tests__/rubrics.test.ts
    - src/judge/__tests__/prompt.test.ts
    - src/judge/__tests__/engine.test.ts

key-decisions:
  - "zodResponseFormat with z.object() schema for structured output; regex JSON extraction as fallback for models that ignore response_format"
  - "Temperature defaults to 0 for judge calls to maximize scoring consistency"
  - "4000 char truncation on model responses to limit prompt injection surface and token cost"

patterns-established:
  - "Never-throwing engine: try-catch wrapping entire LLM call, return null on any failure, log to stderr"
  - "Regex JSON fallback: when parsed is null, attempt to extract JSON from content via regex + safeParse"
  - "Rubric resolution chain: task-level rubric > category default > generic fallback"

requirements-completed: [JUDGE-02, JUDGE-03]

# Metrics
duration: 3min
completed: 2026-04-06
---

# Phase 5 Plan 2: Judge Scoring Engine Summary

**Judge scoring engine with category rubrics, prompt builder, zodResponseFormat structured output, regex fallback, and never-throwing error handling**

## Performance

- **Duration:** 3 min
- **Started:** 2026-04-06T00:14:37Z
- **Completed:** 2026-04-06T00:17:29Z
- **Tasks:** 2
- **Files modified:** 7

## Accomplishments
- Built category default rubrics with score 1/3/5 anchors for all 4 task categories plus generic fallback
- Implemented judge prompt builder with rubric embedding, scoring instructions, and 4000-char response truncation
- Created judge engine using zodResponseFormat structured output with regex JSON extraction fallback
- Engine returns null on any failure (API error, malformed response, missing content) -- never throws
- All 191 tests pass (22 new judge module tests + 169 existing), zero regressions

## Task Commits

Each task was committed atomically:

1. **Task 1: Category default rubrics and rubric resolution** - `1e98d7e` (test) + `3a7ffac` (feat)
2. **Task 2: Judge prompt builder, engine with structured output + fallback, and barrel export** - `ee6aa16` (test) + `d8c3b2d` (feat)

_TDD tasks each have RED (test) and GREEN (feat) commits._

## Files Created/Modified
- `src/judge/rubrics.ts` - DEFAULT_RUBRICS map, ResolvedRubric interface, resolveRubric function
- `src/judge/prompt.ts` - buildJudgeSystemPrompt and buildJudgeUserMessage with truncation
- `src/judge/engine.ts` - judgeResponse with zodResponseFormat, regex fallback, null-on-error
- `src/judge/index.ts` - Updated barrel export with all judge module public API
- `src/judge/__tests__/rubrics.test.ts` - 9 tests for rubric lookup and resolution
- `src/judge/__tests__/prompt.test.ts` - 6 tests for prompt building and truncation
- `src/judge/__tests__/engine.test.ts` - 7 tests for success, error, malformed, fallback, temperature, rubricUsed

## Decisions Made
- Used zodResponseFormat with z.object() schema (not discriminatedUnion) per openai SDK limitation noted in STATE.md
- Temperature defaults to 0 for maximum scoring consistency
- 4000 char truncation on model responses limits prompt injection surface and token cost
- Regex JSON extraction as fallback handles models that ignore response_format

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered
None.

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- Judge engine is self-contained and ready for Phase 6 integration into run command and re-judge command
- All exports available via src/judge/index.ts barrel
- Engine accepts any OpenAI client instance, making it testable and decoupled from provider setup
- No blockers for Phase 6

## Self-Check: PASSED

- All 7 source/test files exist
- All 4 commits verified (1e98d7e, 3a7ffac, ee6aa16, d8c3b2d)
- Full test suite: 191/191 passing

---
*Phase: 05-judge-foundation-engine*
*Completed: 2026-04-06*
