# Implementation Plan — Phase 4: Supplier Bill Scanner & Margin Guard

## Goal
Implement the Supplier Bill Scanner and deterministic Margin Guard across shared domain/validation, server-side `AIProvider` adapter (`GeminiAIProvider` + deterministic `MockAIProvider` fallback for emulator/offline tests), Cloud Functions, tenant-scoped Storage & Firestore rules, Merchant Web, and Merchant Mobile: image upload & validation, structured bill extraction with confidence & uncertain fields, editable review, duplicate bill detection, comparable historical cost comparison (blocking non-comparable unit/pack/tax mismatches), configurable alerts (>2% cost rise or <5% gross margin by default), negotiation draft, and explicit purchase confirmation updating stock + purchase-price history + supplier payables.

## Existing code inspected
- Phase 3 POS, Khata, Inventory (`products`, `inventoryMovements`), Firestore/Storage rules, `docs/AI_SYSTEM_PROMPT.md`, `docs/PRODUCT_SPEC.md`, `docs/SECURITY.md`.

## Included scope
1. **Domain & Validation (`@dukaan-niti/domain`, `@dukaan-niti/validation`):**
   - `Supplier`, `SupplierBill`, `SupplierBillLineItem`, `ExtractedBillDraft`, `MarginGuardComparison`, `MarginAlertConfig`.
   - Deterministic `evaluateMarginGuardLine(input)` helper:
     - Converts extracted quantity/unit to product `baseUnit` (or **blocks comparison** with `unit_mismatch` warning if non-comparable or pack/tax mismatch!).
     - Computes `previousCostPerBaseUnitMinor`, `newCostPerBaseUnitMinor`, `costChangePctBps` (basis points), `sellingPriceMinor`, `grossProfitPerUnitMinor`, `grossMarginBps`.
     - Flags alerts (`cost_rise` when `costChangePctBps > maxCostIncreaseBps` [default 200 bps = 2%]; `low_margin` when `grossMarginBps < minGrossMarginBps` [default 500 bps = 5%]).
     - Never auto-changes `sellingPriceMinor` or auto-commits stock!
   - `buildNegotiationDraft({ supplierName, items, language })`: generates localized negotiation message **draft**.
   - Zod schemas for extraction output (strict allowlist rejecting unexpected/injection fields), bill review/confirmation, supplier CRUD, and margin alert config.
2. **Server-Side AI Adapter (`functions/src/ai/aiProvider.ts`):**
   - `AIProvider` interface (`extractSupplierBill`, `parseCopilotCommand`) with timeout, structured Zod validation, prompt-injection defense (explicitly ignoring instructions embedded in uploaded bills/images), and quota tracking per business.
   - `GeminiAIProvider` using `GEMINI_API_KEY` + `GEMINI_MODEL` (never exposed to clients) via official REST/SDK call when configured; `DeterministicFallbackAIProvider` when `AI_PROVIDER=mock` or in local Emulator Suite without paid API keys (explicitly marking low confidence when image/text is unreadable!).
3. **Cloud Functions (`functions/src/suppliers/`, `functions/src/bill-scanner/`):**
   - `upsertSupplier`, `listSuppliers`.
   - `scanSupplierBill`: requires `owner|admin|manager|inventory_staff`; validates uploaded image metadata/content-type/size or base64/Storage path under `businesses/{businessId}/bills/...`; runs `AIProvider.extractSupplierBill`; detects duplicate `(supplierName/billNumber/billDate)` bills; runs deterministic `evaluateMarginGuardLine` against matched products; saves `supplierBills/{billId}` with `reviewStatus: 'pending_review'` (NEVER mutating stock or ledger during scan!).
   - `confirmSupplierBill`: requires `owner|admin|manager|inventory_staff`; takes merchant-edited line items, supplier link, `idempotencyKey`, and `markPaidMinor` / payable tracking; atomically updates `products` (`stockQty`, `purchaseCostMinor` — NEVER `sellingPriceMinor`), writes `purchase` `inventoryMovements`, records `supplierBills/{billId}.reviewStatus = 'confirmed'`, updates `suppliers/{id}.payableMinor` & `dashboardSummary.supplierAlertCount`, and writes `auditLogs`.
   - `listSupplierBills`.
4. **Storage & Firestore Rules (`firebase/`):**
   - `firebase/storage.rules`: allow authenticated active `owner|admin|manager|inventory_staff` to upload images (`image/jpeg`, `image/png`, `image/webp`, max 10 MB) strictly under `businesses/{businessId}/bills/{billUploadId}`, and active members to read their own business's bills only! Deny cross-tenant and non-image/oversized uploads.
   - `firebase/firestore.rules`: active member read on `suppliers`, `supplierBills`; direct client writes denied.
5. **Web & Mobile UI:**
   - Suppliers directory + Add Supplier.
   - Bill Scanner workflow: upload/select bill image (or paste sample bill text in emulator test mode), view extracted fields + confidence score + uncertain flags, edit line items, inspect deterministic Margin Guard alerts (cost rise %, gross margin %, unit mismatch warning) + negotiation draft, and explicitly Confirm Purchase before stock/cost updates!

## Acceptance criteria (Verified 2026-12-05)
- [x] `scanSupplierBill` never mutates `products` or `inventoryMovements` (`reviewStatus === 'pending_review'`).
- [x] Prompt injection text embedded in bill input is ignored and unexpected AI fields are stripped/rejected by strict Zod schemas.
- [x] Unreadable/low-confidence extractions surface explicit uncertainty warnings.
- [x] Unit/pack mismatch blocks price comparison instead of producing misleading % math.
- [x] Margin Guard flags >2% cost rise and <5% gross margin deterministically without auto-changing retail prices.
- [x] `confirmSupplierBill` is idempotent and atomically updates stock, purchase cost history, movements, and payables.
- [x] Storage rules allow valid tenant-scoped image uploads and reject oversized, non-image, or cross-tenant paths.
