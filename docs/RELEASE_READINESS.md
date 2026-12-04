# Dukaan-Niti Merchant Platform — Pilot Release Readiness

## Completed Scope (Phases 0–8)
All Merchant Platform phases (Foundation, Identity & Staff RBAC, Inventory & CRM, POS & Immutable Khata, Supplier Bill Scanner & Margin Guard, Multilingual AI Copilot & Voice-to-Ledger, Expenses/POs/Reports, Consent-Aware Marketing Studio, and Notifications/Platform Admin Hardening) are implemented, linted, typechecked, built, and verified against the Firebase Emulator Suite.

## Local Verification Evidence (2026-12-05)
- `pnpm format`: Passed.
- `pnpm lint`: Passed (`10/10` packages).
- `pnpm typecheck`: Passed (`15/15` tasks).
- `pnpm test`: Passed (`62/62` unit tests across 9 workspace packages).
- `pnpm build`: Passed (`9/9` builds including `apps/merchant-web`, `apps/platform-admin`, and Android Hermes bundle export in `apps/merchant-mobile`).
- `npx expo-doctor`: Passed (`20/20` checks, no issues detected).
- `pnpm emulators:test`: Passed (`9/9` files, `14/14` E2E & Firestore/Storage security rules tests).

## Items Requiring External Authorization / Environment Setup Before Production Pilot
1. **Firebase Project & App Check:** Create/select live Firebase project, enable Auth/Firestore/Functions (`asia-south1`)/Storage/FCM, deploy `firebase/firestore.rules`, `firebase/firestore.indexes.json`, `firebase/storage.rules`, and enforce Play Integrity / reCAPTCHA Enterprise App Check.
2. **Server Secrets:** Configure `AI_PROVIDER=gemini`, `GEMINI_API_KEY`, and `GEMINI_MODEL` via Google Cloud Secret Manager for Cloud Functions (never in client env bundles).
3. **Android Native Build & Device QA:** Install Android Studio / `adb` or configure EAS Build credentials (`dev-client` -> `preview` -> `production` AAB), then verify physical low-cost Android Marathi/Hindi typography, camera upload, and offline cold-start persistence.
4. **Platform Operator Provisioning:** Seed initial `platformRoles/{uid}` document securely via Firebase Admin SDK for designated internal operators.
5. **Future Phases (Blocked):** Phase 9 (Customer Marketplace) and Phase 10 (Retail Network / ONDC) remain gated behind separate approval and legal/participant onboarding.
