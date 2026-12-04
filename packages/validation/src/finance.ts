import { z } from 'zod';
import { EXPENSE_CATEGORIES } from '@dukaan-niti/domain';
import { IdempotencyKeySchema, NonNegativePaiseSchema, UnitCodeSchema } from './primitives.js';
import { BusinessIdSchema } from './identity.js';

export const ExpenseCategorySchema = z.enum(EXPENSE_CATEGORIES);

export const CreateExpenseInputSchema = z.object({
  businessId: BusinessIdSchema,
  category: ExpenseCategorySchema,
  description: z.string().trim().min(2).max(200),
  paidTo: z.string().trim().max(120).optional(),
  amountMinor: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  method: z.enum(['cash', 'upi', 'card', 'bank']),
  incurredAt: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}/)
    .optional(),
  idempotencyKey: IdempotencyKeySchema,
});
export type CreateExpenseInput = z.infer<typeof CreateExpenseInputSchema>;

export const VoidExpenseInputSchema = z.object({
  businessId: BusinessIdSchema,
  expenseId: z.string().trim().min(3).max(64),
  reason: z.string().trim().min(3).max(200),
});
export type VoidExpenseInput = z.infer<typeof VoidExpenseInputSchema>;

export const ListExpensesInputSchema = z.object({
  businessId: BusinessIdSchema,
  limit: z.number().int().min(1).max(100).default(40),
});
export type ListExpensesInput = z.infer<typeof ListExpensesInputSchema>;

export const CreatePurchaseOrderInputSchema = z.object({
  businessId: BusinessIdSchema,
  supplierId: z.string().trim().min(3).max(64),
  items: z
    .array(
      z.object({
        productId: z.string().trim().min(3).max(64),
        quantity: z.number().finite().positive().max(100_000),
        unit: UnitCodeSchema,
        unitCostMinor: NonNegativePaiseSchema,
      }),
    )
    .min(1)
    .max(100),
  notes: z.string().trim().max(240).optional(),
  idempotencyKey: IdempotencyKeySchema,
});
export type CreatePurchaseOrderInput = z.infer<typeof CreatePurchaseOrderInputSchema>;

export const UpdatePurchaseOrderStatusInputSchema = z.object({
  businessId: BusinessIdSchema,
  purchaseOrderId: z.string().trim().min(3).max(64),
  nextStatus: z.enum(['approved', 'received', 'cancelled']),
  idempotencyKey: IdempotencyKeySchema,
});
export type UpdatePurchaseOrderStatusInput = z.infer<typeof UpdatePurchaseOrderStatusInputSchema>;

export const ListPurchaseOrdersInputSchema = z.object({
  businessId: BusinessIdSchema,
  limit: z.number().int().min(1).max(100).default(30),
});
export type ListPurchaseOrdersInput = z.infer<typeof ListPurchaseOrdersInputSchema>;

export const RecordSupplierPaymentInputSchema = z.object({
  businessId: BusinessIdSchema,
  supplierId: z.string().trim().min(3).max(64),
  amountMinor: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  method: z.enum(['cash', 'upi', 'bank']),
  reference: z.string().trim().max(120).optional(),
  notes: z.string().trim().max(200).optional(),
  idempotencyKey: IdempotencyKeySchema,
});
export type RecordSupplierPaymentInput = z.infer<typeof RecordSupplierPaymentInputSchema>;

export const GetFinancialReportInputSchema = z.object({
  businessId: BusinessIdSchema,
  startDateIso: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}/),
  endDateIso: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}/),
});
export type GetFinancialReportInput = z.infer<typeof GetFinancialReportInputSchema>;
