# Implementation Plan — Phase 3: POS & Khata

## Goal
Implement server-authoritative Point-of-Sale (POS) billing and digital Khata (customer credit & payment ledger) with immutable append-only `ledgerEvents`, deterministic server-side subtotal/tax/discount/total calculation in integer paise, split-tender + credit sales, partial/full customer payment receipts, sale returns/reversals, offline draft queue with idempotent sync, and printable/shareable receipts across Web and Mobile.

## Existing code inspected
- Phase 2 Inventory (`products`, `inventoryMovements`), Customers (`customers` with `balanceProjectionMinor` and `creditLimitMinor`), `@dukaan-niti/domain`, `@dukaan-niti/validation`, `@dukaan-niti/localization`, `@dukaan-niti/api-client`, `functions`, `apps/merchant-web`, `apps/merchant-mobile`.

## Included scope
1. **Domain & Validation (`@dukaan-niti/domain`, `@dukaan-niti/validation`):**
   - `Sale`, `SaleLineItem`, `SaleTender`, `LedgerEvent`, `Invoice`, `OfflineSaleDraft`, `PaymentMethod` (`cash | upi | card | credit`).
   - Deterministic `computeSaleTotals` helper (server-authoritative line totals, tax in bps, item/cart discount in integer paise, COGS estimate, split tender reconciliation: `paidMinor + creditMinor === grandTotalMinor`). Never trust client totals or card PAN/CVV!
   - Zod schemas for `CreateSaleInput`, `RecordCustomerPaymentInput`, `ReverseSaleInput`, `ListSalesInput`, `ListLedgerEventsInput`.
2. **Cloud Functions (`functions/src/sales/`, `functions/src/ledger/`):**
   - `createSale`: transactional & idempotent (`idempotencyKey`); loads authoritative product prices/costs/units and customer record from Firestore; recomputes totals server-side; validates stock availability (`nextStock >= 0`) and customer credit limit (`balance + creditMinor <= creditLimitMinor` when `creditLimitMinor > 0`, or rejects credit sale without customer); deducts stock and writes `inventoryMovements`; posts immutable `sale` and `ledgerEvents` (`sale_debit` / `payment_credit` for khata); creates `invoices/{invoiceId}` with sequential/unique receipt number; updates `dashboardSummary/current` (`todaySalesMinor`, `paymentsReceivedMinor`, `creditGivenMinor`, `outstandingReceivablesMinor`, `estimatedGrossProfitMinor`, `lowStockCount`); writes `auditLogs`.
   - `recordCustomerPayment`: transactional & idempotent; posts immutable `payment` `ledgerEvent`, decrements `customers/{id}.balanceProjectionMinor` (never allowing client-supplied balance), updates `dashboardSummary.paymentsReceivedMinor` and `outstandingReceivablesMinor`, generates payment receipt summary.
   - `reverseSale`: requires `owner | admin | manager`; transactional & idempotent; validates sale not already reversed; restores stock via `return` `inventoryMovements`; posts reversal `ledgerEvents` referencing `reversalOfEventId` with `reason`; marks original sale `status: 'reversed'`; updates `dashboardSummary` and `auditLogs`.
   - `listSales`, `listLedgerEvents`, `reconcileCustomerBalance` (server-side reconciliation recomputing customer balance from authoritative `ledgerEvents`).
3. **Firestore Rules & Indexes (`firebase/`):**
   - Active member read on `sales`, `ledgerEvents`, `invoices`; direct client writes denied (`allow write: if false;`), enforcing append-only ledger immutability.
4. **Web & Mobile POS + Khata UI:**
   - Fast search/barcode POS cart, quantity + unit picker, discount, split tender (`cash`/`upi`/`card`/`credit`), customer selector for credit/partial payment, explicit review & confirm modal, receipt view, and sale reversal flow (for authorized roles).
   - Khata due list, customer ledger statement, partial/full payment recording, and WhatsApp/text payment reminder draft (draft only, never auto-sent).
   - Offline Draft Queue (`packages/api-client` / local storage adapter) labeling unsynced drafts with stable `idempotencyKey` and revalidating on sync without silent overwrites.

## Acceptance criteria
- [x] Server recomputes all totals, COGS, and taxes from authoritative product docs; tampered client totals are ignored.
- [x] Duplicate `createSale` / `recordCustomerPayment` / `reverseSale` retries with the same `idempotencyKey` post once.
- [x] Partial payments update customer balance accurately and reconcile against `ledgerEvents`.
- [x] Sale reversals reference original event/sale IDs, restore stock, and adjust balance/summary cleanly.
- [x] Concurrent sales respect stock availability; cross-tenant & unauthorized reversal attempts denied.
- [x] All unit, function, emulator rules/E2E tests, lint, typecheck, and builds pass.
