import type { Firestore } from 'firebase-admin/firestore';
import {
  canManageInventory,
  CURRENCY_CODE,
  normalizeSearchTerm,
  resolveProductBaseQuantity,
  type InventoryMovement,
  type Product,
} from '@dukaan-niti/domain';
import {
  AdjustStockInputSchema,
  ImportProductsCsvInputSchema,
  ListProductMovementsInputSchema,
  ListProductsInputSchema,
  UpsertProductInputSchema,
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

export async function upsertProduct(
  db: Firestore,
  actor: AuthActor,
  rawInput: unknown,
  now: Date = new Date(),
): Promise<Product> {
  const parsed = UpsertProductInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainHttpError('invalid-argument', parsed.error.message);
  }
  const input = parsed.data;
  const member = await requireBusinessMember(db, input.businessId, actor.uid);
  if (!canManageInventory(member.role)) {
    throw new DomainHttpError('permission-denied', 'Insufficient role to manage inventory');
  }

  const nowIso = now.toISOString();
  const normalizedName = normalizeSearchTerm(input.name);

  if (input.barcode) {
    const dupSnap = await db
      .collection(`businesses/${input.businessId}/products`)
      .where('barcode', '==', input.barcode)
      .where('status', '==', 'active')
      .limit(2)
      .get();
    const conflict = dupSnap.docs.find((d) => d.id !== input.productId);
    if (conflict) {
      throw new DomainHttpError(
        'already-exists',
        `Another active product already uses barcode ${input.barcode}`,
      );
    }
  }

  const idemRef = input.idempotencyKey
    ? db.doc(`idempotency/${actor.uid}_prod_${input.idempotencyKey}`)
    : null;

  return db.runTransaction(async (tx) => {
    if (idemRef && !input.productId) {
      const idemSnap = await tx.get(idemRef);
      if (idemSnap.exists) {
        const { productId } = idemSnap.data() as { productId: string };
        const existingSnap = await tx.get(
          db.doc(`businesses/${input.businessId}/products/${productId}`),
        );
        if (existingSnap.exists) {
          return existingSnap.data() as Product;
        }
      }
    }

    const prodRef = input.productId
      ? db.doc(`businesses/${input.businessId}/products/${input.productId}`)
      : db.collection(`businesses/${input.businessId}/products`).doc();

    const existingSnap = await tx.get(prodRef);
    const summaryRef = db.doc(`businesses/${input.businessId}/dashboardSummary/current`);
    const summarySnap = await tx.get(summaryRef);
    const currentLowStock = Number(summarySnap.data()?.lowStockCount ?? 0);

    if (input.productId && !existingSnap.exists) {
      throw new DomainHttpError('not-found', 'Product not found');
    }

    const existing = existingSnap.exists ? (existingSnap.data() as Product) : undefined;
    const stockQty = existing ? existing.stockQty : (input.initialStockQty ?? 0);

    const product = stripUndefined<Product>({
      id: prodRef.id,
      businessId: input.businessId,
      name: input.name,
      normalizedName,
      aliases: input.aliases,
      sku: input.sku,
      barcode: input.barcode,
      category: input.category,
      brand: input.brand,
      variant: input.variant,
      baseUnit: existing ? existing.baseUnit : input.baseUnit,
      unitConversions: input.unitConversions,
      purchaseCostMinor: input.purchaseCostMinor,
      sellingPriceMinor: input.sellingPriceMinor,
      taxRateBps: input.taxRateBps,
      currency: CURRENCY_CODE,
      stockQty,
      reorderPoint: input.reorderPoint,
      preferredSupplierId: existing?.preferredSupplierId,
      expiryDateIso: input.expiryDateIso,
      trackExpiry: input.trackExpiry,
      status: input.status,
      createdAt: existing?.createdAt ?? nowIso,
      updatedAt: nowIso,
    });

    const wasLow = existing
      ? existing.status === 'active' && existing.stockQty <= existing.reorderPoint
      : false;
    const isLow = product.status === 'active' && product.stockQty <= product.reorderPoint;
    const lowStockDelta = (isLow ? 1 : 0) - (wasLow ? 1 : 0);

    tx.set(prodRef, product);

    if (!existing && stockQty > 0) {
      const movRef = db.collection(`businesses/${input.businessId}/inventoryMovements`).doc();
      const movement: InventoryMovement = {
        id: movRef.id,
        businessId: input.businessId,
        productId: prodRef.id,
        productName: product.name,
        movementType: 'opening',
        quantity: stockQty,
        unit: product.baseUnit,
        baseUnit: product.baseUnit,
        baseQuantityDelta: stockQty,
        sourceType: 'manual',
        reason: 'Opening stock on product creation',
        occurredAt: nowIso,
        createdBy: actor.uid,
        idempotencyKey: input.idempotencyKey ?? `open_${prodRef.id}`,
        createdAt: nowIso,
      };
      tx.set(movRef, movement);
    }

    if (lowStockDelta !== 0 && summarySnap.exists) {
      tx.set(
        summaryRef,
        { lowStockCount: Math.max(0, currentLowStock + lowStockDelta), updatedAt: nowIso },
        { merge: true },
      );
    }

    if (idemRef && !existing) {
      tx.set(idemRef, { productId: prodRef.id, createdAt: nowIso });
    }

    writeAuditLogInTx(tx, db, {
      businessId: input.businessId,
      actorUid: actor.uid,
      action: existing ? 'product.updated' : 'product.created',
      targetType: 'product',
      targetId: prodRef.id,
      metadata: { name: product.name, baseUnit: product.baseUnit },
      nowIso,
    });

    return product;
  });
}

export async function adjustStock(
  db: Firestore,
  actor: AuthActor,
  rawInput: unknown,
  now: Date = new Date(),
): Promise<{ product: Product; movement: InventoryMovement }> {
  const parsed = AdjustStockInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainHttpError('invalid-argument', parsed.error.message);
  }
  const input = parsed.data;
  const member = await requireBusinessMember(db, input.businessId, actor.uid);
  if (!canManageInventory(member.role)) {
    throw new DomainHttpError(
      'permission-denied',
      'Cashiers cannot perform manual stock adjustments',
    );
  }

  const nowIso = now.toISOString();
  const idemRef = db.doc(`idempotency/${actor.uid}_adj_${input.idempotencyKey}`);
  const prodRef = db.doc(`businesses/${input.businessId}/products/${input.productId}`);
  const summaryRef = db.doc(`businesses/${input.businessId}/dashboardSummary/current`);

  return db.runTransaction(async (tx) => {
    const idemSnap = await tx.get(idemRef);
    const prodSnap = await tx.get(prodRef);
    const summarySnap = await tx.get(summaryRef);

    if (idemSnap.exists) {
      const { movementId } = idemSnap.data() as { movementId: string };
      const movSnap = await tx.get(
        db.doc(`businesses/${input.businessId}/inventoryMovements/${movementId}`),
      );
      if (prodSnap.exists && movSnap.exists) {
        return {
          product: prodSnap.data() as Product,
          movement: movSnap.data() as InventoryMovement,
        };
      }
    }

    if (!prodSnap.exists) {
      throw new DomainHttpError('not-found', 'Product not found');
    }
    const product = prodSnap.data() as Product;

    let baseQty: number;
    try {
      baseQty = resolveProductBaseQuantity(product, input.quantity, input.unit);
    } catch (err) {
      throw new DomainHttpError(
        'invalid-argument',
        err instanceof Error ? err.message : 'Incompatible unit',
      );
    }

    const baseDelta = input.direction === 'adjustment_in' ? baseQty : -baseQty;
    const nextStock = Number((product.stockQty + baseDelta).toFixed(6));
    if (nextStock < 0) {
      throw new DomainHttpError(
        'failed-precondition',
        `Insufficient stock: available ${product.stockQty} ${product.baseUnit}, requested reduction ${baseQty} ${product.baseUnit}`,
      );
    }

    const updatedProduct: Product = {
      ...product,
      stockQty: nextStock,
      updatedAt: nowIso,
    };

    const movRef = db.collection(`businesses/${input.businessId}/inventoryMovements`).doc();
    const movement: InventoryMovement = {
      id: movRef.id,
      businessId: input.businessId,
      productId: product.id,
      productName: product.name,
      movementType: input.direction,
      quantity: input.quantity,
      unit: input.unit,
      baseUnit: product.baseUnit,
      baseQuantityDelta: baseDelta,
      sourceType: 'manual',
      reason: input.reason,
      occurredAt: nowIso,
      createdBy: actor.uid,
      idempotencyKey: input.idempotencyKey,
      createdAt: nowIso,
    };

    const wasLow = product.status === 'active' && product.stockQty <= product.reorderPoint;
    const isLow =
      updatedProduct.status === 'active' && updatedProduct.stockQty <= updatedProduct.reorderPoint;
    const lowStockDelta = (isLow ? 1 : 0) - (wasLow ? 1 : 0);

    tx.set(prodRef, updatedProduct);
    tx.set(movRef, movement);
    tx.set(idemRef, { movementId: movRef.id, createdAt: nowIso });

    if (lowStockDelta !== 0 && summarySnap.exists) {
      const currentLow = Number(summarySnap.data()?.lowStockCount ?? 0);
      tx.set(
        summaryRef,
        { lowStockCount: Math.max(0, currentLow + lowStockDelta), updatedAt: nowIso },
        { merge: true },
      );
    }

    writeAuditLogInTx(tx, db, {
      businessId: input.businessId,
      actorUid: actor.uid,
      action: 'inventory.adjusted',
      targetType: 'product',
      targetId: product.id,
      metadata: {
        direction: input.direction,
        baseDelta,
        unit: product.baseUnit,
        reason: input.reason,
      },
      nowIso,
    });

    return { product: updatedProduct, movement };
  });
}

export async function listProducts(
  db: Firestore,
  actor: AuthActor,
  rawInput: unknown,
): Promise<{ items: Product[]; nextCursorId: string | null }> {
  const parsed = ListProductsInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainHttpError('invalid-argument', parsed.error.message);
  }
  const input = parsed.data;
  await requireBusinessMember(db, input.businessId, actor.uid);

  let query = db
    .collection(`businesses/${input.businessId}/products`)
    .where('status', '==', 'active')
    .orderBy('normalizedName');

  if (input.category) {
    query = db
      .collection(`businesses/${input.businessId}/products`)
      .where('status', '==', 'active')
      .where('category', '==', input.category)
      .orderBy('normalizedName');
  }

  const snap = await query.limit(200).get();
  let products = snap.docs.map((d) => d.data() as Product);

  if (input.search) {
    const q = normalizeSearchTerm(input.search);
    products = products.filter(
      (p) =>
        p.normalizedName.includes(q) ||
        (p.barcode && p.barcode.toLowerCase().includes(q)) ||
        p.aliases.some((a) => normalizeSearchTerm(a).includes(q)),
    );
  }

  if (input.lowStockOnly) {
    products = products.filter((p) => p.stockQty <= p.reorderPoint);
  }

  let startIdx = 0;
  if (input.cursorId) {
    const idx = products.findIndex((p) => p.id === input.cursorId);
    if (idx >= 0) {
      startIdx = idx + 1;
    }
  }

  const slice = products.slice(startIdx, startIdx + input.limit);
  const nextCursorId =
    startIdx + input.limit < products.length ? (slice[slice.length - 1]?.id ?? null) : null;

  return { items: slice, nextCursorId };
}

export async function listProductMovements(
  db: Firestore,
  actor: AuthActor,
  rawInput: unknown,
): Promise<InventoryMovement[]> {
  const parsed = ListProductMovementsInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainHttpError('invalid-argument', parsed.error.message);
  }
  const input = parsed.data;
  await requireBusinessMember(db, input.businessId, actor.uid);

  const snap = await db
    .collection(`businesses/${input.businessId}/inventoryMovements`)
    .where('productId', '==', input.productId)
    .orderBy('createdAt', 'desc')
    .limit(input.limit)
    .get();

  return snap.docs.map((d) => d.data() as InventoryMovement);
}

export async function importProductsCsv(
  db: Firestore,
  actor: AuthActor,
  rawInput: unknown,
  now: Date = new Date(),
): Promise<{ importedCount: number }> {
  const parsed = ImportProductsCsvInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainHttpError('invalid-argument', parsed.error.message);
  }
  const input = parsed.data;
  const member = await requireBusinessMember(db, input.businessId, actor.uid);
  if (!canManageInventory(member.role)) {
    throw new DomainHttpError('permission-denied', 'Insufficient role to import products');
  }

  const nowIso = now.toISOString();
  const idemRef = db.doc(`idempotency/${actor.uid}_csv_${input.idempotencyKey}`);

  return db.runTransaction(async (tx) => {
    const idemSnap = await tx.get(idemRef);
    if (idemSnap.exists) {
      const existing = idemSnap.data() as { importedCount: number };
      return { importedCount: existing.importedCount };
    }

    const summaryRef = db.doc(`businesses/${input.businessId}/dashboardSummary/current`);
    const summarySnap = await tx.get(summaryRef);
    let lowStockAdded = 0;

    for (const row of input.rows) {
      const prodRef = db.collection(`businesses/${input.businessId}/products`).doc();
      const product = stripUndefined<Product>({
        id: prodRef.id,
        businessId: input.businessId,
        name: row.name,
        normalizedName: normalizeSearchTerm(row.name),
        aliases: row.aliases,
        barcode: row.barcode,
        category: row.category,
        baseUnit: row.baseUnit,
        unitConversions: [],
        purchaseCostMinor: row.purchaseCostMinor,
        sellingPriceMinor: row.sellingPriceMinor,
        taxRateBps: 0,
        currency: CURRENCY_CODE,
        stockQty: row.stockQty,
        reorderPoint: row.reorderPoint,
        trackExpiry: false,
        status: 'active',
        createdAt: nowIso,
        updatedAt: nowIso,
      });

      if (product.stockQty <= product.reorderPoint) {
        lowStockAdded += 1;
      }
      tx.set(prodRef, product);

      if (row.stockQty > 0) {
        const movRef = db.collection(`businesses/${input.businessId}/inventoryMovements`).doc();
        const movement: InventoryMovement = {
          id: movRef.id,
          businessId: input.businessId,
          productId: prodRef.id,
          productName: product.name,
          movementType: 'opening',
          quantity: row.stockQty,
          unit: product.baseUnit,
          baseUnit: product.baseUnit,
          baseQuantityDelta: row.stockQty,
          sourceType: 'csv_import',
          reason: 'CSV import opening stock',
          occurredAt: nowIso,
          createdBy: actor.uid,
          idempotencyKey: `${input.idempotencyKey}_${prodRef.id}`,
          createdAt: nowIso,
        };
        tx.set(movRef, movement);
      }
    }

    if (lowStockAdded > 0 && summarySnap.exists) {
      const currentLow = Number(summarySnap.data()?.lowStockCount ?? 0);
      tx.set(
        summaryRef,
        { lowStockCount: currentLow + lowStockAdded, updatedAt: nowIso },
        { merge: true },
      );
    }

    tx.set(idemRef, { importedCount: input.rows.length, createdAt: nowIso });
    writeAuditLogInTx(tx, db, {
      businessId: input.businessId,
      actorUid: actor.uid,
      action: 'inventory.csv_imported',
      targetType: 'business',
      targetId: input.businessId,
      metadata: { count: input.rows.length },
      nowIso,
    });

    return { importedCount: input.rows.length };
  });
}
