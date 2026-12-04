# Security Audit Log

## Phase 0 — Foundation (Verified 2026-12-05)
- **Firestore & Storage default-deny rules:** Verified via `@firebase/rules-unit-testing` against Firebase Emulator Suite (`2/2` assertions passing for unauthenticated and authenticated contexts).
- **Secrets & client bundle separation:** `.env.example` contains variable names only; `.gitignore` blocks `.env*`, service account JSONs, and keystores; `GEMINI_API_KEY` has no `NEXT_PUBLIC_*` / `EXPO_PUBLIC_*` prefix.
- **Admin/Merchant surface isolation:** `apps/platform-admin` and `apps/merchant-web` are separate Next.js applications with separate origins/bundles.
- **Functions CORS & region:** `healthCheck` explicitly sets `region: 'asia-south1'` and `cors: false`.
