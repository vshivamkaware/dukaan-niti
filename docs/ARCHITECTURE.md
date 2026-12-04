# Technical Architecture

## Target monorepo
```text
apps/
  merchant-mobile/   # Expo Android
  merchant-web/      # Next.js merchant dashboard
  platform-admin/    # Next.js operations console
  customer-mobile/   # Future separate Expo app
packages/
  domain/ validation/ ui-tokens/ api-client/ localization/ config/
functions/src/
  auth/ businesses/ inventory/ sales/ ledger/ suppliers/
  bill-scanner/ ai/ notifications/ marketplace/ network/
firebase/
  firestore.rules firestore.indexes.json storage.rules
docs/
```

## Stack
- Expo + React Native + TypeScript + Expo Router.
- Next.js + TypeScript for merchant web/admin.
- Firebase Auth, Firestore, Cloud Functions, Storage, FCM, App Check.
- Firebase Emulator Suite for local development and rules tests.
- TanStack Query for server state where useful; Zustand only for transient UI state; React Hook Form + Zod.
- Gemini initially behind an `AIProvider` adapter; model ID configurable by environment.
- EAS development builds for native testing.
- Current compatible stable package versions verified at build time, lockfiles committed.

## Trusted backend boundaries
Server functions own sale posting, payments, ledger events, stock movements, purchase confirmation, invoice generation, AI action commit and role checks. A client-provided business ID is scope input, never authorization. Use callable functions or versioned HTTPS endpoints consistently and document contracts.

## Financial integrity
- INR stored as integer paise.
- Quantity stored with explicit unit and safe decimal representation.
- Financial events immutable after posting.
- Corrections are reversal/adjustment events with actor and reason.
- Idempotency keys on every mutation and retry.
- Revalidate stock, price, customer balance and permissions at commit.
- Do not trust client totals.
- Reconcile derived balance/stock projections against source events.

## AI boundary
AI extracts, classifies, explains and drafts. Deterministic code calculates money, validates permissions, mutates inventory and posts ledger events. AI output is untrusted and schema-validated. No arbitrary SQL/Firestore path/code execution. Server-side provider adapter with timeout, quotas, retry and fallback.

## Offline
Cache only necessary tenant data. Label unsynced drafts. Use stable idempotency keys. Revalidate on sync. Surface conflicts; never silently overwrite server truth. Avoid offline posting where reconciliation cannot be guaranteed.

## Environments and operations
Separate development/staging/production Firebase projects. Never use production personal data in dev. Use Emulator Suite. Structured redacted logs, action/request IDs, latency/error/AI quota metrics, crash reporting and backups. Production deploy requires explicit approval.
