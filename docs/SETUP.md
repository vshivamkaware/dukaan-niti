# Local Development Setup — Dukaan-Niti

## Prerequisites
- **Node.js:** v22+ (tested with v24.21.0; `.nvmrc` specifies `22` to match Cloud Functions runtime)
- **pnpm:** `10.33.0` (`corepack enable` or standalone install)
- **Java:** JDK 21 (required for Firebase Emulator Suite)
- **Optional for Android device builds:** Android Studio / Android SDK (`adb`) or Expo EAS CLI (`eas`)

## First-Time Setup
1. Copy `.env.example` to `.env.local` (never commit `.env*` files):
   ```bash
   cp .env.example .env.local
   ```
2. Install workspace dependencies:
   ```bash
   pnpm install
   ```
3. Build shared packages and Cloud Functions:
   ```bash
   pnpm build
   ```

## Common Commands
- **Lint all workspaces:** `pnpm lint`
- **Typecheck all workspaces:** `pnpm typecheck`
- **Run unit tests:** `pnpm test`
- **Start Firebase Emulator Suite (Auth, Firestore, Functions, Storage, UI):**
  ```bash
  pnpm emulators:start
  ```
- **Run Firebase Security Rules tests under Emulator Suite:**
  ```bash
  pnpm emulators:test
  ```
- **Start Merchant Web (port 3000):** `pnpm dev:web`
- **Start Platform Admin (port 3001):** `pnpm dev:admin`
- **Start Merchant Mobile Metro Server:** `pnpm dev:mobile`

## Notes
- Firebase project `.firebaserc` defaults to local `demo-dukaan-niti`. Do not deploy or create paid cloud resources without explicit authorization.
- If a legacy FastAPI/SQLite prototype exists separately, keep it isolated from this production workspace.
