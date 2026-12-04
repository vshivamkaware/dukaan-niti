import { z } from 'zod';
import {
  IdempotencyKeySchema,
  NonNegativePaiseSchema,
  PhoneE164Schema,
  UnitCodeSchema,
} from './primitives.js';
import { BusinessIdSchema, GstinSchema } from './identity.js';

export const UpsertSupplierInputSchema = z.object({
  businessId: BusinessIdSchema,
  supplierId: z.string().trim().min(3).max(64).optional(),
  name: z.string().trim().min(2).max(120),
  phoneE164: PhoneE164Schema.optional(),
  gstin: GstinSchema.optional(),
  address: z.string().trim().max(240).optional(),
  status: z.enum(['active', 'archived']).default('active'),
});
export type UpsertSupplierInput = z.infer<typeof UpsertSupplierInputSchema>;

export const ListSuppliersInputSchema = z.object({
  businessId: BusinessIdSchema,
  limit: z.number().int().min(1).max(100).default(40),
});
export type ListSuppliersInput = z.infer<typeof ListSuppliersInputSchema>;

/**
 * Strict schema for untrusted AI extraction output — rejects unexpected keys/fields.
 */
export const ExtractedBillLineDraftSchema = z
  .object({
    rawItemName: z.string().trim().min(1).max(160),
    matchedProductId: z.string().trim().min(3).max(64).optional(),
    quantity: z.number().finite().positive().max(100_000),
    unit: UnitCodeSchema,
    packMultiplier: z.number().finite().positive().max(10_000).optional(),
    taxIncluded: z.boolean().optional(),
    unitCostMinor: NonNegativePaiseSchema,
    lineTotalMinor: NonNegativePaiseSchema,
    confidence: z.number().min(0).max(1),
    uncertainFields: z.array(z.string().max(40)).max(10).default([]),
  })
  .strict();

export const ExtractedBillResultSchema = z
  .object({
    supplierName: z.string().trim().min(1).max(140),
    billNumber: z.string().trim().min(1).max(64).optional(),
    billDateIso: z.string().trim().max(32).optional(),
    overallConfidence: z.number().min(0).max(1),
    uncertain: z.boolean(),
    uncertaintyReasons: z.array(z.string().max(160)).max(10).default([]),
    items: z.array(ExtractedBillLineDraftSchema).max(100),
    subtotalMinor: NonNegativePaiseSchema,
    taxMinor: NonNegativePaiseSchema,
    grandTotalMinor: NonNegativePaiseSchema,
  })
  .strict();

export const ScanSupplierBillInputSchema = z.object({
  businessId: BusinessIdSchema,
  sourceImagePath: z.string().trim().min(4).max(300).optional(),
  rawBillText: z.string().trim().min(4).max(8000).optional(),
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp', 'text/plain']).default('image/jpeg'),
  fileSizeBytes: z
    .number()
    .int()
    .min(1)
    .max(10 * 1024 * 1024)
    .optional(),
});
export type ScanSupplierBillInput = z.infer<typeof ScanSupplierBillInputSchema>;

export const ConfirmSupplierBillLineSchema = z.object({
  rawItemName: z.string().trim().min(1).max(160),
  matchedProductId: z.string().trim().min(3).max(64),
  quantity: z.number().finite().positive().max(100_000),
  unit: UnitCodeSchema,
  unitCostMinor: NonNegativePaiseSchema,
});

export const ConfirmSupplierBillInputSchema = z.object({
  businessId: BusinessIdSchema,
  billId: z.string().trim().min(3).max(64),
  supplierId: z.string().trim().min(3).max(64).optional(),
  supplierName: z.string().trim().min(2).max(140),
  billNumber: z.string().trim().max(64).optional(),
  billDateIso: z.string().trim().max(32).optional(),
  items: z.array(ConfirmSupplierBillLineSchema).min(1).max(100),
  taxMinor: NonNegativePaiseSchema.default(0),
  paidMinor: NonNegativePaiseSchema.default(0),
  idempotencyKey: IdempotencyKeySchema,
});
export type ConfirmSupplierBillInput = z.infer<typeof ConfirmSupplierBillInputSchema>;

export const ListSupplierBillsInputSchema = z.object({
  businessId: BusinessIdSchema,
  limit: z.number().int().min(1).max(50).default(20),
});
export type ListSupplierBillsInput = z.infer<typeof ListSupplierBillsInputSchema>;
