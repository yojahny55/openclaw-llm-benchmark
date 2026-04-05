---
phase: 3
slug: benchmark-orchestration-reliability
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-04-05
---

# Phase 3 — Validation Strategy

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
- **Max feedback latency:** 10 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 3-01-01 | 01 | 1 | CLI-03 | — | N/A | unit | `npx vitest run src/tasks/__tests__/filter.test.ts -x` | ❌ W0 | ⬜ pending |
| 3-01-02 | 01 | 1 | CLI-03 | T-3-01 | Reject invalid --tasks input with error | unit | `npx vitest run src/cli/__tests__/run.test.ts -x` | ✅ extend | ⬜ pending |
| 3-01-03 | 01 | 1 | RLBL-01 | — | N/A | unit | `npx vitest run src/utils/__tests__/retry.test.ts -x` | ❌ W0 | ⬜ pending |
| 3-01-04 | 01 | 1 | RLBL-01 | — | N/A | unit | `npx vitest run src/utils/__tests__/retry.test.ts -x` | ❌ W0 | ⬜ pending |
| 3-02-01 | 02 | 2 | CLI-05 | — | N/A | unit | `npx vitest run src/cli/__tests__/run.test.ts -x` | ✅ extend | ⬜ pending |
| 3-02-02 | 02 | 2 | RLBL-02 | — | N/A | unit | `npx vitest run src/cli/__tests__/run.test.ts -x` | ✅ extend | ⬜ pending |
| 3-02-03 | 02 | 2 | RLBL-03 | — | N/A | unit | `npx vitest run src/cli/__tests__/run.test.ts -x` | ✅ extend | ⬜ pending |
| 3-02-04 | 02 | 2 | RLBL-04 | T-3-02 | No credential leakage in error messages | unit | `npx vitest run src/cli/__tests__/run.test.ts -x` | ✅ extend | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `src/utils/__tests__/retry.test.ts` — stubs for RLBL-01 (withRetry behavior, isTransientError classification)
- [ ] `src/tasks/__tests__/filter.test.ts` — stubs for CLI-03 (task filtering by name and category)
- [ ] Existing `src/cli/__tests__/run.test.ts` needs new test cases for: --tasks flag, progress output, retry integration, failed result recording, run summary, partial status

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Progress output reads well in terminal | CLI-05 | Visual formatting | Run `llm-bench run` against a configured model and verify progress lines are readable |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 10s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
