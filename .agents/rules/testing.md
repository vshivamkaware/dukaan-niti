---
trigger: always_on
description: Required quality gates.
---
Follow `docs/TESTING_AND_ACCEPTANCE.md`. Add tests with every feature. Run lint, typecheck and relevant tests. Test tenant isolation and Firebase rules for data changes. Test duplicate requests and retries. Test error/loading/empty/offline states. Do not claim a test passed unless actually run.
