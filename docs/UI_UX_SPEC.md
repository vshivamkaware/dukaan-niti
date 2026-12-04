# Dukaan-Niti UI/UX Specification

## Direction
Premium, modern, trustworthy Indian retail SaaS. Simple enough for a busy shopkeeper, not a dense ERP. Default light theme; optional dark theme later.

## Initial semantic palette
- Brand violet `#4C2BD9`, brand accent `#6338E8`, soft lavender `#EEE9FF`.
- Surface `#FFFFFF`, subtle surface `#F7F6FC`.
- Primary text `#17152B`, secondary `#68657A`, border `#E7E4F0`.
- Success `#168A50`, warning `#B96A00`, danger `#C83232`.
Check contrast and accessibility; use semantic tokens, not scattered hard-coded colors.

## Merchant navigation
Bottom tabs: Home, Copilot, Inventory, Khata, More. Prominent New Sale action. Secondary: POS, Bill Scanner, Customers, Suppliers, Purchase Orders, Invoices, Expenses, Reports, Marketing Studio, Settings.

## Required screens
- Onboarding: language first, shop category/profile, permission rationale, import products, demo data explicitly labelled.
- Dashboard: sales, payments, credit/outstanding, expenses, gross profit estimate definition, low stock, expiry, supplier price alerts, recent activity, evidence-backed AI suggestions.
- Copilot: text/mic, suggestions, editable transcript, processing states, preview, warnings, edit/cancel/confirm, success only after backend commit.
- Bill scanner: capture/upload, preview/retake, extraction, confidence, editable line items, price comparison, margin warning, confirm.
- Inventory: search/filter, product rows, add/edit, product detail, movement history, stock adjustment review.
- Khata: due list, customer ledger, add credit/payment, statement, reminder draft.
- POS: barcode/search, cart, quantity, discounts/tax, payment, credit sale, review, receipt.

## Interaction rules
- Touch targets ideally 44–48 dp or larger.
- One-handed frequent workflows.
- Plain language; familiar retail terminology.
- Always show unit with quantity and date range with chart.
- Loading, empty, error, offline, permission-denied and success states.
- Never rely on color alone.
- Confirm destructive/financial actions.
- Undo only when implemented as safe reversal.
- Screen reader labels and font scaling.
- Marathi/Hindi strings must be tested for wrapping/clipping.

## Web
Responsive dashboard; desktop sidebar, mobile compact nav; tables with search/filter/pagination; clear form validation; charts with units/date range; admin console visually distinct.
