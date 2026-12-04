# Implementation Plan — Phase 8: Pilot Hardening, Notifications, Platform Admin Console & Release Readiness

## Goal
Harden Dukaan-Niti for Pune Kirana pilot readiness across notification token registration and alert feeds, live merchant web & mobile dashboard alerts/activity, a strictly separated role-guarded `apps/platform-admin` operations console, Firestore rule protection for platform roles and notifications, Copilot quota exhaustion E2E coverage, `expo-doctor` Android readiness, and full security/test/release documentation.

## Included scope
1. **Domain & Validation (`@dukaan-niti/domain`, `@dukaan-niti/validation`):**
   - `BusinessNotification`, `PushTokenRegistration`, `PlatformTenantSummary`, `PlatformAuditRecord`, `PlatformRoleRecord`.
   - Strict Zod schemas for notifications, push tokens, and platform-admin tenant/quota/audit operations.
2. **Cloud Functions (`functions/src/notifications/`, `functions/src/admin/`):**
   - `registerPushToken`, `listBusinessNotifications` (combines persisted + real-time low-stock & receivable alerts), `markNotificationRead`.
   - `requirePlatformRole(db, uid, allowedRoles)` checking `platformRoles/{uid}` with default-deny.
   - `getPlatformOperatorContext`, `adminListTenants`, `adminUpdateTenantConfig` (quota & suspend/resume restricted to `platform_owner|platform_admin`), `adminListAuditLogs`.
3. **Firestore Rules & Client Polish:**
   - Deny direct client reads/writes on `platformRoles` and `platformAuditLogs`; active-member read-only on `notifications`; own-user read-only on `pushTokens`.
   - Separate `apps/platform-admin` operations console UI (`adminHeader` theme, sign-in, tenant table, quota/status management, audit feed).
   - Live alerts & recent sales activity feed on `apps/merchant-web` overview and `apps/merchant-mobile` home tab.
4. **Hardening Verification (`phase8-e2e.test.ts` + Security/Test Audit):**
   - Verify merchant blocked (403) on admin endpoints, `support_agent` blocked (403) on `adminUpdateTenantConfig`, `platform_owner` quota update + Phase 5 Copilot quota exhaustion (`resource-exhausted`), notification token registration, and `expo-doctor` `20/20`.

## Acceptance criteria (Verified 2026-12-05)
- [x] Merchants receive `403` on all platform-admin functions and `support_agent` receives `403` on `adminUpdateTenantConfig`.
- [x] `platform_owner` can configure tenant `dailyAiQuota` and Copilot enforces that limit deterministically with `resource-exhausted`.
- [x] Push token registration & notification alert queries succeed under tenant isolation.
- [x] `platformRoles`, `platformAuditLogs`, `notifications`, and `pushTokens` deny client writes in Firestore rules.
- [x] `expo-doctor` (`20/20`), `pnpm format`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, and `pnpm emulators:test` all pass with zero failures.
