# Security Audit Log

## Phase 0 — Foundation (Verified 2026-12-05)
- **Firestore & Storage default-deny rules:** Verified via `@firebase/rules-unit-testing` against Firebase Emulator Suite (`2/2` assertions passing for unauthenticated and authenticated contexts).
- **Secrets & client bundle separation:** `.env.example` contains variable names only; `.gitignore` blocks `.env*`, service account JSONs, and keystores; `GEMINI_API_KEY` has no `NEXT_PUBLIC_*` / `EXPO_PUBLIC_*` prefix.
- **Admin/Merchant surface isolation:** `apps/platform-admin` and `apps/merchant-web` are separate Next.js applications with separate origins/bundles.
- **Functions CORS & region:** `healthCheck` explicitly sets `region: 'asia-south1'` and `cors: false`.

## Phase 1 — Merchant Identity & Shop Setup (Verified 2026-12-05)
- **Server-authoritative memberships & invites:** All writes to `users/{uid}`, `users/{uid}/memberships/{businessId}`, `businesses/{businessId}`, `businesses/{businessId}/members/{uid}`, `staffInvites`, `inviteCodes`, `dashboardSummary`, and `auditLogs` are denied to direct client writes in `firestore.rules`.
- **No self-assigned owner/admin:** `inviteStaff` forbids `business_owner` and forbids `business_admin` from inviting another `business_admin`; `acceptStaffInvite` reads role strictly from the server-stored invite record.
- **Cross-tenant isolation:** Verified in both `rules.test.ts` (Owner A denied read on `businesses/biz_b`) and `phase1-e2e.test.ts` (Owner B receives HTTP 403 `permission-denied` from `getBusinessContext` on Business A).

## Phase 2 — Inventory & Customer Foundation (Verified 2026-12-05)
- **Server-authoritative stock & customer credit limits:** Direct client writes to `products`, `inventoryMovements`, and `customers` are denied in `firestore.rules`. `adjustStock` rejects `cashier` role (403) and unit mismatches (400); `upsertCustomer` rejects `cashier` setting `creditLimitMinor > 0` (403) and preserves server-derived `balanceProjectionMinor`.

## Phase 3 — POS & Khata (Verified 2026-12-05)
- **Financial immutability & server recomputation:** `createSale` ignores client totals and recomputes subtotal, tax, COGS, and tender reconciliation strictly from Firestore product prices/costs. `sales`, `ledgerEvents`, and `invoices` are read-only for clients in `firestore.rules`.
- **Reversal RBAC & credit safety:** `reverseSale` rejects `cashier` (403) and appends `sale_reversal_credit` events referencing `reversalOfEventId` instead of mutating or deleting past ledger entries. `recordCustomerPayment` blocks overpayment above current balance. No card numbers/CVVs are stored.

## Phase 4 — Supplier Bill Scanner & Margin Guard (Verified 2026-12-05)
- **Untrusted AI/upload isolation:** `AIProvider` runs strictly server-side with strict Zod validation (`.strict()`) and `sanitizeUntrustedBillLines` strips prompt-injection / HTML payloads. `scanSupplierBill` persists a `pending_review` bill document only and never writes `stockQty` or ledger events prior to merchant confirmation.
- **Storage & confirmation integrity:** `storage.rules` restricts `businesses/{businessId}/bills/{fileName}` writes to authenticated `owner|admin|manager|inventory_staff` with `<=10MB` `image/jpeg|png|webp`. `confirmSupplierBill` re-evaluates Margin Guard pricing deterministically and uses idempotency keys + Firestore transactions.

## Phase 5 — AI Copilot & Voice-to-Ledger (Verified 2026-12-05)
- **Two-step human confirmation & tamper resistance:** `proposeOrAnswerCopilot` writes `pending_confirmation` drafts bound to a cross-runtime canonical SHA-256 `payloadHash`, `createdByUid`, and 10-minute `expiresAt`; `confirmCopilotAction` rejects mismatched hashes, expired drafts, cross-user confirms, and unauthorized roles, locks execution atomically, and delegates strictly to authoritative POS/Khata/Inventory transactional services.
- **Prompt injection & quota controls:** Unsafe injection instructions are rejected as `unknown` with zero database side effects, daily per-business quota counters (`aiUsage/{dayKey}`) are enforced transactionally, and `aiConversations`, `aiActions`, `aiUsage` are read-only for clients in `firestore.rules`.

## Phase 6 — Suppliers, Expenses & Financial Reports (Verified 2026-12-05)
- **Report access & CSV safety:** `getFinancialReport` strictly requires `business_owner|business_admin|manager` (rejecting `cashier` with 403), computes P&L and cash flow server-side in integer paise, and neutralizes spreadsheet formula injection (`=`, `+`, `-`, `@`) in generated CSVs.
- **Payable & PO integrity:** Purchase order receiving is state-guarded so `stockQty` and `payableMinor` can increment once; `recordSupplierPayment` enforces `amountMinor <= payableMinor` inside Firestore transactions; `expenses`, `purchaseOrders`, `supplierPayments` deny direct client writes.

## Phase 7 — Merchant Growth (Marketing Studio) (Verified 2026-12-05)
- **Consent & anti-spam controls:** `createCampaignDraft` and `markCampaignRecipientShared` reject `cashier`/`inventory_staff` (`403`), enforce `communicationConsent === true`, enforce per-customer frequency-cap cooldowns inside Firestore transactions, and strictly generate manual share drafts without automated outbound messaging. `marketingCampaigns` rules restrict client reads to `owner|admin|manager` and deny all direct writes.

## Phase 8 — Platform Admin, Notifications & Release Hardening (Verified 2026-12-05)
- **Platform Operator Isolation & Fail-Closed Admin Console:** `platformRoles/{uid}` and `platformAuditLogs/{logId}` deny all direct client reads and writes in `firestore.rules`. Platform callables verify `requirePlatformRole(...)` server-side (`support_agent` can inspect tenant metadata/logs only and receives `403` on quota/suspension updates; regular merchants receive `403` on all admin endpoints). `apps/platform-admin` is a standalone Next.js origin (`:3001`) with a distinct header/theme and fail-closed unauthorized banner.
- **Notifications & Quota Hardening:** `pushTokens` and `notifications` deny direct client writes in Firestore rules; `adminUpdateTenantConfig` quota updates take effect immediately in transactional Copilot daily quota enforcement (`RESOURCE_EXHAUSTED`).
- **Scope Boundary:** No production credentials, live Gemini API calls, or production Firebase deployments exist in the codebase or repository history.
