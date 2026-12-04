import { z } from 'zod';
import { PRODUCT_CATEGORIES } from '@dukaan-niti/domain';
import {
  IdempotencyKeySchema,
  LanguageSchema,
  NonNegativePaiseSchema,
  PhoneE164Schema,
  UnitCodeSchema,
} from './primitives.js';
import { BusinessIdSchema } from './identity.js';

export const ProductCategorySchema = z.enum(PRODUCT_CATEGORIES);

export const UnitConversionRuleSchema = z.object({
  fromUnit: UnitCodeSchema,
  toBaseMultiplier: z.number().finite().positive().max(100_000),
});

export const UpsertProductInputSchema = z.object({
  businessId: BusinessIdSchema,
  productId: z.string().trim().min(3).max(64).optional(),
  name: z.string().trim().min(2).max(120),
  aliases: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
  sku: z.string().trim().min(1).max(40).optional(),
  barcode: z.string().trim().min(3).max(64).optional(),
  category: ProductCategorySchema.default('other'),
  brand: z.string().trim().min(1).max(60).optional(),
  variant: z.string().trim().min(1).max(60).optional(),
  baseUnit: UnitCodeSchema,
  unitConversions: z.array(UnitConversionRuleSchema).max(6).default([]),
  purchaseCostMinor: NonNegativePaiseSchema,
  sellingPriceMinor: NonNegativePaiseSchema,
  taxRateBps: z.number().int().min(0).max(2800).default(0),
  initialStockQty: z.number().finite().min(0).max(1_000_000).optional(),
  reorderPoint: z.number().finite().min(0).max(1_000_000).default(0),
  expiryDateIso: z.string().trim().max(32).optional(),
  trackExpiry: z.boolean().default(false),
  status: z.enum(['active', 'archived']).default('active'),
  idempotencyKey: IdempotencyKeySchema.optional(),
});
export type UpsertProductInput = z.infer<typeof UpsertProductInputSchema>;

export const AdjustStockInputSchema = z.object({
  businessId: BusinessIdSchema,
  productId: z.string().trim().min(3).max(64),
  direction: z.enum(['adjustment_in', 'adjustment_out']),
  quantity: z.number().finite().positive().max(1_000_000),
  unit: UnitCodeSchema,
  reason: z.string().trim().min(2).max(200),
  idempotencyKey: IdempotencyKeySchema,
});
export type AdjustStockInput = z.infer<typeof AdjustStockInputSchema>;

export const ListProductsInputSchema = z.object({
  businessId: BusinessIdSchema,
  search: z.string().trim().max(80).optional(),
  category: ProductCategorySchema.optional(),
  lowStockOnly: z.boolean().default(false),
  limit: z.number().int().min(1).max(100).default(30),
  cursorId: z.string().trim().min(1).max(64).optional(),
});
export type ListProductsInput = z.infer<typeof ListProductsInputSchema>;

export const ListProductMovementsInputSchema = z.object({
  businessId: BusinessIdSchema,
  productId: z.string().trim().min(3).max(64),
  limit: z.number().int().min(1).max(100).default(25),
});
export type ListProductMovementsInput = z.infer<typeof ListProductMovementsInputSchema>;

export const ImportProductsCsvInputSchema = z.object({
  businessId: BusinessIdSchema,
  rows: z
    .array(
      z.object({
        name: z.string().trim().min(2).max(120),
        category: ProductCategorySchema,
        baseUnit: UnitCodeSchema,
        purchaseCostMinor: NonNegativePaiseSchema,
        sellingPriceMinor: NonNegativePaiseSchema,
        stockQty: z.number().finite().min(0).max(1_000_000),
        reorderPoint: z.number().finite().min(0).max(1_000_000),
        barcode: z.string().trim().min(3).max(64).optional(),
        aliases: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
      }),
    )
    .min(1)
    .max(200),
  idempotencyKey: IdempotencyKeySchema,
});
export type ImportProductsCsvInput = z.infer<typeof ImportProductsCsvInputSchema>;

export const UpsertCustomerInputSchema = z.object({
  businessId: BusinessIdSchema,
  customerId: z.string().trim().min(3).max(64).optional(),
  name: z.string().trim().min(2).max(100),
  phoneE164: PhoneE164Schema.optional(),
  preferredLanguage: LanguageSchema.default('mr'),
  communicationConsent: z.boolean().default(false),
  creditLimitMinor: NonNegativePaiseSchema.default(0),
  notes: z.string().trim().max(300).optional(),
  status: z.enum(['active', 'archived']).default('active'),
});
export type UpsertCustomerInput = z.infer<typeof UpsertCustomerInputSchema>;

export const ListCustomersInputSchema = z.object({
  businessId: BusinessIdSchema,
  search: z.string().trim().max(80).optional(),
  limit: z.number().int().min(1).max(100).default(30),
});
export type ListCustomersInput = z.infer<typeof ListCustomersInputSchema>;
