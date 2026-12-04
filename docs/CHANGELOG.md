# Changelog

## [0.1.0-phase0] - 2026-12-05
### Added
- Monorepo foundation (`pnpm` workspaces + `turbo`), `.env.example`, `.gitignore`, CI workflow (`.github/workflows/ci.yml`), and `docs/SETUP.md`.
- Shared packages: `@dukaan-niti/config`, `@dukaan-niti/ui-tokens`, `@dukaan-niti/domain`, `@dukaan-niti/validation`, `@dukaan-niti/localization` (`en`, `mr`, `hi`, `hinglish`), and `@dukaan-niti/api-client`.
- App shells: `apps/merchant-mobile` (Expo SDK 58 + Expo Router + `expo-dev-client`), `apps/merchant-web` (Next.js 16 + Tailwind v4), and `apps/platform-admin` (distinct Next.js 16 admin shell).
- Firebase local Emulator Suite (`firebase.json`, `.firebaserc` -> `demo-dukaan-niti`), default-deny Firestore/Storage rules + emulator tests, and `functions` (`nodejs22`) `healthCheck` endpoint.
