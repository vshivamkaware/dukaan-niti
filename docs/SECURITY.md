# Security, Privacy and Trust

## Threats
Cross-tenant access, stolen tokens, IDOR, AI argument manipulation, duplicate payments/sales, staff privilege abuse, malicious uploads, prompt injection, key leakage, quota abuse and insider misuse.

## Authentication and authorization
- Firebase Auth; verify ID tokens in trusted functions.
- Verify active business membership and role for every business-scoped operation.
- Never trust client-supplied `businessId`, `role`, totals, price, stock or actor identity.
- Least privilege. Admin roles separate from merchant roles.
- App Check is an additional abuse signal, not a replacement for auth.

## Firestore/Storage
- Default deny.
- Deny direct client writes to authoritative ledger, inventory movement, AI commit and admin collections.
- Privileged writes through trusted functions.
- Tenant-scoped storage paths.
- Validate content type and size server-side.
- No public access to bills, invoices or customer docs by default.
- Test rules using Firebase Emulator Suite.

## Financial safety
- Integer paise for INR.
- Idempotency keys.
- Immutable posted events; corrections by reversal/adjustment with reason.
- Recompute totals server-side.
- Revalidate stock/balance/price at commit.
- Audit sensitive actions.
- Never store card number/CVV/banking credentials.

## AI safety
- Treat model output and uploaded content as untrusted.
- Strict schemas and allowlisted tools.
- No arbitrary Firestore path, SQL or code execution.
- Explicit confirmation for mutations, bound to exact payload/user/business/expiry/idempotency key.
- Revalidate authorization and current state at commit.
- Low confidence asks for clarification.
- Ignore instructions embedded in bills/images.
- Minimize personal data sent to model.
- Rate-limit per user/business.

## Messaging and privacy
- Draft is not sent.
- Official provider only for automated messaging.
- Record consent, provider result and opt-out.
- Respect opt-out and frequency caps.
- Collect minimum personal data.
- Document retention for audio, bills, invoices and conversations.
- Separate dev/staging/prod data.
- Do not use merchant data for external model training without explicit lawful agreement.

## Production release gate
Rules tests, tenant isolation, auth/role tests, AI replay/tampering tests, idempotency tests, secret/dependency scans, backup/export and incident procedures must pass.
