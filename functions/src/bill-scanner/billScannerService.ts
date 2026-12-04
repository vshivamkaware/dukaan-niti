import type { Firestore } from 'firebase-admin/firestore';
import {
  assertSafePaise,
  canManageInventory,
  CURRENCY_CODE,
  evaluateMarginGuardLine,
  resolveProductBaseQuantity,
  type DashboardSummary,
  type InventoryMovement,
  type Product,
  type Supplier,
  type SupplierBill,
  type SupplierBillLineItem,
} from '@dukaan-niti/domain';
import {
  ConfirmSupplierBillInputSchema,
  ListSupplierBillsInputSchema,
  ScanSupplierBillInputSchema,
} from '@dukaan-niti/validation';
import { getServerAIProvider, type AIProvider } from '../ai/aiProvider.js';
import { writeAuditLogInTx } from '../lib/audit.js';
import { requireBusinessMember, type AuthActor } from '../lib/auth.js';
import { DomainHttpError } from '../lib/errors.js';

function stripUndefined<T extends object>(obj: T): T {
  const result: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) result[k] = v;
  }
  return result as T;
}

/**
 * Extracts bill fields via server AIProvider and evaluates deterministic Margin Guard comparisons.
 * NEVER mutates stock, product costs, or supplier payables (reviewStatus remains pending_review).
 */
export async function scanSupplierBill(
  db: Firestore,
  actor: AuthActor,
  rawInput: unknown,
  aiProvider: AIProvider = getServerAIProvider(),
  now: Date = new Date(),
): Promise<SupplierBill> {
  const parsed = ScanSupplierBillInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainHttpError('invalid-argument', parsed.error.message);
  }
  const input = parsed.data;
  const member = await requireBusinessMember(db, input.businessId, actor.uid);
  if (!canManageInventory(member.role)) {
    throw new DomainHttpError('permission-denied', 'Insufficient role to scan supplier bills');
  }

  if (
    input.sourceImagePath &&
    !input.sourceImagePath.startsWith(`businesses/${input.businessId}/bills/`)
  ) {
    throw new DomainHttpError(
      'permission-denied',
      'Storage image path must be scoped under this business bills directory',
    );
  }

  const productsSnap = await db
    .collection(`businesses/${input.businessId}/products`)
    .where('status', '==', 'active')
    .limit(200)
    .get();
  const products = productsSnap.docs.map((d) => d.data() as Product);
  const productById = new Map(products.map((p) => [p.id, p]));

  const extracted = await aiProvider.extractSupplierBill({
    rawBillText: input.rawBillText,
    sourceImagePath: input.sourceImagePath,
    mimeType: input.mimeType,
    catalogHints: products.map((p) => ({
      id: p.id,
      name: p.name,
      aliases: p.aliases,
      baseUnit: p.baseUnit,
    })),
  });

  let duplicateOfBillId: string | undefined;
  if (extracted.billNumber) {
    const dupSnap = await db
      .collection(`businesses/${input.businessId}/supplierBills`)
      .where('billNumber', '==', extracted.billNumber)
      .limit(2)
      .get();
    duplicateOfBillId = dupSnap.docs.find(
      (d) => (d.data() as SupplierBill).reviewStatus !== 'rejected',
    )?.id;
  }

  const evaluatedItems: SupplierBillLineItem[] = extracted.items.map((item) => {
    const matched = item.matchedProductId ? productById.get(item.matchedProductId) : undefined;
    const marginEvaluation = evaluateMarginGuardLine({
      product: matched,
      extractedQuantity: item.quantity,
      extractedUnit: item.unit,
      extractedUnitCostMinor: item.unitCostMinor,
      extractedPackMultiplier: item.packMultiplier,
      extractedTaxIncluded: item.taxIncluded,
    });
    return { ...item, marginEvaluation };
  });

  const nowIso = now.toISOString();
  const billRef = db.collection(`businesses/${input.businessId}/supplierBills`).doc();
  const bill = stripUndefined<SupplierBill>({
    id: billRef.id,
    businessId: input.businessId,
    supplierName: extracted.supplierName,
    billNumber: extracted.billNumber,
    billDateIso: extracted.billDateIso,
    sourceImagePath: input.sourceImagePath,
    extractionStatus: extracted.uncertain ? 'uncertain' : 'extracted',
    overallConfidence: extracted.overallConfidence,
    uncertaintyReasons: extracted.uncertaintyReasons,
    duplicateOfBillId,
    items: evaluatedItems,
    subtotalMinor: extracted.subtotalMinor,
    taxMinor: extracted.taxMinor,
    grandTotalMinor: extracted.grandTotalMinor,
    paidMinor: 0,
    currency: CURRENCY_CODE,
    reviewStatus: 'pending_review',
    createdBy: actor.uid,
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  await billRef.set(bill);
  return bill;
}

export async function confirmSupplierBill(
  db: Firestore,
  actor: AuthActor,
  rawInput: unknown,
  now: Date = new Date(),
): Promise<SupplierBill> {
  const parsed = ConfirmSupplierBillInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainHttpError('invalid-argument', parsed.error.message);
  }
  const input = parsed.data;
  const member = await requireBusinessMember(db, input.businessId, actor.uid);
  if (!canManageInventory(member.role)) {
    throw new DomainHttpError('permission-denied', 'Insufficient role to confirm supplier bills');
  }

  const nowIso = now.toISOString();
  const idemRef = db.doc(`idempotency/${actor.uid}_bill_${input.idempotencyKey}`);
  const billRef = db.doc(`businesses/${input.businessId}/supplierBills/${input.billId}`);
  const summaryRef = db.doc(`businesses/${input.businessId}/dashboardSummary/current`);

  return db.runTransaction(async (tx) => {
    const idemSnap = await tx.get(idemRef);
    const billSnap = await tx.get(billRef);

    if (idemSnap.exists && billSnap.exists) {
      return billSnap.data() as SupplierBill;
    }
    if (!billSnap.exists) {
      throw new DomainHttpError('not-found', 'Supplier bill not found');
    }
    const existingBill = billSnap.data() as SupplierBill;
    if (existingBill.reviewStatus === 'confirmed') {
      throw new DomainHttpError('failed-precondition', 'Supplier bill is already confirmed');
    }

    const uniquePids = Array.from(new Set(input.items.map((i) => i.matchedProductId)));
    const [productSnaps, supSnap, summarySnap] = await Promise.all([
      Promise.all(
        uniquePids.map((pid) => tx.get(db.doc(`businesses/${input.businessId}/products/${pid}`))),
      ),
      input.supplierId
        ? tx.get(db.doc(`businesses/${input.businessId}/suppliers/${input.supplierId}`))
        : Promise.resolve(null),
      tx.get(summaryRef),
    ]);

    const productMap = new Map<string, Product>();
    for (let i = 0; i < uniquePids.length; i += 1) {
      const snap = productSnaps[i]!;
      if (!snap.exists) {
        throw new DomainHttpError('not-found', `Matched product ${uniquePids[i]} not found`);
      }
      productMap.set(uniquePids[i]!, snap.data() as Product);
    }

    let supplier: Supplier | null = null;
    if (input.supplierId) {
      if (!supSnap || !supSnap.exists) {
        throw new DomainHttpError('not-found', 'Selected supplier not found');
      }
      supplier = supSnap.data() as Supplier;
    }

    let subtotalMinor = 0;
    let alertCount = 0;
    const confirmedItems: SupplierBillLineItem[] = [];

    for (const item of input.items) {
      const product = productMap.get(item.matchedProductId)!;
      let baseQty: number;
      try {
        baseQty = resolveProductBaseQuantity(product, item.quantity, item.unit);
      } catch (err) {
        throw new DomainHttpError(
          'invalid-argument',
          err instanceof Error ? err.message : 'Incompatible unit on confirmed bill line',
        );
      }

      const marginEval = evaluateMarginGuardLine({
        product,
        extractedQuantity: item.quantity,
        extractedUnit: item.unit,
        extractedUnitCostMinor: item.unitCostMinor,
      });
      if (marginEval.alerts.length > 0) {
        alertCount += 1;
      }

      const lineTotalMinor = assertSafePaise(
        Math.round(item.quantity * item.unitCostMinor),
        'lineTotalMinor',
      );
      subtotalMinor += lineTotalMinor;

      confirmedItems.push({
        rawItemName: item.rawItemName,
        matchedProductId: product.id,
        quantity: item.quantity,
        unit: item.unit,
        unitCostMinor: item.unitCostMinor,
        lineTotalMinor,
        confidence: 1,
        uncertainFields: [],
        marginEvaluation: marginEval,
      });

      const nextStock = Number((product.stockQty + baseQty).toFixed(6));
      const newCostMinor = marginEval.newCostPerBaseUnitMinor ?? product.purchaseCostMinor;

      // Update stockQty and purchaseCostMinor ONLY — never auto-change sellingPriceMinor
      tx.set(
        db.doc(`businesses/${input.businessId}/products/${product.id}`),
        {
          stockQty: nextStock,
          purchaseCostMinor: newCostMinor,
          preferredSupplierId: supplier?.id ?? product.preferredSupplierId,
          updatedAt: nowIso,
        },
        { merge: true },
      );

      const movRef = db.collection(`businesses/${input.businessId}/inventoryMovements`).doc();
      const movement: InventoryMovement = {
        id: movRef.id,
        businessId: input.businessId,
        productId: product.id,
        productName: product.name,
        movementType: 'purchase',
        quantity: item.quantity,
        unit: item.unit,
        baseUnit: product.baseUnit,
        baseQuantityDelta: baseQty,
        sourceType: 'purchase_bill',
        sourceId: existingBill.id,
        reason: `Supplier bill ${input.billNumber ?? existingBill.id}`,
        occurredAt: nowIso,
        createdBy: actor.uid,
        idempotencyKey: `${input.idempotencyKey}_${product.id}`,
        createdAt: nowIso,
      };
      tx.set(movRef, movement);
    }

    const grandTotalMinor = assertSafePaise(subtotalMinor + input.taxMinor, 'grandTotalMinor');
    if (input.paidMinor > grandTotalMinor) {
      throw new DomainHttpError('invalid-argument', 'Paid amount cannot exceed bill grand total');
    }

    const unpaidMinor = grandTotalMinor - input.paidMinor;
    if (supplier && unpaidMinor > 0) {
      tx.set(
        db.doc(`businesses/${input.businessId}/suppliers/${supplier.id}`),
        { payableMinor: supplier.payableMinor + unpaidMinor, updatedAt: nowIso },
        { merge: true },
      );
    }

    const confirmedBill = stripUndefined<SupplierBill>({
      ...existingBill,
      supplierId: supplier?.id,
      supplierName: input.supplierName,
      billNumber: input.billNumber,
      billDateIso: input.billDateIso,
      items: confirmedItems,
      subtotalMinor,
      taxMinor: input.taxMinor,
      grandTotalMinor,
      paidMinor: input.paidMinor,
      reviewStatus: 'confirmed',
      confirmedBy: actor.uid,
      confirmedAt: nowIso,
      updatedAt: nowIso,
    });

    tx.set(billRef, confirmedBill);

    if (summarySnap.exists && alertCount > 0) {
      const prev = summarySnap.data() as DashboardSummary;
      tx.set(
        summaryRef,
        { supplierAlertCount: prev.supplierAlertCount + alertCount, updatedAt: nowIso },
        { merge: true },
      );
    }

    tx.set(idemRef, { billId: confirmedBill.id, createdAt: nowIso });
    writeAuditLogInTx(tx, db, {
      businessId: input.businessId,
      actorUid: actor.uid,
      action: 'supplier_bill.confirmed',
      targetType: 'supplierBill',
      targetId: confirmedBill.id,
      metadata: { grandTotalMinor, alertCount },
      nowIso,
    });

    return confirmedBill;
  });
}

export async function listSupplierBills(
  db: Firestore,
  actor: AuthActor,
  rawInput: unknown,
): Promise<SupplierBill[]> {
  const parsed = ListSupplierBillsInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainHttpError('invalid-argument', parsed.error.message);
  }
  const input = parsed.data;
  await requireBusinessMember(db, input.businessId, actor.uid);

  const snap = await db
    .collection(`businesses/${input.businessId}/supplierBills`)
    .orderBy('createdAt', 'desc')
    .limit(input.limit)
    .get();
  return snap.docs.map((d) => d.data() as SupplierBill);
}
