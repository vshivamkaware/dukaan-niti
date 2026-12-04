# Implementation Plan — Phase 0: Foundation

## Goal
Establish a clean, reproducible, strictly typed monorepo foundation for **Dukaan-Niti** (Expo merchant Android app, Next.js merchant web dashboard, Next.js platform admin console, shared packages, Firebase Cloud Functions + Emulator Suite, design tokens, localization, and CI checks) without implementing Phase 1+ product features (auth flows, CRUD, POS, khata, AI, marketplace, or network).

## Existing code inspected
- **Workspace root (`c:\Users\sv\Downloads\dukaan-niti-antigravity-pack`):**
  - Not initialized as a Git repository (`git status` returns `fatal: not a git repository`).
  - Contains specification and governance files only: `AGENTS.md`, `README.md`, `FILE_INDEX.md`, `.agents/rules/*.md`, `.agents/skills/implement-feature/SKILL.md`, `docs/*.md`, `prompts/*.md`.
  - No `package.json`, lockfiles, `apps/`, `packages/`, `functions/`, or `firebase/` configuration exists yet.
  - **Existing FastAPI/SQLite prototype:** Not present in this directory (referenced only in `README.md` and `docs/SOURCE_DECISIONS.md` as historical context). If added later under a separate prototype folder, Phase 0 tooling/ignores will keep it untouched and isolated from production persistence.
- **Local environment inspected:**
  - Node.js `v24.21.0`, npm `12.0.2`, pnpm `10.33.0`, Java `21 LTS` (OpenJDK/Oracle HotSpot — compatible with Firebase Emulator Suite), Git `2.53.0`, Python `3.14.3`.
  - Global `firebase-tools`, `adb`, and `eas` CLI are not installed on `PATH`.

## Included scope
1. **Monorepo & workspace tooling:**
   - Root `package.json`, `pnpm-workspace.yaml`, `turbo.json`, `.gitignore`, `.prettierignore`, `.editorconfig`, `.nvmrc` / `.node-version`, `.env.example` (variable names only, zero secrets).
   - Optional `git init` (only upon user approval) so lockfiles, ignores, and CI workflows are tracked cleanly.
2. **Shared packages (`packages/`):**
   - `packages/config`: shared strict `tsconfig.base.json`, ESLint flat config presets, Prettier config.
   - `packages/ui-tokens`: semantic color palette (`#4C2BD9`, `#6338E8`, `#EEE9FF`, `#FFFFFF`, `#F7F6FC`, `#17152B`, `#68657A`, `#E7E4F0`, `#168A50`, `#B96A00`, `#C83232`), spacing, radii, typography, and minimum 44–48dp touch-target tokens from `docs/UI_UX_SPEC.md`.
   - `packages/domain`: foundational types and pure helpers for INR integer paise, explicit quantity units, supported languages (`mr`, `hi`, `hinglish`, `en`), and role enums.
   - `packages/validation`: Zod v4 schemas for foundational value objects (paise amount, quantity+unit, E.164 phone, idempotency key, language code).
   - `packages/localization`: typed `en`, `hi`, `mr`, `hinglish` Phase 0 shell strings and locale resolution helpers.
   - `packages/api-client`: Firebase emulator-aware web/client configuration loader placeholder (reads `NEXT_PUBLIC_*` / `EXPO_PUBLIC_*` env vars; no CRUD/AI endpoints yet).
3. **Applications (`apps/`):**
   - `apps/merchant-mobile`: Expo SDK 58 (`58.1.1`) + React Native (`0.88.1`) + Expo Router (`58.0.34`) + `expo-dev-client` (`58.0.22`) + TypeScript shell consuming `@dukaan-niti/ui-tokens` and `@dukaan-niti/localization`, with a placeholder home screen demonstrating semantic tokens, localized greeting, and state placeholders (loading/offline/ready).
   - `apps/merchant-web`: Next.js 16 (`16.5.0`) + App Router + TypeScript + Tailwind CSS v4 (`4.3.5`) shell consuming shared packages, displaying a minimal merchant portal foundation page with explicit phase status.
   - `apps/platform-admin`: Next.js 16 (`16.5.0`) + App Router + TypeScript + Tailwind CSS v4 (`4.3.5`) visually distinct internal operations shell (separate bundle/origin from merchant web per `docs/SECURITY.md` and `docs/UI_UX_SPEC.md`).
4. **Firebase backend & Emulator Suite (`functions/`, `firebase/`):**
   - `firebase.json` and `.firebaserc` (development-only placeholder project ID `demo-dukaan-niti`, no real/paid GCP resources).
   - `firebase/firestore.rules` (strict **default deny** for all collections in Phase 0), `firebase/firestore.indexes.json` (empty scaffold), `firebase/storage.rules` (strict **default deny** in Phase 0).
   - `functions/`: TypeScript Cloud Functions v2 scaffold targeting Node.js 22 (`firebase-admin@14.5.1`, `firebase-functions@7.4.0`), exporting a minimal read-only `/health` (or `healthCheck`) function for emulator verification, plus `functions` unit test setup.
   - Emulator rules test (`firebase/tests/rules.test.ts`) verifying default-deny Firestore and Storage behavior against the Firebase Emulator Suite (`@firebase/rules-unit-testing@6.0.0`).
5. **CI & Developer Docs:**
   - `.github/workflows/ci.yml` running install, lint, typecheck, unit tests, Next.js builds, Expo export/doctor checks, and Firebase rules tests under Emulator Suite.
   - `docs/SETUP.md` (clean local setup, emulator startup, and `pnpm` commands).

## Excluded scope (Deferred to Phase 1+)
- Firebase Auth sign-in/OTP UI, user profiles, business creation, staff invitations, or role-based RBAC implementation (Phase 1).
- Product catalogue, inventory movements, customers, CSV import (Phase 2).
- POS, khata ledger events, receipts, offline sync queues (Phase 3).
- Supplier bill scanner, Margin Guard, Gemini/AI Copilot, WhatsApp drafts (Phase 4–7).
- Consumer marketplace or retail network (`apps/customer-mobile`, `marketplace/`, `network/`) (Phase 9–10).
- Paid Firebase/GCP project provisioning, EAS cloud builds, or production deployment.

## Verified dependency choices
All versions verified against npm registry and official docs on 2026-12-05:

| Package | Chosen Version | Rationale & Compatibility |
|---|---|---|
| Package Manager / Build | `pnpm@10.33.0` + `turbo@2.11.13` | Already installed (`pnpm 10.33.0`); native workspace support; Expo SDK 52+ supports `pnpm` natively via `expo/metro-config`. |
| TypeScript | `typescript@~6.0.3` | **Pinned below `6.1.0`** because `eslint-config-next@16.5.0` and `typescript-eslint@8.74.0` require `typescript >=4.8.4 <6.1.0` (`7.0.2` would cause peer/tooling breakage). |
| React | `react@19.3.1`, `react-dom@19.3.1` | Single shared React 19.3.x version compatible with both `expo@58.1.1` / `react-native@0.88.1` and `next@16.5.0` (`^19.0.0`). |
| Expo Mobile | `expo@58.1.1`, `expo-router@58.0.34`, `expo-dev-client@58.0.22`, `react-native@0.88.1` | Latest stable Expo SDK 58 + RN 0.88.1; installed via `npx expo install` for native modules to guarantee SDK alignment. |
| Next.js Web & Admin | `next@16.5.0`, `eslint-config-next@16.5.0`, `tailwindcss@4.3.5`, `@tailwindcss/postcss@4.3.5` | Latest stable Next.js 16 + App Router + Tailwind v4 CSS-first setup (`@import "tailwindcss";`). Requires Node >=20.9 (local is v24.21.0). |
| Firebase Client & Tools | `firebase@13.4.0`, `firebase-tools@15.38.1`, `@firebase/rules-unit-testing@6.0.0` | Latest stable Web SDK, local CLI in devDependencies (since not installed globally), and Emulator rules test SDK. |
| Cloud Functions | `firebase-admin@14.5.1`, `firebase-functions@7.4.0`, `firebase-functions-test@3.5.0` | Latest stable; `firebase-admin@14.5.1` requires `node >=22`. `firebase.json` runtime set to `nodejs22` (supported for 1st/2nd gen; Node 18/20 retired). |
| Validation & i18n | `zod@4.6.7`, `i18next@27.2.11`, `react-i18next@18.0.3` | Latest stable Zod v4 and i18next for shared runtime validation and Marathi/Hindi/Hinglish/English localization. |
| Lint, Format, Unit Test | `eslint@10.16.0`, `eslint-config-expo@58.0.4`, `typescript-eslint@8.74.0`, `prettier@3.10.2`, `vitest@5.1.2` | Flat ESLint config across workspaces, unified Prettier formatting, fast Vitest unit/rules test runner. |

## Architecture and design
- **Monorepo resolution:** Root `pnpm-workspace.yaml` includes `apps/*`, `packages/*`, and `functions`. Shared packages export TypeScript source/ESM cleanly so both Next.js (`transpilePackages`) and Expo Metro (`expo/metro-config`) consume `@dukaan-niti/*` without stale build artifacts during dev, while also supporting `tsc --noEmit` / `build` checks via Turborepo.
- **React singleton protection:** Keep `react` and `react-dom` aligned to `19.3.1` across `apps/merchant-mobile`, `apps/merchant-web`, and `apps/platform-admin` to avoid pnpm duplicate-React hook issues.
- **Native Firebase deferral note:** Phase 0 keeps `expo-dev-client` wired in `apps/merchant-mobile` without adding `@react-native-firebase/*` yet so `apps/merchant-mobile` boots cleanly in Phase 0 without requiring a Firebase Android `google-services.json` file or native EAS build on day one; `@react-native-firebase/*` (`app`, `auth`, `firestore`, `messaging`, `app-check`) will be added in Phase 1 with Android dev-client config.

## Data model changes
- None in Phase 0. All Firestore collections and Storage buckets remain locked down under default-deny rules (`allow read, write: if false;`) until Phase 1 introduces authenticated tenant memberships.

## Authorization and security
- **Default deny:** `firebase/firestore.rules` and `firebase/storage.rules` reject all client reads and writes in Phase 0, verified by automated Emulator Suite tests.
- **Secrets hygiene:** `.env.example` documents variable names only (`NEXT_PUBLIC_FIREBASE_*`, `EXPO_PUBLIC_FIREBASE_*`, `FIREBASE_USE_EMULATOR`, `AI_PROVIDER`, `GEMINI_MODEL`). `.gitignore` excludes `.env`, `.env.local`, `*.pem`, service account JSON keys, `.expo/`, `.next/`, `node_modules/`, and `firebase-debug.log`.
- **No paid cloud calls:** All Firebase setup uses local `demo-dukaan-niti` project ID and Emulator Suite (`auth`, `firestore`, `functions`, `storage`, `ui`).

## UI states
Phase 0 app shells (`merchant-mobile`, `merchant-web`, `platform-admin`) include minimal token-styled layout primitives and placeholder state indicators (loading, ready, offline/emulator status) without business workflows, plus Marathi/Hindi/Hinglish/English sample label rendering to verify Devanagari font/wrapping early.

## Files to create/change
| File | Change | Reason |
|---|---|---|
| `package.json`, `pnpm-workspace.yaml`, `turbo.json` | Create | Root monorepo scripts, workspace resolution, task pipeline |
| `.gitignore`, `.prettierignore`, `.editorconfig`, `.nvmrc`, `.env.example` | Create | Secret/artifact exclusion, Node 22/24 guidance, env template |
| `packages/config/*` | Create | Shared strict `tsconfig.base.json`, ESLint flat config, Prettier |
| `packages/ui-tokens/*` | Create | Semantic palette, spacing, typography, touch-target tokens + tests |
| `packages/domain/*` | Create | Integer paise money helpers, units, role/language types + tests |
| `packages/validation/*` | Create | Zod v4 foundational schemas + tests |
| `packages/localization/*` | Create | `mr`/`hi`/`hinglish`/`en` Phase 0 dictionary + tests |
| `packages/api-client/*` | Create | Emulator-aware Firebase client bootstrap placeholder |
| `apps/merchant-mobile/*` | Create | Expo SDK 58 + Expo Router + `expo-dev-client` shell |
| `apps/merchant-web/*` | Create | Next.js 16 + Tailwind v4 merchant web shell |
| `apps/platform-admin/*` | Create | Next.js 16 + Tailwind v4 platform admin shell |
| `functions/*` | Create | Cloud Functions v2 (Node 22) scaffold + health check + unit test |
| `firebase.json`, `.firebaserc`, `firebase/*` | Create | Emulator Suite config, default-deny Firestore/Storage rules + tests |
| `.github/workflows/ci.yml`, `docs/SETUP.md` | Create | CI pipeline and clean local setup instructions |

## Acceptance criteria
- [ ] `pnpm install` completes cleanly with lockfile (`pnpm-lock.yaml`) generated and zero peer/engine blockers.
- [ ] `pnpm lint` and `pnpm typecheck` pass across all apps, packages, and functions with strict TypeScript (`noImplicitAny` / `strict: true`).
- [ ] `pnpm test` passes unit tests for `@dukaan-niti/domain`, `@dukaan-niti/validation`, `@dukaan-niti/ui-tokens`, `@dukaan-niti/localization`, and `functions`.
- [ ] `apps/merchant-web` and `apps/platform-admin` build (`next build`) and start cleanly.
- [ ] `apps/merchant-mobile` passes `expo-doctor` / `expo export` (JS bundle + TypeScript check) and starts Metro dev server cleanly (`expo-dev-client` configured; native Android APK build noted if Android SDK/EAS is absent locally).
- [ ] Firebase Emulator Suite (`auth`, `firestore`, `functions`, `storage`) starts cleanly using `demo-dukaan-niti` and passes default-deny Firestore/Storage rules tests.
- [ ] Zero secrets committed; `.env.example` contains variable names only; no Phase 1+ CRUD/AI/POS/marketplace features added.

## Tests
- Unit tests (`vitest`): money paise arithmetic/formatting, explicit unit validation, Zod schema rejection of floats/negatives/invalid languages, UI token completeness, localization fallback/Devanagari strings.
- Function unit tests (`vitest` / `firebase-functions-test`): `healthCheck` response and environment config check.
- Firebase Emulator tests (`@firebase/rules-unit-testing` via `firebase emulators:exec`): assert unauthenticated and authenticated reads/writes to `users`, `businesses`, `ledgerEvents`, and Storage paths are denied under Phase 0 default-deny rules.

## Commands
- `pnpm install`
- `pnpm lint`
- `pnpm typecheck`
- `pnpm test`
- `pnpm build`
- `pnpm --filter @dukaan-niti/merchant-mobile exec npx expo export --platform android` (and `npx expo-doctor`)
- `pnpm emulators:test` (`firebase emulators:exec --project demo-dukaan-niti "pnpm --filter @dukaan-niti/firebase-tests test"`)

## Risks and rollback
- **Risk 1 — TypeScript 7 vs ESLint/Next tooling:** Installing unpinned `typescript@latest` (`7.0.2`) breaks `eslint-config-next` and `typescript-eslint` peer constraints. *Mitigation:* pin `typescript@~6.0.3`.
- **Risk 2 — pnpm + Metro / React singleton conflicts:** Duplicate `react` versions in pnpm virtual store can cause runtime hook errors in Expo or Next.js. *Mitigation:* pin identical `react@19.3.1` across apps and test both `expo export` and `next build`.
- **Risk 3 — No local Android SDK / `adb` / `eas` CLI:** Cannot compile or boot a local Android emulator binary in this environment without Android Studio/SDK or EAS login. *Mitigation:* configure `expo-dev-client` properly and verify Metro bundler + `expo export --platform android` + `expo-doctor`; document Android Studio/EAS steps in `docs/SETUP.md`.
- **Risk 4 — Windows Emulator Suite ports/Java:** Firebase Emulators require Java 21 (verified present) and free local ports (`4000`, `5001`, `8080`, `9099`, `9199`). *Mitigation:* configure explicit ports in `firebase.json` and verify `emulators:exec` locally.
- **Rollback:** Phase 0 only adds new files alongside existing `docs/`, `prompts/`, and `.agents/`. Initializing Git before Phase 0 edits (or tracking cleanly) allows instant rollback without touching existing documentation.

## Completion report
- Files changed: Root monorepo config, `.env.example`, `.gitignore`, `.github/workflows/ci.yml`, `docs/SETUP.md`, `packages/{config,ui-tokens,domain,validation,localization,api-client}`, `apps/{merchant-mobile,merchant-web,platform-admin}`, `functions/`, `firebase/`
- Commands run: `pnpm install`, `pnpm format:check`, `npx expo-doctor`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm emulators:test`
- Test results: 18/18 unit tests passed; 2/2 Firebase Emulator security rules tests passed; 20/20 `expo-doctor` checks passed; 9/9 builds passed.
- Known limitations: No local Android SDK (`adb`) or `eas` CLI; on-device Android APK boot deferred until Android SDK/EAS is available.
- Next step: Proceed to Phase 1 — Identity and Shop Setup.
