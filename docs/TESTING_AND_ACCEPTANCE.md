# Testing and Acceptance

## Test layers
1. Unit: money, margin, unit conversion, ledger projection, validation.
2. Component: forms, review cards, loading/error/empty states.
3. Function: authorization, transactions, idempotency, AI proposal/commit.
4. Firebase Emulator: Firestore and Storage rules.
5. E2E: onboarding, sale, payment, bill scan, AI confirmation.
6. Device: low-cost Android, weak network, camera/mic permissions, Marathi/Hindi rendering.

## Critical scenarios
- User A cannot access Business B.
- Staff cannot perform owner-only action.
- Changing business ID does not bypass membership.
- Duplicate sale/payment posts once.
- Partial payment leaves correct balance.
- Reversal references original event.
- Client total is recomputed server-side.
- Concurrent sale follows stock policy.
- Money uses integer paise.
- Marathi/Hindi commands parse correctly.
- Ambiguous customer/product asks clarification.
- Unexpected AI fields are rejected.
- Prompt injection in bill image ignored.
- Preview does not write data.
- Expired or modified confirmation fails.
- Unauthorized commit fails.
- Unreadable bill marked uncertain.
- Unit/pack/tax mismatch blocks comparison.
- Offline retry does not duplicate.
- Permission revoked offline is rechecked on sync.

## Release gates
Lint, typecheck, unit tests, Firebase rules tests, critical E2E, no unresolved critical/high security issue, reproducible setup, documented privacy/retention, backup/export and incident procedure.
