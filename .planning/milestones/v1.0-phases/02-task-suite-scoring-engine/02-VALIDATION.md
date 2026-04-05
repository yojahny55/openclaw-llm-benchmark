---
phase: 2
slug: task-suite-scoring-engine
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-04-05
---

# Phase 2 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest 4.1.2 |
| **Config file** | vitest.config.ts |
| **Quick run command** | `npx vitest run --reporter=verbose` |
| **Full suite command** | `npx vitest run` |
| **Estimated runtime** | ~5 seconds |

---

## Sampling Rate

- **After every task commit:** Run `npx vitest run --reporter=verbose`
- **After every plan wave:** Run `npx vitest run`
- **Before `/gsd-verify-work`:** Full suite must be green
- **Max feedback latency:** 5 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 2-01-01 | 01 | 1 | TASK-02 | — | N/A | unit | `npx vitest run src/tasks/__tests__/schema.test.ts -x` | ❌ W0 | ⬜ pending |
| 2-01-02 | 01 | 1 | TASK-01, TASK-03 | — | N/A | unit | `npx vitest run src/tasks/__tests__/loader.test.ts -x` | ❌ W0 | ⬜ pending |
| 2-01-03 | 01 | 1 | SCOR-01 | T-2-01 | ReDoS prevention via try/catch on RegExp | unit | `npx vitest run src/scoring/__tests__/exact-match.test.ts -x` | ❌ W0 | ⬜ pending |
| 2-01-04 | 01 | 1 | SCOR-01 | — | N/A | unit | `npx vitest run src/scoring/__tests__/contains.test.ts -x` | ❌ W0 | ⬜ pending |
| 2-01-05 | 01 | 1 | SCOR-01 | T-2-01 | ReDoS prevention via try/catch on RegExp | unit | `npx vitest run src/scoring/__tests__/regex.test.ts -x` | ❌ W0 | ⬜ pending |
| 2-01-06 | 01 | 1 | SCOR-02 | — | N/A | unit | `npx vitest run src/scoring/__tests__/constraint-check.test.ts -x` | ❌ W0 | ⬜ pending |
| 2-01-07 | 01 | 1 | SCOR-03, SCOR-04 | — | N/A | unit | `npx vitest run src/scoring/__tests__/engine.test.ts -x` | ❌ W0 | ⬜ pending |
| 2-02-01 | 02 | 2 | TASK-04 | — | N/A | unit | `npx vitest run src/cli/__tests__/tasks.test.ts -x` | ❌ W0 | ⬜ pending |
| 2-02-02 | 02 | 2 | SCOR-03, SCOR-04 | T-2-02 | Path traversal prevention via fixed directory | unit | `npx vitest run src/scoring/__tests__/engine.test.ts -x` | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `src/tasks/__tests__/schema.test.ts` — stubs for TASK-02
- [ ] `src/tasks/__tests__/loader.test.ts` — stubs for TASK-01, TASK-03
- [ ] `src/cli/__tests__/tasks.test.ts` — stubs for TASK-04
- [ ] `src/scoring/__tests__/engine.test.ts` — stubs for SCOR-01, SCOR-03, SCOR-04
- [ ] `src/scoring/__tests__/exact-match.test.ts` — stubs for SCOR-01
- [ ] `src/scoring/__tests__/contains.test.ts` — stubs for SCOR-01
- [ ] `src/scoring/__tests__/regex.test.ts` — stubs for SCOR-01
- [ ] `src/scoring/__tests__/constraint-check.test.ts` — stubs for SCOR-02

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Task YAML files are human-readable and self-documenting | TASK-03 | Subjective readability assessment | Open any task YAML file and verify prompt, category, expected output, and scoring method are all understandable |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 5s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
