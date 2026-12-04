import type { Firestore } from 'firebase-admin/firestore';
import {
  formatInr,
  type BusinessNotification,
  type Customer,
  type Product,
  type PushTokenRegistration,
  type SupplierBill,
} from '@dukaan-niti/domain';
import {
  ListNotificationsInputSchema,
  MarkNotificationReadInputSchema,
  RegisterPushTokenInputSchema,
} from '@dukaan-niti/validation';
import { requireBusinessMember, type AuthActor } from '../lib/auth.js';
import { DomainHttpError } from '../lib/errors.js';

export async function registerPushToken(
  db: Firestore,
  actor: AuthActor,
  rawInput: unknown,
  now: Date = new Date(),
): Promise<PushTokenRegistration> {
  const parsed = RegisterPushTokenInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainHttpError('invalid-argument', parsed.error.message);
  }
  const input = parsed.data;
  const nowIso = now.toISOString();
  const tokenId = `${input.platform}_${input.token.slice(-16).replace(/[^A-Za-z0-9_-]/g, '_')}`;
  const docRef = db.doc(`users/${actor.uid}/pushTokens/${tokenId}`);
  const reg: PushTokenRegistration = {
    id: tokenId,
    uid: actor.uid,
    platform: input.platform,
    token: input.token,
    updatedAt: nowIso,
  };
  await docRef.set(reg);
  return reg;
}

export async function listBusinessNotifications(
  db: Firestore,
  actor: AuthActor,
  rawInput: unknown,
  now: Date = new Date(),
): Promise<BusinessNotification[]> {
  const parsed = ListNotificationsInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainHttpError('invalid-argument', parsed.error.message);
  }
  const input = parsed.data;
  await requireBusinessMember(db, input.businessId, actor.uid);

  const nowIso = now.toISOString();
  const [storedSnap, prodSnap, custSnap, billsSnap] = await Promise.all([
    db
      .collection(`businesses/${input.businessId}/notifications`)
      .orderBy('createdAt', 'desc')
      .limit(input.limit)
      .get(),
    db
      .collection(`businesses/${input.businessId}/products`)
      .where('status', '==', 'active')
      .limit(100)
      .get(),
    db
      .collection(`businesses/${input.businessId}/customers`)
      .where('status', '==', 'active')
      .limit(100)
      .get(),
    db
      .collection(`businesses/${input.businessId}/supplierBills`)
      .where('reviewStatus', '==', 'pending_review')
      .limit(10)
      .get(),
  ]);

  const stored = storedSnap.docs.map((d) => d.data() as BusinessNotification);
  const dynamicAlerts: BusinessNotification[] = [];

  for (const docSnap of prodSnap.docs) {
    const p = docSnap.data() as Product;
    if (p.stockQty <= p.reorderPoint) {
      dynamicAlerts.push({
        id: `dyn_low_${p.id}`,
        businessId: input.businessId,
        type: 'low_stock',
        title: `Low stock: ${p.name}`,
        body: `Remaining ${p.stockQty} ${p.baseUnit} (reorder at ${p.reorderPoint} ${p.baseUnit}).`,
        severity: p.stockQty <= 0 ? 'danger' : 'warning',
        read: false,
        createdAt: nowIso,
        ephemeral: true,
      });
    }
  }

  for (const docSnap of billsSnap.docs) {
    const bill = docSnap.data() as SupplierBill;
    const alertCount = bill.items.reduce(
      (sum, item) => sum + (item.marginEvaluation?.alerts.length ?? 0),
      0,
    );
    if (alertCount > 0) {
      dynamicAlerts.push({
        id: `dyn_bill_${bill.id}`,
        businessId: input.businessId,
        type: 'supplier_alert',
        title: `Margin Guard alert: ${bill.supplierName}`,
        body: `${alertCount} cost/margin alert(s) awaiting review.`,
        severity: 'warning',
        read: false,
        createdAt: bill.createdAt,
        ephemeral: true,
      });
    }
  }

  for (const docSnap of custSnap.docs) {
    const c = docSnap.data() as Customer;
    if (c.creditLimitMinor > 0 && c.balanceProjectionMinor >= c.creditLimitMinor * 0.9) {
      dynamicAlerts.push({
        id: `dyn_khata_${c.id}`,
        businessId: input.businessId,
        type: 'overdue_khata',
        title: `Khata near limit: ${c.name}`,
        body: `Due ${formatInr(c.balanceProjectionMinor)} of ${formatInr(c.creditLimitMinor)} limit.`,
        severity: c.balanceProjectionMinor > c.creditLimitMinor ? 'danger' : 'warning',
        read: false,
        createdAt: c.updatedAt,
        ephemeral: true,
      });
    }
  }

  return [...dynamicAlerts, ...stored].slice(0, input.limit);
}

export async function markNotificationRead(
  db: Firestore,
  actor: AuthActor,
  rawInput: unknown,
): Promise<{ id: string; read: boolean }> {
  const parsed = MarkNotificationReadInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainHttpError('invalid-argument', parsed.error.message);
  }
  const input = parsed.data;
  await requireBusinessMember(db, input.businessId, actor.uid);

  const notifRef = db.doc(`businesses/${input.businessId}/notifications/${input.notificationId}`);
  const snap = await notifRef.get();
  if (!snap.exists) {
    return { id: input.notificationId, read: true };
  }
  await notifRef.set({ read: true }, { merge: true });
  return { id: input.notificationId, read: true };
}
