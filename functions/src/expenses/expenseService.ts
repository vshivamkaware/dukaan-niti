import type { Firestore } from 'firebase-admin/firestore';
import {
  CURRENCY_CODE,
  type BusinessRole,
  type DashboardSummary,
  type Expense,
} from '@dukaan-niti/domain';
import {
  CreateExpenseInputSchema,
  ListExpensesInputSchema,
  VoidExpenseInputSchema,
} from '@dukaan-niti/validation';
import { writeAuditLogInTx } from '../lib/audit.js';
import { requireBusinessMember, type AuthActor } from '../lib/auth.js';
import { DomainHttpError } from '../lib/errors.js';

const EXPENSE_ROLES: readonly BusinessRole[] = ['business_owner', 'business_admin', 'manager'];

function stripUndefined<T extends object>(obj: T): T {
  const result: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) result[k] = v;
  }
  return result as T;
}

export async function createExpense(
  db: Firestore,
  actor: AuthActor,
  rawInput: unknown,
  now: Date = new Date(),
): Promise<Expense> {
  const parsed = CreateExpenseInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainHttpError('invalid-argument', parsed.error.message);
  }
  const input = parsed.data;
  const member = await requireBusinessMember(db, input.businessId, actor.uid);
  if (!EXPENSE_ROLES.includes(member.role)) {
    throw new DomainHttpError('permission-denied', 'Insufficient role to record expenses');
  }

  const nowIso = now.toISOString();
  const idemRef = db.doc(`idempotency/${actor.uid}_exp_${input.idempotencyKey}`);
  const summaryRef = db.doc(`businesses/${input.businessId}/dashboardSummary/current`);

  return db.runTransaction(async (tx) => {
    const [idemSnap, summarySnap] = await Promise.all([tx.get(idemRef), tx.get(summaryRef)]);
    if (idemSnap.exists) {
      const { expenseId } = idemSnap.data() as { expenseId: string };
      const existingSnap = await tx.get(
        db.doc(`businesses/${input.businessId}/expenses/${expenseId}`),
      );
      if (existingSnap.exists) {
        return existingSnap.data() as Expense;
      }
    }

    const expRef = db.collection(`businesses/${input.businessId}/expenses`).doc();
    const expense: Expense = stripUndefined({
      id: expRef.id,
      businessId: input.businessId,
      category: input.category,
      description: input.description,
      paidTo: input.paidTo,
      amountMinor: input.amountMinor,
      method: input.method,
      currency: CURRENCY_CODE,
      incurredAt: input.incurredAt ? `${input.incurredAt.slice(0, 10)}T12:00:00.000Z` : nowIso,
      status: 'active',
      idempotencyKey: input.idempotencyKey,
      createdBy: actor.uid,
      createdAt: nowIso,
    });

    tx.set(expRef, expense);
    tx.set(idemRef, { expenseId: expRef.id, createdAt: nowIso });

    if (summarySnap.exists) {
      const summary = summarySnap.data() as DashboardSummary;
      tx.set(
        summaryRef,
        {
          expensesMinor: (summary.expensesMinor ?? 0) + input.amountMinor,
          updatedAt: nowIso,
        },
        { merge: true },
      );
    }

    writeAuditLogInTx(tx, db, {
      businessId: input.businessId,
      actorUid: actor.uid,
      action: 'expense.created',
      targetType: 'expense',
      targetId: expRef.id,
      metadata: { category: input.category, amountMinor: input.amountMinor },
      nowIso,
    });

    return expense;
  });
}

export async function voidExpense(
  db: Firestore,
  actor: AuthActor,
  rawInput: unknown,
  now: Date = new Date(),
): Promise<Expense> {
  const parsed = VoidExpenseInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainHttpError('invalid-argument', parsed.error.message);
  }
  const input = parsed.data;
  const member = await requireBusinessMember(db, input.businessId, actor.uid);
  if (!EXPENSE_ROLES.includes(member.role)) {
    throw new DomainHttpError('permission-denied', 'Insufficient role to void expenses');
  }

  const nowIso = now.toISOString();
  const expRef = db.doc(`businesses/${input.businessId}/expenses/${input.expenseId}`);
  const summaryRef = db.doc(`businesses/${input.businessId}/dashboardSummary/current`);

  return db.runTransaction(async (tx) => {
    const [expSnap, summarySnap] = await Promise.all([tx.get(expRef), tx.get(summaryRef)]);
    if (!expSnap.exists) {
      throw new DomainHttpError('not-found', 'Expense record not found');
    }
    const existing = expSnap.data() as Expense;
    if (existing.status === 'voided') {
      return existing;
    }

    const updated: Expense = {
      ...existing,
      status: 'voided',
      voidedBy: actor.uid,
      voidReason: input.reason,
      voidedAt: nowIso,
    };
    tx.set(expRef, updated);

    if (summarySnap.exists) {
      const summary = summarySnap.data() as DashboardSummary;
      tx.set(
        summaryRef,
        {
          expensesMinor: Math.max(0, (summary.expensesMinor ?? 0) - existing.amountMinor),
          updatedAt: nowIso,
        },
        { merge: true },
      );
    }

    writeAuditLogInTx(tx, db, {
      businessId: input.businessId,
      actorUid: actor.uid,
      action: 'expense.voided',
      targetType: 'expense',
      targetId: existing.id,
      metadata: { reason: input.reason, amountMinor: existing.amountMinor },
      nowIso,
    });

    return updated;
  });
}

export async function listExpenses(
  db: Firestore,
  actor: AuthActor,
  rawInput: unknown,
): Promise<Expense[]> {
  const parsed = ListExpensesInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainHttpError('invalid-argument', parsed.error.message);
  }
  const input = parsed.data;
  const member = await requireBusinessMember(db, input.businessId, actor.uid);
  if (!EXPENSE_ROLES.includes(member.role)) {
    throw new DomainHttpError('permission-denied', 'Insufficient role to view expenses');
  }

  const snap = await db
    .collection(`businesses/${input.businessId}/expenses`)
    .orderBy('incurredAt', 'desc')
    .limit(input.limit)
    .get();
  return snap.docs.map((d) => d.data() as Expense);
}
