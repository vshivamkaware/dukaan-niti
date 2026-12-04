import { z } from 'zod';
import {
  ALL_ROLES,
  BUSINESS_ROLES,
  CURRENCY_CODE,
  SUPPORTED_LANGUAGES,
  UNIT_CODES,
} from '@dukaan-niti/domain';

export const LanguageSchema = z.enum(SUPPORTED_LANGUAGES);
export const RoleSchema = z.enum(ALL_ROLES);
export const BusinessRoleSchema = z.enum(BUSINESS_ROLES);
export const UnitCodeSchema = z.enum(UNIT_CODES);
export const CurrencyCodeSchema = z.literal(CURRENCY_CODE);

export const NonNegativePaiseSchema = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
export const SignedPaiseSchema = z
  .number()
  .int()
  .min(Number.MIN_SAFE_INTEGER)
  .max(Number.MAX_SAFE_INTEGER);

export const QuantityWithUnitSchema = z.object({
  value: z.number().finite().positive().max(1_000_000),
  unit: UnitCodeSchema,
});

export const PhoneE164Schema = z
  .string()
  .trim()
  .regex(/^\+[1-9]\d{7,14}$/, 'Phone must be valid E.164 format (e.g. +919876543210)');

export const IdempotencyKeySchema = z
  .string()
  .trim()
  .min(12)
  .max(128)
  .regex(/^[A-Za-z0-9:_-]+$/, 'Idempotency key contains unsupported characters');
