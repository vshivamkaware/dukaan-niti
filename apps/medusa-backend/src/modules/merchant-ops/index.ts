import { MedusaService, Module } from '@medusajs/framework/utils';
import { AuditEntry, BusinessMembership, MerchantBusiness, ShopExpense } from './models/index.js';

export const MERCHANT_OPS_MODULE = 'merchantOps';

class MerchantOpsModuleService extends MedusaService({
  MerchantBusiness,
  BusinessMembership,
  ShopExpense,
  AuditEntry,
}) {}

export default Module(MERCHANT_OPS_MODULE, {
  service: MerchantOpsModuleService,
});

export type { MerchantOpsModuleService };
