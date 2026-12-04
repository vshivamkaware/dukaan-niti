import { MedusaService, Module } from '@medusajs/framework/utils';
import { RetailProduct, StockMovementEntry } from './models/index.js';

export const RETAIL_INVENTORY_MODULE = 'retailInventory';

class RetailInventoryModuleService extends MedusaService({
  RetailProduct,
  StockMovementEntry,
}) {}

export default Module(RETAIL_INVENTORY_MODULE, {
  service: RetailInventoryModuleService,
});

export type { RetailInventoryModuleService };
