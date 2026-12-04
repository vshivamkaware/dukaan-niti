# Implementation Plan — Phase 6: Suppliers, Expenses & Financial Reports

## Goal
Implement Purchase Orders (`draft -> approved -> received -> cancelled`), Supplier Payable Settlement, Shop Expenses (append/void with dashboard summary tracking), and Date-Range P&L & Cash Flow Financial Reports with formula-injection-safe CSV exports across shared domain/validation, Cloud Functions, Firestore rules/indexes, Merchant Web, and Merchant Mobile.

## Included scope
1. **Domain & Validation (`@dukaan-niti/domain`, `@dukaan-niti/validation`):**
   - `Expense`, `ExpenseCategory`, `PurchaseOrder`, `SupplierPayment`, `FinancialReportSummary`.
   - Deterministic `computeFinancialReportSummary(...)` explicitly separating Revenue, Estimated COGS, Gross Profit, Expenses, Estimated Operating Profit, Cash Inflow/Outflow, Net Cash Flow, and Stock Valuation.
   - `buildFinancialReportCsv(...)` with spreadsheet-formula neutralization (`=`, `+`, `-`, `@`).
   - Strict Zod schemas for Expenses, Purchase Orders, Supplier Payments, and Report queries.
2. **Cloud Functions (`functions/src/expenses/`, `functions/src/suppliers/`, `functions/src/reports/`):**
   - `createExpense`, `voidExpense`, `listExpenses` (`owner|admin|manager`).
   - `createPurchaseOrder`, `updatePurchaseOrderStatus`, `listPurchaseOrders`, `recordSupplierPayment` (`owner|admin|manager|inventory_staff` for POs; `owner|admin|manager` for supplier payments).
   - `getFinancialReport` (`owner|admin|manager` RBAC-guarded; computes date-range P&L, cash flow, inventory valuation, and CSV payload server-side).
3. **Firestore Rules & Indexes:**
   - Read-only active-member rules on `expenses`, `purchaseOrders`, `supplierPayments` (zero direct client writes).
   - Composite indexes for date-ordered queries.
4. **Web & Mobile UI:**
   - Web (`FinanceReportsView` + supplier payable/PO workflow) and Mobile (`app/reports.tsx` + link in `more.tsx`).

## Acceptance criteria (Verified 2026-12-05)
- [x] `createExpense` and `voidExpense` update `dashboardSummary.expensesMinor` atomically with idempotency and audit logs.
- [x] `updatePurchaseOrderStatus` enforces valid state transitions and receives stock + payable atomically only once on `received`.
- [x] `recordSupplierPayment` blocks overpayment above `payableMinor` and settles payables idempotently.
- [x] `getFinancialReport` enforces `owner|admin|manager` RBAC, separates estimated operating profit from cash flow, and returns safe CSV output.
- [x] Direct client writes to `expenses`, `purchaseOrders`, `supplierPayments` are denied by Firestore rules.
