import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient, QueryResult } from 'pg';
import {
  computeCopilotPayloadHash,
  normalizeSearchTerm,
  type Expense,
  type Product,
  type Sale,
  type SupplierBill,
  type SupportedLanguage,
  type UnitCode,
} from '@dukaan-niti/domain';
import type { MedusaRequest } from '@medusajs/framework/http';
import { ContainerRegistrationKeys } from '@medusajs/framework/utils';
import { GeminiRetailIntelligenceEngine } from '../modules/ai-intel/gemini-retail-engine.js';
import { confirmAiProposalWorkflow } from '../workflows/confirm-ai-proposal.js';
import {
  runPosCheckoutWorkflow,
  type PosCheckoutWorkflowInput,
} from '../workflows/pos-checkout.js';

export function resolvePoolFromMedusaReq(req: MedusaRequest): Pool {
  const pgConn = req.scope.resolve(ContainerRegistrationKeys.PG_CONNECTION) as {
    raw: (sql: string, bindings?: unknown[]) => Promise<{ rows: Array<Record<string, unknown>> }>;
    transaction?: <T>(fn: (trx: unknown) => Promise<T>) => Promise<T>;
  };

  // Minimal Pool adapter delegating queries to Medusa's Knex Postgres connection.
  const queryFn = async (sql: string, values?: unknown[]) => {
    const res = await pgConn.raw(sql, values);
    return {
      rows: res.rows ?? [],
      rowCount: res.rows?.length ?? 0,
      command: '',
      oid: 0,
      fields: [],
    } as QueryResult;
  };

  const clientAdapter = {
    query: queryFn,
    release: () => undefined,
  } as unknown as PoolClient;

  return {
    query: queryFn,
    connect: async () => clientAdapter,
  } as unknown as Pool;
}

function mapProductRow(r: Record<string, unknown>): Product {
  return {
    id: String(r.id),
    businessId: String(r.business_id),
    name: String(r.name),
    normalizedName: String(r.normalized_name),
    aliases: Array.isArray(r.aliases_json) ? (r.aliases_json as string[]) : [],
    category: (r.category as Product['category']) ?? 'other',
    baseUnit: (r.base_unit as Product['baseUnit']) ?? 'pcs',
    unitConversions: [],
    purchaseCostMinor: Number(r.purchase_cost_minor),
    sellingPriceMinor: Number(r.selling_price_minor),
    currency: 'INR',
    taxRateBps: Number(r.tax_rate_bps ?? 0),
    stockQty: Number(r.stock_qty ?? 0),
    reorderPoint: Number(r.reorder_point ?? 0),
    expiryDateIso: r.expiry_date_iso ? String(r.expiry_date_iso) : undefined,
    trackExpiry: Boolean(r.track_expiry),
    status: (r.status as Product['status']) ?? 'active',
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

function mapSaleRow(r: Record<string, unknown>): Sale {
  return {
    id: String(r.id),
    businessId: String(r.business_id),
    receiptNumber: String(r.receipt_number),
    items: (r.items_json as Sale['items']) ?? [],
    subtotalMinor: Number(r.subtotal_minor),
    discountMinor: Number(r.discount_minor ?? 0),
    taxMinor: Number(r.tax_minor ?? 0),
    grandTotalMinor: Number(r.grand_total_minor),
    paidMinor: Number(r.paid_minor),
    creditMinor: Number(r.credit_minor ?? 0),
    estimatedCogsMinor: Number(r.estimated_cogs_minor),
    estimatedGrossProfitMinor: Number(r.estimated_gross_profit_minor),
    tenders: (r.tenders_json as Sale['tenders']) ?? [],
    currency: 'INR',
    status: (r.status as Sale['status']) ?? 'posted',
    idempotencyKey: String(r.idempotency_key),
    createdBy: String(r.created_by),
    createdAt: String(r.created_at),
  };
}

function mapExpenseRow(r: Record<string, unknown>): Expense {
  return {
    id: String(r.id),
    businessId: String(r.business_id),
    category: (r.category as Expense['category']) ?? 'other',
    description: String(r.description),
    amountMinor: Number(r.amount_minor),
    method: (r.method as Expense['method']) ?? 'cash',
    currency: 'INR',
    incurredAt: String(r.incurred_at),
    status: (r.status as Expense['status']) ?? 'active',
    idempotencyKey: String(r.idempotency_key),
    createdBy: String(r.created_by),
    createdAt: String(r.created_at),
  };
}

function mapSupplierBillRow(r: Record<string, unknown>): SupplierBill {
  return {
    id: String(r.id),
    businessId: String(r.business_id),
    supplierId: r.supplier_id ? String(r.supplier_id) : undefined,
    supplierName: String(r.supplier_name),
    billNumber: r.bill_number ? String(r.bill_number) : undefined,
    billDateIso: r.bill_date_iso ? String(r.bill_date_iso) : undefined,
    extractionStatus: 'extracted',
    overallConfidence: 0.9,
    uncertaintyReasons: [],
    items: (r.items_json as SupplierBill['items']) ?? [],
    subtotalMinor: Number(r.subtotal_minor),
    taxMinor: Number(r.tax_minor ?? 0),
    grandTotalMinor: Number(r.grand_total_minor),
    paidMinor: Number(r.paid_minor ?? 0),
    currency: 'INR',
    reviewStatus: (r.review_status as SupplierBill['reviewStatus']) ?? 'pending_review',
    createdBy: String(r.created_by),
    createdAt: String(r.created_at),
    updatedAt: String(r.created_at),
  };
}

export async function handleHealth(pool: Pool) {
  let postgresConnected = false;
  try {
    await pool.query('SELECT 1');
    postgresConnected = true;
  } catch {
    postgresConnected = false;
  }

  return {
    status: 'ok',
    service: 'dukaan-niti-medusa-backend',
    postgresConnected,
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    timestampIso: new Date().toISOString(),
  };
}

export async function handleStoreCatalog(
  pool: Pool,
  params: { businessId?: string; search?: string },
) {
  const businessId = params.businessId?.trim() ?? '';
  const search = params.search?.trim().toLowerCase() ?? '';
  const result = businessId
    ? await pool.query<Record<string, unknown>>(
        `SELECT p.id, p.business_id, p.name, p.aliases_json, p.category, p.base_unit, p.selling_price_minor, p.tax_rate_bps, p.stock_qty, b.name AS shop_name, b.city
         FROM retail_products p
         JOIN merchant_businesses b ON b.id = p.business_id
         WHERE p.business_id = $1 AND p.status = 'active' AND p.stock_qty > 0 AND b.suspended = FALSE
         ORDER BY p.normalized_name ASC
         LIMIT 50`,
        [businessId],
      )
    : await pool.query<Record<string, unknown>>(
        `SELECT p.id, p.business_id, p.name, p.aliases_json, p.category, p.base_unit, p.selling_price_minor, p.tax_rate_bps, p.stock_qty, b.name AS shop_name, b.city
         FROM retail_products p
         JOIN merchant_businesses b ON b.id = p.business_id
         WHERE p.status = 'active' AND p.stock_qty > 0 AND b.suspended = FALSE AND b.verification_status = 'verified'
         ORDER BY p.updated_at DESC
         LIMIT 50`,
      );

  const items = search
    ? result.rows.filter((r) =>
        String(r.name ?? '')
          .toLowerCase()
          .includes(search),
      )
    : result.rows;

  return { items, currency: 'INR' };
}

export async function handleMerchantAdvisor(pool: Pool, businessId: string) {
  const today = new Date().toISOString().slice(0, 10);
  const monthStart = `${today.slice(0, 8)}01`;

  const [prodRes, salesRes, expRes, billRes] = await Promise.all([
    pool.query<Record<string, unknown>>(
      `SELECT * FROM retail_products WHERE business_id = $1 AND status = 'active'`,
      [businessId],
    ),
    pool.query<Record<string, unknown>>(
      `SELECT * FROM retail_sales WHERE business_id = $1 ORDER BY created_at DESC LIMIT 200`,
      [businessId],
    ),
    pool.query<Record<string, unknown>>(
      `SELECT * FROM shop_expenses WHERE business_id = $1 LIMIT 200`,
      [businessId],
    ),
    pool.query<Record<string, unknown>>(
      `SELECT * FROM supplier_bills WHERE business_id = $1 LIMIT 100`,
      [businessId],
    ),
  ]);

  const products = prodRes.rows.map(mapProductRow);
  const sales = salesRes.rows.map(mapSaleRow);
  const expenses = expRes.rows.map(mapExpenseRow);
  const bills = billRes.rows.map(mapSupplierBillRow);

  const engine = new GeminiRetailIntelligenceEngine();
  const insights = engine.generateAdvisorInsights({
    startDateIso: monthStart,
    endDateIso: today,
    products,
    sales,
    bills,
    expenses,
  });

  return {
    businessId,
    dateRange: { startDateIso: monthStart, endDateIso: today },
    insights,
  };
}

export async function handleMerchantReports(
  pool: Pool,
  params: { businessId: string; startDateIso?: string; endDateIso?: string },
) {
  const today = new Date().toISOString().slice(0, 10);
  const startDateIso = params.startDateIso?.trim() || `${today.slice(0, 8)}01`;
  const endDateIso = params.endDateIso?.trim() || today;

  const [salesRes, expRes] = await Promise.all([
    pool.query<Record<string, unknown>>(
      `SELECT * FROM retail_sales WHERE business_id = $1 ORDER BY created_at DESC LIMIT 500`,
      [params.businessId],
    ),
    pool.query<Record<string, unknown>>(
      `SELECT * FROM shop_expenses WHERE business_id = $1 ORDER BY incurred_at DESC LIMIT 500`,
      [params.businessId],
    ),
  ]);

  const sales = salesRes.rows.map(mapSaleRow);
  const expenses = expRes.rows.map(mapExpenseRow);
  const activeSales = sales.filter((s) => s.status === 'posted');
  const activeExpenses = expenses.filter((e) => e.status === 'active');

  const grossSalesMinor = activeSales.reduce((acc, s) => acc + s.grandTotalMinor, 0);
  const estimatedCogsMinor = activeSales.reduce((acc, s) => acc + s.estimatedCogsMinor, 0);
  const estimatedGrossProfitMinor = activeSales.reduce(
    (acc, s) => acc + s.estimatedGrossProfitMinor,
    0,
  );
  const totalExpensesMinor = activeExpenses.reduce((acc, e) => acc + e.amountMinor, 0);

  // Build 7-day trend buckets for dashboard SVG chart rendering.
  const dayBuckets = new Map<string, { salesMinor: number; expensesMinor: number }>();
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10);
    dayBuckets.set(d, { salesMinor: 0, expensesMinor: 0 });
  }
  for (const s of activeSales) {
    const day = s.createdAt.slice(0, 10);
    const bucket = dayBuckets.get(day);
    if (bucket) bucket.salesMinor += s.grandTotalMinor;
  }
  for (const e of activeExpenses) {
    const day = e.incurredAt.slice(0, 10);
    const bucket = dayBuckets.get(day);
    if (bucket) bucket.expensesMinor += e.amountMinor;
  }

  return {
    businessId: params.businessId,
    startDateIso,
    endDateIso,
    summary: {
      salesCount: activeSales.length,
      grossSalesMinor,
      estimatedCogsMinor,
      estimatedGrossProfitMinor,
      totalExpensesMinor,
      estimatedNetProfitMinor: estimatedGrossProfitMinor - totalExpensesMinor,
    },
    dailySeries: Array.from(dayBuckets.entries()).map(([dateIso, val]) => ({
      dateIso,
      salesMinor: val.salesMinor,
      expensesMinor: val.expensesMinor,
    })),
    expenses: activeExpenses,
  };
}

export async function handleListInventory(
  pool: Pool,
  params: { businessId: string; search?: string },
) {
  const res = await pool.query<Record<string, unknown>>(
    `SELECT * FROM retail_products WHERE business_id = $1 ORDER BY normalized_name ASC LIMIT 200`,
    [params.businessId],
  );
  let items = res.rows.map(mapProductRow);
  const term = params.search ? normalizeSearchTerm(params.search) : '';
  if (term) {
    items = items.filter(
      (p) =>
        p.normalizedName.includes(term) ||
        p.aliases.some((a) => normalizeSearchTerm(a).includes(term)),
    );
  }
  return { items };
}

export async function handleUpsertProduct(
  pool: Pool,
  body: {
    id?: string;
    businessId: string;
    name: string;
    aliases?: string[];
    category?: Product['category'];
    baseUnit?: UnitCode;
    purchaseCostMinor: number;
    sellingPriceMinor: number;
    taxRateBps?: number;
    stockQty?: number;
    reorderPoint?: number;
    expiryDateIso?: string;
  },
) {
  const id = body.id?.trim() || `prod_${randomUUID().slice(0, 12)}`;
  const nowIso = new Date().toISOString();
  const normalizedName = normalizeSearchTerm(body.name);
  await pool.query(
    `INSERT INTO retail_products (
       id, business_id, name, normalized_name, aliases_json, category, base_unit,
       purchase_cost_minor, selling_price_minor, tax_rate_bps, stock_qty, reorder_point,
       expiry_date_iso, track_expiry, status, created_at, updated_at
     ) VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8, $9, $10, $11, $12, $13, $14, 'active', $15, $15)
     ON CONFLICT (id) DO UPDATE SET
       name = EXCLUDED.name,
       normalized_name = EXCLUDED.normalized_name,
       aliases_json = EXCLUDED.aliases_json,
       category = EXCLUDED.category,
       base_unit = EXCLUDED.base_unit,
       purchase_cost_minor = EXCLUDED.purchase_cost_minor,
       selling_price_minor = EXCLUDED.selling_price_minor,
       tax_rate_bps = EXCLUDED.tax_rate_bps,
       stock_qty = EXCLUDED.stock_qty,
       reorder_point = EXCLUDED.reorder_point,
       expiry_date_iso = EXCLUDED.expiry_date_iso,
       updated_at = EXCLUDED.updated_at`,
    [
      id,
      body.businessId,
      body.name.trim(),
      normalizedName,
      JSON.stringify(body.aliases ?? []),
      body.category ?? 'kirana_staples',
      body.baseUnit ?? 'pcs',
      Math.trunc(body.purchaseCostMinor),
      Math.trunc(body.sellingPriceMinor),
      Math.trunc(body.taxRateBps ?? 0),
      Number(body.stockQty ?? 0),
      Number(body.reorderPoint ?? 5),
      body.expiryDateIso ?? null,
      Boolean(body.expiryDateIso),
      nowIso,
    ],
  );
  const res = await pool.query<Record<string, unknown>>(
    `SELECT * FROM retail_products WHERE id = $1`,
    [id],
  );
  return { product: mapProductRow(res.rows[0]!) };
}

export async function handlePosCheckout(pool: Pool, input: PosCheckoutWorkflowInput) {
  return runPosCheckoutWorkflow(pool, input);
}

export async function handleListKhata(pool: Pool, businessId: string) {
  const [custRes, eventsRes] = await Promise.all([
    pool.query<Record<string, unknown>>(
      `SELECT * FROM khata_accounts WHERE business_id = $1 ORDER BY updated_at DESC LIMIT 200`,
      [businessId],
    ),
    pool.query<Record<string, unknown>>(
      `SELECT * FROM khata_ledger_events WHERE business_id = $1 ORDER BY created_at DESC LIMIT 100`,
      [businessId],
    ),
  ]);
  return {
    customers: custRes.rows,
    ledgerEvents: eventsRes.rows,
  };
}

export async function handleListSupplierBills(pool: Pool, businessId: string) {
  const [supRes, billsRes] = await Promise.all([
    pool.query<Record<string, unknown>>(
      `SELECT * FROM suppliers WHERE business_id = $1 ORDER BY name ASC LIMIT 100`,
      [businessId],
    ),
    pool.query<Record<string, unknown>>(
      `SELECT * FROM supplier_bills WHERE business_id = $1 ORDER BY created_at DESC LIMIT 100`,
      [businessId],
    ),
  ]);
  return {
    suppliers: supRes.rows,
    bills: billsRes.rows.map(mapSupplierBillRow),
  };
}

export async function handleAiCopilotPropose(
  pool: Pool,
  body: {
    businessId: string;
    actorUid: string;
    utterance: string;
    language?: SupportedLanguage;
    mode?: 'text' | 'voice_transcript';
  },
) {
  const [prodRes, custRes, supRes] = await Promise.all([
    pool.query<Record<string, unknown>>(
      `SELECT * FROM retail_products WHERE business_id = $1 AND status = 'active' LIMIT 200`,
      [body.businessId],
    ),
    pool.query<Record<string, unknown>>(
      `SELECT * FROM khata_accounts WHERE business_id = $1 LIMIT 100`,
      [body.businessId],
    ),
    pool.query<Record<string, unknown>>(
      `SELECT * FROM suppliers WHERE business_id = $1 LIMIT 100`,
      [body.businessId],
    ),
  ]);

  const catalogHints = prodRes.rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    aliases: Array.isArray(r.aliases_json) ? (r.aliases_json as string[]) : [],
    baseUnit: (r.base_unit as UnitCode) ?? 'pcs',
    sellingPriceMinor: Number(r.selling_price_minor),
    purchaseCostMinor: Number(r.purchase_cost_minor),
    stockQty: Number(r.stock_qty ?? 0),
  }));

  const customerHints = custRes.rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    phone: String(r.phone_e164 ?? ''),
    currentBalanceMinor: Number(r.balance_projection_minor ?? 0),
  }));

  const supplierHints = supRes.rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
  }));

  const engine = new GeminiRetailIntelligenceEngine();
  const { parsed, requestedTools } = await engine.parseCopilotCommand({
    utterance: body.utterance,
    language: body.language ?? 'en',
    mode: body.mode ?? 'text',
    catalogHints,
    customerHints,
    supplierHints,
  });

  if (!parsed.payload) {
    return { parsed, requestedTools, proposal: null };
  }

  const proposalId = `prop_${randomUUID().slice(0, 12)}`;
  const nowIso = new Date().toISOString();
  const expiresAtIso = new Date(Date.now() + 15 * 60_000).toISOString();
  const payloadHash = computeCopilotPayloadHash(parsed.payload);

  await pool.query(
    `INSERT INTO ai_proposals (
       id, business_id, conversation_id, intent, status, confidence, warnings_json,
       human_summary, payload_json, payload_hash, created_by_uid, expires_at, created_at
     ) VALUES ($1, $2, $3, $4, 'pending_confirmation', $5, $6::jsonb, $7, $8::jsonb, $9, $10, $11, $12)`,
    [
      proposalId,
      body.businessId,
      `conv_${randomUUID().slice(0, 8)}`,
      parsed.intent,
      parsed.confidence,
      JSON.stringify(parsed.warnings ?? []),
      parsed.assistantReply,
      JSON.stringify(parsed.payload),
      payloadHash,
      body.actorUid,
      expiresAtIso,
      nowIso,
    ],
  );

  return {
    parsed,
    requestedTools,
    proposal: {
      id: proposalId,
      payloadHash,
      expiresAt: expiresAtIso,
      status: 'pending_confirmation',
      humanSummary: parsed.assistantReply,
      payload: parsed.payload,
    },
  };
}

export async function handleAiCopilotConfirm(
  pool: Pool,
  body: {
    businessId: string;
    actorUid: string;
    proposalId: string;
    expectedPayloadHash?: string;
    payloadHash?: string;
    idempotencyKey: string;
  },
) {
  return confirmAiProposalWorkflow(pool, {
    businessId: body.businessId,
    actorUid: body.actorUid,
    proposalId: body.proposalId,
    expectedPayloadHash: body.expectedPayloadHash ?? body.payloadHash ?? '',
    idempotencyKey: body.idempotencyKey,
  });
}

export async function handleAdminTenants(pool: Pool) {
  const result = await pool.query<Record<string, unknown>>(`
    SELECT
      b.id, b.name, b.city, b.state, b.business_type, b.verification_status,
      b.subscription_plan, b.daily_ai_quota, b.suspended, b.is_demo, b.created_at,
      COALESCE(SUM(u.requests_count), 0) AS ai_requests_total,
      COALESCE(SUM(u.estimated_cost_micros), 0) AS ai_cost_micros_total
    FROM merchant_businesses b
    LEFT JOIN ai_usage_daily u ON u.business_id = b.id
    GROUP BY b.id
    ORDER BY b.created_at DESC
    LIMIT 100
  `);
  return { tenants: result.rows };
}
