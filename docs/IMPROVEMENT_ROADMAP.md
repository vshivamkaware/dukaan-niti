# Dukaan-Niti Transformation & Improvement Roadmap

**Date:** 2026-12-05  
**Objective:** Upgrade Dukaan-Niti into a cohesive, production-grade **MedusaJS v2 + PostgreSQL + `@google/genai` + Next.js + Expo** retail operating system.

---

## Stage 1 — Audit & Architecture Foundation (Current)
- [x] Full codebase & dependency inspection (`@medusajs/medusa@2.23.2`, `@google/genai@3.7.0`, `zod@4.6.7`, `@tanstack/react-query@5.108.4`, `react-hook-form@7.92.0`, `zustand@5.1.0`, `expo-camera@58.0.14`, `expo-image-picker@58.0.10`, `expo-notifications@58.1.11`).
- [x] Live browser inspection of `http://localhost:3000` and `http://localhost:3001` capturing contract, layout, and UX bugs.
- [x] Publish `PRODUCT_AUDIT.md`, `ARCHITECTURE_REDESIGN.md`, `UI_UX_AUDIT.md`, `IMPROVEMENT_ROADMAP.md`.

## Stage 2 — Authoritative MedusaJS v2 + PostgreSQL Backend (`apps/medusa-backend`)
- [x] Scaffold genuine MedusaJS v2 backend (`@medusajs/medusa`, `@medusajs/framework`, `medusa-config.ts`) wired to PostgreSQL (with automatic local `@electric-sql/pglite-socket` dev/test wire server fallback so CI & Windows dev run identically without requiring manual Postgres installs).
- [x] Implement custom Medusa modules (`merchant-ops`, `retail-inventory`, `khata`, `supplier-intel`, `ai-intel`), Medusa Workflows (`runPosCheckoutWorkflow` / `confirmAiProposalWorkflow` with compensation rollbacks), and Store/Merchant/Admin API routes.
- [x] Fix demo seeding so Demo Pune Kirana creates **real consistent** products, customers, sales, khata ledger events, suppliers, expenses, and alerts in PostgreSQL & Firestore (eliminating the `₹18,450` vs `₹0` contradiction).
- [x] Clean null-stripping (`stripNullishDeep`) & HTTP error normalization (`formatUserFriendlyError`) so optional query params never emit HTTP `400` Zod dumps.

## Stage 3 — `@google/genai` Retail Intelligence Engine
- [x] Replace REST `fetch` in `AIProvider` with official **`@google/genai`** (`GoogleGenAI`) supporting `gemini-2.5-flash` (configurable via `GEMINI_MODEL`).
- [x] Implement allowlisted Gemini **Function Calling** (`get_sales_summary`, `get_inventory_status`, `get_customer_balance`, `get_supplier_history`, `get_expiring_products`, `get_low_stock_products`, `calculate_gross_margin`, `create_sale_proposal`, `create_payment_proposal`, `create_stock_adjustment_proposal`, `create_purchase_order_proposal`).
- [x] Implement multimodal image upload (`base64` / MIME validation) for Supplier Bill extraction, deterministic Margin Guard comparison, and actionable Business Advisor insights with date-range explanations + token/cost metering.

## Stage 4 — Premium UI/UX Redesign (Merchant Web & Platform Admin)
- [x] Refactor `apps/merchant-web` to proper Next.js App Router routes (`/`, `/pos`, `/inventory`, `/khata`, `/suppliers`, `/copilot`, `/reports`, `/marketing`, `/settings`) with `@tanstack/react-query` + `react-hook-form` + `zod`.
- [x] Fix sidebar overflow, add SVG 7-day Sales vs Expenses chart on Dashboard, create 2-column POS register with `+/-` steppers & Subtotal/GST clarity, create Inventory Data Table with Edit/Adjust modals, add Image Upload + Preview to Bill Scanner, fix card overflow bugs, and complete Marathi/Hindi/Hinglish/English labels across nav, categories, business types & tax modes.
- [x] Upgrade `apps/platform-admin` with accessible labeled login, friendly unauthorized screen showing signed-in identity + inline Sign Out, merchant subscription plan selector, AI telemetry cards, and Medusa tenant management.

## Stage 5 — Merchant Android App Upgrade (`apps/merchant-mobile`)
- [x] Integrate `@tanstack/react-query`, `zustand`, `expo-camera`, `expo-image-picker`, `expo-notifications`, and persistent offline draft storage (`@react-native-async-storage/async-storage`).
- [x] Add Floating AI Copilot launcher, Quick Action row (`New Sale`, `Scan Bill`), camera barcode scanner modal & gallery/camera bill photo picker, offline sync banner, and refined Marathi/Hindi copy.

## Stage 6 — End-to-End Verification & Visual QA
- [x] Automated unit, workflow, Medusa Postgres API integration (`src/medusa-backend.test.ts`), `@google/genai` deterministic tool-calling, and Firebase Emulator rules regression tests (`pnpm emulators:test`).
- [x] Re-launch live servers & verify zero HTTP `400` errors, zero overflows, complete Marathi navigation rendering, 2-col POS, Inventory table, Suppliers upload, Reports alignment, and Admin fail-closed Unauthorized UX in the `browser` subagent at `1280x800`.
