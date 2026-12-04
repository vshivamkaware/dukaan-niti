import { MedusaService, Module } from '@medusajs/framework/utils';
import {
  PurchaseOrderRecord,
  SupplierBillRecord,
  SupplierPaymentRecord,
  SupplierRecord,
} from './models/index.js';

export const SUPPLIER_INTEL_MODULE = 'supplierIntel';

class SupplierIntelModuleService extends MedusaService({
  SupplierRecord,
  SupplierBillRecord,
  PurchaseOrderRecord,
  SupplierPaymentRecord,
}) {}

export default Module(SUPPLIER_INTEL_MODULE, {
  service: SupplierIntelModuleService,
});

export type { SupplierIntelModuleService };
