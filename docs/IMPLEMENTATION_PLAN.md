# Implementation Plan — Phase 2: Inventory & Customer Foundation

## Goal
Implement server-authoritative inventory and customer management across shared packages, Cloud Functions, Firestore rules/indexes, Merchant Web, and Merchant Mobile: product catalogue, explicit base units and unit conversions, immutable stock movements, stock adjustment review, CSV import with preview, customer CRM with consent & credit limits, search/filter/pagination, and demo store sample catalogue seeding.

## Existing code inspected
- Phase 1 identity, RBAC (`requireBusinessMember`), `businessService.ts`, Firestore rules, `@dukaan-niti/domain`, `@dukaan-niti/validation`, `@dukaan-niti/localization`, `@dukaan-niti/api-client`, `apps/merchant-web`, and `apps/merchant-mobile`.

## Included scope
1. **Domain & Validation (`@dukaan-niti/domain`, `@dukaan-niti/validation`):**
   - `Product`, `InventoryMovement`, `Customer`, `UnitConversionRule`, `CsvProductPreviewRow`.
   - Pure helpers: `normalizeSearchTerm`, `resolveProductBaseDelta` (enforcing unit compatibility or explicit conversion rules), `parseProductCsvPreview` (deterministic CSV parsing + validation), `canManageInventory`, `canSetCreditLimit`.
   - Zod v4 schemas for `UpsertProductInput`, `AdjustStockInput`, `ImportProductsCsvInput`, `ListProductsInput`, `ListMovementsInput`, `UpsertCustomerInput`, `ListCustomersInput`.
2. **Cloud Functions (`functions/src/inventory/`, `functions/src/customers/`):**
   - `upsertProduct` (creates/updates product, unique barcode check inside business, idempotent opening stock movement, updates `dashboardSummary.lowStockCount`).
   - `adjustStock` (requires `owner|admin|manager|inventory_staff`, validates unit compatibility, blocks negative stock, creates immutable `inventoryMovements` doc, updates `stockQty` + `lowStockCount` + `auditLogs` transactionally with `idempotencyKey`).
   - `listProducts`, `listProductMovements`, `importProductsCsv` (validates rows server-side and commits with idempotency).
   - `upsertCustomer`, `listCustomers` (enforces `owner|admin|manager` for `creditLimitMinor > 0`).
   - Demo tenant sample seeding inside `bootstrapDemoBusiness` (4 Pune kirana products + 2 sample customers).
3. **Firestore Rules & Indexes (`firebase/`):**
   - Active member read access for `products`, `inventoryMovements`, `customers`; direct client writes denied (`allow write: if false;`).
   - Composite indexes for product/customer/movement queries.
   - Emulator rules & E2E tests for unit mismatch denial, negative stock denial, cashier stock-adjustment denial, duplicate idempotency, and cross-tenant isolation.
4. **Web & Mobile UI:**
   - Inventory catalogue with search, category/low-stock filters, Add/Edit product, Stock Adjustment review & confirm modal, Movement history view, and CSV import preview (Web).
   - Customer CRM list/search, Add/Edit customer with consent & preferred language.

## Acceptance criteria
- [x] Stock mutations write immutable `inventoryMovements` and update `products/{id}.stockQty` atomically.
- [x] Incompatible unit adjustments (e.g. `l` on a `kg` product without conversion) are rejected server-side.
- [x] Cashiers cannot adjust stock or raise customer credit limits; cross-tenant access denied.
- [x] CSV import shows row-level validation preview before commit.
- [x] All unit, function, emulator rules/E2E tests, lint, typecheck, and builds pass.
