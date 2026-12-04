import { model } from '@medusajs/framework/utils';

export const RetailProduct = model.define('retail_product', {
  id: model.id().primaryKey(),
  business_id: model.text(),
  medusa_product_id: model.text().nullable(),
  name: model.text(),
  normalized_name: model.text(),
  aliases_json: model.json(),
  category: model.text().default('other'),
  barcode: model.text().nullable(),
  base_unit: model.text(),
  unit_conversions_json: model.json().nullable(),
  purchase_cost_minor: model.number(),
  selling_price_minor: model.number(),
  tax_rate_bps: model.number().default(0),
  stock_qty: model.number().default(0),
  reorder_point: model.number().default(0),
  expiry_date_iso: model.text().nullable(),
  track_expiry: model.boolean().default(false),
  status: model.text().default('active'),
});

export const StockMovementEntry = model.define('stock_movement_entry', {
  id: model.id().primaryKey(),
  business_id: model.text(),
  product_id: model.text(),
  product_name: model.text(),
  movement_type: model.text(),
  quantity: model.number(),
  unit: model.text(),
  base_unit: model.text(),
  base_quantity_delta: model.number(),
  source_type: model.text(),
  source_id: model.text().nullable(),
  reason: model.text().nullable(),
  idempotency_key: model.text(),
  created_by: model.text(),
});
