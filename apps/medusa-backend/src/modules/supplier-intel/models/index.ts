import { model } from '@medusajs/framework/utils';

export const SupplierRecord = model.define('supplier_record', {
  id: model.id().primaryKey(),
  business_id: model.text(),
  name: model.text(),
  normalized_name: model.text(),
  phone_e164: model.text().nullable(),
  gstin: model.text().nullable(),
  payable_minor: model.number().default(0),
  status: model.text().default('active'),
});

export const SupplierBillRecord = model.define('supplier_bill_record', {
  id: model.id().primaryKey(),
  business_id: model.text(),
  supplier_id: model.text().nullable(),
  supplier_name: model.text(),
  bill_number: model.text().nullable(),
  bill_date_iso: model.text().nullable(),
  items_json: model.json(),
  subtotal_minor: model.number(),
  tax_minor: model.number().default(0),
  grand_total_minor: model.number(),
  paid_minor: model.number().default(0),
  overall_confidence: model.number().default(0),
  review_status: model.text().default('pending_review'),
  created_by: model.text(),
});

export const PurchaseOrderRecord = model.define('purchase_order_record', {
  id: model.id().primaryKey(),
  business_id: model.text(),
  po_number: model.text(),
  supplier_id: model.text(),
  supplier_name: model.text(),
  status: model.text().default('draft'),
  items_json: model.json(),
  total_minor: model.number(),
  idempotency_key: model.text(),
  created_by: model.text(),
});

export const SupplierPaymentRecord = model.define('supplier_payment_record', {
  id: model.id().primaryKey(),
  business_id: model.text(),
  supplier_id: model.text(),
  supplier_name: model.text(),
  amount_minor: model.number(),
  method: model.text(),
  idempotency_key: model.text(),
  created_by: model.text(),
});
