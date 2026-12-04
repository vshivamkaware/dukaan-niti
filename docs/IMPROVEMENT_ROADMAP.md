# Dukaan-Niti Transformation & Improvement Roadmap

**Date:** 2026-12-05  
**Objective:** Upgrade Dukaan-Niti into a cohesive, production-grade **MedusaJS v2 + PostgreSQL + `@google/genai` + Next.js + Expo** retail operating system.

---

## Stage 1 — Audit & Architecture Foundation (Current)
- [x] Full codebase & dependency inspection (`@medusajs/medusa@2.23.2`, `@google/genai@3.7.0`, `zod@4.6.7`, `@tanstack/react-query@5.108.4`, `react-hook-form@7.92.0`, `zustand@5.1.0`, `expo-camera@58.0.14`, `expo-image-picker@58.0.10`, `expo-notifications@58.1.11`).
- [x] Live browser inspection of `http://localhost:3000` and `http://localhost:3001` capturing contract, layout, and UX bugs.
- [x] Publish `PRODUCT_AUDIT.md`, `ARCHITECTURE_REDESIGN.md`, `UI_UX_AUDIT.md`, `IMPROVEMENT_ROADMAP.md`.

## Stage 2 — Authoritative MedusaJS v2 + PostgreSQL Backend (`apps/medusa-backend`)
- [ ] Scaffold genuine MedusaJS v2 backend (`@medusajs/medusa`, `@medusajs/framework`, `medusa-config.ts`) wired to PostgreSQL (with automatic local `@electric-sql/pglite-socket` dev/test wire server fallback so CI & Windows dev run identically without requiring manual Postgres installs).
- [ ] Implement custom Medusa modules (`merchant-ops`, `retail-inventory`, `khata`, `supplier-intel`, `ai-intel`), Medusa Workflows (`createWorkflow`/`createStep` with compensation rollbacks), and Store/Admin API routes.
- [ ] Fix demo seeding so Demo Pune Kirana creates **real consistent** products, customers, sales, khata ledger events, suppliers, expenses, and alerts in PostgreSQL (eliminating the `₹18,450` vs `₹0` contradiction).
- [ ] Clean null-stripping & HTTP error normalization so optional query params never emit HTTP `400` Zod dumps.

## Stage 3 — `@google/genai` Retail Intelligence Engine
- [ ] Replace REST `fetch` in `AIProvider` with official **`@google/genai`** (`GoogleGenAI`) supporting `gemini-2.5-flash` (configurable via `GEMINI_MODEL`).
- [ ] Implement allowlisted Gemini **Function Calling** (`get_sales_summary`, `get_inventory_status`, `get_customer_balance`, `get_supplier_history`, `get_expiring_products`, `get_low_stock_products`, `calculate_gross_margin`, `create_sale_proposal`, `create_payment_proposal`, `create_stock_adjustment_proposal`, `create_purchase_order_proposal`).
- [ ] Implement multimodal image upload (`base64` / MIME validation) for Supplier Bill extraction, deterministic Margin Guard comparison, and actionable Business Advisor insights with date-range explanations + token/cost metering.

## Stage 4 — Premium UI/UX Redesign (Merchant Web & Platform Admin)
- [ ] Refactor `apps/merchant-web` to proper Next.js App Router routes (`/`, `/pos`, `/inventory`, `/khata`, `/suppliers`, `/copilot`, `/reports`, `/marketing`, `/settings`) with `@tanstack/react-query` + `react-hook-form` + `zod`.
- [ ] Fix sidebar overflow, add data visualizations on Dashboard, create 2-column POS register with `+/-` steppers & Subtotal/GST clarity, create Inventory Data Table with Edit/Adjust drawers, add Image Upload + Preview to Bill Scanner, fix card overflow bugs, and complete 100% Marathi/Hindi/Hinglish/English labels.
- [ ] Upgrade `apps/platform-admin` with accessible labeled login, friendly unauthorized screen, merchant approval/subscription controls, AI token & cost telemetry dashboard, and Medusa tenant management.

## Stage 5 — Merchant Android App Upgrade (`apps/merchant-mobile`)
- [ ] Integrate `@tanstack/react-query`, `react-hook-form`, `zod`, `zustand`, `expo-camera`, `expo-image-picker`, `expo-notifications`, and persistent offline draft storage (`AsyncStorage` / file adapter).
- [ ] Add Floating AI Copilot launcher, thumb-friendly POS cart controls, camera barcode/bill scanner screen, offline sync indicator, and refined Marathi/Hindi typography.

## Stage 6 — End-to-End Verification & Visual QA
- [ ] Automated unit, workflow, Medusa Postgres API integration, `@google/genai` mocked/deterministic tool-calling, and Firebase rules regression tests.
- [ ] Re-launch live servers & verify zero HTTP `400` errors, zero overflows, complete Marathi rendering, and working user flows in the `browser` subagent.
