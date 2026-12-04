import type { Firestore } from 'firebase-admin/firestore';
import {
  computeCustomerBalanceFromEvents,
  CURRENCY_CODE,
  type Customer,
  type DashboardSummary,
  type LedgerEvent,
} from '@dukaan-niti/domain';
import {
  ListLedgerEventsInputSchema,
  ReconcileCustomerBalanceInputSchema,
  RecordCustomerPaymentInputSchema,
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

export async function recordCustomerPayment(
  db: Firestore,
  actor: AuthActor,
  rawInput: unknown,
  now: Date = new Date(),
): Promise<{ event: LedgerEvent; updatedBalanceMinor: number }> {
  const parsed = RecordCustomerPaymentInputSchema.safeParse(rawInput);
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
  const idemRef = db.doc(`idempotency/${actor.uid}_pay_${input.idempotencyKey}`);
  const custRef = db.doc(`businesses/${input.businessId}/customers/${input.customerId}`);
  const summaryRef = db.doc(`businesses/${input.businessId}/dashboardSummary/current`);

  return db.runTransaction(async (tx) => {
    const [idemSnap, custSnap, summarySnap] = await Promise.all([
      tx.get(idemRef),
      tx.get(custRef),
      tx.get(summaryRef),
    ]);

    if (!custSnap.exists) {
      throw new DomainHttpError('not-found', 'Customer not found');
    }
    const customer = custSnap.data() as Customer;

    if (idemSnap.exists) {
      const { eventId } = idemSnap.data() as { eventId: string };
      const evSnap = await tx.get(db.doc(`businesses/${input.businessId}/ledgerEvents/${eventId}`));
      if (evSnap.exists) {
        return {
          event: evSnap.data() as LedgerEvent,
          updatedBalanceMinor: customer.balanceProjectionMinor,
        };
      }
    }

    if (input.amountMinor > customer.balanceProjectionMinor) {
      throw new DomainHttpError(
        'failed-precondition',
        `Payment (${input.amountMinor} paise) exceeds outstanding balance (${customer.balanceProjectionMinor} paise)`,
      );
    }

    const nextBalance = customer.balanceProjectionMinor - input.amountMinor;
    const evRef = db.collection(`businesses/${input.businessId}/ledgerEvents`).doc();
    const event = stripUndefined<LedgerEvent>({
      id: evRef.id,
      businessId: input.businessId,
      customerId: customer.id,
      customerName: customer.name,
      eventType: 'payment_credit',
      sourceType: 'payment',
      sourceId: evRef.id,
      amountMinor: input.amountMinor,
      currency: CURRENCY_CODE,
      direction: 'credit',
      occurredAt: nowIso,
      recordedAt: nowIso,
      createdBy: actor.uid,
      idempotencyKey: input.idempotencyKey,
      reason: input.notes
        ? `${input.method.toUpperCase()}: ${input.notes}`
        : input.method.toUpperCase(),
    });

    tx.set(evRef, event);
    tx.set(custRef, { balanceProjectionMinor: nextBalance, updatedAt: nowIso }, { merge: true });

    if (summarySnap.exists) {
      const prev = summarySnap.data() as DashboardSummary;
      tx.set(
        summaryRef,
        {
          paymentsReceivedMinor: prev.paymentsReceivedMinor + input.amountMinor,
          outstandingReceivablesMinor: prev.outstandingReceivablesMinor - input.amountMinor,
          updatedAt: nowIso,
        },
        { merge: true },
      );
    }

    tx.set(idemRef, { eventId: evRef.id, createdAt: nowIso });
    writeAuditLogInTx(tx, db, {
      businessId: input.businessId,
      actorUid: actor.uid,
      action: 'khata.payment_recorded',
      targetType: 'customer',
      targetId: customer.id,
      metadata: { amountMinor: input.amountMinor, method: input.method },
      nowIso,
    });

    return { event, updatedBalanceMinor: nextBalance };
  });
}

export async function listLedgerEvents(
  db: Firestore,
  actor: AuthActor,
  rawInput: unknown,
): Promise<LedgerEvent[]> {
  const parsed = ListLedgerEventsInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainHttpError('invalid-argument', parsed.error.message);
  }
  const input = parsed.data;
  await requireBusinessMember(db, input.businessId, actor.uid);

  let q = db
    .collection(`businesses/${input.businessId}/ledgerEvents`)
    .orderBy('recordedAt', 'desc');
  if (input.customerId) {
    q = db
      .collection(`businesses/${input.businessId}/ledgerEvents`)
      .where('customerId', '==', input.customerId)
      .orderBy('recordedAt', 'desc');
  }

  const snap = await q.limit(input.limit).get();
  return snap.docs.map((d) => d.data() as LedgerEvent);
}

export async function reconcileCustomerBalance(
  db: Firestore,
  actor: AuthActor,
  rawInput: unknown,
): Promise<{
  customerId: string;
  projectedMinor: number;
  authoritativeMinor: number;
  inSync: boolean;
}> {
  const parsed = ReconcileCustomerBalanceInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainHttpError('invalid-argument', parsed.error.message);
  }
  const input = parsed.data;
  await requireBusinessMember(db, input.businessId, actor.uid);

  const [custSnap, eventsSnap] = await Promise.all([
    db.doc(`businesses/${input.businessId}/customers/${input.customerId}`).get(),
    db
      .collection(`businesses/${input.businessId}/ledgerEvents`)
      .where('customerId', '==', input.customerId)
      .get(),
  ]);

  if (!custSnap.exists) {
    throw new DomainHttpError('not-found', 'Customer not found');
  }
  const customer = custSnap.data() as Customer;
  const events = eventsSnap.docs.map((d) => d.data() as LedgerEvent);
  const authoritativeMinor = computeCustomerBalanceFromEvents(events);

  return {
    customerId: customer.id,
    projectedMinor: customer.balanceProjectionMinor,
    authoritativeMinor,
    inSync: customer.balanceProjectionMinor === authoritativeMinor,
  };
}
