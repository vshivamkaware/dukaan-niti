import type { Pool } from 'pg';

export async function ensureDukaanPostgresSchema(pool: Pool): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS merchant_businesses (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      business_type TEXT NOT NULL DEFAULT 'kirana',
      address TEXT NOT NULL,
      city TEXT NOT NULL,
      state TEXT NOT NULL,
      default_language TEXT NOT NULL DEFAULT 'mr',
      tax_mode TEXT NOT NULL DEFAULT 'none',
      gstin TEXT,
      verification_status TEXT NOT NULL DEFAULT 'verified',
      subscription_plan TEXT NOT NULL DEFAULT 'starter_kirana',
      daily_ai_quota INTEGER NOT NULL DEFAULT 200,
      suspended BOOLEAN NOT NULL DEFAULT FALSE,
      sales_channel_id TEXT,
      stock_location_id TEXT,
      is_demo BOOLEAN NOT NULL DEFAULT FALSE,
      owner_uid TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS business_memberships (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES merchant_businesses(id) ON DELETE CASCADE,
      user_uid TEXT NOT NULL,
      email TEXT,
      display_name TEXT NOT NULL,
      role TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (business_id, user_uid)
    );

    CREATE TABLE IF NOT EXISTS retail_products (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES merchant_businesses(id) ON DELETE CASCADE,
      medusa_product_id TEXT,
      name TEXT NOT NULL,
      normalized_name TEXT NOT NULL,
      aliases_json JSONB NOT NULL DEFAULT '[]'::jsonb,
      category TEXT NOT NULL DEFAULT 'other',
      barcode TEXT,
      base_unit TEXT NOT NULL,
      purchase_cost_minor BIGINT NOT NULL,
      selling_price_minor BIGINT NOT NULL,
      tax_rate_bps INTEGER NOT NULL DEFAULT 0,
      stock_qty DOUBLE PRECISION NOT NULL DEFAULT 0,
      reorder_point DOUBLE PRECISION NOT NULL DEFAULT 0,
      expiry_date_iso TEXT,
      track_expiry BOOLEAN NOT NULL DEFAULT FALSE,
      status TEXT NOT NULL DEFAULT 'active',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS stock_movements (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES merchant_businesses(id) ON DELETE CASCADE,
      product_id TEXT NOT NULL REFERENCES retail_products(id) ON DELETE CASCADE,
      product_name TEXT NOT NULL,
      movement_type TEXT NOT NULL,
      quantity DOUBLE PRECISION NOT NULL,
      unit TEXT NOT NULL,
      base_unit TEXT NOT NULL,
      base_quantity_delta DOUBLE PRECISION NOT NULL,
      source_type TEXT NOT NULL,
      source_id TEXT,
      reason TEXT,
      idempotency_key TEXT NOT NULL,
      created_by TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (business_id, idempotency_key)
    );

    CREATE TABLE IF NOT EXISTS khata_accounts (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES merchant_businesses(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      normalized_name TEXT NOT NULL,
      phone_e164 TEXT,
      preferred_language TEXT NOT NULL DEFAULT 'mr',
      communication_consent BOOLEAN NOT NULL DEFAULT FALSE,
      credit_limit_minor BIGINT NOT NULL DEFAULT 0,
      balance_projection_minor BIGINT NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS retail_sales (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES merchant_businesses(id) ON DELETE CASCADE,
      medusa_order_id TEXT,
      receipt_number TEXT NOT NULL,
      customer_id TEXT REFERENCES khata_accounts(id),
      customer_name TEXT,
      items_json JSONB NOT NULL,
      subtotal_minor BIGINT NOT NULL,
      discount_minor BIGINT NOT NULL DEFAULT 0,
      tax_minor BIGINT NOT NULL DEFAULT 0,
      grand_total_minor BIGINT NOT NULL,
      paid_minor BIGINT NOT NULL,
      credit_minor BIGINT NOT NULL DEFAULT 0,
      estimated_cogs_minor BIGINT NOT NULL,
      estimated_gross_profit_minor BIGINT NOT NULL,
      tenders_json JSONB NOT NULL,
      status TEXT NOT NULL DEFAULT 'posted',
      reversal_reason TEXT,
      idempotency_key TEXT NOT NULL,
      created_by TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (business_id, idempotency_key)
    );

    CREATE TABLE IF NOT EXISTS khata_ledger_events (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES merchant_businesses(id) ON DELETE CASCADE,
      customer_id TEXT NOT NULL REFERENCES khata_accounts(id) ON DELETE CASCADE,
      customer_name TEXT NOT NULL,
      event_type TEXT NOT NULL,
      source_type TEXT NOT NULL,
      source_id TEXT NOT NULL,
      amount_minor BIGINT NOT NULL,
      direction TEXT NOT NULL,
      occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      created_by TEXT NOT NULL,
      reversal_of_event_id TEXT,
      reason TEXT,
      idempotency_key TEXT NOT NULL,
      UNIQUE (business_id, idempotency_key)
    );

    CREATE TABLE IF NOT EXISTS supplier_records (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES merchant_businesses(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      normalized_name TEXT NOT NULL,
      phone_e164 TEXT,
      payable_minor BIGINT NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS supplier_bills (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES merchant_businesses(id) ON DELETE CASCADE,
      supplier_id TEXT REFERENCES supplier_records(id),
      supplier_name TEXT NOT NULL,
      bill_number TEXT,
      bill_date_iso TEXT,
      items_json JSONB NOT NULL,
      subtotal_minor BIGINT NOT NULL,
      tax_minor BIGINT NOT NULL DEFAULT 0,
      grand_total_minor BIGINT NOT NULL,
      paid_minor BIGINT NOT NULL DEFAULT 0,
      alerts_count INTEGER NOT NULL DEFAULT 0,
      review_status TEXT NOT NULL DEFAULT 'pending_review',
      idempotency_key TEXT,
      created_by TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS shop_expenses (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES merchant_businesses(id) ON DELETE CASCADE,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      amount_minor BIGINT NOT NULL,
      method TEXT NOT NULL,
      incurred_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      void_reason TEXT,
      idempotency_key TEXT NOT NULL,
      created_by TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (business_id, idempotency_key)
    );

    CREATE TABLE IF NOT EXISTS ai_proposals (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES merchant_businesses(id) ON DELETE CASCADE,
      conversation_id TEXT NOT NULL,
      intent TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending_confirmation',
      confidence DOUBLE PRECISION NOT NULL DEFAULT 0,
      warnings_json JSONB NOT NULL DEFAULT '[]'::jsonb,
      human_summary TEXT NOT NULL,
      payload_json JSONB NOT NULL,
      payload_hash TEXT NOT NULL,
      created_by_uid TEXT NOT NULL,
      expires_at TIMESTAMPTZ NOT NULL,
      executed_ref_id TEXT,
      idempotency_key TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS ai_usage_daily (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES merchant_businesses(id) ON DELETE CASCADE,
      day_key TEXT NOT NULL,
      requests_count INTEGER NOT NULL DEFAULT 0,
      prompt_tokens INTEGER NOT NULL DEFAULT 0,
      output_tokens INTEGER NOT NULL DEFAULT 0,
      estimated_cost_micros BIGINT NOT NULL DEFAULT 0,
      UNIQUE (business_id, day_key)
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL,
      actor_uid TEXT NOT NULL,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      metadata_json JSONB,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
}
