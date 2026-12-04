import type { Firestore } from 'firebase-admin/firestore';
import { canSetCustomerCreditLimit, normalizeSearchTerm, type Customer } from '@dukaan-niti/domain';
import { ListCustomersInputSchema, UpsertCustomerInputSchema } from '@dukaan-niti/validation';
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

export async function upsertCustomer(
  db: Firestore,
  actor: AuthActor,
  rawInput: unknown,
  now: Date = new Date(),
): Promise<Customer> {
  const parsed = UpsertCustomerInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainHttpError('invalid-argument', parsed.error.message);
  }
  const input = parsed.data;
  const member = await requireBusinessMember(db, input.businessId, actor.uid, [
    'business_owner',
    'business_admin',
    'manager',
    'cashier',
  ]);

  const nowIso = now.toISOString();
  const custRef = input.customerId
    ? db.doc(`businesses/${input.businessId}/customers/${input.customerId}`)
    : db.collection(`businesses/${input.businessId}/customers`).doc();

  return db.runTransaction(async (tx) => {
    const snap = await tx.get(custRef);
    if (input.customerId && !snap.exists) {
      throw new DomainHttpError('not-found', 'Customer not found');
    }
    const existing = snap.exists ? (snap.data() as Customer) : undefined;

    const requestedCreditChanged = existing
      ? input.creditLimitMinor !== existing.creditLimitMinor
      : input.creditLimitMinor > 0;
    if (requestedCreditChanged && !canSetCustomerCreditLimit(member.role)) {
      throw new DomainHttpError(
        'permission-denied',
        'Only owner, admin, or manager can set or modify customer credit limits',
      );
    }

    const customer = stripUndefined<Customer>({
      id: custRef.id,
      businessId: input.businessId,
      name: input.name,
      normalizedName: normalizeSearchTerm(input.name),
      phoneE164: input.phoneE164,
      preferredLanguage: input.preferredLanguage,
      communicationConsent: input.communicationConsent,
      creditLimitMinor: input.creditLimitMinor,
      // Server-derived balance projection is never modifiable via upsertCustomer
      balanceProjectionMinor: existing?.balanceProjectionMinor ?? 0,
      notes: input.notes,
      status: input.status,
      createdAt: existing?.createdAt ?? nowIso,
      updatedAt: nowIso,
    });

    tx.set(custRef, customer);
    writeAuditLogInTx(tx, db, {
      businessId: input.businessId,
      actorUid: actor.uid,
      action: existing ? 'customer.updated' : 'customer.created',
      targetType: 'customer',
      targetId: custRef.id,
      metadata: { consent: customer.communicationConsent },
      nowIso,
    });
    return customer;
  });
}

export async function listCustomers(
  db: Firestore,
  actor: AuthActor,
  rawInput: unknown,
): Promise<Customer[]> {
  const parsed = ListCustomersInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainHttpError('invalid-argument', parsed.error.message);
  }
  const input = parsed.data;
  await requireBusinessMember(db, input.businessId, actor.uid);

  const snap = await db
    .collection(`businesses/${input.businessId}/customers`)
    .where('status', '==', 'active')
    .orderBy('normalizedName')
    .limit(200)
    .get();

  let customers = snap.docs.map((d) => d.data() as Customer);
  if (input.search) {
    const q = normalizeSearchTerm(input.search);
    customers = customers.filter(
      (c) => c.normalizedName.includes(q) || (c.phoneE164 && c.phoneE164.includes(q)),
    );
  }
  return customers.slice(0, input.limit);
}
