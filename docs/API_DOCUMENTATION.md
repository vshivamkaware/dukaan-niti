# Dukaan-Niti API Documentation

Complete API reference for the **Dukaan-Niti** retail operating system, covering:
1. **MedusaJS v2 + PostgreSQL HTTP REST API** (`apps/medusa-backend`, default local port `9000`)
2. **Firebase Cloud Functions (Callable v2 & HTTP)** (`functions/`, region `asia-south1`, emulator port `5001`)

---

## 1. Base URLs & Environments

| Service | Local Development URL | Notes |
|---|---|---|
| **Merchant Web** | `http://localhost:3000` | Next.js 16 App Router UI + Public Landing Page |
| **Platform Admin** | `http://localhost:3001` | Operator-only tenant & quota governance console |
| **MedusaJS v2 Backend** | `http://127.0.0.1:9000` | PostgreSQL / embedded PGlite + `@google/genai` engine |
| **Firebase Functions Emulator** | `http://127.0.0.1:5001/demo-dukaan-niti/asia-south1` | All callable & HTTP functions |
| **Firebase Auth Emulator** | `http://127.0.0.1:9099` | Identity Toolkit emulator |
| **Firebase Emulator UI** | `http://127.0.0.1:4000` | Local Firestore / Auth / Functions inspector |

> **`.env` Configuration Note:** Place your Firebase & Gemini environment variables in the monorepo root `.env` file. All workspace apps (`merchant-web`, `platform-admin`, `merchant-mobile`, `medusa-backend`, and `functions` emulator) automatically load root `.env`. When `NEXT_PUBLIC_FIREBASE_USE_EMULATOR=true`, the client automatically targets `demo-dukaan-niti` on local emulators even if your production `NEXT_PUBLIC_FIREBASE_PROJECT_ID` is set in `.env`.

---

## 2. Core Engineering & Financial Invariants

1. **Integer Money (`INR` Paise):** Every monetary field ending in `Minor` uses integer **paise** (`1 INR = 100 paise`, e.g., `₹68.00` = `6800`). Clients never pass authoritative totals or margins; the server recomputes subtotal, GST tax, COGS, and grand total.
2. **Explicit Units:** Quantities pair a positive number with an explicit `UnitCode` (`kg`, `g`, `l`, `ml`, `pcs`, `pack`, `box`, `dozen`).
3. **Append-Only History:** Sales, stock movements, and customer Khata ledger events are immutable. Corrections create reversal/adjustment events rather than overwriting history.
4. **Idempotency:** Every mutating operation accepts an `idempotencyKey` (`8–128` chars) so retries and offline queue syncs never double-post sales, payments, or stock changes.
5. **Human Confirmation for AI Mutations:** Copilot mutating proposals (`sale`, `udhar`, `payment`, `stock_update`, `purchase_draft`) return a `pending_confirmation` draft with a canonical **SHA-256 `payloadHash`** and `expiresAt`. Confirmation commits only if the hash matches identically and has not expired.
6. **Tenant Isolation & RBAC:** Client-supplied `businessId` is always verified server-side against active `businesses/{businessId}/members/{uid}` membership and role (`business_owner`, `business_admin`, `manager`, `cashier`, `inventory_staff`).

---

## 3. Authentication

### Firebase Cloud Functions (`onCall`)
Every callable function (except `healthCheck`) requires a valid Firebase Auth ID token attached automatically by `httpsCallable(...)` from `@dukaan-niti/api-client`:
```http
POST http://127.0.0.1:5001/demo-dukaan-niti/asia-south1/<functionName>
Content-Type: application/json
Authorization: Bearer <FIREBASE_ID_TOKEN>

{ "data": { ... } }
```

### MedusaJS v2 HTTP API
- Storefront & health endpoints (`GET /health`, `GET /store/catalog`) are read-only without exposing private supplier costs or Khata data.
- Merchant & Admin endpoints accept `Authorization: Bearer <FIREBASE_ID_TOKEN>` and scope queries by `businessId`.

---

## 4. MedusaJS v2 + PostgreSQL HTTP Endpoints (`:9000`)

### `GET /health`
Verifies PostgreSQL connectivity and whether `GEMINI_API_KEY` is configured server-side.

**Response (`200 OK`):**
```json
{
  "status": "ok",
  "service": "dukaan-niti-medusa-backend",
  "postgresConnected": true,
  "geminiConfigured": true,
  "timestampIso": "2026-12-05T06:00:00.000Z"
}
```

### `GET /store/catalog`
Read-only consumer storefront catalog foundation (`selling_price_minor` only; supplier costs, margins, and customer Khata are never exposed).

| Query Param | Type | Description |
|---|---|---|
| `businessId` | `string` (optional) | Scope catalog to one active, non-suspended store |
| `search` | `string` (optional) | Case-insensitive product name filter |

**Response (`200 OK`):** `{ "items": [...], "currency": "INR" }`

### `GET /merchant/advisor?businessId=<id>`
Runs `GeminiRetailIntelligenceEngine.generateAdvisorInsights` on PostgreSQL sales, inventory, supplier bills, and expenses to return date-scoped margin, expiry, and low-stock insights.

### `GET /merchant/reports?businessId=<id>&startDateIso=YYYY-MM-DD&endDateIso=YYYY-MM-DD`
Returns posted sales counts, `grossSalesMinor`, `estimatedCogsMinor`, `estimatedGrossProfitMinor`, `totalExpensesMinor`, `estimatedNetProfitMinor`, active expenses, and a **7-day `dailySeries`** (`[{ dateIso, salesMinor, expensesMinor }]`).

### `GET /merchant/inventory/products?businessId=<id>&search=<term>`
Lists active catalog products from PostgreSQL ordered by `normalized_name`.

### `POST /merchant/inventory/products`
Creates or updates a product in PostgreSQL (`retail_products`).
```json
{
  "id": "optional_prod_id",
  "businessId": "demo_pg_001",
  "name": "Indrayani Rice",
  "aliases": ["तांदूळ", "rice"],
  "category": "grains_pulses",
  "baseUnit": "kg",
  "purchaseCostMinor": 5800,
  "sellingPriceMinor": 6800,
  "taxRateBps": 0,
  "stockQty": 42,
  "reorderPoint": 10
}
```

### `POST /merchant/pos/sales`
Executes `runPosCheckoutWorkflow` inside an atomic PostgreSQL transaction: recomputes line amounts & GST, decrements `retail_products.stock_qty`, appends `stock_movements`, appends `khata_ledger_events` for credit tenders, and enforces `(business_id, idempotency_key)`.
```json
{
  "businessId": "demo_pg_001",
  "actorUid": "owner_pg_001",
  "customerId": "optional_customer_id",
  "items": [{ "productId": "prod_1", "quantity": 2, "unit": "kg" }],
  "discountMinor": 0,
  "tenders": [{ "method": "cash", "amountMinor": 13600 }],
  "idempotencyKey": "pos_20261205_001"
}
```

### `GET /merchant/khata?businessId=<id>`
Returns `{ customers, ledgerEvents }` from PostgreSQL `khata_accounts` and append-only `khata_ledger_events`.

### `GET /merchant/suppliers/bills?businessId=<id>`
Returns `{ suppliers, bills }` from PostgreSQL `suppliers` and `supplier_bills`.

### `POST /merchant/ai/copilot`
Dual-mode endpoint:
- **Propose / Query** (pass `{ businessId, actorUid, utterance, language, mode }`): Runs `GeminiRetailIntelligenceEngine.parseCopilotCommand` (with 11 allowlisted tools and Marathi/Hindi/Hinglish/English parsing). Mutating proposals persist into `ai_proposals` with `payloadHash` & `expiresAt`.
- **Confirm Proposal** (pass `{ businessId, actorUid, proposalId, expectedPayloadHash, idempotencyKey }`): Executes `confirmAiProposalWorkflow` transactionally in PostgreSQL only if `expectedPayloadHash` matches identically and the proposal has not expired.

### `GET /admin/dukaan/tenants`
Returns metadata-only tenant list (`id`, `name`, `city`, `state`, `business_type`, `verification_status`, `subscription_plan`, `daily_ai_quota`, `suspended`, `is_demo`, aggregated `ai_requests_total`, `ai_cost_micros_total`).

---

## 5. Firebase Cloud Functions Reference (`asia-south1`)

All client calls should go through `createMerchantApiClient(functions)` from `@dukaan-niti/api-client`, which validates payloads with Zod, strips `null`/`undefined` keys (`stripNullishDeep`), and formats errors via `formatUserFriendlyError`.

### Health
- `GET healthCheck` (HTTP `onRequest`): Returns `{ status: 'ok', service: 'dukaan-niti-functions', emulator, timestampIso }`.

### Identity, Shop Setup & Staff RBAC
| Function | Required Role | Idempotent | Summary |
|---|---|---|---|
| `upsertUserProfile` | Authenticated | — | Create/update user display name & preferred language (`mr`/`hi`/`hinglish`/`en`) |
| `createBusiness` | Authenticated | Yes | Create real retail tenant + assign `business_owner` membership |
| `bootstrapDemoBusiness` | Authenticated | Yes | Create clearly labeled Pune Kirana Demo tenant with coherent products, customers, sales, ledger & expense |
| `updateShopProfile` | Owner / Admin | — | Update shop name, category, address, GST mode/GSTIN, default language |
| `inviteStaff` | Owner / Admin | — | Generate 8-char invite code for `business_admin`, `manager`, `cashier`, or `inventory_staff` |
| `acceptStaffInvite` | Authenticated | — | Redeem invite code and join tenant with server-stored role |
| `updateMemberRole` | Owner / Admin | — | Change member role (owner cannot be demoted) |
| `revokeMember` | Owner / Admin | — | Revoke staff access immediately |
| `getBusinessContext` | Active Member | — | Fetch user profile, memberships, active business, `dashboardSummary`, staff & pending invites |

### Inventory & Customers
| Function | Required Role | Idempotent | Summary |
|---|---|---|---|
| `upsertProduct` | Owner / Admin / Manager / Inventory | Optional | Create or update product catalog SKU, aliases, barcode, units, costs |
| `adjustStock` | Owner / Admin / Manager / Inventory | Yes | `adjustment_in` / `adjustment_out` with required reason and immutable `inventoryMovements` audit record |
| `listProducts` | Active Member | — | Paginated/filtered product catalog search |
| `listProductMovements` | Active Member | — | Immutable movement audit trail for a product |
| `importProductsCsv` | Owner / Admin / Manager / Inventory | Yes | Batch import validated CSV rows (`<= 200` per call) |
| `upsertCustomer` | Active Member | — | Create/update Khata customer with communication consent & credit limit |
| `listCustomers` | Active Member | — | List active Khata customer accounts |

### POS Billing & Khata Ledger
| Function | Required Role | Idempotent | Summary |
|---|---|---|---|
| `createSale` | Active Member | Yes | Atomic POS checkout: validates stock, recomputes totals/GST/COGS, decrements stock, issues invoice, posts `sale_debit` to Khata on credit tender |
| `reverseSale` | Owner / Admin / Manager | Yes | Append-only sale reversal restoring stock & posting `sale_reversal_credit` |
| `listSales` | Active Member | — | List recent posted & reversed bills |
| `recordCustomerPayment` | Active Member | Yes | Record Cash/UPI/Card payment (`payment_credit`) reducing customer Khata balance |
| `listLedgerEvents` | Active Member | — | List immutable Khata `ledgerEvents` |
| `reconcileCustomerBalance` | Active Member | — | Recompute authoritative balance from all `ledgerEvents` and compare to projection |

### Suppliers, Bill Scanner & Margin Guard
| Function | Required Role | Idempotent | Summary |
|---|---|---|---|
| `upsertSupplier` | Owner / Admin / Manager / Inventory | — | Create/update supplier directory record |
| `listSuppliers` | Active Member | — | List suppliers with `payableMinor` |
| `scanSupplierBill` | Owner / Admin / Manager / Inventory | — | Extract bill lines via `GeminiAIProvider` / deterministic fallback, detect duplicate bills, run Margin Guard without mutating stock |
| `confirmSupplierBill` | Owner / Admin / Manager / Inventory | Yes | Commit human-reviewed bill lines, update weighted-average purchase cost, increment stock & supplier payable |
| `listSupplierBills` | Active Member | — | List scanned & confirmed supplier bills |

### AI Copilot & Voice-to-Ledger
| Function | Required Role | Idempotent | Summary |
|---|---|---|---|
| `proposeOrAnswerCopilot` | Active Member | — | Parse `mr`/`hi`/`hinglish`/`en` utterance (`text` or `voice_transcript`); answer read-only queries immediately or create `pending_confirmation` draft with SHA-256 `payloadHash` |
| `reviseCopilotAction` | Draft Creator / Manager+ | — | Edit draft quantity or payment amount and recompute `payloadHash` |
| `confirmCopilotAction` | Draft Creator / Manager+ | Yes | Verify `expectedPayloadHash` & expiry, then execute sale/udhar/payment/stock update atomically |
| `cancelCopilotAction` | Draft Creator / Manager+ | — | Cancel draft with zero ledger/stock side effects |
| `listAiConversations` | Active Member | — | Load conversation history & pending confirmation drafts |

### Expenses, Purchase Orders & Financial Reports
| Function | Required Role | Idempotent | Summary |
|---|---|---|---|
| `createExpense` | Owner / Admin / Manager | Yes | Record shop operating expense |
| `voidExpense` | Owner / Admin / Manager | — | Void expense with reason (retains audit record) |
| `listExpenses` | Owner / Admin / Manager | — | List shop expenses |
| `createPurchaseOrder` | Owner / Admin / Manager / Inventory | Yes | Create `draft` PO |
| `updatePurchaseOrderStatus` | Owner / Admin / Manager / Inventory | Yes | Transition PO `draft -> approved -> received / cancelled` |
| `listPurchaseOrders` | Active Member | — | List POs |
| `recordSupplierPayment` | Owner / Admin / Manager | Yes | Settle supplier payable (blocks overpayment) |
| `getFinancialReport` | Owner / Admin / Manager | — | Accrual P&L + Cash Flow + formula-neutralized CSV export |

### Marketing Studio & Notifications
| Function | Required Role | Idempotent | Summary |
|---|---|---|---|
| `createCampaignDraft` | Owner / Admin / Manager | Yes | Filter consented customers + frequency-cap cooldown (`wa.me` drafts, never auto-sent) |
| `markCampaignRecipientShared` | Owner / Admin / Manager | — | Audit manual WhatsApp handoff & update cooldown timestamp |
| `listCampaignDrafts` | Owner / Admin / Manager | — | List saved marketing drafts |
| `registerPushToken` | Authenticated | — | Register Android/Web FCM push token |
| `listBusinessNotifications` | Active Member | — | List low-stock, Margin Guard & Khata alerts |
| `markNotificationRead` | Active Member | — | Mark alert as read |

### Platform Admin (`apps/platform-admin`)
| Function | Required Role | Summary |
|---|---|---|
| `getPlatformOperatorContext` | Platform Operator | Verify server-side `platformRoles/{uid}` status (`platform_owner`, `platform_admin`, `support_agent`) |
| `adminListTenants` | Platform Operator | Metadata-only tenant list (no private customer lists or ledger balances) |
| `adminUpdateTenantConfig` | `platform_owner` / `platform_admin` | Update `dailyAiQuota` or `suspended` status with mandatory `platformAuditLogs` entry |
| `adminListAuditLogs` | Platform Operator | View platform audit trail |
| `bootstrapEmulatorOperator` | **Emulator Only** | Grants `platform_owner` in local Firebase Emulator (`permission-denied` in production) |

---

## 6. Common Errors & Troubleshooting

| Error | Cause | Fix |
|---|---|---|
| `OPTIONS ... 404` / CORS error on `5001` | Emulators stopped or project ID mismatch | Ensure `pnpm emulators:start` is running; `@dukaan-niti/api-client` routes `useEmulator: true` to `demo-dukaan-niti`. |
| `403 Platform operator authorization required` | Signed-in user has no `platformRoles/{uid}` doc | In local emulator mode, click **Local Emulator Operator Sign-In (Demo)** on `:3001`. |
| `429 RESOURCE_EXHAUSTED` | Tenant hit `dailyAiQuota` | Retry tomorrow, adjust quota in Platform Admin (`:3001`), or enter bill/POS manually. |
| `Payload hash mismatch` | Copilot action edited/tampered after preview | Refresh pending drafts or click **Analyze / Draft** again to get a fresh `payloadHash`. |
