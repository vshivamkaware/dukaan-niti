# Implementation Plan — Phase 1: Merchant Identity & Shop Setup

## Goal
Deliver the complete Phase 1 vertical slice across shared domain/validation, Firebase Cloud Functions, Firestore Security Rules, Merchant Web (`apps/merchant-web`), and Merchant Mobile (`apps/merchant-mobile`): Firebase Auth, language-first onboarding, user profile, create/join business, staff invitations & role management, shop profile settings, clearly labelled Pune demo tenant, and basic merchant dashboard shell — with strict server-side tenant isolation and role authorization.

## Existing code inspected
- Phase 0 monorepo (`packages/{config,ui-tokens,domain,validation,localization,api-client}`, `apps/{merchant-mobile,merchant-web,platform-admin}`, `functions/`, `firebase/`), all passing lint, typecheck, unit tests, builds, and default-deny Emulator rules tests.

## Included scope
1. **Domain & Validation (`@dukaan-niti/domain`, `@dukaan-niti/validation`):**
   - Types and permission helpers for `UserProfile`, `UserMembershipSummary`, `Business`, `BusinessMember`, `StaffInvite`, `DashboardSummary`, `BusinessType`, `TaxMode`, `AuditLogEntry`.
   - Role hierarchy guards (`canEditShopProfile`, `canInviteRole`, `canManageMembers`, `isOwnerOnlyAction`).
   - Strict Zod v4 contracts for all callable request/response payloads.
2. **Localization (`@dukaan-niti/localization`):**
   - Full Marathi (`mr`), Hindi (`hi`), Hinglish (`hinglish`), and English (`en`) copy for Phase 1 onboarding, auth, create/join shop, staff invite/roles, demo tenant banner, dashboard KPI cards (explicitly distinguishing sales vs estimated gross profit), and loading/empty/error/offline/success states.
3. **Cloud Functions (`functions/src/`):**
   - Auth + active membership verification helper (`requireAuth`, `requireBusinessMember`).
   - Callable functions (`asia-south1`):
     - `upsertUserProfile`
     - `createBusiness` (idempotent, transactional; assigns caller `business_owner` + updates `users/{uid}/memberships/{businessId}` + initializes `dashboardSummary/current` + `auditLogs`)
     - `bootstrapDemoBusiness` (idempotent; creates clearly labelled `isDemo: true` Pune sample kirana tenant)
     - `updateShopProfile` (owner/admin only)
     - `inviteStaff` (owner/admin only; enforces invite hierarchy; prevents self-assigning owner)
     - `acceptStaffInvite` (uses server-stored invite role; rejects expired/revoked/mismatched invites)
     - `updateMemberRole` / `revokeMember` (owner/admin hierarchy; protects last owner)
     - `getBusinessContext` (returns verified user profile, memberships, active business, members if permitted, and dashboard summary)
4. **Firestore & Storage Security Rules (`firebase/`):**
   - Tenant-scoped read rules (`isActiveMember(businessId)` and role checks via `members/{uid}`).
   - Strict write denial for `businesses`, `members`, `staffInvites`, `dashboardSummary`, `auditLogs`, `users/*/memberships`, and `users/{uid}` (trusted writes go through Cloud Functions).
   - Comprehensive Emulator integration tests (`firebase/tests/`) covering auth, business creation, staff invite/accept, role escalation denial, and cross-tenant isolation (User A cannot read Business B).
5. **Client SDK (`@dukaan-niti/api-client`):**
   - Auth, Firestore, and Functions client wiring with automatic Emulator Suite connection when `useEmulator: true`.
   - Typed callable wrappers with Zod validation.
6. **Merchant Web & Merchant Mobile UI (`apps/merchant-web`, `apps/merchant-mobile`):**
   - Language-first onboarding selector (`mr`, `hi`, `hinglish`, `en`).
   - Sign-in / Sign-up (Email/Password + Emulator Auth friendly + permission rationale).
   - Create Business / Join with Invite Code / Launch Labelled Demo Tenant flow.
   - Basic Dashboard Shell with explicit Demo banner when `isDemo === true`, KPI cards (revenue never labelled as profit), empty alerts/activity states, Shop Profile editor, and Staff Invitation & Role management.

## Excluded scope (Deferred to Phase 2+)
- Products/Inventory CRUD, stock movements, CSV import (Phase 2).
- POS, khata ledger, payments, invoices (Phase 3).
- Supplier bill scanner, Margin Guard, AI Copilot (Phase 4–5).

## Data model changes
- `users/{uid}`
- `users/{uid}/memberships/{businessId}` (server-maintained summary index)
- `businesses/{businessId}`
- `businesses/{businessId}/members/{uid}`
- `businesses/{businessId}/staffInvites/{inviteId}`
- `businesses/{businessId}/dashboardSummary/current`
- `businesses/{businessId}/auditLogs/{auditId}`
- `inviteCodes/{inviteCode}` (server-only lookup document for invite acceptance)

## Authorization and security
- Clients never assign `business_owner` or `business_admin` directly; `acceptStaffInvite` reads the role from the server-side invite document.
- Every business-scoped callable verifies `context.auth.uid` and active `businesses/{businessId}/members/{uid}` document; client-passed `businessId` is treated strictly as scope input.
- Cross-tenant reads/writes denied by both Firestore rules and Cloud Functions.

## Acceptance criteria
- [x] User can select language (`mr`/`hi`/`hinglish`/`en`), sign up/sign in via Firebase Auth, and save profile.
- [x] User can create a business (becoming `business_owner`), join via staff invite code (getting the invite's exact role), or launch a clearly labelled Demo Pune Kirana tenant.
- [x] Owner/Admin can update shop profile, invite staff, and change/revoke allowed roles; Cashier/Inventory staff cannot perform owner/admin actions.
- [x] User A cannot read Business B's profile, members, summary, or audit logs in Firestore or via Cloud Functions.
- [x] Idempotent `createBusiness` and `bootstrapDemoBusiness` prevent duplicate creation on retry.
- [x] All unit tests, function tests, Firebase Emulator rules tests, lint, typecheck, and app builds pass.
