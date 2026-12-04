import { randomUUID } from 'node:crypto';
import { computeCopilotPayloadHash } from '@dukaan-niti/domain';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startEmbeddedPostgres, type EmbeddedPostgresHandle } from './db/pglite-runner.js';
import { ensureDukaanPostgresSchema } from './db/schema-bootstrap.js';
import { GeminiRetailIntelligenceEngine } from './modules/ai-intel/gemini-retail-engine.js';
import { confirmAiProposalWorkflow } from './workflows/confirm-ai-proposal.js';
import { seedDemoPuneKiranaPostgres } from './workflows/demo-seed.js';
import { runPosCheckoutWorkflow } from './workflows/pos-checkout.js';
import { createMedusaLocalHttpServer } from './scripts/start-dev.js';

describe('MedusaJS v2 + PostgreSQL + @google/genai Integration', () => {
  let pg: EmbeddedPostgresHandle;
  let bizId = '';
  const actorUid = 'owner_pg_001';

  beforeAll(async () => {
    pg = await startEmbeddedPostgres({ port: 5449 });
    await ensureDukaanPostgresSchema(pg.pool);
    const seeded = await seedDemoPuneKiranaPostgres(pg.pool, {
      uid: actorUid,
      email: 'owner@pune.test',
      displayName: 'Pune Kirana Owner',
    });
    bizId = seeded.businessId;
  });

  afterAll(async () => {
    await pg.stop();
  });

  it('persists coherent demo sales, khata ledger, and expenses in PostgreSQL without contradictions', async () => {
    const salesRes = await pg.pool.query<{ count: string; total_minor: string }>(
      `SELECT COUNT(*)::text AS count, COALESCE(SUM(grand_total_minor), 0)::text AS total_minor FROM retail_sales WHERE business_id = $1`,
      [bizId],
    );
    expect(Number(salesRes.rows[0]?.count)).toBe(2);
    expect(Number(salesRes.rows[0]?.total_minor)).toBe(39225);

    const khataRes = await pg.pool.query<{ balance_projection_minor: string }>(
      `SELECT balance_projection_minor::text FROM khata_accounts WHERE business_id = $1 LIMIT 1`,
      [bizId],
    );
    expect(Number(khataRes.rows[0]?.balance_projection_minor)).toBe(15225);
  });

  it('enforces idempotency and rollback safety on runPosCheckoutWorkflow', async () => {
    const prodRes = await pg.pool.query<{ id: string; stock_qty: number }>(
      `SELECT id, stock_qty FROM retail_products WHERE business_id = $1 AND name = 'Indrayani Rice'`,
      [bizId],
    );
    const rice = prodRes.rows[0]!;
    const stockBefore = rice.stock_qty;

    // Duplicate idempotency key does NOT deduct stock twice
    const res1 = await runPosCheckoutWorkflow(pg.pool, {
      businessId: bizId,
      actorUid,
      items: [{ productId: rice.id, quantity: 2, unit: 'kg' }],
      discountMinor: 0,
      tenders: [{ method: 'cash', amountMinor: 16000 }],
      idempotencyKey: 'pg_idem_pos_001',
    });
    const res2 = await runPosCheckoutWorkflow(pg.pool, {
      businessId: bizId,
      actorUid,
      items: [{ productId: rice.id, quantity: 2, unit: 'kg' }],
      discountMinor: 0,
      tenders: [{ method: 'cash', amountMinor: 16000 }],
      idempotencyKey: 'pg_idem_pos_001',
    });
    expect(res1.duplicate).toBe(false);
    expect(res2.duplicate).toBe(true);
    expect(res2.sale.id).toBe(res1.sale.id);

    const afterRes = await pg.pool.query<{ stock_qty: number }>(
      `SELECT stock_qty FROM retail_products WHERE id = $1`,
      [rice.id],
    );
    expect(afterRes.rows[0]?.stock_qty).toBe(stockBefore - 2);

    // Oversized sale rolls back cleanly
    await expect(
      runPosCheckoutWorkflow(pg.pool, {
        businessId: bizId,
        actorUid,
        items: [{ productId: rice.id, quantity: 9999, unit: 'kg' }],
        discountMinor: 0,
        tenders: [{ method: 'cash', amountMinor: 9999 * 8000 }],
        idempotencyKey: 'pg_fail_stock_001',
      }),
    ).rejects.toThrow(/Insufficient stock/);
  });

  it('parses Marathi retail commands via GeminiRetailIntelligenceEngine and confirms SHA-256 proposal into Postgres', async () => {
    const engine = new GeminiRetailIntelligenceEngine(undefined, 'gemini-2.5-flash');

    const prods = await pg.pool.query<{
      id: string;
      name: string;
      aliases_json: string[];
      base_unit: 'kg' | 'pack';
      selling_price_minor: string;
    }>(
      `SELECT id, name, aliases_json, base_unit, selling_price_minor FROM retail_products WHERE business_id = $1`,
      [bizId],
    );

    const custs = await pg.pool.query<{
      id: string;
      name: string;
      phone_e164: string | null;
      balance_projection_minor: string;
    }>(
      `SELECT id, name, phone_e164, balance_projection_minor FROM khata_accounts WHERE business_id = $1`,
      [bizId],
    );

    const catalogHints = prods.rows.map((p) => ({
      id: p.id,
      name: p.name,
      aliases: p.aliases_json,
      baseUnit: p.base_unit,
      sellingPriceMinor: Number(p.selling_price_minor),
    }));
    const customerHints = custs.rows.map((c) => ({
      id: c.id,
      name: c.name,
      phone: c.phone_e164 ?? '',
      currentBalanceMinor: Number(c.balance_projection_minor),
    }));

    const q1 = await engine.parseCopilotCommand({
      utterance: 'आजची विक्री किती झाली?',
      language: 'mr',
      mode: 'voice_transcript',
      catalogHints,
      customerHints,
      supplierHints: [],
    });
    expect(q1.parsed.intent).toBe('sales_summary');
    expect(q1.requestedTools).toContain('get_sales_summary');

    const q2 = await engine.parseCopilotCommand({
      utterance: 'पाच किलो साखर स्टॉकमध्ये टाक.',
      language: 'mr',
      mode: 'voice_transcript',
      catalogHints,
      customerHints,
      supplierHints: [],
    });
    expect(q2.parsed.intent).toBe('stock_update');
    if (q2.parsed.payload?.kind === 'stock_update') {
      expect(q2.parsed.payload.deltaQty).toBe(5);
      expect(q2.parsed.payload.unit).toBe('kg');
    }

    const udharProp = await engine.parseCopilotCommand({
      utterance: 'रमेश ला 2 किलो साखर उधार द्या',
      language: 'mr',
      mode: 'voice_transcript',
      catalogHints,
      customerHints,
      supplierHints: [],
    });
    expect(udharProp.parsed.intent).toBe('udhar');
    expect(udharProp.parsed.payload?.kind).toBe('udhar');

    const propId = `prop_${randomUUID().slice(0, 10)}`;
    const hash = computeCopilotPayloadHash(udharProp.parsed.payload!);
    const expiresAt = new Date(Date.now() + 600_000).toISOString();

    await pg.pool.query(
      `INSERT INTO ai_proposals (
        id, business_id, conversation_id, intent, status, confidence, warnings_json,
        human_summary, payload_json, payload_hash, created_by_uid, expires_at
      ) VALUES ($1,$2,'conv_1','udhar','pending_confirmation',0.9,'[]'::jsonb,$3,$4,$5,$6,$7)`,
      [
        propId,
        bizId,
        udharProp.parsed.assistantReply,
        JSON.stringify(udharProp.parsed.payload),
        hash,
        actorUid,
        expiresAt,
      ],
    );

    // Tampered hash fails
    await expect(
      confirmAiProposalWorkflow(pg.pool, {
        businessId: bizId,
        actorUid,
        proposalId: propId,
        expectedPayloadHash: '0'.repeat(64),
        idempotencyKey: 'pg_conf_tamper',
      }),
    ).rejects.toThrow(/Payload hash mismatch/);

    // Valid hash commits udhar sale & increases Ramesh's khata balance (2 * ₹46 = ₹92 = 9200 paise)
    const confirmed = await confirmAiProposalWorkflow(pg.pool, {
      businessId: bizId,
      actorUid,
      proposalId: propId,
      expectedPayloadHash: hash,
      idempotencyKey: 'pg_conf_valid_1',
    });
    expect(confirmed.status).toBe('confirmed');

    const updatedKhata = await pg.pool.query<{ balance_projection_minor: string }>(
      `SELECT balance_projection_minor::text FROM khata_accounts WHERE id = $1`,
      [customerHints[0]!.id],
    );
    expect(Number(updatedKhata.rows[0]?.balance_projection_minor)).toBe(15225 + 9200);
  });

  it('serves live Medusa HTTP endpoints for health, advisor, reports, catalog, and admin tenants', async () => {
    const server = createMedusaLocalHttpServer(pg.pool);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      const base = `http://127.0.0.1:${port}`;

      const [healthRes, advisorRes, reportsRes, adminRes, catalogRes] = await Promise.all([
        fetch(`${base}/health`),
        fetch(`${base}/merchant/advisor?businessId=${encodeURIComponent(bizId)}`),
        fetch(`${base}/merchant/reports?businessId=${encodeURIComponent(bizId)}`),
        fetch(`${base}/admin/dukaan/tenants`),
        fetch(`${base}/store/catalog?businessId=${encodeURIComponent(bizId)}`),
      ]);

      expect(healthRes.status).toBe(200);
      const health = (await healthRes.json()) as { postgresConnected: boolean; service: string };
      expect(health.postgresConnected).toBe(true);
      expect(health.service).toBe('dukaan-niti-medusa-backend');

      expect(advisorRes.status).toBe(200);
      const advisor = (await advisorRes.json()) as { insights: unknown[] };
      expect(Array.isArray(advisor.insights)).toBe(true);

      expect(reportsRes.status).toBe(200);
      const reports = (await reportsRes.json()) as {
        summary: { grossSalesMinor: number };
        dailySeries: Array<{ dateIso: string }>;
      };
      expect(reports.summary.grossSalesMinor).toBeGreaterThan(0);
      expect(reports.dailySeries.length).toBe(7);

      expect(adminRes.status).toBe(200);
      const admin = (await adminRes.json()) as { tenants: unknown[] };
      expect(admin.tenants.length).toBeGreaterThanOrEqual(1);

      expect(catalogRes.status).toBe(200);
      const catalog = (await catalogRes.json()) as { items: unknown[] };
      expect(catalog.items.length).toBeGreaterThan(0);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
