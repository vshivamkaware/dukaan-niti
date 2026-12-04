import { model } from '@medusajs/framework/utils';

export const MerchantBusiness = model.define('merchant_business', {
  id: model.id().primaryKey(),
  name: model.text(),
  business_type: model.text().default('kirana'),
  address: model.text(),
  city: model.text(),
  state: model.text(),
  pincode: model.text().nullable(),
  phone: model.text().nullable(),
  default_language: model.text().default('mr'),
  tax_mode: model.text().default('none'),
  gstin: model.text().nullable(),
  verification_status: model.text().default('pending'),
  subscription_plan: model.text().default('starter_kirana'),
  daily_ai_quota: model.number().default(200),
  suspended: model.boolean().default(false),
  sales_channel_id: model.text().nullable(),
  stock_location_id: model.text().nullable(),
  is_demo: model.boolean().default(false),
  owner_uid: model.text(),
});

export const BusinessMembership = model.define('business_membership', {
  id: model.id().primaryKey(),
  business_id: model.text(),
  user_uid: model.text(),
  email: model.text().nullable(),
  display_name: model.text(),
  role: model.text(),
  status: model.text().default('active'),
});

export const ShopExpense = model.define('shop_expense', {
  id: model.id().primaryKey(),
  business_id: model.text(),
  category: model.text(),
  description: model.text(),
  amount_minor: model.number(),
  method: model.text(),
  incurred_at: model.text(),
  status: model.text().default('active'),
  void_reason: model.text().nullable(),
  idempotency_key: model.text(),
  created_by: model.text(),
});

export const AuditEntry = model.define('dukaan_audit_entry', {
  id: model.id().primaryKey(),
  business_id: model.text(),
  actor_uid: model.text(),
  action: model.text(),
  target_type: model.text(),
  target_id: model.text(),
  metadata_json: model.json().nullable(),
});
