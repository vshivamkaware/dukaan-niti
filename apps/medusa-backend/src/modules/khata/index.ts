import { MedusaService, Module } from '@medusajs/framework/utils';
import { KhataAccount, KhataLedgerEntry, RetailSaleRecord } from './models/index.js';

export const KHATA_MODULE = 'khata';

class KhataModuleService extends MedusaService({
  KhataAccount,
  KhataLedgerEntry,
  RetailSaleRecord,
}) {}

export default Module(KHATA_MODULE, {
  service: KhataModuleService,
});

export type { KhataModuleService };
