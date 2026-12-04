import type { Firestore } from 'firebase-admin/firestore';
import {
  canReverseSale,
  computeSaleFinancials,
  computeSaleLineAmounts,
  CURRENCY_CODE,
  resolveProductBaseQuantity,
  type Customer,
  type DashboardSummary,
  type InventoryMovement,
  type Invoice,
  type LedgerEvent,
  type Product,
  type Sale,
  type SaleLineItem,
} from '@dukaan-niti/domain';
import {
  CreateSaleInputSchema,
  ListSalesInputSchema,
  ReverseSaleInputSchema,
} from '@dukaan-niti/validation';
import { writeAuditLogInTx } from '../lib/audit.js';
import { requireBusinessMember, type AuthActor } from '../lib/auth.js';
import { DomainHttpError } from '../lib/errors.js';

function stripUndefined<T extends object>(obj: T): T {
  const result: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      result[k] = v;
    }
  }
  return result as T;
}

export async function createSale(
  db: Firestore,
  actor: AuthActor,
  rawInput: unknown,
  now: Date = new Date(),
): Promise<{ sale: Sale; invoice: Invoice }> {
  const parsed = CreateSaleInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainHttpError('invalid-argument', parsed.error.message);
  }
  const input = parsed.data;
  await requireBusinessMember(db, input.businessId, actor.uid, [
    'business_owner',
    'business_admin',
    'manager',
    'cashier',
  ]);

  const nowIso = now.toISOString();
  const idemRef = db.doc(`idempotency/${actor.uid}_sale_${input.idempotencyKey}`);
  const summaryRef = db.doc(`businesses/${input.businessId}/dashboardSummary/current`);

  return db.runTransaction(async (tx) => {
    const idemSnap = await tx.get(idemRef);
    if (idemSnap.exists) {
      const { saleId, invoiceId } = idemSnap.data() as { saleId: string; invoiceId: string };
      const [saleSnap, invSnap] = await Promise.all([
        tx.get(db.doc(`businesses/${input.businessId}/sales/${saleId}`)),
        tx.get(db.doc(`businesses/${input.businessId}/invoices/${invoiceId}`)),
      ]);
      if (saleSnap.exists && invSnap.exists) {
        return {
          sale: saleSnap.data() as Sale,
          invoice: invSnap.data() as Invoice,
        };
      }
    }

    const uniqueProductIds = Array.from(new Set(input.items.map((i) => i.productId)));
    const productRefs = uniqueProductIds.map((pid) =>
      db.doc(`businesses/${input.businessId}/products/${pid}`),
    );
    const custRef = input.customerId
      ? db.doc(`businesses/${input.businessId}/customers/${input.customerId}`)
      : null;

    const [productSnaps, custSnap, summarySnap] = await Promise.all([
      Promise.all(productRefs.map((ref) => tx.get(ref))),
      custRef ? tx.get(custRef) : Promise.resolve(null),
      tx.get(summaryRef),
    ]);

    const productMap = new Map<string, Product>();
    for (let i = 0; i < uniqueProductIds.length; i += 1) {
      const pid = uniqueProductIds[i]!;
      const snap = productSnaps[i]!;
      if (!snap.exists) {
        throw new DomainHttpError('not-found', `Product ${pid} not found`);
      }
      const prod = snap.data() as Product;
      if (prod.status !== 'active') {
        throw new DomainHttpError('failed-precondition', `Product ${prod.name} is archived`);
      }
      productMap.set(pid, prod);
    }

    let customer: Customer | null = null;
    if (custRef) {
      if (!custSnap || !custSnap.exists) {
        throw new DomainHttpError('not-found', 'Selected customer not found');
      }
      customer = custSnap.data() as Customer;
      if (customer.status !== 'active') {
        throw new DomainHttpError('failed-precondition', 'Selected customer is archived');
      }
    }

    const requestedByProduct = new Map<string, number>();
    const lineItems: SaleLineItem[] = [];
    const lineFinancialInputs: Array<{
      lineSubtotalMinor: number;
      lineTaxMinor: number;
      lineCogsMinor: number;
    }> = [];

    for (const item of input.items) {
      const product = productMap.get(item.productId)!;
      let baseQty: number;
      try {
        baseQty = resolveProductBaseQuantity(product, item.quantity, item.unit);
      } catch (err) {
        throw new DomainHttpError(
          'invalid-argument',
          err instanceof Error ? err.message : 'Incompatible unit',
        );
      }

      const prevRequested = requestedByProduct.get(product.id) ?? 0;
      const totalRequested = Number((prevRequested + baseQty).toFixed(6));
      if (totalRequested > product.stockQty) {
        throw new DomainHttpError(
          'failed-precondition',
          `Insufficient stock for ${product.name}: available ${product.stockQty} ${product.baseUnit}, requested ${totalRequested} ${product.baseUnit}`,
        );
      }
      requestedByProduct.set(product.id, totalRequested);

      const amounts = computeSaleLineAmounts({
        baseQuantity: baseQty,
        unitPriceMinor: product.sellingPriceMinor,
        purchaseCostMinor: product.purchaseCostMinor,
        taxRateBps: product.taxRateBps,
      });

      lineItems.push({
        productId: product.id,
        productName: product.name,
        quantity: item.quantity,
        unit: item.unit,
        baseUnit: product.baseUnit,
        baseQuantity: baseQty,
        unitPriceMinor: product.sellingPriceMinor,
        purchaseCostMinor: product.purchaseCostMinor,
        taxRateBps: product.taxRateBps,
        lineSubtotalMinor: amounts.lineSubtotalMinor,
        lineTaxMinor: amounts.lineTaxMinor,
        lineTotalMinor: amounts.lineTotalMinor,
      });
      lineFinancialInputs.push(amounts);
    }

    let financials: ReturnType<typeof computeSaleFinancials>;
    try {
      financials = computeSaleFinancials(lineFinancialInputs, input.discountMinor, input.tenders);
    } catch (err) {
      throw new DomainHttpError(
        'invalid-argument',
        err instanceof Error ? err.message : 'Invalid sale financials or tender total',
      );
    }

    if (financials.creditMinor > 0) {
      if (!customer) {
        throw new DomainHttpError(
          'invalid-argument',
          'A customer must be selected for credit (udhar) sales',
        );
      }
      if (
        customer.creditLimitMinor > 0 &&
        customer.balanceProjectionMinor + financials.creditMinor > customer.creditLimitMinor
      ) {
        throw new DomainHttpError(
          'failed-precondition',
          `Credit limit exceeded for ${customer.name}`,
        );
      }
    }

    const saleRef = db.collection(`businesses/${input.businessId}/sales`).doc();
    const invRef = db.collection(`businesses/${input.businessId}/invoices`).doc();
    const dateStamp = nowIso.slice(0, 10).replace(/-/g, '');
    const receiptNumber = `DN-${dateStamp}-${saleRef.id.slice(0, 6).toUpperCase()}`;

    const sale = stripUndefined<Sale>({
      id: saleRef.id,
      businessId: input.businessId,
      receiptNumber,
      customerId: customer?.id,
      customerName: customer?.name,
      items: lineItems,
      subtotalMinor: financials.subtotalMinor,
      discountMinor: financials.discountMinor,
      taxMinor: financials.taxMinor,
      grandTotalMinor: financials.grandTotalMinor,
      paidMinor: financials.paidMinor,
      creditMinor: financials.creditMinor,
      estimatedCogsMinor: financials.estimatedCogsMinor,
      estimatedGrossProfitMinor: financials.estimatedGrossProfitMinor,
      tenders: input.tenders,
      currency: CURRENCY_CODE,
      status: 'posted',
      idempotencyKey: input.idempotencyKey,
      createdBy: actor.uid,
      createdAt: nowIso,
    });

    const invoice = stripUndefined<Invoice>({
      id: invRef.id,
      businessId: input.businessId,
      saleId: saleRef.id,
      receiptNumber,
      issuedAt: nowIso,
      customerId: customer?.id,
      customerName: customer?.name,
      grandTotalMinor: financials.grandTotalMinor,
      paidMinor: financials.paidMinor,
      creditMinor: financials.creditMinor,
      currency: CURRENCY_CODE,
      status: 'issued',
    });

    let lowStockDelta = 0;
    for (const [pid, deltaOut] of requestedByProduct.entries()) {
      const product = productMap.get(pid)!;
      const nextStock = Number((product.stockQty - deltaOut).toFixed(6));
      const wasLow = product.stockQty <= product.reorderPoint;
      const isLow = nextStock <= product.reorderPoint;
      lowStockDelta += (isLow ? 1 : 0) - (wasLow ? 1 : 0);

      tx.set(
        db.doc(`businesses/${input.businessId}/products/${pid}`),
        { stockQty: nextStock, updatedAt: nowIso },
        { merge: true },
      );

      const movRef = db.collection(`businesses/${input.businessId}/inventoryMovements`).doc();
      const movement: InventoryMovement = {
        id: movRef.id,
        businessId: input.businessId,
        productId: pid,
        productName: product.name,
        movementType: 'sale',
        quantity: deltaOut,
        unit: product.baseUnit,
        baseUnit: product.baseUnit,
        baseQuantityDelta: -deltaOut,
        sourceType: 'sale',
        sourceId: saleRef.id,
        reason: `POS sale ${receiptNumber}`,
        occurredAt: nowIso,
        createdBy: actor.uid,
        idempotencyKey: `${input.idempotencyKey}_${pid}`,
        createdAt: nowIso,
      };
      tx.set(movRef, movement);
    }

    tx.set(saleRef, sale);
    tx.set(invRef, invoice);

    if (financials.creditMinor > 0 && customer && custRef) {
      const evRef = db.collection(`businesses/${input.businessId}/ledgerEvents`).doc();
      const event: LedgerEvent = {
        id: evRef.id,
        businessId: input.businessId,
        customerId: customer.id,
        customerName: customer.name,
        eventType: 'sale_debit',
        sourceType: 'sale',
        sourceId: saleRef.id,
        amountMinor: financials.creditMinor,
        currency: CURRENCY_CODE,
        direction: 'debit',
        occurredAt: nowIso,
        recordedAt: nowIso,
        createdBy: actor.uid,
        idempotencyKey: `${input.idempotencyKey}_debit`,
      };
      tx.set(evRef, event);
      tx.set(
        custRef,
        {
          balanceProjectionMinor: customer.balanceProjectionMinor + financials.creditMinor,
          updatedAt: nowIso,
        },
        { merge: true },
      );
    }

    const prevSummary = summarySnap.exists
      ? (summarySnap.data() as DashboardSummary)
      : ({
          businessId: input.businessId,
          todaySalesMinor: 0,
          paymentsReceivedMinor: 0,
          creditGivenMinor: 0,
          outstandingReceivablesMinor: 0,
          expensesMinor: 0,
          estimatedGrossProfitMinor: 0,
          lowStockCount: 0,
          expiryAlertCount: 0,
          supplierAlertCount: 0,
          isDemo: false,
          updatedAt: nowIso,
        } satisfies DashboardSummary);

    tx.set(
      summaryRef,
      {
        todaySalesMinor: prevSummary.todaySalesMinor + financials.grandTotalMinor,
        paymentsReceivedMinor: prevSummary.paymentsReceivedMinor + financials.paidMinor,
        creditGivenMinor: prevSummary.creditGivenMinor + financials.creditMinor,
        outstandingReceivablesMinor:
          prevSummary.outstandingReceivablesMinor + financials.creditMinor,
        estimatedGrossProfitMinor:
          prevSummary.estimatedGrossProfitMinor + financials.estimatedGrossProfitMinor,
        lowStockCount: Math.max(0, prevSummary.lowStockCount + lowStockDelta),
        updatedAt: nowIso,
      },
      { merge: true },
    );

    tx.set(idemRef, { saleId: saleRef.id, invoiceId: invRef.id, createdAt: nowIso });
    writeAuditLogInTx(tx, db, {
      businessId: input.businessId,
      actorUid: actor.uid,
      action: 'sale.posted',
      targetType: 'sale',
      targetId: saleRef.id,
      metadata: {
        receiptNumber,
        grandTotalMinor: financials.grandTotalMinor,
        creditMinor: financials.creditMinor,
      },
      nowIso,
    });

    return { sale, invoice };
  });
}

export async function reverseSale(
  db: Firestore,
  actor: AuthActor,
  rawInput: unknown,
  now: Date = new Date(),
): Promise<Sale> {
  const parsed = ReverseSaleInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainHttpError('invalid-argument', parsed.error.message);
  }
  const input = parsed.data;
  const member = await requireBusinessMember(db, input.businessId, actor.uid);
  if (!canReverseSale(member.role)) {
    throw new DomainHttpError(
      'permission-denied',
      'Only owner, admin, or manager can reverse posted sales',
    );
  }

  const nowIso = now.toISOString();
  const idemRef = db.doc(`idempotency/${actor.uid}_rev_${input.idempotencyKey}`);
  const saleRef = db.doc(`businesses/${input.businessId}/sales/${input.saleId}`);
  const summaryRef = db.doc(`businesses/${input.businessId}/dashboardSummary/current`);

  return db.runTransaction(async (tx) => {
    const idemSnap = await tx.get(idemRef);
    const saleSnap = await tx.get(saleRef);

    if (idemSnap.exists && saleSnap.exists) {
      return saleSnap.data() as Sale;
    }
    if (!saleSnap.exists) {
      throw new DomainHttpError('not-found', 'Sale not found');
    }

    const sale = saleSnap.data() as Sale;
    if (sale.status === 'reversed') {
      throw new DomainHttpError('failed-precondition', 'Sale has already been reversed');
    }

    const uniquePids = Array.from(new Set(sale.items.map((i) => i.productId)));
    const [productSnaps, invQuerySnap, custSnap, debitQuerySnap, summarySnap] = await Promise.all([
      Promise.all(
        uniquePids.map((pid) => tx.get(db.doc(`businesses/${input.businessId}/products/${pid}`))),
      ),
      tx.get(
        db
          .collection(`businesses/${input.businessId}/invoices`)
          .where('saleId', '==', sale.id)
          .limit(1),
      ),
      sale.customerId
        ? tx.get(db.doc(`businesses/${input.businessId}/customers/${sale.customerId}`))
        : Promise.resolve(null),
      sale.creditMinor > 0
        ? tx.get(
            db
              .collection(`businesses/${input.businessId}/ledgerEvents`)
              .where('sourceId', '==', sale.id)
              .where('eventType', '==', 'sale_debit')
              .limit(1),
          )
        : Promise.resolve(null),
      tx.get(summaryRef),
    ]);

    const restoreByProduct = new Map<string, number>();
    for (const item of sale.items) {
      restoreByProduct.set(
        item.productId,
        Number(((restoreByProduct.get(item.productId) ?? 0) + item.baseQuantity).toFixed(6)),
      );
    }

    let lowStockDelta = 0;
    for (let i = 0; i < uniquePids.length; i += 1) {
      const pid = uniquePids[i]!;
      const pSnap = productSnaps[i]!;
      if (!pSnap.exists) continue;
      const product = pSnap.data() as Product;
      const restoreQty = restoreByProduct.get(pid) ?? 0;
      const nextStock = Number((product.stockQty + restoreQty).toFixed(6));
      const wasLow = product.stockQty <= product.reorderPoint;
      const isLow = nextStock <= product.reorderPoint;
      lowStockDelta += (isLow ? 1 : 0) - (wasLow ? 1 : 0);

      tx.set(
        db.doc(`businesses/${input.businessId}/products/${pid}`),
        { stockQty: nextStock, updatedAt: nowIso },
        { merge: true },
      );

      const movRef = db.collection(`businesses/${input.businessId}/inventoryMovements`).doc();
      const movement: InventoryMovement = {
        id: movRef.id,
        businessId: input.businessId,
        productId: pid,
        productName: product.name,
        movementType: 'return',
        quantity: restoreQty,
        unit: product.baseUnit,
        baseUnit: product.baseUnit,
        baseQuantityDelta: restoreQty,
        sourceType: 'reversal',
        sourceId: sale.id,
        reason: input.reason,
        occurredAt: nowIso,
        createdBy: actor.uid,
        idempotencyKey: `${input.idempotencyKey}_${pid}`,
        createdAt: nowIso,
      };
      tx.set(movRef, movement);
    }

    if (sale.creditMinor > 0 && sale.customerId && custSnap && custSnap.exists) {
      const customer = custSnap.data() as Customer;
      const originalEventId = debitQuerySnap?.docs[0]?.id;
      const evRef = db.collection(`businesses/${input.businessId}/ledgerEvents`).doc();
      const reversalEvent = stripUndefined<LedgerEvent>({
        id: evRef.id,
        businessId: input.businessId,
        customerId: customer.id,
        customerName: customer.name,
        eventType: 'sale_reversal_credit',
        sourceType: 'reversal',
        sourceId: sale.id,
        amountMinor: sale.creditMinor,
        currency: CURRENCY_CODE,
        direction: 'credit',
        occurredAt: nowIso,
        recordedAt: nowIso,
        createdBy: actor.uid,
        idempotencyKey: `${input.idempotencyKey}_rev_credit`,
        reversalOfEventId: originalEventId,
        reason: input.reason,
      });
      tx.set(evRef, reversalEvent);
      tx.set(
        db.doc(`businesses/${input.businessId}/customers/${customer.id}`),
        {
          balanceProjectionMinor: customer.balanceProjectionMinor - sale.creditMinor,
          updatedAt: nowIso,
        },
        { merge: true },
      );
    }

    const invDoc = invQuerySnap.docs[0];
    if (invDoc) {
      tx.set(invDoc.ref, { status: 'reversed' }, { merge: true });
    }

    const reversedSale: Sale = {
      ...sale,
      status: 'reversed',
      reversedBy: actor.uid,
      reversalReason: input.reason,
      reversedAt: nowIso,
    };
    tx.set(saleRef, reversedSale);

    if (summarySnap.exists) {
      const prev = summarySnap.data() as DashboardSummary;
      tx.set(
        summaryRef,
        {
          todaySalesMinor: Math.max(0, prev.todaySalesMinor - sale.grandTotalMinor),
          paymentsReceivedMinor: Math.max(0, prev.paymentsReceivedMinor - sale.paidMinor),
          creditGivenMinor: Math.max(0, prev.creditGivenMinor - sale.creditMinor),
          outstandingReceivablesMinor: prev.outstandingReceivablesMinor - sale.creditMinor,
          estimatedGrossProfitMinor:
            prev.estimatedGrossProfitMinor - sale.estimatedGrossProfitMinor,
          lowStockCount: Math.max(0, prev.lowStockCount + lowStockDelta),
          updatedAt: nowIso,
        },
        { merge: true },
      );
    }

    tx.set(idemRef, { saleId: sale.id, createdAt: nowIso });
    writeAuditLogInTx(tx, db, {
      businessId: input.businessId,
      actorUid: actor.uid,
      action: 'sale.reversed',
      targetType: 'sale',
      targetId: sale.id,
      metadata: { reason: input.reason, receiptNumber: sale.receiptNumber },
      nowIso,
    });

    return reversedSale;
  });
}

export async function listSales(
  db: Firestore,
  actor: AuthActor,
  rawInput: unknown,
): Promise<Sale[]> {
  const parsed = ListSalesInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainHttpError('invalid-argument', parsed.error.message);
  }
  const input = parsed.data;
  await requireBusinessMember(db, input.businessId, actor.uid);

  const snap = await db
    .collection(`businesses/${input.businessId}/sales`)
    .orderBy('createdAt', 'desc')
    .limit(input.limit)
    .get();
  return snap.docs.map((d) => d.data() as Sale);
}
