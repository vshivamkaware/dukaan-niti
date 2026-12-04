import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { runPosCheckoutWorkflow } from './pos-checkout.js';

/**
 * Seeds a coherent Pune Kirana Demo tenant into PostgreSQL:
 * Every KPI on Overview matches real sales, khata events, expenses, and supplier bills.
 */
export async function seedDemoPuneKiranaPostgres(
  pool: Pool,
  actor: { uid: string; email?: string; displayName: string },
  now: Date = new Date(),
): Promise<{ businessId: string; salesCount: number }> {
  const bizId = `demo_pg_${randomUUID().slice(0, 8)}`;
  const nowIso = now.toISOString();
  const todayIso = nowIso.slice(0, 10);

  await pool.query(
    `INSERT INTO merchant_businesses (
      id, name, business_type, address, city, state, default_language, tax_mode,
      verification_status, subscription_plan, daily_ai_quota, is_demo, owner_uid,
      sales_channel_id, stock_location_id
    ) VALUES ($1,'Shivneri Kirana & General Stores (Demo)','kirana','Shop 4, Paud Road, Kothrud','Pune','Maharashtra','mr','gst_regular','verified','growth_ai',200,TRUE,$2,'sc_pune_demo','loc_kothrud_1')`,
    [bizId, actor.uid],
  );

  await pool.query(
    `INSERT INTO business_memberships (id, business_id, user_uid, email, display_name, role, status)
     VALUES ($1,$2,$3,$4,$5,'business_owner','active')`,
    [`mem_${randomUUID().slice(0, 8)}`, bizId, actor.uid, actor.email ?? null, actor.displayName],
  );

  const products = [
    {
      id: `prod_${randomUUID().slice(0, 8)}`,
      name: 'Indrayani Rice',
      aliases: ['तांदूळ', 'चावल', 'rice', 'tandal'],
      category: 'grains_pulses',
      barcode: '890100100101',
      baseUnit: 'kg',
      cost: 6400,
      price: 8000,
      taxBps: 0,
      stock: 48,
      reorder: 12,
      expiry: null,
      trackExpiry: false,
    },
    {
      id: `prod_${randomUUID().slice(0, 8)}`,
      name: 'Sugar (साखर)',
      aliases: ['साखर', 'चीनी', 'sakhar', 'sugar'],
      category: 'grains_pulses',
      barcode: '890100100102',
      baseUnit: 'kg',
      cost: 3900,
      price: 4600,
      taxBps: 0,
      stock: 6,
      reorder: 10,
      expiry: null,
      trackExpiry: false,
    },
    {
      id: `prod_${randomUUID().slice(0, 8)}`,
      name: 'Fortune Sunflower Oil 1L',
      aliases: ['गोडेतेल', 'तेल', 'oil'],
      category: 'oils_ghee',
      barcode: '890100100103',
      baseUnit: 'pack',
      cost: 12600,
      price: 14500,
      taxBps: 500,
      stock: 4,
      reorder: 8,
      expiry: new Date(now.getTime() + 9 * 86_400_000).toISOString().slice(0, 10),
      trackExpiry: true,
    },
  ];

  for (const p of products) {
    await pool.query(
      `INSERT INTO retail_products (
        id, business_id, name, normalized_name, aliases_json, category, barcode,
        base_unit, purchase_cost_minor, selling_price_minor, tax_rate_bps,
        stock_qty, reorder_point, expiry_date_iso, track_expiry, status
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,'active')`,
      [
        p.id,
        bizId,
        p.name,
        p.name.toLowerCase(),
        JSON.stringify(p.aliases),
        p.category,
        p.barcode,
        p.baseUnit,
        p.cost,
        p.price,
        p.taxBps,
        p.stock,
        p.reorder,
        p.expiry,
        p.trackExpiry,
      ],
    );
  }

  const cust1Id = `cust_${randomUUID().slice(0, 8)}`;
  await pool.query(
    `INSERT INTO khata_accounts (id, business_id, name, normalized_name, phone_e164, preferred_language, communication_consent, credit_limit_minor, balance_projection_minor, status)
     VALUES ($1,$2,'Ramesh Patil','ramesh patil','+919822001122','mr',TRUE,500000,0,'active')`,
    [cust1Id, bizId],
  );

  // Real cash sale + real udhar sale so Dashboard Summary, Ledger & P&L are 100% consistent
  await runPosCheckoutWorkflow(pool, {
    businessId: bizId,
    actorUid: actor.uid,
    items: [{ productId: products[0]!.id, quantity: 3, unit: 'kg' }],
    discountMinor: 0,
    tenders: [{ method: 'upi', amountMinor: 24000 }],
    idempotencyKey: `demo_cash_${bizId}`,
    now,
  });

  await runPosCheckoutWorkflow(pool, {
    businessId: bizId,
    actorUid: actor.uid,
    customerId: cust1Id,
    items: [{ productId: products[2]!.id, quantity: 1, unit: 'pack' }],
    discountMinor: 0,
    tenders: [{ method: 'credit', amountMinor: 15225 }],
    idempotencyKey: `demo_udhar_${bizId}`,
    now,
  });

  await pool.query(
    `INSERT INTO shop_expenses (id, business_id, category, description, amount_minor, method, incurred_at, status, idempotency_key, created_by)
     VALUES ($1,$2,'electricity','MSEB Shop Meter',$3,'upi',$4,'active',$5,$6)`,
    [`exp_${randomUUID().slice(0, 8)}`, bizId, 45000, todayIso, `demo_exp_${bizId}`, actor.uid],
  );

  return { businessId: bizId, salesCount: 2 };
}
