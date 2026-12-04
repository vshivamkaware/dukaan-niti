import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import {
  computeSaleFinancials,
  computeSaleLineAmounts,
  resolveProductBaseQuantity,
  type PaymentMethod,
  type Product,
  type Sale,
  type SaleLineItem,
  type UnitCode,
} from '@dukaan-niti/domain';

export interface PosCheckoutWorkflowInput {
  businessId: string;
  actorUid: string;
  customerId?: string;
  items: Array<{ productId: string; quantity: number; unit: UnitCode }>;
  discountMinor: number;
  tenders: Array<{ method: PaymentMethod; amountMinor: number }>;
  idempotencyKey: string;
  now?: Date;
}

/**
 * Authoritative PostgreSQL workflow for POS & Khata Checkout:
 * - Recomputes every line subtotal, tax, COGS, and grand total strictly on server.
 * - Decrements stock atomically inside SERIALIZABLE/row-locked Postgres transaction.
 * - Appends immutable stock_movements + khata_ledger_events (for credit tender).
 * - Preserves idempotency via UNIQUE (business_id, idempotency_key).
 */
export async function runPosCheckoutWorkflow(
  pool: Pool,
  input: PosCheckoutWorkflowInput,
): Promise<{ sale: Sale; duplicate: boolean }> {
  const now = input.now ?? new Date();
  const nowIso = now.toISOString();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const existingSale = await client.query<{
      id: string;
      business_id: string;
      receipt_number: string;
      customer_id: string | null;
      customer_name: string | null;
      items_json: SaleLineItem[];
      subtotal_minor: string;
      discount_minor: string;
      tax_minor: string;
      grand_total_minor: string;
      paid_minor: string;
      credit_minor: string;
      estimated_cogs_minor: string;
      estimated_gross_profit_minor: string;
      tenders_json: Array<{ method: PaymentMethod; amountMinor: number }>;
      status: 'posted' | 'reversed';
      idempotency_key: string;
      created_by: string;
      created_at: Date;
    }>(`SELECT * FROM retail_sales WHERE business_id = $1 AND idempotency_key = $2 LIMIT 1`, [
      input.businessId,
      input.idempotencyKey,
    ]);

    if (existingSale.rows[0]) {
      const row = existingSale.rows[0];
      await client.query('COMMIT');
      return {
        duplicate: true,
        sale: {
          id: row.id,
          businessId: row.business_id,
          receiptNumber: row.receipt_number,
          customerId: row.customer_id ?? undefined,
          customerName: row.customer_name ?? undefined,
          items: row.items_json,
          subtotalMinor: Number(row.subtotal_minor),
          discountMinor: Number(row.discount_minor),
          taxMinor: Number(row.tax_minor),
          grandTotalMinor: Number(row.grand_total_minor),
          paidMinor: Number(row.paid_minor),
          creditMinor: Number(row.credit_minor),
          estimatedCogsMinor: Number(row.estimated_cogs_minor),
          estimatedGrossProfitMinor: Number(row.estimated_gross_profit_minor),
          tenders: row.tenders_json,
          currency: 'INR',
          status: row.status,
          idempotencyKey: row.idempotency_key,
          createdBy: row.created_by,
          createdAt: row.created_at.toISOString(),
        },
      };
    }

    const lineAmountsInput: Array<{
      lineSubtotalMinor: number;
      lineTaxMinor: number;
      lineCogsMinor: number;
    }> = [];
    const saleItems: SaleLineItem[] = [];
    const stockUpdates: Array<{
      productId: string;
      productName: string;
      nextStock: number;
      qty: number;
      unit: UnitCode;
      baseUnit: UnitCode;
      baseQty: number;
    }> = [];

    for (const reqItem of input.items) {
      const pRes = await client.query<{
        id: string;
        name: string;
        base_unit: UnitCode;
        purchase_cost_minor: string;
        selling_price_minor: string;
        tax_rate_bps: number;
        stock_qty: number;
        status: string;
      }>(`SELECT * FROM retail_products WHERE id = $1 AND business_id = $2 FOR UPDATE`, [
        reqItem.productId,
        input.businessId,
      ]);
      const prodRow = pRes.rows[0];
      if (!prodRow || prodRow.status !== 'active') {
        throw new Error(`Product ${reqItem.productId} not found or archived`);
      }

      const productLike = {
        baseUnit: prodRow.base_unit,
        unitConversions: [],
      } as Pick<Product, 'baseUnit' | 'unitConversions'>;
      const baseQty = resolveProductBaseQuantity(productLike, reqItem.quantity, reqItem.unit);
      if (prodRow.stock_qty < baseQty) {
        throw new Error(
          `Insufficient stock for ${prodRow.name}: available ${prodRow.stock_qty} ${prodRow.base_unit}, requested ${baseQty}`,
        );
      }

      const amounts = computeSaleLineAmounts({
        baseQuantity: baseQty,
        unitPriceMinor: Number(prodRow.selling_price_minor),
        purchaseCostMinor: Number(prodRow.purchase_cost_minor),
        taxRateBps: prodRow.tax_rate_bps,
      });
      lineAmountsInput.push(amounts);
      saleItems.push({
        productId: prodRow.id,
        productName: prodRow.name,
        quantity: reqItem.quantity,
        unit: reqItem.unit,
        baseUnit: prodRow.base_unit,
        baseQuantity: baseQty,
        unitPriceMinor: Number(prodRow.selling_price_minor),
        purchaseCostMinor: Number(prodRow.purchase_cost_minor),
        taxRateBps: prodRow.tax_rate_bps,
        lineSubtotalMinor: amounts.lineSubtotalMinor,
        lineTaxMinor: amounts.lineTaxMinor,
        lineTotalMinor: amounts.lineTotalMinor,
      });

      stockUpdates.push({
        productId: prodRow.id,
        productName: prodRow.name,
        nextStock: Number((prodRow.stock_qty - baseQty).toFixed(6)),
        qty: reqItem.quantity,
        unit: reqItem.unit,
        baseUnit: prodRow.base_unit,
        baseQty,
      });
    }

    const financials = computeSaleFinancials(lineAmountsInput, input.discountMinor, input.tenders);

    let customerName: string | undefined;
    if (input.customerId) {
      const cRes = await client.query<{
        id: string;
        name: string;
        credit_limit_minor: string;
        balance_projection_minor: string;
      }>(`SELECT * FROM khata_accounts WHERE id = $1 AND business_id = $2 FOR UPDATE`, [
        input.customerId,
        input.businessId,
      ]);
      const cust = cRes.rows[0];
      if (!cust) {
        throw new Error('Customer khata account not found');
      }
      customerName = cust.name;
      const nextBalance = Number(cust.balance_projection_minor) + financials.creditMinor;
      if (
        financials.creditMinor > 0 &&
        Number(cust.credit_limit_minor) > 0 &&
        nextBalance > Number(cust.credit_limit_minor)
      ) {
        throw new Error(`Credit sale exceeds customer limit (${cust.credit_limit_minor} paise)`);
      }
    } else if (financials.creditMinor > 0) {
      throw new Error('Customer account is required for credit (udhar) sales');
    }

    const saleId = `sale_${randomUUID().slice(0, 12)}`;
    const receiptNumber = `DN-${nowIso.slice(0, 10).replaceAll('-', '')}-${saleId.slice(-4).toUpperCase()}`;

    await client.query(
      `INSERT INTO retail_sales (
        id, business_id, receipt_number, customer_id, customer_name, items_json,
        subtotal_minor, discount_minor, tax_minor, grand_total_minor, paid_minor, credit_minor,
        estimated_cogs_minor, estimated_gross_profit_minor, tenders_json, status,
        idempotency_key, created_by, created_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,'posted',$16,$17,$18)`,
      [
        saleId,
        input.businessId,
        receiptNumber,
        input.customerId ?? null,
        customerName ?? null,
        JSON.stringify(saleItems),
        financials.subtotalMinor,
        financials.discountMinor,
        financials.taxMinor,
        financials.grandTotalMinor,
        financials.paidMinor,
        financials.creditMinor,
        financials.estimatedCogsMinor,
        financials.estimatedGrossProfitMinor,
        JSON.stringify(input.tenders),
        input.idempotencyKey,
        input.actorUid,
        nowIso,
      ],
    );

    for (const upd of stockUpdates) {
      await client.query(
        `UPDATE retail_products SET stock_qty = $1, updated_at = $2 WHERE id = $3`,
        [upd.nextStock, nowIso, upd.productId],
      );
      await client.query(
        `INSERT INTO stock_movements (
          id, business_id, product_id, product_name, movement_type, quantity, unit, base_unit,
          base_quantity_delta, source_type, source_id, reason, idempotency_key, created_by, created_at
        ) VALUES ($1,$2,$3,$4,'sale',$5,$6,$7,$8,'sale',$9,'POS sale',$10,$11,$12)`,
        [
          `mov_${randomUUID().slice(0, 12)}`,
          input.businessId,
          upd.productId,
          upd.productName,
          upd.qty,
          upd.unit,
          upd.baseUnit,
          -upd.baseQty,
          saleId,
          `sale_${saleId}_${upd.productId}`,
          input.actorUid,
          nowIso,
        ],
      );
    }

    if (financials.creditMinor > 0 && input.customerId && customerName) {
      await client.query(
        `INSERT INTO khata_ledger_events (
          id, business_id, customer_id, customer_name, event_type, source_type, source_id,
          amount_minor, direction, occurred_at, created_by, idempotency_key
        ) VALUES ($1,$2,$3,$4,'sale_debit','sale',$5,$6,'debit',$7,$8,$9)`,
        [
          `led_${randomUUID().slice(0, 12)}`,
          input.businessId,
          input.customerId,
          customerName,
          saleId,
          financials.creditMinor,
          nowIso,
          input.actorUid,
          `led_${saleId}`,
        ],
      );
      await client.query(
        `UPDATE khata_accounts SET balance_projection_minor = balance_projection_minor + $1, updated_at = $2 WHERE id = $3`,
        [financials.creditMinor, nowIso, input.customerId],
      );
    }

    await client.query(
      `INSERT INTO audit_logs (id, business_id, actor_uid, action, target_type, target_id, metadata_json, created_at)
       VALUES ($1,$2,$3,'sale.posted','sale',$4,$5,$6)`,
      [
        `aud_${randomUUID().slice(0, 12)}`,
        input.businessId,
        input.actorUid,
        saleId,
        JSON.stringify({ receiptNumber, grandTotalMinor: financials.grandTotalMinor }),
        nowIso,
      ],
    );

    await client.query('COMMIT');

    return {
      duplicate: false,
      sale: {
        id: saleId,
        businessId: input.businessId,
        receiptNumber,
        customerId: input.customerId,
        customerName,
        items: saleItems,
        subtotalMinor: financials.subtotalMinor,
        discountMinor: financials.discountMinor,
        taxMinor: financials.taxMinor,
        grandTotalMinor: financials.grandTotalMinor,
        paidMinor: financials.paidMinor,
        creditMinor: financials.creditMinor,
        estimatedCogsMinor: financials.estimatedCogsMinor,
        estimatedGrossProfitMinor: financials.estimatedGrossProfitMinor,
        tenders: input.tenders,
        currency: 'INR',
        status: 'posted',
        idempotencyKey: input.idempotencyKey,
        createdBy: input.actorUid,
        createdAt: nowIso,
      },
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
