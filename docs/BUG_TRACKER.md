# Bug Tracker

| ID | Phase | Severity | Summary | Root Cause | Status | Fix / Verification |
|---|---|---|---|---|---|---|
| BUG-001 | Phase 5 | Medium | `packages/domain` failed `tsc --noEmit` on `TextEncoder` | Cross-runtime domain package excludes DOM/Node lib globals | Resolved | Used pure TypeScript UTF-8 byte encoder loop verified against Node `crypto` SHA-256 (`packages/domain/src/copilot.test.ts`). |
| BUG-002 | Phase 5 | High | Marathi unit & cross-script customer matching returned `unknown` in deterministic Copilot parser | ASCII regex `\b` does not match after Devanagari script, and Romanized customer names needed phonetic cross-script match | Resolved | Replaced `\b` with Unicode lookahead and added `phoneticSkeleton` matcher (`functions/src/ai/aiProvider.ts`). |
| BUG-003 | Phase 6 | Medium | Vitest Emulator E2E hit 30s hook / 60s test timeout under 41-function cold boot on Windows | `firebase/tests/vitest.config.mjs` used 30s hook / 60s test defaults across sequential E2E suites | Resolved | Increased `testTimeout: 120_000` and `hookTimeout: 90_000`; all 9 suites pass `14/14` (`emulators:test`). |
