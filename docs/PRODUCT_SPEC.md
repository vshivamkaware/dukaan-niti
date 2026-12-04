# Product Requirements — Dukaan-Niti

## Vision
Dukaan-Niti is a proactive AI Margin & Operations Copilot for local Indian retailers. It gives independent shops affordable digital operations, actionable intelligence and future access to local commerce and collective procurement.

**Initial market:** Pune, Maharashtra. **Initial segment:** kirana/general stores. **Languages:** Marathi, Hindi, Hinglish, English.

## Principles
1. Merchant-first; solve daily workflows before marketplace.
2. Local-language-first.
3. AI proposes; merchant confirms financial/stock mutations.
4. Explainable calculations grounded in business records.
5. Merchant data ownership and privacy.
6. Affordable on low-cost Android and variable connectivity.
7. Progressive expansion.

## Product surfaces
- **Business (Phase 1):** Expo merchant Android, Next.js merchant dashboard and admin console.
- **Shopping (later):** separate Expo customer app, nearby stores, catalogue, cart, orders, pickup/delivery, subscriptions, loyalty.
- **Network (later):** supplier marketplace, quotations, group buying, stock transfers, shared delivery integrations and privacy-protected retail intelligence.

## Phase 1 features

### Onboarding and business profile
Firebase Auth; create/join business; shop name/category/address/contact/hours; business language; units/tax/invoice preferences; staff invitations; CSV product/customer import with preview; clearly labelled demo tenant.

### Dashboard
Today's sales, payments received, credit given, outstanding balances, expenses, estimated gross profit, low-stock/expiry/supplier alerts, recent ledger activity and evidence-backed AI recommendations. Never label revenue as profit.

### Inventory
Product name, SKU, barcode, category, image, brand, variant, explicit base unit, conversions, purchase-cost history, selling price, stock, reorder point, supplier, batch/expiry tracking, movement history, barcode scanning, CSV import/export, product aliases for local-language voice matching.

### POS and sales
Fast search/barcode, cart, quantity, discounts, tax, cash/UPI/card/split tender recording, credit sale, partial payment, receipt/PDF, returns/refunds as reversal events, daily close and offline draft queue with idempotent sync. Never store card credentials.

### Customers and khata
Customer profile, consent-aware contact, purchase/payment history, credit limit, due dates, partial payments, statement export, dispute/correction flow, opt-in communication preferences.

### Suppliers and procurement
Supplier profile, purchase orders, goods received, supplier bills, purchase-price history by comparable product/unit/date, payables, quotations, returns and evidence-based supplier performance.

### Supplier bill scanner
Capture/upload; validate image; extract supplier/date/bill number/items/units/qty/unit cost/tax/total; expose confidence and uncertainty; editable review; duplicate bill detection; compare comparable historical cost; price and margin alerts; confirm before purchase/stock update.

### Margin Guard
Deterministic calculations for previous cost, new cost, selling price, gross profit/unit and gross margin %. Proposed configurable alerts: cost increase >2% or gross margin <5%. Flag unit/pack/tax mismatches. Draft negotiation text. Never auto-change retail prices or place orders.

### AI Copilot
Text/voice; Marathi/Hindi/Hinglish/English; strict intent/action schemas; read-only queries grounded in authorized records; mutation proposal with action/target/fields/totals/confidence/warnings; edit/cancel/confirm; short-lived confirmation bound to user/business/exact payload/idempotency key; revalidate on commit; audit log. Unknown/low-confidence intent asks a question.

Initial intents: `sale`, `udhar`, `payment`, `stock_update`, `purchase_draft`, `customer_lookup`, `stock_query`, `sales_summary`, `pending_payment_query`, `unknown`.

### Marketing and reports
Payment reminder drafts; local-language promos from selected products and approved prices; copy/WhatsApp prefilled draft; official provider integration only with consent. Expenses, cash flow, receivables/payables, gross-profit estimates, reports and exports.

## Later phases
- **Consumer commerce:** customer app, location/store discovery, current catalogue/availability, cart, checkout, pickup/scheduled delivery first, order status, cancellations/refunds, reorder/subscriptions, loyalty. Express delivery only with real capacity.
- **Retail network:** verified suppliers, quotations, group buying, MOQs, transparent allocation, inter-store transfers with both parties' approval, delivery partners, privacy-protected benchmarking.
- **ONDC:** separate feasibility and onboarding project; verify current specifications, certification and participant requirements. Do not claim integration without actual onboarding.

## Roles
`platform_owner`, `platform_admin`, `support_agent`, `business_owner`, `business_admin`, `manager`, `cashier`, `inventory_staff`, future `delivery_partner`, `customer`. Enforce least privilege server-side.

## Not in first release
Warehouses, own delivery fleet, guaranteed 10-minute delivery, lending, autonomous price changes, autonomous financial posting, nationwide marketplace and private-label manufacturing.
