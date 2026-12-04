# Architecture & Product Decisions Log

## DEC-001 — Monorepo Tooling: pnpm Workspaces + Turborepo (2026-12-05)
- **Context:** Need fast, deterministic workspace resolution across Expo SDK 58, Next.js 16, shared TS packages, and Firebase Cloud Functions on Windows.
- **Decision:** Use `pnpm@10.33.0` workspaces + `turbo@2.11.13`.
- **Rationale:** `pnpm` 10.33 is already installed locally; Expo SDK 52+ (including SDK 58) natively supports `pnpm` monorepos in `expo/metro-config`.

## DEC-002 — Pin TypeScript at `6.0.3` Instead of `7.0.2` (2026-12-05)
- **Context:** `typescript@latest` is `7.0.2`, while `eslint-config-next@16.5.0` and `typescript-eslint@8.74.0` specify `typescript >=4.8.4 <6.1.0`.
- **Decision:** Pin `typescript@6.0.3` across the monorepo.
- **Rationale:** Prevents peer dependency mismatches and broken ESLint TypeScript parsing across apps.

## DEC-003 — Separate `apps/merchant-web` and `apps/platform-admin` (2026-12-05)
- **Context:** `docs/ARCHITECTURE.md` defines separate `merchant-web` and `platform-admin` Next.js apps; `docs/SECURITY.md` mandates separating admin roles from merchant roles; `docs/UI_UX_SPEC.md` requires a visually distinct admin console.
- **Decision:** Scaffold both `apps/merchant-web` (port 3000) and `apps/platform-admin` (port 3001) as separate Next.js 16 apps consuming shared `@dukaan-niti/*` packages.

## DEC-004 — Cloud Functions Runtime Node.js 22 (2026-12-05)
- **Context:** `firebase-admin@14.5.1` requires `node >=22`. Cloud Functions for Firebase supports Node.js 22 for both 1st and 2nd gen functions (Node 18 deprecated; Node 20 decommissioned).
- **Decision:** Configure `functions` with `engines.node: "22"` and `firebase.json` `functions[0].runtime: "nodejs22"`.

## DEC-005 — Defer `@react-native-firebase/*` Native Modules to Phase 1 (2026-12-05)
- **Context:** Production Android will use `@react-native-firebase/*` with `expo-dev-client` for native offline Firestore, FCM, and App Check. However, Phase 0 has no Firebase project `google-services.json` and no local Android SDK/EAS build environment.
- **Decision:** Configure `expo-dev-client@58.0.22` in `apps/merchant-mobile` and keep Firebase client placeholders emulator-ready in `@dukaan-niti/api-client`, deferring native `@react-native-firebase/*` Gradle config plugins to Phase 1.

## DEC-006 — INR Money Representation & Explicit Units (2026-12-05)
- **Context:** Financial accuracy across POS, khata, supplier bills, and Margin Guard.
- **Decision:** Store and compute all INR values in integer paise (`1 INR = 100 paise`, `safe integer` bounds) and require explicit `UnitCode` (`kg`, `g`, `l`, `ml`, `pcs`, `pack`, `box`, `dozen`) on all quantities.

## DEC-007 — Server-Maintained User Membership Index (`users/{uid}/memberships/{businessId}`) (2026-12-05)
- **Context:** Querying `businesses/*/members/{uid}` via Firestore `collectionGroup` across tenants requires extra composite indexes and complicates least-privilege rules.
- **Decision:** Maintain a read-only-for-owner `users/{uid}/memberships/{businessId}` projection written exclusively inside Cloud Functions transactions alongside `businesses/{businessId}/members/{uid}`.
- **Rationale:** Enables single-collection tenant listing for authenticated users while keeping authoritative RBAC checks on `businesses/{businessId}/members/{uid}`.

## DEC-008 — Phase 1 Auth Flow: Email/Password + Emulator-First Support (2026-12-05)
- **Context:** Phone OTP requires real SMS/Play Integrity/reCAPTCHA verification outside local emulators, whereas Email/Password works identically in Firebase Auth Emulator, Next.js web, and Expo React Native without paid SMS costs or native binaries.
- **Decision:** Implement Firebase Auth Email/Password sign-up/sign-in in Phase 1 (with optional E.164 phone stored on user profile) and structure auth UI for seamless Phone OTP addition when production Firebase credentials/Play Integrity are configured.

## DEC-009 — Authoritative Commerce Engine: MedusaJS v2 + PostgreSQL (`apps/medusa-backend`) (2026-12-05)
- **Context:** Scaling Dukaan-Niti cleanly to multi-branch retail and future Consumer Storefront requires relational products, inventory locations, sales channels, carts, orders, and transactional workflows rather than duplicating commerce CRUD inside Firestore callables.
- **Decision:** Introduce `apps/medusa-backend` (`@medusajs/medusa@2.23.2`, `@medusajs/framework@2.23.2`) with PostgreSQL as the authoritative source of products, inventory, orders, payments, khata, supplier bills, expenses, and AI proposals. Retain Firebase Auth/FCM/Storage strictly as optional ancillary identity, push, and binary storage adapters without dual-writing conflicting ledgers.
- **Local Dev Database:** Use external `DATABASE_URL` PostgreSQL when configured, and bundle an embedded PostgreSQL wire-protocol dev/test runner (`@electric-sql/pglite` + `@electric-sql/pglite-socket`) so Windows dev and automated CI tests boot real PostgreSQL wire connections zero-config.

## DEC-010 — Official Gemini SDK (`@google/genai@3.7.0`) With Tool Allowlist (2026-12-05)
- **Context:** Hand-rolled REST calls lacked official multimodal typing, structured JSON schema bindings, tool/function calling declarations, and unified token/cost tracking.
- **Decision:** Standardize server-side AI intelligence on `@google/genai` (`GoogleGenAI`) with `GEMINI_MODEL` defaulting to `gemini-2.5-flash`, explicit 11-tool allowlist, Zod validation, and deterministic fallback when `GEMINI_API_KEY` is absent in test/emulator runs.

## DEC-011 — Client Data & Device Capabilities Stack (2026-12-05)
- **Context:** Ad-hoc `useState`/`useEffect` fetching caused `null` callable 400s, stale error banners, missing URL history on web, and volatile in-memory mobile drafts.
- **Decision:** Adopt `@tanstack/react-query`, `react-hook-form`, `@hookform/resolvers`, `zod`, and `zustand` across Next.js App Router (`merchant-web`, `platform-admin`) and Expo (`merchant-mobile`), plus `expo-camera`, `expo-image-picker`, `expo-notifications`, and persistent local storage on mobile.
