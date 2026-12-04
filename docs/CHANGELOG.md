# Changelog

## [0.1.0-phase0] - 2026-12-05
### Added
- Monorepo foundation (`pnpm` workspaces + `turbo`), `.env.example`, `.gitignore`, CI workflow (`.github/workflows/ci.yml`), and `docs/SETUP.md`.
- Shared packages: `@dukaan-niti/config`, `@dukaan-niti/ui-tokens`, `@dukaan-niti/domain`, `@dukaan-niti/validation`, `@dukaan-niti/localization` (`en`, `mr`, `hi`, `hinglish`), and `@dukaan-niti/api-client`.
- App shells: `apps/merchant-mobile` (Expo SDK 58 + Expo Router + `expo-dev-client`), `apps/merchant-web` (Next.js 16 + Tailwind v4), and `apps/platform-admin` (distinct Next.js 16 admin shell).
- Firebase local Emulator Suite (`firebase.json`, `.firebaserc` -> `demo-dukaan-niti`), default-deny Firestore/Storage rules + emulator tests, and `functions` (`nodejs22`) `healthCheck` endpoint.

## [0.2.0-phase1] - 2026-12-05
### Added
- Phase 1 identity, RBAC, and shop-setup types and Zod schemas in `@dukaan-niti/domain` and `@dukaan-niti/validation`.
- Full Marathi (`mr`), Hindi (`hi`), Hinglish (`hinglish`), and English (`en`) Phase 1 translations in `@dukaan-niti/localization`.
- Cloud Functions (`upsertUserProfile`, `createBusiness`, `bootstrapDemoBusiness`, `updateShopProfile`, `inviteStaff`, `acceptStaffInvite`, `updateMemberRole`, `revokeMember`, `getBusinessContext`) with server-side membership checks, transactions, idempotency, and audit logging.
- Tenant-isolated Firestore security rules + Emulator E2E & rules test suite (`firebase/tests/phase1-e2e.test.ts`, `firebase/tests/rules.test.ts`).
- Typed Firebase client & Emulator connector in `@dukaan-niti/api-client`.
- Language-first Auth, Create/Join/Demo Onboarding, Dashboard KPI shell, Shop Profile, and Staff Management UIs in `apps/merchant-web` and `apps/merchant-mobile` (5-tab Expo Router layout).

## [0.3.0-phase2] - 2026-12-05
### Added
- Inventory & Customer domain models, unit conversion/mismatch enforcement, CSV preview parser, and RBAC helpers in `@dukaan-niti/domain` and `@dukaan-niti/validation`.
- Multilingual Phase 2 strings across `en`, `mr`, `hi`, `hinglish` in `@dukaan-niti/localization`.
- Cloud Functions (`upsertProduct`, `adjustStock`, `listProducts`, `listProductMovements`, `importProductsCsv`, `upsertCustomer`, `listCustomers`), Firestore rules, and composite indexes (`firestore.indexes.json`).
- Demo Pune kirana store seeding (4 sample products + 2 sample customers).
- Inventory, Stock Adjustment review, Movement History, CSV Import preview (Web), and Customer CRM UIs in `apps/merchant-web` and `apps/merchant-mobile`.

## [0.4.0-phase3] - 2026-12-05
### Added
- POS & Khata domain calculations, split-tender reconciliation, balance reconciliation, and localized payment reminder drafts in `@dukaan-niti/domain` and `@dukaan-niti/validation`.
- Transactional Cloud Functions (`createSale`, `reverseSale`, `listSales`, `recordCustomerPayment`, `listLedgerEvents`, `reconcileCustomerBalance`), immutable ledger Firestore rules, and composite indexes.
- Storage-agnostic offline sale draft queue (`@dukaan-niti/api-client`) with stable `idempotencyKey` sync.
- Full POS billing, Receipt view, Offline Draft sync, Sale Reversal, and Khata ledger/payment UIs in `apps/merchant-web` and `apps/merchant-mobile`.

## [0.5.0-phase4] - 2026-12-05
### Added
- Supplier Bill Scanner & Margin Guard deterministic domain logic (`evaluateMarginGuardLine`, `buildNegotiationDraft`) and `.strict()` Zod extraction schemas in `@dukaan-niti/domain` and `@dukaan-niti/validation`.
- Server-side `AIProvider` (`DeterministicBillExtractorProvider`, `GeminiAIProvider`, `sanitizeUntrustedBillLines`), `suppliersService` (`upsertSupplier`, `listSuppliers`), and `billScannerService` (`scanSupplierBill`, `confirmSupplierBill`, `listSupplierBills`).
- Tenant-scoped Firebase Storage rules for bill uploads (`businesses/{businessId}/bills/{fileName}`) and composite indexes.
- Suppliers, Bill Scanner review/edit/Margin Guard alerts, and Purchase Confirm UIs in `apps/merchant-web` (`SuppliersBillsView`) and `apps/merchant-mobile` (`app/bill-scanner.tsx`).

## [0.6.0-phase5] - 2026-12-05
### Added
- Multilingual AI Copilot & Voice-to-Ledger domain types and cross-runtime canonical SHA-256 payload hashing in `@dukaan-niti/domain` and `.strict()` schemas in `@dukaan-niti/validation`.
- Server-side Marathi/Hindi/Hinglish/English intent engine in `functions/src/ai/aiProvider.ts` (including Devanagari unit/script phonetic matching) and `copilotService.ts` (`proposeOrAnswerCopilot`, `reviseCopilotAction`, `confirmCopilotAction`, `cancelCopilotAction`, `listAiConversations`) with quota tracking and audit logging.
- Read-only `aiConversations`, `aiActions`, and `aiUsage` Firestore rules + `aiActions` composite index.
- Interactive AI Copilot & Voice-to-Ledger UIs in `apps/merchant-web` (`CopilotView`) and `apps/merchant-mobile` (`app/(tabs)/copilot.tsx`).

## [0.7.0-phase6] - 2026-12-05
### Added
- Expenses, Purchase Orders (`draft -> approved -> received -> cancelled`), Supplier Payables settlement, and separate P&L vs Cash Flow domain calculators + formula-safe CSV generator in `@dukaan-niti/domain` and `@dukaan-niti/validation`.
- Cloud Functions `createExpense`, `voidExpense`, `listExpenses`, `createPurchaseOrder`, `updatePurchaseOrderStatus`, `listPurchaseOrders`, `recordSupplierPayment`, and `getFinancialReport`.
- Web `FinanceReportsView` (P&L, Cash Flow, Expenses, Supplier Settlement, PO lifecycle, CSV download) and Mobile `app/reports.tsx`.

## [0.8.0-phase7] - 2026-12-05
### Added
- Consent-aware, frequency-capped Marketing Studio domain helpers and validation schemas (`@dukaan-niti/domain`, `@dukaan-niti/validation`).
- Draft-only Cloud Functions (`createCampaignDraft`, `markCampaignRecipientShared`, `listCampaignDrafts`) with opt-out filtering, 48h default cooldown, RBAC, and audit logging.
- Web `MarketingStudioView` and Mobile `app/marketing.tsx` with manual WhatsApp prefilled draft links.

## [0.9.0-phase8] - 2026-12-05
### Added
- Notification registration (`registerPushToken`) and live low-stock / Margin Guard / khata alerts (`listBusinessNotifications`, `markNotificationRead`) surfaced on Merchant Web overview & Mobile home dashboard.
- Role-guarded Platform Admin Cloud Functions (`getPlatformOperatorContext`, `adminListTenants`, `adminUpdateTenantConfig`, `adminListAuditLogs`) and standalone `apps/platform-admin` Operations Console UI with tenant quota/suspension management and audit log feed.
- End-to-end verification across `phase8-e2e.test.ts` (including Copilot quota exhaustion), `expo-doctor` `20/20`, and `docs/RELEASE_READINESS.md`.

## [1.0.0-transformation] - 2026-12-05
### Added
- `apps/medusa-backend`: Genuine MedusaJS v2 backend (`@medusajs/medusa@2.23.2`) with 5 custom modules, PostgreSQL/PGlite wire server (`startEmbeddedPostgres`), transactional `runPosCheckoutWorkflow` and `confirmAiProposalWorkflow`, `@google/genai` Retail Intelligence Engine (`11` allowlisted tools + Marathi word numbers + Advisor insights), subscribers, scheduled expiry digest job, and Store/Merchant/Admin HTTP routes + `dev:local` server.
- `packages/api-client`: `stripNullishDeep`, `invokeCallable`, `formatUserFriendlyError`, and `createMedusaApiClient`.
- `apps/merchant-web`: Migrated to App Router (`/`, `/pos`, `/inventory`, `/khata`, `/suppliers`, `/copilot`, `/reports`, `/marketing`, `/settings`) with `@tanstack/react-query`, `react-hook-form` + `zod`, 7-day Sales vs. Expenses SVG chart, 2-column POS Cash Register, scannable Inventory Data Table, Supplier bill image file picker, localized Marathi/Hindi/Hinglish/English categories/business types/tax modes, and overflow fixes.
- `apps/platform-admin`: Upgraded login form, server fail-closed Unauthorized screen, subscription plan controls, and AI telemetry metrics.
- `apps/merchant-mobile`: Persistent `AsyncStorage` offline queue (`src/lib/offlineStorage.ts`), Zustand POS store (`src/store/posStore.ts`), `expo-camera` barcode scanner modal, `expo-image-picker` bill photo capture, `expo-notifications` token registration, and home quick actions + floating Copilot FAB.
