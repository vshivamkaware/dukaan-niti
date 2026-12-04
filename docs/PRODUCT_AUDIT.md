# Dukaan-Niti Product Audit

**Date:** 2026-12-05  
**Scope:** End-to-end inspection of `@dukaan-niti/merchant-web`, `@dukaan-niti/platform-admin`, `@dukaan-niti/merchant-mobile`, `functions/` (Firebase Cloud Functions), `packages/*`, and live browser inspection of `http://localhost:3000` and `http://localhost:3001` backed by Firebase Emulators.

---

## 1. Executive Summary
While the repository currently implements 48 Firebase Cloud Functions across Phases 0–8 with passing emulator rules and E2E tests, live inspection of the running applications revealed serious architectural, product-workflow, and UI/UX gaps that make the current build feel like a developer test harness rather than a production retail SaaS platform:

1. **Non-standard commerce backend:** Inventory, POS, orders, customers, suppliers, and billing were hand-rolled on top of Firestore documents inside monolithic callable handlers instead of MedusaJS v2 + PostgreSQL relational commerce modules, workflows, and Store/Admin APIs.
2. **Broken live client-callable contracts (`HTTP 400` in real browser execution):** Optional fields passed as `null` or unsanitized through Firebase JS `httpsCallable` (`conversationId: null`, `search: null`, `customerId: null`) trigger Zod validation `400 Bad Request` errors on initial screen loads across AI Copilot, POS, Inventory, and Khata—and the UI dumps raw Zod JSON issue arrays onto red alert banners.
3. **Demo Data Integrity Conflict:** `bootstrapDemoBusiness` seeds `dashboardSummary/current` with illustrative numbers (`₹18,450` Today's Sales), while `sales`, `ledgerEvents`, and `getFinancialReport` return `0` / `₹0`, causing contradictory numbers on the very first merchant session.
4. **Thin AI Adapter:** `functions/src/ai/aiProvider.ts` uses raw `fetch` REST calls to Gemini without `@google/genai`, function calling (`tools`), schema-constrained multimodal bill understanding, token/cost tracking, or structured advisor analytics over historical records.
5. **Single-Page Monolithic State Switching:** `apps/merchant-web/src/app/page.tsx` renders all 9 views via local React state on `/` with zero Next.js App Router routes, breaking Back/Forward navigation, bookmarks, and URL state.
6. **Missing Mobile Device & Offline Stack:** `apps/merchant-mobile` lacks `@tanstack/react-query`, `react-hook-form`, `zustand`, `expo-camera`, `expo-image-picker`, `expo-notifications`, persistent local storage (uses volatile `createMemoryStorageAdapter`), and thumb-first POS / floating AI ergonomics.

---

## 2. Detailed Product & Workflow Findings

| Area | Severity | Observed Defect | Production Impact |
|---|---|---|---|
| **Backend Commerce** | **Critical** | Hand-built Firestore commerce tables (`products`, `sales`, `invoices`, `suppliers`, `purchaseOrders`) lack relational foreign keys, Medusa Inventory Locations, Cart/Order/Fulfillment/Tax workflows, and Store API readiness for Customer Marketplace. | Cannot scale cleanly to multi-branch retail or Phase 9 Consumer Marketplace without duplicating an entire commerce engine. |
| **API Client Serialization** | **Critical** | `proposeOrAnswerCopilot`, `listProducts`, and `listLedgerEvents` fail with HTTP 400 in live browser sessions when optional inputs evaluate to `null`; stale errors persist even after subsequent `200 OK` calls. | Merchants hit blocking red Zod JSON dumps immediately upon opening POS, Inventory, Khata, or Copilot. |
| **AI & Multimodal OCR** | **High** | `GeminiAIProvider` uses manual REST `fetch` without `@google/genai`, no function-calling tool loop for read-only shop intelligence, and Bill Scanner web UI only has a raw text `<textarea>` with no image upload/preview flow. | Shopkeepers cannot photograph paper wholesale bills or ask rich operational questions ("which supplier raised prices this month?"). |
| **Demo Tenant Seeding** | **High** | `bootstrapDemoBusiness` fakes summary metrics without creating corresponding sample sales, khata ledger events, supplier bills, or alerts. | Overview shows `₹18,450` sales while Recent Activity is empty (`0`) and Financial Report shows `₹0`. |
| **POS Ergonomics** | **High** | Web POS stacks catalog, cart, and tender buttons vertically; cart lines miss `+/-` steppers & delete buttons; no explicit Subtotal/GST breakdown line items. | Slow multi-step scrolling for rush-hour billing. |
| **Mobile Capabilities** | **High** | Mobile POS stores offline drafts in volatile RAM (`createMemoryStorageAdapter`), lacks React Query cache/optimistic states, and lacks `expo-camera` / `expo-image-picker` / `expo-notifications`. | Offline drafts vanish on app kill; no real barcode/bill camera flow. |
| **Platform Admin** | **Medium** | Standalone app runs only minimal tenant quota table; lacks subscription plans, verification queue, AI token/cost analytics, and Medusa Admin commerce integration. | Operators lack true SaaS billing, KYC verification, and cost telemetry. |

---

## 3. Useful vs. Non-Useful Patterns Audited
- **Keep & Elevate:** Integer paise money math (`assertSafePaise`, `formatInr`), explicit `UnitCode` conversion & mismatch blocking, append-only `ledgerEvents` reversals, SHA-256 hash-bound human confirmation for financial/stock AI mutations, deterministic Margin Guard comparison math, consent/cooldown Marketing checks, and Marathi/Hindi/Hinglish/English copy architecture.
- **Deprecate & Replace:** Firestore-as-authoritative-commerce-DB, monolithic `state`-switched web shell on `/`, raw REST Gemini calls, volatile mobile memory offline queue, and raw Zod JSON error dumping.
