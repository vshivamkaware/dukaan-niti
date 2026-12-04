# Dukaan-Niti Development Progress

Status key: `Not Started` | `In Progress` | `Implemented` | `Testing` | `Verified` | `Blocked`

## Roadmap Phases

| Phase | Scope | Status | Notes |
|---|---|---|---|
| Phase 0 — Foundation | Monorepo, Expo/Next shells, shared packages, tokens, i18n, Emulator Suite, CI | Verified | `pnpm lint`, `typecheck`, `test`, `build`, `expo-doctor` (20/20), and `emulators:test` passed |
| Phase 1 — Identity & Shop Setup | Firebase Auth, user profile, create/join business, roles, shop profile, demo tenant, dashboard | Verified | 26 unit tests + 5 Emulator E2E/rules tests + Expo/Next builds passed |
| Phase 2 — Inventory & Customer Foundation | Products, units/conversions, stock movements, customers, search/filter/pagination, CSV preview | Verified | 32 unit tests + 8 Emulator E2E/rules tests passed |
| Phase 3 — POS & Khata | Cart, sales, split tender, credit sales, payments, immutable ledger events, receipts, reversals, offline drafts | Verified | 40 unit tests + 9 Emulator E2E/rules tests passed |
| Phase 4 — Supplier Bill Scanner & Margin Guard | Image upload, structured extraction, confidence, editable review, price comparison, alerts, purchase confirm | Verified | 48 unit tests + 10 Emulator E2E/rules tests passed |
| Phase 5 — AI Copilot & Voice-to-Ledger | Multilingual text/voice, allowlisted tools, preview/confirm/cancel, audit, quotas, fallback | Verified | 56 unit tests + 11 Emulator E2E/rules tests passed |
| Phase 6 — Suppliers, Expenses & Financial Reports | Suppliers, POs, payables, expenses, date-range P&L/cash-flow reports, CSV/PDF exports | Verified | 59 unit tests + 12 Emulator E2E/rules tests passed |
| Phase 7 — Merchant Growth (Marketing Studio) | Consent-aware segments, local-language promo/reminder drafts, WhatsApp prefilled draft, frequency caps | Verified | 62 unit tests + 13 Emulator E2E/rules tests passed |
| Phase 8 — Pilot Hardening & Release Prep | Notifications, web dashboard polish, admin console, offline sync hardening, security audit, release prep | Verified | 62 unit tests + 14 Emulator E2E/rules tests + expo-doctor 20/20 passed |
| Transformation — MedusaJS v2 + Gemini + App Router + Mobile | `apps/medusa-backend` (Postgres/PGlite), `@google/genai`, App Router Web + 2-col POS + Inventory Table, Platform Admin, Mobile AsyncStorage/Camera/Zustand | Verified | Monorepo lint/typecheck/tests/build + Medusa HTTP/workflow integration + Emulator E2E + Live 1280x800 browser QA passed |
| Phase 9 — Customer Marketplace | Separate customer app, store discovery, catalogue, cart, pickup/scheduled delivery | Blocked | Store API foundation (`GET /store/catalog`) staged; awaits Phase 9 activation |
| Phase 10 — Retail Network | Supplier marketplace, quotes, group buying, stock transfers, ONDC feasibility | Blocked | Requires Phase 9 + legal/ONDC participant onboarding |
