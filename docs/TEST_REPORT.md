# Test Report

## Phase 0 — Foundation (Verified 2026-12-05)
- **Format (`pnpm format:check`):** Passed (all workspace code/config files match Prettier formatting).
- **Expo Doctor (`npx expo-doctor`):** Passed `20/20` checks with SDK 58 dependency alignment (`react@19.3.0`, `react-native@0.88.1`, `react-native-screens@~4.30.1`).
- **Lint (`pnpm lint`):** Passed (`10/10` workspace tasks).
- **Typecheck (`pnpm typecheck`):** Passed (`10/10` workspace tasks, strict TS `6.0.3`).
- **Unit Tests (`pnpm test`):** Passed (`18/18` tests across 9 packages/apps: `ui-tokens` 2, `domain` 5, `validation` 3, `localization` 2, `api-client` 2, `functions` 1, `merchant-mobile` 1, `merchant-web` 1, `platform-admin` 1).
- **Build (`pnpm build`):** Passed (`9/9` tasks: 5 shared packages, `functions`, `merchant-web`, `platform-admin`, and `merchant-mobile` Android Hermes bundle export `dist/_expo/static/js/android/*.hbc`).
- **Firebase Emulator & Rules Tests (`pnpm emulators:test`):** Passed (`2/2` rules tests confirming default-deny Firestore and Storage under `demo-dukaan-niti`, with `auth`, `firestore`, `functions`, and `storage` emulators running).
- **Known Environment Gaps:** Local `adb` / Android SDK and `eas` CLI are absent, so on-device Android APK boot was not executed locally (JS/Hermes bundle export and `expo-doctor` verified instead).

## Phase 1 — Merchant Identity & Shop Setup (Verified 2026-12-05)
- **Format (`pnpm format:check`):** Passed.
- **Lint (`pnpm lint`):** Passed (`10/10` workspace tasks).
- **Typecheck (`pnpm typecheck`):** Passed (`10/10` workspace tasks).
- **Unit Tests (`pnpm test`):** Passed (`26/26` unit tests: `domain` 8, `validation` 6, `functions` 3, `ui-tokens` 2, `localization` 2, `api-client` 2, `merchant-mobile` 1, `merchant-web` 1, `platform-admin` 1).
- **Build (`pnpm build`):** Passed (`9/9` tasks, including `merchant-web`, `platform-admin`, `functions`, and `merchant-mobile` Android Hermes bundle export).
- **Firebase Emulator E2E & Security Rules (`pnpm emulators:test`):** Passed (`5/5` tests: `2/2` end-to-end Cloud Functions tests verifying auth, idempotent `createBusiness`, `inviteStaff`/`acceptStaffInvite`, RBAC denial for cashier, cross-tenant denial, and demo bootstrap; `3/3` Firestore/Storage security rules tests verifying tenant isolation and direct-write denial).

## Phase 2 — Inventory & Customer Foundation (Verified 2026-12-05)
- **Format (`pnpm format:check`), Lint (`pnpm lint`), Typecheck (`pnpm typecheck`), Build (`pnpm build`):** All passed (`10/10` lint/typecheck, `9/9` builds).
- **Unit Tests (`pnpm test`):** Passed (`32/32` unit tests: `domain` 11, `validation` 9, `functions` 3, `ui-tokens` 2, `localization` 2, `api-client` 2, `merchant-mobile` 1, `merchant-web` 1, `platform-admin` 1).
- **Firebase Emulator E2E & Rules (`pnpm emulators:test`):** Passed (`8/8` tests: `phase1-e2e` 2, `phase2-e2e` 2, `rules` 4) verifying unit conversion & mismatch rejection, idempotent stock adjustments, cashier stock/credit-limit RBAC denial, cross-tenant denial, and direct-write protection on `products`, `inventoryMovements`, and `customers`.

## Phase 3 — POS & Khata (Verified 2026-12-05)
- **Format, Lint, Typecheck, Build:** All passed (`10/10` lint/typecheck, `9/9` builds).
- **Unit Tests (`pnpm test`):** Passed (`40/40` unit tests: `domain` 15, `validation` 12, `api-client` 3, `functions` 3, `ui-tokens` 2, `localization` 2, `merchant-mobile` 1, `merchant-web` 1, `platform-admin` 1).
- **Firebase Emulator E2E & Rules (`pnpm emulators:test`):** Passed (`9/9` tests across 4 files) verifying server-side total recomputation, tampered tender rejection, idempotent split-tender sale posting, partial payment settlement, ledger balance reconciliation, concurrent stock policy (`Promise.all` race -> 1 posted, 1 `FAILED_PRECONDITION`), cashier reversal denial (403), owner sale reversal with stock & ledger restoration, and direct-write denial on `sales`, `ledgerEvents`, and `invoices`.

## Phase 4 — Supplier Bill Scanner & Margin Guard (Verified 2026-12-05)
- **Format, Lint, Typecheck, Build:** All passed (`pnpm format`, `10/10` lint/typecheck, `9/9` builds).
- **Unit Tests (`pnpm test`):** Passed (`48/48` unit tests: `domain` 18, `validation` 14, `functions` 6, `api-client` 3, `ui-tokens` 2, `localization` 2, `merchant-mobile` 1, `merchant-web` 1, `platform-admin` 1).
- **Firebase Emulator E2E & Rules (`pnpm emulators:test`):** Passed (`10/10` tests across 5 files) verifying `scanSupplierBill` writes `pending_review` without mutating stock, server-side Margin Guard price spike detection, untrusted AI line-note sanitization, `confirmSupplierBill` atomic idempotent stock + weighted-average cost update, duplicate bill confirmation safety, and tenant isolation on `suppliers`, `supplierBills`, and Storage bill uploads.

## Phase 5 — AI Copilot & Voice-to-Ledger (Verified 2026-12-05)
- **Format, Lint, Typecheck, Build:** All passed (`pnpm format`, `10/10` lint, `15/15` typecheck, `9/9` builds).
- **Unit Tests (`pnpm test`):** Passed (`56/56` unit tests: `domain` 21, `validation` 17, `functions` 8, `api-client` 3, `ui-tokens` 2, `localization` 2, `merchant-mobile` 1, `merchant-web` 1, `platform-admin` 1) including SHA-256 parity with Node `crypto`, strict `.strict()` Copilot schemas, Marathi/Hindi/Hinglish intent parsing, prompt-injection defense, and `unknown` clarification fallback.
- **Firebase Emulator E2E & Rules (`pnpm emulators:test`):** Passed (`11/11` tests across 6 files) verifying Marathi voice-transcript udhar proposal creates `pending_confirmation` without stock/ledger mutation, cashier rejection (403) on another user's draft, tampered SHA-256 `payloadHash` rejection (`FAILED_PRECONDITION`), idempotent confirmation reducing stock and posting sale/ledger events once, Hinglish balance query grounding in Firestore, cancellation safety, and client write denial on `aiConversations`, `aiActions`, and `aiUsage`.

## Phase 6 — Suppliers, Expenses & Financial Reports (Verified 2026-12-05)
- **Format, Lint, Typecheck, Build:** All passed (`10/10` lint, `15/15` typecheck, `9/9` builds including Android Hermes bundle + Next.js production builds).
- **Unit Tests (`pnpm test`):** Passed (`59/59` unit tests: `domain` 22, `validation` 19, `functions` 8, `api-client` 3, `ui-tokens` 2, `localization` 2, `merchant-mobile` 1, `merchant-web` 1, `platform-admin` 1) verifying separate P&L vs cash-flow math in integer paise and spreadsheet formula neutralization in CSV export.
- **Firebase Emulator E2E & Rules (`pnpm emulators:test`):** Passed (`12/12` tests across 7 files) verifying Purchase Order lifecycle (`draft -> received` updating stock, cost & payable once), supplier payable settlement blocking overpayment, active + voided expenses accounting, cashier `403` denial on `getFinancialReport`, owner P&L + cash-flow + CSV generation, and Firestore client write denial on `expenses`, `purchaseOrders`, `supplierPayments`.

## Phase 7 — Merchant Growth (Marketing Studio) (Verified 2026-12-05)
- **Format, Lint, Typecheck, Build:** All passed (`pnpm format`, `10/10` lint, `15/15` typecheck, `9/9` builds).
- **Unit Tests (`pnpm test`):** Passed (`62/62` unit tests: `domain` 24, `validation` 20, `functions` 8, `api-client` 3, `ui-tokens` 2, `localization` 2, `merchant-mobile` 1, `merchant-web` 1, `platform-admin` 1) verifying opt-out filtering, frequency-cap cooldown exclusion, localized Marathi/Hindi/Hinglish/English message copy, and `wa.me` draft URL encoding.
- **Firebase Emulator E2E & Rules (`pnpm emulators:test`):** Passed (`13/13` tests across 8 files) verifying `cashier` 403 block on `createCampaignDraft`, consent-filtered recipient generation excluding unconsented customers, server-enforced frequency-cap cooldown across follow-up drafts, and client write denial on `marketingCampaigns`.

## Phase 8 — Pilot Hardening, Platform Admin & Release Prep (Verified 2026-12-05)
- **Format, Lint, Typecheck, Build:** All passed (`pnpm format`, `10/10` lint, `15/15` typecheck, `9/9` production builds including Android Hermes JS bundle and both Next.js apps).
- **Unit Tests (`pnpm test`):** Passed (`62/62` unit tests across 9 workspace packages).
- **Mobile Health (`npx expo-doctor`):** Passed `20/20` checks with no issues detected.
- **Firebase Emulator E2E & Rules (`pnpm emulators:test`):** Passed (`14/14` tests across 9 files) verifying merchant `403` denial on platform-admin endpoints, `support_agent` `403` denial on `adminUpdateTenantConfig`, `platform_owner` quota configuration (`dailyAiQuota = 1`), Phase 5 Copilot quota exhaustion (`429 RESOURCE_EXHAUSTED`), Android FCM push token registration, live low-stock notification alerts, and Firestore rule denial on `platformRoles`, `platformAuditLogs`, `notifications`, and `pushTokens`.

## Platform Transformation — MedusaJS v2 + `@google/genai` + Web/Mobile Upgrade (Verified 2026-12-05)
- **Format, Lint, Typecheck, Build:** All monorepo packages & apps (`domain`, `validation`, `localization`, `ui-tokens`, `api-client`, `functions`, `medusa-backend`, `merchant-web`, `platform-admin`, `merchant-mobile`) verified via `pnpm format`, `pnpm lint`, `pnpm typecheck`, and `pnpm build` (including 11 App Router routes in `merchant-web` and Android Hermes bundle export in `merchant-mobile`).
- **Unit & Integration Tests (`pnpm test` + `pnpm emulators:test`):** Verified `packages/api-client` (`stripNullishDeep` + `formatUserFriendlyError`), `apps/medusa-backend` (`4/4` tests on embedded `@electric-sql/pglite-socket` Postgres wire server covering coherent demo seeding, idempotent `runPosCheckoutWorkflow`, `@google/genai` tool-calling parser & SHA-256 proposal confirmation, and live HTTP routes `/health`, `/merchant/advisor`, `/merchant/reports`, `/admin/dukaan/tenants`, `/store/catalog`), plus all `9` Firebase Emulator test files (`14/14` passed).
- **Mobile Health (`npx expo-doctor`):** Passed `20/20` checks with no issues detected after adding `expo-camera`, `expo-image-picker`, `expo-notifications`, `@react-native-async-storage/async-storage`, and `zustand`.
- **Live Browser Inspection (`1280x800`):** Verified `http://127.0.0.1:3000` (`merchant-web`) and `http://127.0.0.1:3001` (`platform-admin`) end-to-end with zero console errors, zero API 4xx/5xx errors, coherent Dashboard KPIs + 7-day SVG chart, Marathi navigation translation, Copilot `Today sales summary`, 2-column POS register, Inventory data table, Suppliers file picker, overflow-free Finance Reports, and fail-closed Platform Admin unauthorized UX.
