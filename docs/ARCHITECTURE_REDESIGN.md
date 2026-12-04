# Dukaan-Niti Architecture Redesign (MedusaJS v2 + PostgreSQL + Gemini AI)

**Date:** 2026-12-05  
**Target Version:** Architecture v2.0

---

## 1. Architectural Shift
Dukaan-Niti transitions from a pure-Firebase CRUD backend to a **MedusaJS v2 + PostgreSQL** commerce & operations platform paired with **`@google/genai`** server-side AI intelligence, while retaining Firebase **strictly** for clearly scoped ancillary concerns.

```
┌───────────────────────────┐   ┌───────────────────────────────┐   ┌─────────────────────────┐
│  Merchant Android (Expo)  │   │  Merchant Web (Next.js App)   │   │ Platform Admin Portal   │
│  Expo Router + TQ + Zst   │   │  App Router + Tailwind + TQ   │   │ Next.js (:3001) +       │
│  RHF + Zod + Camera/Notif │   │  Recharts / SVG Charts        │   │ Medusa Admin Extensions │
└─────────────┬─────────────┘   └───────────────┬───────────────┘   └───────────┬─────────────┘
              │                                 │                               │
              └─────────────────┬───────────────┴───────────────────────────────┘
                                ▼  HTTPS + Bearer JWT (Merchant/Platform Scope)
              ┌──────────────────────────────────────────────────────────────────┐
              │       MedusaJS v2 Backend (`apps/medusa-backend`, Port 9000)     │
              │  ┌────────────────────────────────────────────────────────────┐  │
              │  │ Medusa Core Commerce Modules:                              │  │
              │  │ Product · Inventory · Stock Location · Sales Channel ·     │  │
              │  │ Pricing · Cart · Order · Payment · Store & Admin APIs      │  │
              │  └───────────────────────────┬────────────────────────────────┘  │
              │                              ▼  Module Links & Workflows         │
              │  ┌────────────────────────────────────────────────────────────┐  │
              │  │ Custom Dukaan-Niti Modules (`src/modules/`):               │  │
              │  │ 1. merchant-ops   (Store KYC, Branches, Staff RBAC, Plans) │  │
              │  │ 2. khata          (Immutable Credit Ledger, Reminders)     │  │
              │  │ 3. supplier-intel (Suppliers, POs, Bills, Margin Guard)    │  │
              │  │ 4. ai-intel       (Gemini @google/genai, Proposals, Quotas)│  │
              │  └───────────────────────────┬────────────────────────────────┘  │
              └──────────────────────────────┼───────────────────────────────────┘
                                             ▼  MikroORM / PostgreSQL (`pg`)
              ┌──────────────────────────────────────────────────────────────────┐
              │                   PostgreSQL (Authoritative DB)                  │
              │  Dev/Test Fallback: PGlite Wire-Protocol Server on 127.0.0.1     │
              └──────────────────────────────────────────────────────────────────┘

Ancillary Services (Explicit Boundary — Zero Authoritative Financial/Stock Records):
- Firebase Auth (Optional identity verification strategy bridging UID -> Medusa merchant user)
- Firebase Cloud Messaging (Device push delivery using push token table; alert state lives in Postgres)
- Firebase Storage (Raw uploaded bill images / posters when cloud bucket configured; extracted records live in Postgres)
```

---

## 2. Authoritative Data Ownership Matrix

| Domain Data | Authoritative Store | Ancillary / Mirror Policy |
|---|---|---|
| Products, Variants, Barcodes, Prices (`paise`), Tax | **PostgreSQL (Medusa Product + Pricing + `merchant-ops` metadata)** | Offline read cache on Android device (TanStack Query persistence / AsyncStorage) |
| Stock Levels, Locations, Expiry & Movements | **PostgreSQL (Medusa Inventory + `retail-inventory` expiry/movement ledger)** | Never stored authoritatively in Firestore |
| POS Orders, Line Items, Tenders, Receipts, Reversals | **PostgreSQL (Medusa Order/Payment + append-only reversal log)** | Local device offline draft queue until synced with `idempotencyKey` |
| Customer Accounts & Khata Credit Ledger Events | **PostgreSQL (`khata` module — append-only `khata_ledger_event`)** | Balance computed & verified transactionally inside Postgres |
| Suppliers, Purchase Orders, Scanned Bills, Margin Alerts | **PostgreSQL (`supplier-intel` module)** | Raw bill binary may reside in Firebase Storage or local upload store |
| AI Proposals, SHA-256 Action Locks, Usage & Token Cost | **PostgreSQL (`ai-intel` module)** | Daily token/cost quotas + confirmation state enforced transactionally |
| Push Device Tokens & Auth Session Proofs | **Firebase Auth / FCM (optional) + Postgres token registry** | Identity claims mapped via Medusa Auth Strategy (`custom-firebase-jwt` or Medusa native email/JWT) |

---

## 3. Custom Medusa Modules (`apps/medusa-backend/src/modules/`)

1. **`merchant-ops` Module:**
   - Models: `MerchantBusiness`, `BusinessBranch`, `BusinessMembership`, `SubscriptionPlan`, `StaffInvite`, `ShopExpense`, `AuditEntry`.
   - Roles: `business_owner`, `business_admin`, `manager`, `cashier`, `inventory_staff`.
   - Platform scope: `platform_owner`, `platform_admin`, `support_agent`.
2. **`retail-inventory` Module (paired with Medusa Product & Inventory):**
   - Models: `ProductRetailExtension` (aliases in Marathi/Hindi/Hinglish, `base_unit`, `unit_conversions`, `purchase_cost_minor`, `reorder_point`, `track_expiry`), `ExpiryBatch`, `StockMovementRecord`.
   - Enforces comparable unit conversions & blocks incompatible unit adjustments.
3. **`khata` Module:**
   - Models: `KhataCustomer` (linked with Medusa Customer when syncing), `KhataLedgerEvent` (append-only `sale_debit`, `payment_credit`, `sale_reversal_credit`, `payment_reversal_debit`).
   - Reconciles `balance_projection_minor` against ledger sum.
4. **`supplier-intel` Module:**
   - Models: `SupplierProfile`, `PurchaseOrderRecord`, `SupplierBillRecord`, `SupplierPaymentRecord`.
   - Implements deterministic Margin Guard comparison (`evaluateMarginGuardLine`), `pending_review -> confirmed` atomic workflows, and payable settlement.
5. **`ai-intel` Module:**
   - Models: `AiConversationRecord`, `AiActionProposal` (`payload_hash`, `expires_at`, `created_by_uid`, `status`), `AiUsageMetric` (`prompt_tokens`, `output_tokens`, `estimated_cost_micros`, `requests_count`).
   - Powered by official **`@google/genai`** SDK (`GoogleGenAI`) with allowlisted Function Calling, strict JSON `responseSchema` validation via Zod, multimodal bill image OCR, configurable `GEMINI_MODEL` (`gemini-2.5-flash` default), rate limiting, retries/timeouts, and deterministic local fallback for offline tests/emulators.

---

## 4. Consumer Marketplace Readiness (Medusa Store API)
By adopting Medusa v2 Core (`Product`, `SalesChannel`, `Cart`, `Order`, `Inventory`, `StockLocation`) as the merchant catalog & order backbone:
- Merchants expose selected SKUs to a per-shop Medusa **Sales Channel** (`storefront_enabled: true`).
- Future **Customer Android App** talks directly to `/store/products`, `/store/carts`, `/store/orders` scoped by tenant `sales_channel_id` and `stock_location_id`, eliminating any duplicate catalog sync!

---

## 5. Migration & Legacy Preservation Safety
- Existing `packages/domain`, `packages/validation`, `packages/localization`, and `packages/ui-tokens` remain shared single sources of truth (imported by Medusa Backend, Next.js Web/Admin, and Expo Mobile).
- Existing `functions/` + `firebase/` rules remain intact during migration so zero verified functionality regresses while `apps/medusa-backend` + upgraded Next.js & Expo apps become primary.
