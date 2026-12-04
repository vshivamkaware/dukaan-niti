---
trigger: always_on
description: Tenant isolation, financial integrity, AI safety and privacy.
---
Default deny. Verify identity, active membership and role on every trusted operation. Never trust client businessId, role, totals, price, stock or actor. Keep secrets server-side. Treat AI output and uploaded content as untrusted. No arbitrary database access or code execution by AI. Every financial/stock mutation needs explicit confirmation tied to exact payload and expiry; revalidate at commit. Use idempotency. Test tenant isolation with Firebase Emulator. Distinguish draft from sent.
