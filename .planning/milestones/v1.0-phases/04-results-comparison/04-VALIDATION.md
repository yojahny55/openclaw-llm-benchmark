---
phase: 04
slug: results-comparison
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-04-05
---

# Phase 04 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | vitest 4.x |
| **Config file** | vitest.config.ts |
| **Quick run command** | `npx vitest run --reporter=verbose` |
| **Full suite command** | `npx vitest run` |
| **Estimated runtime** | ~10 seconds |

---

## Sampling Rate

- **After every task commit:** Run `npx vitest run --reporter=verbose`
- **After every plan wave:** Run `npx vitest run`
- **Before `/gsd-verify-work`:** Full suite must be green
- **Max feedback latency:** 15 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 04-01-01 | 01 | 1 | RSLT-01 | — | N/A | unit | `npx vitest run src/results/__tests__/formatter.test.ts` | ❌ W0 | ⬜ pending |
| 04-01-02 | 01 | 1 | RSLT-05 | — | N/A | unit | `npx vitest run src/results/__tests__/formatter.test.ts` | ❌ W0 | ⬜ pending |
| 04-01-03 | 01 | 1 | RSLT-02 | — | N/A | unit | `npx vitest run src/results/__tests__/repository.test.ts` | ❌ W0 | ⬜ pending |
| 04-02-01 | 02 | 1 | RSLT-03 | — | N/A | unit | `npx vitest run src/cli/__tests__/results.test.ts` | ❌ W0 | ⬜ pending |
| 04-02-02 | 02 | 1 | RSLT-04 | — | N/A | unit | `npx vitest run src/cli/__tests__/results.test.ts` | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `src/results/__tests__/formatter.test.ts` — stubs for RSLT-01, RSLT-05
- [ ] `src/results/__tests__/repository.test.ts` — stubs for RSLT-02
- [ ] `src/cli/__tests__/results.test.ts` — stubs for RSLT-03, RSLT-04

*Existing vitest infrastructure covers all phase requirements.*

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Color-coded scores render correctly | RSLT-01 | Terminal colors not testable in CI | Run `llm-bench results 1` and verify green/yellow/red scores |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 15s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
