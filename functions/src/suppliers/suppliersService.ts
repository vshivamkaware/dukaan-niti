import type { Firestore } from 'firebase-admin/firestore';
import { canManageInventory, normalizeSearchTerm, type Supplier } from '@dukaan-niti/domain';
import { ListSuppliersInputSchema, UpsertSupplierInputSchema } from '@dukaan-niti/validation';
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
