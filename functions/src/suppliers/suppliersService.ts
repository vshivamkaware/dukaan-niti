import type { Firestore } from 'firebase-admin/firestore';
import {
  canManageInventory,
  CURRENCY_CODE,
  normalizeSearchTerm,
  resolveProductBaseQuantity,
  type BusinessRole,
  type InventoryMovement,
  type Product,
  type PurchaseOrder,
  type PurchaseOrderLine,
  type Supplier,
  type SupplierPayment,
} from '@dukaan-niti/domain';
import {
  CreatePurchaseOrderInputSchema,
  ListPurchaseOrdersInputSchema,
  ListSuppliersInputSchema,
  RecordSupplierPaymentInputSchema,
  UpdatePurchaseOrderStatusInputSchema,
  UpsertSupplierInputSchema,
} from '@dukaan-niti/validation';
import { writeAuditLogInTx } from '../lib/audit.js';
import { requireBusinessMember, type AuthActor } from '../lib/auth.js';
import { DomainHttpError } from '../lib/errors.js';

const FINANCE_ROLES: readonly BusinessRole[] = ['business_owner', 'business_admin', 'manager'];

function stripUndefined<T extends object>(obj: T): T {
  const result: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) result[k] = v;
  }
  return result as T;
}

export async function upsertSupplier(
  db: Firestore,
  actor: AuthActor,
  rawInput: unknown,
  now: Date = new Date(),
): Promise<Supplier> {
  const parsed = UpsertSupplierInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainHttpError('invalid-argument', parsed.error.message);
  }
  const input = parsed.data;
  const member = await requireBusinessMember(db, input.businessId, actor.uid);
  if (!canManageInventory(member.role)) {
    throw new DomainHttpError('permission-denied', 'Insufficient role to manage suppliers');
  }

  const nowIso = now.toISOString();
  const supRef = input.supplierId
    ? db.doc(`businesses/${input.businessId}/suppliers/${input.supplierId}`)
    : db.collection(`businesses/${input.businessId}/suppliers`).doc();

  return db.runTransaction(async (tx) => {
    const snap = await tx.get(supRef);
    if (input.supplierId && !snap.exists) {
      throw new DomainHttpError('not-found', 'Supplier not found');
    }
    const existing = snap.exists ? (snap.data() as Supplier) : undefined;
    const supplier = stripUndefined<Supplier>({
      id: supRef.id,
      businessId: input.businessId,
      name: input.name,
      normalizedName: normalizeSearchTerm(input.name),
      phoneE164: input.phoneE164,
      gstin: input.gstin,
      address: input.address,
      payableMinor: existing?.payableMinor ?? 0,
      status: input.status,
      createdAt: existing?.createdAt ?? nowIso,
      updatedAt: nowIso,
    });
    tx.set(supRef, supplier);
    writeAuditLogInTx(tx, db, {
      businessId: input.businessId,
      actorUid: actor.uid,
      action: existing ? 'supplier.updated' : 'supplier.created',
      targetType: 'supplier',
      targetId: supRef.id,
      nowIso,
    });
    return supplier;
  });
}

export async function listSuppliers(
  db: Firestore,
  actor: AuthActor,
  rawInput: unknown,
): Promise<Supplier[]> {
  const parsed = ListSuppliersInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainHttpError('invalid-argument', parsed.error.message);
  }
  const input = parsed.data;
  await requireBusinessMember(db, input.businessId, actor.uid);

  const snap = await db
    .collection(`businesses/${input.businessId}/suppliers`)
    .where('status', '==', 'active')
    .orderBy('normalizedName')
    .limit(input.limit)
    .get();

  return snap.docs.map((d) => d.data() as Supplier);
}

export async function createPurchaseOrder(
  db: Firestore,
  actor: AuthActor,
  rawInput: unknown,
  now: Date = new Date(),
): Promise<PurchaseOrder> {
  const parsed = CreatePurchaseOrderInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainHttpError('invalid-argument', parsed.error.message);
  }
  const input = parsed.data;
  const member = await requireBusinessMember(db, input.businessId, actor.uid);
  if (!canManageInventory(member.role)) {
    throw new DomainHttpError('permission-denied', 'Insufficient role to create purchase orders');
  }

  const nowIso = now.toISOString();
  const idemRef = db.doc(`idempotency/${actor.uid}_po_${input.idempotencyKey}`);
  const supRef = db.doc(`businesses/${input.businessId}/suppliers/${input.supplierId}`);

  return db.runTransaction(async (tx) => {
    const prodRefs = input.items.map((item) =>
      db.doc(`businesses/${input.businessId}/products/${item.productId}`),
    );
    const [idemSnap, supSnap, ...prodSnaps] = await Promise.all([
      tx.get(idemRef),
      tx.get(supRef),
      ...prodRefs.map((ref) => tx.get(ref)),
    ]);

    if (idemSnap.exists) {
      const { poId } = idemSnap.data() as { poId: string };
      const existingSnap = await tx.get(
        db.doc(`businesses/${input.businessId}/purchaseOrders/${poId}`),
      );
      if (existingSnap.exists) {
        return existingSnap.data() as PurchaseOrder;
      }
    }

    if (!supSnap.exists) {
      throw new DomainHttpError('not-found', 'Supplier not found');
    }
    const supplier = supSnap.data() as Supplier;

    const lines: PurchaseOrderLine[] = [];
    let totalMinor = 0;
    input.items.forEach((item, idx) => {
      const pSnap = prodSnaps[idx];
      if (!pSnap?.exists) {
        throw new DomainHttpError('not-found', `Product ${item.productId} not found`);
      }
      const product = pSnap.data() as Product;
      resolveProductBaseQuantity(product, item.quantity, item.unit);
      const lineTotalMinor = Math.round(item.quantity * item.unitCostMinor);
      totalMinor += lineTotalMinor;
      lines.push({
        productId: product.id,
        productName: product.name,
        quantity: item.quantity,
        unit: item.unit,
        unitCostMinor: item.unitCostMinor,
        lineTotalMinor,
      });
    });

    const poRef = db.collection(`businesses/${input.businessId}/purchaseOrders`).doc();
    const po: PurchaseOrder = stripUndefined({
      id: poRef.id,
      businessId: input.businessId,
      poNumber: `PO-${now.toISOString().slice(0, 10).replaceAll('-', '')}-${poRef.id.slice(0, 4).toUpperCase()}`,
      supplierId: supplier.id,
      supplierName: supplier.name,
      status: 'draft',
      items: lines,
      totalMinor,
      currency: CURRENCY_CODE,
      notes: input.notes,
      createdBy: actor.uid,
      idempotencyKey: input.idempotencyKey,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    tx.set(poRef, po);
    tx.set(idemRef, { poId: poRef.id, createdAt: nowIso });
    writeAuditLogInTx(tx, db, {
      businessId: input.businessId,
      actorUid: actor.uid,
      action: 'purchase_order.created',
      targetType: 'purchaseOrder',
      targetId: poRef.id,
      metadata: { supplierId: supplier.id, totalMinor },
      nowIso,
    });
    return po;
  });
}

export async function updatePurchaseOrderStatus(
  db: Firestore,
  actor: AuthActor,
  rawInput: unknown,
  now: Date = new Date(),
): Promise<PurchaseOrder> {
  const parsed = UpdatePurchaseOrderStatusInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainHttpError('invalid-argument', parsed.error.message);
  }
  const input = parsed.data;
  const member = await requireBusinessMember(db, input.businessId, actor.uid);
  if (!canManageInventory(member.role)) {
    throw new DomainHttpError('permission-denied', 'Insufficient role to update purchase orders');
  }

  const nowIso = now.toISOString();
  const poRef = db.doc(`businesses/${input.businessId}/purchaseOrders/${input.purchaseOrderId}`);

  return db.runTransaction(async (tx) => {
    const poSnap = await tx.get(poRef);
    if (!poSnap.exists) {
      throw new DomainHttpError('not-found', 'Purchase order not found');
    }
    const existing = poSnap.data() as PurchaseOrder;
    if (existing.status === input.nextStatus) {
      return existing;
    }

    const allowedFrom: Record<PurchaseOrder['status'], PurchaseOrder['status'][]> = {
      draft: ['approved', 'received', 'cancelled'],
      approved: ['received', 'cancelled'],
      received: [],
      cancelled: [],
    };
    if (!allowedFrom[existing.status].includes(input.nextStatus)) {
      throw new DomainHttpError(
        'failed-precondition',
        `Cannot transition purchase order from ${existing.status} to ${input.nextStatus}`,
      );
    }

    if (input.nextStatus === 'received') {
      const supRef = db.doc(`businesses/${input.businessId}/suppliers/${existing.supplierId}`);
      const prodRefs = existing.items.map((item) =>
        db.doc(`businesses/${input.businessId}/products/${item.productId}`),
      );
      const [supSnap, ...prodSnaps] = await Promise.all([
        tx.get(supRef),
        ...prodRefs.map((ref) => tx.get(ref)),
      ]);

      existing.items.forEach((item, idx) => {
        const pSnap = prodSnaps[idx];
        if (!pSnap?.exists) return;
        const product = pSnap.data() as Product;
        const baseQty = resolveProductBaseQuantity(product, item.quantity, item.unit);
        const unitCostPerBase = Math.max(
          0,
          Math.round(item.lineTotalMinor / Math.max(1e-6, baseQty)),
        );
        const nextStock = Number((product.stockQty + baseQty).toFixed(6));
        tx.set(
          pSnap.ref,
          {
            ...product,
            stockQty: nextStock,
            purchaseCostMinor: unitCostPerBase,
            preferredSupplierId: existing.supplierId,
            updatedAt: nowIso,
          },
          { merge: true },
        );

        const movRef = db.collection(`businesses/${input.businessId}/inventoryMovements`).doc();
        const mov: InventoryMovement = {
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
          sourceId: existing.id,
          reason: `PO ${existing.poNumber} received`,
          occurredAt: nowIso,
          createdBy: actor.uid,
          idempotencyKey: `po_${existing.id}_${item.productId}`,
          createdAt: nowIso,
        };
        tx.set(movRef, mov);
      });

      if (supSnap.exists) {
        const supplier = supSnap.data() as Supplier;
        tx.set(
          supRef,
          {
            payableMinor: (supplier.payableMinor ?? 0) + existing.totalMinor,
            updatedAt: nowIso,
          },
          { merge: true },
        );
      }
    }

    const updated: PurchaseOrder = stripUndefined({
      ...existing,
      status: input.nextStatus,
      approvedBy: input.nextStatus === 'approved' ? actor.uid : existing.approvedBy,
      receivedBy: input.nextStatus === 'received' ? actor.uid : existing.receivedBy,
      receivedAt: input.nextStatus === 'received' ? nowIso : existing.receivedAt,
      updatedAt: nowIso,
    });
    tx.set(poRef, updated);

    writeAuditLogInTx(tx, db, {
      businessId: input.businessId,
      actorUid: actor.uid,
      action: `purchase_order.${input.nextStatus}`,
      targetType: 'purchaseOrder',
      targetId: existing.id,
      metadata: { totalMinor: existing.totalMinor },
      nowIso,
    });

    return updated;
  });
}

export async function listPurchaseOrders(
  db: Firestore,
  actor: AuthActor,
  rawInput: unknown,
): Promise<PurchaseOrder[]> {
  const parsed = ListPurchaseOrdersInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainHttpError('invalid-argument', parsed.error.message);
  }
  const input = parsed.data;
  await requireBusinessMember(db, input.businessId, actor.uid);

  const snap = await db
    .collection(`businesses/${input.businessId}/purchaseOrders`)
    .orderBy('createdAt', 'desc')
    .limit(input.limit)
    .get();
  return snap.docs.map((d) => d.data() as PurchaseOrder);
}

export async function recordSupplierPayment(
  db: Firestore,
  actor: AuthActor,
  rawInput: unknown,
  now: Date = new Date(),
): Promise<{ payment: SupplierPayment; updatedPayableMinor: number }> {
  const parsed = RecordSupplierPaymentInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainHttpError('invalid-argument', parsed.error.message);
  }
  const input = parsed.data;
  const member = await requireBusinessMember(db, input.businessId, actor.uid);
  if (!FINANCE_ROLES.includes(member.role)) {
    throw new DomainHttpError('permission-denied', 'Insufficient role to record supplier payments');
  }

  const nowIso = now.toISOString();
  const idemRef = db.doc(`idempotency/${actor.uid}_suppay_${input.idempotencyKey}`);
  const supRef = db.doc(`businesses/${input.businessId}/suppliers/${input.supplierId}`);

  return db.runTransaction(async (tx) => {
    const [idemSnap, supSnap] = await Promise.all([tx.get(idemRef), tx.get(supRef)]);
    if (idemSnap.exists) {
      const { paymentId, updatedPayableMinor } = idemSnap.data() as {
        paymentId: string;
        updatedPayableMinor: number;
      };
      const existingPay = await tx.get(
        db.doc(`businesses/${input.businessId}/supplierPayments/${paymentId}`),
      );
      if (existingPay.exists) {
        return {
          payment: existingPay.data() as SupplierPayment,
          updatedPayableMinor,
        };
      }
    }

    if (!supSnap.exists) {
      throw new DomainHttpError('not-found', 'Supplier not found');
    }
    const supplier = supSnap.data() as Supplier;
    const currentPayable = supplier.payableMinor ?? 0;
    if (input.amountMinor > currentPayable) {
      throw new DomainHttpError(
        'failed-precondition',
        `Payment exceeds recorded supplier payable (${currentPayable} paise)`,
      );
    }

    const updatedPayableMinor = currentPayable - input.amountMinor;
    const payRef = db.collection(`businesses/${input.businessId}/supplierPayments`).doc();
    const payment: SupplierPayment = stripUndefined({
      id: payRef.id,
      businessId: input.businessId,
      supplierId: supplier.id,
      supplierName: supplier.name,
      amountMinor: input.amountMinor,
      method: input.method,
      reference: input.reference,
      notes: input.notes,
      currency: CURRENCY_CODE,
      recordedAt: nowIso,
      createdBy: actor.uid,
      idempotencyKey: input.idempotencyKey,
    });

    tx.set(payRef, payment);
    tx.set(supRef, { payableMinor: updatedPayableMinor, updatedAt: nowIso }, { merge: true });
    tx.set(idemRef, { paymentId: payRef.id, updatedPayableMinor, createdAt: nowIso });

    writeAuditLogInTx(tx, db, {
      businessId: input.businessId,
      actorUid: actor.uid,
      action: 'supplier.payment_recorded',
      targetType: 'supplierPayment',
      targetId: payRef.id,
      metadata: {
        supplierId: supplier.id,
        amountMinor: input.amountMinor,
        updatedPayableMinor,
      },
      nowIso,
    });

    return { payment, updatedPayableMinor };
  });
}
