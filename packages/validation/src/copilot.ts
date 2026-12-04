import { z } from 'zod';
import { COPILOT_INTENTS } from '@dukaan-niti/domain';
import {
  IdempotencyKeySchema,
  LanguageSchema,
  NonNegativePaiseSchema,
  UnitCodeSchema,
} from './primitives.js';

export const CopilotIntentSchema = z.enum(COPILOT_INTENTS);

export const CopilotSaleLineProposalSchema = z
  .object({
    productId: z.string().trim().min(1).max(100),
    productName: z.string().trim().min(1).max(160),
    quantity: z.number().finite().positive().max(100_000),
    unit: UnitCodeSchema,
    unitPriceMinor: NonNegativePaiseSchema.optional(),
  })
  .strict();

export const CopilotProposedPayloadSchema = z.discriminatedUnion('kind', [
  z
    .object({
      kind: z.literal('sale'),
      customerId: z.string().trim().min(1).max(100).optional(),
      customerName: z.string().trim().min(1).max(160).optional(),
      paymentMethod: z.enum(['cash', 'upi', 'card']),
      lines: z.array(CopilotSaleLineProposalSchema).min(1).max(50),
      note: z.string().trim().max(300).optional(),
    })
    .strict(),
  z
    .object({
      kind: z.literal('udhar'),
      customerId: z.string().trim().min(1).max(100),
      customerName: z.string().trim().min(1).max(160),
      lines: z.array(CopilotSaleLineProposalSchema).min(1).max(50),
      dueDateIso: z.string().trim().max(40).optional(),
      note: z.string().trim().max(300).optional(),
    })
    .strict(),
  z
    .object({
      kind: z.literal('payment'),
      customerId: z.string().trim().min(1).max(100),
      customerName: z.string().trim().min(1).max(160),
      amountMinor: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
      method: z.enum(['cash', 'upi', 'card']),
      reference: z.string().trim().max(120).optional(),
      note: z.string().trim().max(300).optional(),
    })
    .strict(),
  z
    .object({
      kind: z.literal('stock_update'),
      productId: z.string().trim().min(1).max(100),
      productName: z.string().trim().min(1).max(160),
      deltaQty: z
        .number()
        .finite()
        .refine((v) => v !== 0 && Math.abs(v) <= 100_000, 'deltaQty must be non-zero'),
      unit: UnitCodeSchema,
      reason: z.enum(['restock', 'wastage', 'damage', 'audit']),
      note: z.string().trim().max(300).optional(),
    })
    .strict(),
  z
    .object({
      kind: z.literal('purchase_draft'),
      supplierId: z.string().trim().min(1).max(100).optional(),
      supplierName: z.string().trim().min(1).max(160),
      rawBillText: z.string().trim().min(1).max(8000),
      items: z
        .array(
          z
            .object({
              rawItemName: z.string().trim().min(1).max(160),
              matchedProductId: z.string().trim().min(1).max(100).optional(),
              quantity: z.number().finite().positive().max(100_000),
              unit: UnitCodeSchema,
              unitCostMinor: NonNegativePaiseSchema,
            })
            .strict(),
        )
        .min(1)
        .max(100),
    })
    .strict(),
]);

export const CopilotParsedOutputSchema = z
  .object({
    intent: CopilotIntentSchema,
    confidence: z.number().min(0).max(1),
    assistantReply: z.string().trim().min(1).max(1500),
    warnings: z.array(z.string().trim().min(1).max(300)).max(20).default([]),
    queryFilterTerm: z.string().trim().max(120).optional(),
    payload: CopilotProposedPayloadSchema.optional(),
  })
  .strict();

export const ProposeCopilotInputSchema = z
  .object({
    businessId: z.string().trim().min(1).max(100),
    conversationId: z.string().trim().min(1).max(100).optional(),
    utterance: z.string().trim().min(1).max(1000),
    language: LanguageSchema.default('en'),
    mode: z.enum(['text', 'voice_transcript']).default('text'),
  })
  .strict();

export const ReviseCopilotActionInputSchema = z
  .object({
    businessId: z.string().trim().min(1).max(100),
    actionId: z.string().trim().min(1).max(100),
    payload: CopilotProposedPayloadSchema,
  })
  .strict();

export const ConfirmCopilotActionInputSchema = z
  .object({
    businessId: z.string().trim().min(1).max(100),
    actionId: z.string().trim().min(1).max(100),
    expectedPayloadHash: z
      .string()
      .trim()
      .regex(/^[a-f0-9]{64}$/, 'Invalid SHA-256 payload hash'),
    idempotencyKey: IdempotencyKeySchema,
  })
  .strict();

export const CancelCopilotActionInputSchema = z
  .object({
    businessId: z.string().trim().min(1).max(100),
    actionId: z.string().trim().min(1).max(100),
    reason: z.string().trim().max(240).optional(),
  })
  .strict();

export const ListAiConversationsInputSchema = z
  .object({
    businessId: z.string().trim().min(1).max(100),
    limit: z.number().int().min(1).max(30).default(15),
  })
  .strict();

export type CopilotParsedOutput = z.infer<typeof CopilotParsedOutputSchema>;
export type ProposeCopilotInput = z.infer<typeof ProposeCopilotInputSchema>;
export type ReviseCopilotActionInput = z.infer<typeof ReviseCopilotActionInputSchema>;
export type ConfirmCopilotActionInput = z.infer<typeof ConfirmCopilotActionInputSchema>;
export type CancelCopilotActionInput = z.infer<typeof CancelCopilotActionInputSchema>;
export type ListAiConversationsInput = z.infer<typeof ListAiConversationsInputSchema>;
