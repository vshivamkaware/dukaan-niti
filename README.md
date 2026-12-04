# Dukaan-Niti — Antigravity Build Pack

**Vision:** A multilingual AI Margin & Operations Copilot that helps independent Indian retailers operate efficiently and compete through better procurement, inventory, customer relationships and local commerce.

**Production target:** Expo + React Native + TypeScript merchant Android app; Next.js + TypeScript merchant web/admin; Firebase Auth, Firestore, Cloud Functions, Storage, FCM and App Check; server-side Gemini/LLM adapter.

## Start
1. Open this folder as the Antigravity workspace.
2. Read `AGENTS.md` and `docs/` specifications.
3. Paste `prompts/00_START_HERE.md` into Antigravity.
4. Ask for repository inspection and a Phase 0 plan before edits.
5. Implement one phase at a time. Do not attempt the whole roadmap in one generation.

## Three connected products
1. **Dukaan-Niti Business:** merchant Android + web dashboard. Build first.
2. **Dukaan-Niti Shopping:** customer Android app and local commerce. Build after merchant operations are reliable.
3. **Dukaan-Niti Network:** suppliers, group buying, stock transfers and retail intelligence. Build after commerce validation.

## Existing prototype reconciliation
The earlier supplied prototype docs describe FastAPI + SQLite WAL + Gemini 2.5 Flash, voice-to-ledger preview/confirm, supplier bill scanning, deterministic price comparison, and WhatsApp message drafts. Preserve that prototype as a reference/demo if it exists. The production target in this pack is Expo/Next.js/Firebase. Do not silently delete or mix the prototype with production persistence.

## Antigravity files
- `AGENTS.md`: always-on workspace instructions.
- `.agents/rules/*.md`: modular persistent rules.
- `.agents/skills/implement-feature/SKILL.md`: feature implementation procedure.
- `prompts/AI_SYSTEM_PROMPT.md`: runtime Dukaan-Niti Copilot prompt (not the coding-agent prompt).
- `prompts/phase-*.md`: phased coding tasks.

Use current stable, mutually compatible versions verified against official documentation at build time. Commit lockfiles. Use `npx expo install` for Expo native dependencies. Do not install prereleases without approval.
