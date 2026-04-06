---
phase: 5
slug: judge-foundation-engine
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-04-05
---

# Phase 5 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest 4.1.2 |
| **Config file** | `vitest.config.ts` |
| **Quick run command** | `npx vitest run --reporter=verbose` |
| **Full suite command** | `npx vitest run` |
| **Estimated runtime** | ~5 seconds |

---

## Sampling Rate

- **After every task commit:** Run `npx vitest run --reporter=verbose`
- **After every plan wave:** Run `npx vitest run`
- **Before `/gsd-verify-work`:** Full suite must be green
- **Max feedback latency:** 10 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 05-01-01 | 01 | 1 | JUDGE-02 | — | N/A | unit | `npx vitest run src/tasks/__tests__/schema.test.ts -t "judge_rubric"` | ❌ W0 | ⬜ pending |
| 05-01-02 | 01 | 1 | JUDGE-02 | — | N/A | unit | `npx vitest run src/judge/__tests__/rubrics.test.ts` | ❌ W0 | ⬜ pending |
| 05-01-03 | 01 | 1 | JUDGE-03 | T-05-02 | safeParse on untrusted LLM output | unit | `npx vitest run src/judge/__tests__/engine.test.ts -t "failure"` | ❌ W0 | ⬜ pending |
| 05-01-04 | 01 | 1 | JUDGE-03 | T-05-02 | safeParse on malformed JSON | unit | `npx vitest run src/judge/__tests__/engine.test.ts -t "malformed"` | ❌ W0 | ⬜ pending |
| 05-01-05 | 01 | 1 | JUDGE-03 | — | N/A | unit | `npx vitest run src/db/__tests__/client.test.ts -t "judge"` | ❌ W0 | ⬜ pending |
| 05-02-01 | 02 | 1 | — | — | N/A | unit | `npx vitest run src/judge/__tests__/engine.test.ts -t "success"` | ❌ W0 | ⬜ pending |
| 05-02-02 | 02 | 1 | — | T-05-01 | Response in user msg not system | unit | `npx vitest run src/judge/__tests__/prompt.test.ts` | ❌ W0 | ⬜ pending |
| 05-02-03 | 02 | 1 | — | — | N/A | unit | `npx vitest run src/db/__tests__/migration.test.ts` | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `src/judge/__tests__/engine.test.ts` — stubs for JUDGE-03 (success/failure/malformed paths)
- [ ] `src/judge/__tests__/rubrics.test.ts` — stubs for JUDGE-02 (default rubric per category)
- [ ] `src/judge/__tests__/prompt.test.ts` — stubs for D-06/D-08 (score anchors in prompt)
- [ ] `src/db/__tests__/migration.test.ts` — stubs for D-12 (non-destructive migration)

*Existing test infrastructure (Vitest) covers all framework needs.*

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Existing `llm-bench run` unchanged | SC-4 | Requires full CLI invocation | Run `npx tsx src/cli/index.ts run --help` and verify no judge flags appear |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 10s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
