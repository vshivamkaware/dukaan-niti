# Source Decisions and Reconciliation

## Prior supplied prototype
The supplied Dukaan-Niti prototype docs specify FastAPI single process, SQLite WAL, Gemini 2.5 Flash structured JSON, multilingual voice/text parsing with no direct write, Confirm/Edit/Cancel, supplier bill image extraction, deterministic price comparison, proposed >2% cost-rise and <5% margin alerts, WhatsApp reminder/promo drafts, Pune demo seed data and Cloud Run asia-south1 deployment.

## Production target
This pack specifies Expo merchant Android, Next.js web/admin and Firebase Auth/Firestore/Cloud Functions/Storage/FCM/App Check. Preserve prototype workflows but move production business truth to trusted Firebase backend functions. AI remains preview-before-commit.

## Conflict policy
Do not delete or rewrite existing code. Identify conflicts, document migration, ask before destructive changes, and keep prototype/production paths separate until migration is approved.

## Validate at implementation time
Current Expo SDK/RN compatibility, Next.js stable and Node LTS, Firebase quotas/pricing/region, Gemini model availability/quotas/terms, Cloud Functions runtime/region, WhatsApp provider/consent, payment settlement/refunds, GST requirements and ONDC participant/certification requirements.
