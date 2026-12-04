import { z } from 'zod';
import { PAYMENT_METHODS } from '@dukaan-niti/domain';
import { IdempotencyKeySchema, NonNegativePaiseSchema, UnitCodeSchema } from './primitives.js';
import { BusinessIdSchema } from './identity.js';

export const PaymentMethodSchema = z.enum(PAYMENT_METHODS);

export const CreateSaleItemInputSchema = z.object({
  productId: z.string().trim().min(3).max(64),
  quantity: z.number().finite().positive().max(100_000),
  unit: UnitCodeSchema,
});

export const SaleTenderInputSchema = z.object({
  method: PaymentMethodSchema,
  amountMinor: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
});

export const CreateSaleInputSchema = z.object({
  businessId: BusinessIdSchema,
  customerId: z.string().trim().min(3).max(64).optional(),
  items: z.array(CreateSaleItemInputSchema).min(1).max(100),
  discountMinor: NonNegativePaiseSchema.default(0),
  tenders: z.array(SaleTenderInputSchema).min(1).max(4),
  idempotencyKey: IdempotencyKeySchema,
});
export type CreateSaleInput = z.infer<typeof CreateSaleInputSchema>;

export const RecordCustomerPaymentInputSchema = z.object({
  businessId: BusinessIdSchema,
  customerId: z.string().trim().min(3).max(64),
  amountMinor: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  method: z.enum(['cash', 'upi', 'card']),
  notes: z.string().trim().max(200).optional(),
  idempotencyKey: IdempotencyKeySchema,
});
export type RecordCustomerPaymentInput = z.infer<typeof RecordCustomerPaymentInputSchema>;

export const ReverseSaleInputSchema = z.object({
  businessId: BusinessIdSchema,
  saleId: z.string().trim().min(3).max(64),
  reason: z.string().trim().min(3).max(200),
  idempotencyKey: IdempotencyKeySchema,
});
export type ReverseSaleInput = z.infer<typeof ReverseSaleInputSchema>;

export const ListSalesInputSchema = z.object({
  businessId: BusinessIdSchema,
  limit: z.number().int().min(1).max(100).default(25),
});
export type ListSalesInput = z.infer<typeof ListSalesInputSchema>;

export const ListLedgerEventsInputSchema = z.object({
  businessId: BusinessIdSchema,
  customerId: z.string().trim().min(3).max(64).optional(),
  limit: z.number().int().min(1).max(100).default(40),
});
export type ListLedgerEventsInput = z.infer<typeof ListLedgerEventsInputSchema>;

export const ReconcileCustomerBalanceInputSchema = z.object({
  businessId: BusinessIdSchema,
  customerId: z.string().trim().min(3).max(64),
});
export type ReconcileCustomerBalanceInput = z.infer<typeof ReconcileCustomerBalanceInputSchema>;
