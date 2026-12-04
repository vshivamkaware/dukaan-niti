# Implementation Plan — Phase 5: AI Copilot & Voice-to-Ledger

## Goal
Implement the multilingual AI Copilot and Voice-to-Ledger workflow across `@dukaan-niti/domain`, `@dukaan-niti/validation`, server-side `AIProvider` + `copilotService`, Firestore rules & indexes, Merchant Web (`CopilotView`), and Merchant Mobile (`app/(tabs)/copilot.tsx`), supporting Marathi (`mr`), Hindi (`hi`), Hinglish (`hinglish`), and English (`en`) with deterministic calculations, strict human confirmation bound to SHA-256 payload hashes, tamper/expiry/replay rejection, per-business quota enforcement, and immutable audit logging.

## Existing code inspected
- Phase 2–4 services: `functions/src/inventory/inventoryService.ts`, `functions/src/customers/customerService.ts`, `functions/src/sales/salesService.ts`, `functions/src/ledger/ledgerService.ts`, `functions/src/ai/aiProvider.ts`.
- Security & rules: `firebase/firestore.rules`, `firebase/firestore.indexes.json`, `docs/SECURITY.md`, `docs/AI_SYSTEM_PROMPT.md`.

## Included scope
1. **Domain & Validation (`@dukaan-niti/domain`, `@dukaan-niti/validation`):**
   - Types for all 10 `CopilotIntent` values: `sale`, `udhar`, `payment`, `stock_update`, `purchase_draft`, `customer_lookup`, `stock_query`, `sales_summary`, `pending_payment_query`, `unknown`.
   - `CopilotProposedPayload` discriminated union, `CopilotAction`, `CopilotConversation`, `CopilotMessage`.
   - Pure cross-runtime `canonicalJsonStringify` + `sha256Hex` + `computeCopilotPayloadHash` helpers (zero Node-only deps so Expo/Next/Functions compute identical SHA-256 digests).
   - Strict `.strict()` Zod schemas for copilot requests, structured LLM extraction proposals, action revisions, confirmations, and cancellations.
2. **Server-Side AI Intent Engine (`functions/src/ai/aiProvider.ts`):**
   - Extend `AIProvider` with `parseCopilotInput({ utterance, language, mode, catalogHints, customerHints, supplierHints })`.
   - Deterministic multilingual parser supporting Marathi Devanagari (`उधार`, `विक्री`, `जमा`, `खरेदी`, `स्टॉक`, `किती`, `बाकी`), Hindi Devanagari (`उधार`, `बिक्री`, `जमा`, `खरीद`, `स्टॉक`, `बकाया`), Hinglish (`udhar`, `becha`, `jama`, `stock`, `baki`), and English, plus currency/quantity parsing (`₹500`, `2 kg`), prompt-injection sanitization, and ambiguous/`unknown` clarification fallback.
   - `GeminiAIProvider.parseCopilotInput` with strict JSON schema validation and automatic deterministic fallback.
3. **Cloud Functions (`functions/src/ai/copilotService.ts`):**
   - `proposeOrAnswerCopilot`: checks active business membership & per-business daily AI quota (`businesses/{businessId}/aiUsage/{yyyy-mm-dd}`), rejects prompt injections / empty utterances, saves user & assistant messages to `aiConversations/{conversationId}`, grounds read-only queries (`customer_lookup`, `stock_query`, `sales_summary`, `pending_payment_query`) directly in Firestore records, and creates `aiActions/{actionId}` with `status: 'pending_confirmation'`, 10-minute `expiresAt`, and `payloadHash` WITHOUT mutating sales/stock/ledger.
   - `reviseCopilotAction`: lets the shopkeeper adjust matched customer/product/amount/quantity on a `pending_confirmation` draft and issues an updated `payloadHash` and expiry.
   - `confirmCopilotAction`: verifies `actor.uid === action.createdByUid`, RBAC role for the specific intent, non-expired `expiresAt`, exact `expectedPayloadHash === computeCopilotPayloadHash(action.payload)`, and idempotency; delegates execution exclusively to trusted domain services (`createSale`, `recordCustomerPayment`, `adjustStock`, or `pending_review` `supplierBills` creation), marks `action.status = 'confirmed'`, and writes `auditLogs`.
   - `cancelCopilotAction` & `listAiConversations`.
4. **Firestore Rules & Indexes (`firebase/`):**
   - Read-only client rules for active members on `aiConversations`, `aiActions`, `aiUsage` (zero direct client writes).
   - Composite index for `aiActions` (`status`, `createdAt`).
5. **Web & Mobile UI (`CopilotView`, `app/(tabs)/copilot.tsx`):**
   - Language-aware quick voice/text command chips (Marathi, Hindi, Hinglish, English), editable transcript / simulated microphone capture mode + text box, grounded read-only insight cards, interactive review/edit/cancel/confirm cards showing confidence & warnings, and conversation history.

## Acceptance criteria (Verified 2026-12-05)
- [x] Proposing `sale`, `udhar`, `payment`, `stock_update`, or `purchase_draft` creates `pending_confirmation` action and writes zero sales/stock/ledger mutations.
- [x] Multilingual inputs in Marathi, Hindi, Hinglish, and English parse deterministically and read-only queries ground numbers strictly in Firestore records.
- [x] Ambiguous inputs return `unknown` with clarification guidance rather than guessing or mutating records.
- [x] Prompt injection commands embedded in utterance are neutralized/rejected cleanly.
- [x] `confirmCopilotAction` rejects mismatched `payloadHash` and wrong user (`uid`), while enforcing RBAC, expiry, and state checks.
- [x] Duplicate `confirmCopilotAction` retries with the same `idempotencyKey` return the existing result without double-posting stock or ledger events.
- [x] Per-business daily quota counter enforced in transaction (`resource-exhausted` guard on limit).
- [x] Direct client writes to `aiConversations`, `aiActions`, and `aiUsage` are denied by Firestore rules.
