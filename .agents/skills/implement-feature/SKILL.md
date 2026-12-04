---
name: implement-feature
description: Implement a Dukaan-Niti feature as a secure, tested vertical slice.
---
1. Read AGENTS.md and relevant product/architecture/security/UI docs.
2. Inspect current implementation and Git status.
3. Clarify only blocking unknowns; state assumptions.
4. Create/update `docs/IMPLEMENTATION_PLAN.md`.
5. Define acceptance criteria before coding.
6. Identify domain types, Zod schemas, backend function, data model, rules, UI and tests.
7. Implement backend authorization/validation before UI action.
8. Keep deterministic logic separate from AI/provider code.
9. Implement loading/empty/error/offline/success states.
10. Add unit, integration and rules tests.
11. Run lint, typecheck, tests and relevant build.
12. Update docs and report exact results.
Stop and ask before deleting data/code, production deploy, paid service, real message/payment/order/refund or ledger semantics change.
