import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import {
  computeCopilotPayloadHash,
  computeSaleLineAmounts,
  resolveProductBaseQuantity,
  type CopilotProposedPayload,
  type Product,
} from '@dukaan-niti/domain';
import { runPosCheckoutWorkflow } from './pos-checkout.js';

export async function confirmAiProposalWorkflow(
  pool: Pool,
  input: {
    businessId: string;
    actorUid: string;
    proposalId: string;
    expectedPayloadHash: string;
    idempotencyKey: string;
    now?: Date;
  },
): Promise<{ status: 'confirmed'; executedRefId: string }> {
  const now = input.now ?? new Date();
  const client = await pool.connect();
  let proposalPayload: CopilotProposedPayload;
  let proposalId: string;

  try {
    await client.query('BEGIN');
    const pRes = await client.query<{
      id: string;
      business_id: string;
      status: string;
      payload_json: CopilotProposedPayload;
      payload_hash: string;
      created_by_uid: string;
      expires_at: Date;
      executed_ref_id: string | null;
      idempotency_key: string | null;
    }>(`SELECT * FROM ai_proposals WHERE id = $1 AND business_id = $2 FOR UPDATE`, [
      input.proposalId,
      input.businessId,
    ]);
    const row = pRes.rows[0];
    if (!row) throw new Error('AI proposal not found');
    if (
      row.status === 'confirmed' &&
      row.idempotency_key === input.idempotencyKey &&
      row.executed_ref_id
    ) {
      await client.query('COMMIT');
      return { status: 'confirmed', executedRefId: row.executed_ref_id };
    }
    if (row.status !== 'pending_confirmation') {
      throw new Error(`Cannot confirm proposal in status ${row.status}`);
    }
    if (row.created_by_uid !== input.actorUid) {
      throw new Error('Only the merchant user who created this proposal can confirm it');
    }
    if (row.expires_at.getTime() <= now.getTime()) {
      await client.query(
        `UPDATE ai_proposals SET status = 'expired', updated_at = $1 WHERE id = $2`,
        [now.toISOString(), row.id],
      );
      await client.query('COMMIT');
      throw new Error('AI proposal expired');
    }

    const actualHash = computeCopilotPayloadHash(row.payload_json);
    if (actualHash !== input.expectedPayloadHash || actualHash !== row.payload_hash) {
      throw new Error('Payload hash mismatch detected');
    }
    proposalPayload = row.payload_json;
    proposalId = row.id;
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  let executedRefId = '';
  const derivedKey = `pg_cop_${proposalId}_${input.idempotencyKey}`.slice(0, 128);

  if (proposalPayload.kind === 'sale' || proposalPayload.kind === 'udhar') {
    let grandTotalMinor = 0;
    for (const line of proposalPayload.lines) {
      const res = await pool.query<{
        base_unit: Product['baseUnit'];
        purchase_cost_minor: string;
        selling_price_minor: string;
        tax_rate_bps: number;
      }>(
        `SELECT base_unit, purchase_cost_minor, selling_price_minor, tax_rate_bps FROM retail_products WHERE id = $1`,
        [line.productId],
      );
      const p = res.rows[0];
      if (!p) throw new Error(`Product ${line.productId} not found`);
      const baseQty = resolveProductBaseQuantity(
        { baseUnit: p.base_unit, unitConversions: [] },
        line.quantity,
        line.unit,
      );
      const amt = computeSaleLineAmounts({
        baseQuantity: baseQty,
        unitPriceMinor: Number(p.selling_price_minor),
        purchaseCostMinor: Number(p.purchase_cost_minor),
        taxRateBps: p.tax_rate_bps,
      });
      grandTotalMinor += amt.lineTotalMinor;
    }

    const checkout = await runPosCheckoutWorkflow(pool, {
      businessId: input.businessId,
      actorUid: input.actorUid,
      customerId: proposalPayload.customerId,
      items: proposalPayload.lines.map((l) => ({
        productId: l.productId,
        quantity: l.quantity,
        unit: l.unit,
      })),
      discountMinor: 0,
      tenders: [
        {
          method: proposalPayload.kind === 'udhar' ? 'credit' : proposalPayload.paymentMethod,
          amountMinor: grandTotalMinor,
        },
      ],
      idempotencyKey: derivedKey,
      now,
    });
    executedRefId = checkout.sale.id;
  } else if (proposalPayload.kind === 'payment') {
    const payId = `led_${randomUUID().slice(0, 12)}`;
    const payClient = await pool.connect();
    try {
      await payClient.query('BEGIN');
      await payClient.query(
        `INSERT INTO khata_ledger_events (
          id, business_id, customer_id, customer_name, event_type, source_type, source_id,
          amount_minor, direction, occurred_at, created_by, idempotency_key
        ) VALUES ($1,$2,$3,$4,'payment_credit','payment',$5,$6,'credit',$7,$8,$9)`,
        [
          payId,
          input.businessId,
          proposalPayload.customerId,
          proposalPayload.customerName,
          payId,
          proposalPayload.amountMinor,
          now.toISOString(),
          input.actorUid,
          derivedKey,
        ],
      );
      await payClient.query(
        `UPDATE khata_accounts SET balance_projection_minor = balance_projection_minor - $1 WHERE id = $2`,
        [proposalPayload.amountMinor, proposalPayload.customerId],
      );
      await payClient.query('COMMIT');
      executedRefId = payId;
    } catch (err) {
      await payClient.query('ROLLBACK');
      throw err;
    } finally {
      payClient.release();
    }
  } else {
    executedRefId = `cop_exec_${randomUUID().slice(0, 10)}`;
  }

  await pool.query(
    `UPDATE ai_proposals SET status = 'confirmed', executed_ref_id = $1, idempotency_key = $2, updated_at = $3 WHERE id = $4`,
    [executedRefId, input.idempotencyKey, now.toISOString(), proposalId],
  );

  return { status: 'confirmed', executedRefId };
}
