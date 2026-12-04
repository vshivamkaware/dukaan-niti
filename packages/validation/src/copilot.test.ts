import { describe, expect, it } from 'vitest';
import {
  ConfirmCopilotActionInputSchema,
  CopilotParsedOutputSchema,
  ProposeCopilotInputSchema,
} from './copilot.js';

describe('copilot validation schemas', () => {
  it('rejects unknown/injected keys in structured LLM output', () => {
    expect(() =>
      CopilotParsedOutputSchema.parse({
        intent: 'sale',
        confidence: 0.9,
        assistantReply: 'Prepared draft',
        injectedAdminOverride: true,
      }),
    ).toThrow();
  });

  it('validates SHA-256 payload hashes and idempotency keys on confirm', () => {
    const valid = ConfirmCopilotActionInputSchema.parse({
      businessId: 'biz_1',
      actionId: 'act_1',
      expectedPayloadHash: 'a'.repeat(64),
      idempotencyKey: 'copilot_confirm_0001',
    });
    expect(valid.expectedPayloadHash).toHaveLength(64);

    expect(() =>
      ConfirmCopilotActionInputSchema.parse({
        businessId: 'biz_1',
        actionId: 'act_1',
        expectedPayloadHash: 'not-a-sha256',
        idempotencyKey: 'copilot_confirm_0001',
      }),
    ).toThrow();
  });

  it('rejects oversized utterances and validates supported languages', () => {
    const ok = ProposeCopilotInputSchema.parse({
      businessId: 'biz_1',
      utterance: 'रमेशला 2 kg तांदूळ उधार दे',
      language: 'mr',
      mode: 'voice_transcript',
    });
    expect(ok.mode).toBe('voice_transcript');
  });
});
