# Implementation Roadmap

Build and validate a vertical slice at a time.

## Phase 0 — Foundation
Monorepo; Expo merchant app; Next.js merchant web/admin; shared TS config, lint, format, validation, localization; Firebase development config and Emulator Suite; `.env.example`; CI; design tokens.
**Acceptance:** clean install, apps boot, emulators start, checks pass, no secrets, prototype preserved.

## Phase 1 — Identity and shop setup
Firebase Auth, user profile, create/join business, memberships/roles, language, shop profile, labelled demo tenant, basic dashboard.
**Acceptance:** auth and onboarding work; cross-tenant access denied; staff roles tested.

## Phase 2 — Inventory and customer foundation
Products/categories/units, stock movement, customers, search/filter/pagination, CSV import preview.
**Acceptance:** server-authoritative stock, auditable movements, unit mismatch rejected, tenant tests pass.

## Phase 3 — POS and khata
Cart, sales, payment methods, credit sales, payment receipts, immutable ledger events, invoice, returns/reversals, idempotency, offline drafts.
**Acceptance:** no duplicate posting; balances reconcile; stock and sales consistent; server recomputes totals.

## Phase 4 — Supplier bill scanner and Margin Guard
Image upload, extraction schema, confidence, review/edit, deterministic price comparison, configurable alerts, purchase confirmation, negotiation draft.
**Acceptance:** AI never writes; uncertainty visible; non-comparable units block comparison; confirmation required.

## Phase 5 — AI Copilot
Text/voice, multilingual parsing, allowlisted tools, read-only Q&A, proposal/confirm/cancel, audit, quotas and fallback.
**Acceptance:** confirmation token bound to exact payload; backend revalidates; prompt injection and low-confidence tests pass.

## Phase 6 — Suppliers, expenses, reports
Supplier records, purchase orders, payables, expenses, date-range reports, CSV/PDF exports, reconciliation.
**Acceptance:** revenue/gross profit/estimated operating profit/cash flow clearly distinguished.

## Phase 7 — Merchant growth
Marketing Studio, local-language drafts, customer segments, consent, WhatsApp prefilled draft; official integration only after approval.
**Acceptance:** draft is not shown as sent; opt-out and frequency caps work.

## Phase 8 — Pilot hardening
Crash/analytics, performance, accessibility, backup/export, security review, Play Store policy/assets, support process.
**Acceptance:** pilot daily workflows reliable; critical/high issues closed; release build smoke-tested.

## Phase 9 — Customer marketplace (separate approval)
Customer app, store discovery, catalogue freshness, cart/checkout, pickup/scheduled delivery, order state machine, cancellations/refunds, support and pilot economics.

## Phase 10 — Retail network (separate approval)
Supplier marketplace, quotes, group buying, MOQs, transparent allocation, stock transfers, delivery integrations, privacy-protected insights, ONDC feasibility.
