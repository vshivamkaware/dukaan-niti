# Dukaan-Niti — Multilingual AI Retail Operating System

> **Build with Gemini: Pune Metro Hackathon** · Problem Statement: **Local Business and Creator Tools**

**Dukaan-Niti** is a multilingual, AI-assisted retail operating system built for independent Indian kirana and neighbourhood stores, starting in Pune. Shopkeepers can run daily billing, inventory, Khata (credit ledger), supplier procurement, and financial reporting in **मराठी (Marathi)**, **हिन्दी (Hindi)**, **Hinglish**, or **English**.

---

## Key Capabilities

- **Zero-Login Judge Sandbox Mode:** Click **Try Live Demo (No Login Required)** on the landing page (or visit `/?demo=1`) to test Counter POS, Inventory, Khata, Supplier Bill Scan, AI Copilot, and P&L Reports immediately without creating an account.
- **Multilingual AI Copilot (`/copilot`):** Powered by Gemini (`@google/genai` server-side) with deterministic safety & fallback support. Converts natural voice or text commands (e.g., *"रमेश ला 2 किलो तांदूळ उधार द्या"*, *"Today sales summary"*) into structured, **SHA-256 payload-verified** drafts that require explicit merchant confirmation before any financial or stock mutation.
- **Supplier Bill Scanner & Margin Guard (`/suppliers`):** Extracts wholesale supplier bill line items, matches catalogue SKUs, and flags wholesale cost increases and low gross margins before inventory check-in.
- **2-Column Counter POS & Append-Only Khata (`/pos`, `/khata`):** Supports English/Marathi/Hindi alias & barcode search, integer-paise INR calculations, GST computation, split Cash/UPI/Card/Khata tenders, offline draft queueing, and immutable debit/credit ledger history.
- **Accrual P&L vs. Cash Flow Reports (`/reports`):** Separates accrual profit from cash flow in integer paise with formula-safe CSV exports, expense tracking, and Purchase Orders.
- **Consent-Aware Marketing Studio (`/marketing`):** Generates localized Khata reminders and festival offer drafts with `wa.me` preview links.

---

## Architecture & Monorepo Layout

| Workspace | Stack | Purpose |
| :--- | :--- | :--- |
| `apps/merchant-web` | Next.js 16, React 19, TypeScript, Tailwind CSS v4, `@google/genai` | Public landing page, zero-login Judge Sandbox, Merchant Dashboard, server-side `/api/copilot`, `/api/bill-scan`, and `/api/health` |
| `apps/platform-admin` | Next.js 16, TypeScript | Multi-tenant operator console, AI quota & plan controls, audit logs |
| `apps/merchant-mobile` | Expo, React Native, Expo Router, Zustand | Merchant Android app with offline POS queue & camera bill scanner |
| `apps/medusa-backend` | MedusaJS v2, PostgreSQL / PGlite, `@google/genai` | Commerce & retail intelligence APIs, AI Retail Advisor |
| `functions` | Firebase Cloud Functions v2, Firestore, Auth, Storage | Production multi-tenant RBAC, append-only ledger & server-side Gemini adapter |
| `packages/*` | TypeScript (`domain`, `validation`, `localization`, `api-client`, `ui-tokens`) | Shared integer-paise money logic, Zod schemas, 4-language dictionaries |

---

## Quick Start

### Prerequisites
- **Node.js** `>= 22.0.0`
- **pnpm** `10.33.0` (`corepack enable`)

### 1. Install Dependencies
```bash
pnpm install --frozen-lockfile
```

### 2. Configure Environment
Copy `.env.example` to `.env` and add your `GEMINI_API_KEY` (optional for deterministic fallback; required for live Gemini responses):
```bash
cp .env.example .env
```

### 3. Run Merchant Web Locally (No Emulator Needed for Judge Sandbox)
```bash
pnpm --filter @dukaan-niti/merchant-web... build
PORT=8080 NEXT_PUBLIC_FIREBASE_USE_EMULATOR=false pnpm --filter @dukaan-niti/merchant-web exec next start -H 0.0.0.0 -p 8080
```
Open `http://localhost:8080` and click **Try Live Demo (No Login Required)**.

### 4. Run Verification Suite
```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

---

## Deploy to Google Cloud Run

```bash
gcloud run deploy dukaan-niti-web \
  --source . \
  --region asia-south1 \
  --clear-base-image \
  --allow-unauthenticated \
  --port 8080 \
  --memory 1Gi \
  --set-env-vars "NODE_ENV=production,NEXT_PUBLIC_FIREBASE_USE_EMULATOR=false,GEMINI_MODEL=gemini-2.5-flash,GEMINI_API_KEY=YOUR_GEMINI_API_KEY"
```

---

## Documentation
- [How to Use the Website](docs/HOW_TO_USE_WEBSITE.md)
- [API Documentation](docs/API_DOCUMENTATION.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Security & Tenant Isolation](docs/SECURITY.md)
- [Data Model](docs/DATA_MODEL.md)
