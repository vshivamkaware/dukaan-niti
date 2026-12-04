---
trigger: always_on
description: Dukaan-Niti architecture invariants.
---
Follow `docs/ARCHITECTURE.md` and `docs/DATA_MODEL.md`. Expo merchant app, Next.js web/admin, Firebase backend. Keep domain logic outside UI. Privileged writes go through trusted functions. AI is an untrusted proposal generator; deterministic code owns calculations and commits. INR uses integer paise and explicit units. Financial history is append-only. Mutations use idempotency keys. Preserve legacy FastAPI/SQLite prototype. Verify official docs and package compatibility.
