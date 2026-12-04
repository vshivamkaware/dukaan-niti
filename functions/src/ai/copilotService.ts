import type { Firestore } from 'firebase-admin/firestore';
import {
  buildCopilotHumanSummary,
  canManageInventory,
  computeCopilotPayloadHash,
  computeSaleLineAmounts,
  formatInr,
  MUTATING_COPILOT_INTENTS,
  resolveProductBaseQuantity,
  type BusinessRole,
  type CopilotAction,
  type CopilotConversation,
  type CopilotIntent,
  type CopilotMessage,
  type CopilotProposedPayload,
  type Customer,
  type DashboardSummary,
  type Product,
  type Sale,
  type Supplier,
} from '@dukaan-niti/domain';
import {
  CancelCopilotActionInputSchema,
  ConfirmCopilotActionInputSchema,
  ListAiConversationsInputSchema,
  ProposeCopilotInputSchema,
  ReviseCopilotActionInputSchema,
} from '@dukaan-niti/validation';
import * as billScannerService from '../bill-scanner/billScannerService.js';
import * as inventoryService from '../inventory/inventoryService.js';
import * as ledgerService from '../ledger/ledgerService.js';
import { writeAuditLogInTx } from '../lib/audit.js';
import { requireBusinessMember, type AuthActor } from '../lib/auth.js';
import { DomainHttpError } from '../lib/errors.js';
import * as salesService from '../sales/salesService.js';
import { getServerAIProvider, type AIProvider } from './aiProvider.js';

export const DEFAULT_DAILY_AI_QUOTA = 200;
const ACTION_TTL_MS = 10 * 60_000;

function stripUndefined<T extends object>(obj: T): T {
  const result: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) result[k] = v;
  }
  return result as T;
}

function assertRoleAllowedForCopilotIntent(role: BusinessRole, intent: CopilotIntent): void {
  if (intent === 'stock_update' || intent === 'purchase_draft') {
    if (!canManageInventory(role)) {
      throw new DomainHttpError(
        'permission-denied',
        `Role ${role} is not permitted to confirm ${intent} actions`,
      );
    }
    return;
  }
  if (intent === 'sale' || intent === 'udhar' || intent === 'payment') {
    const allowed: BusinessRole[] = ['business_owner', 'business_admin', 'manager', 'cashier'];
    if (!allowed.includes(role)) {
      throw new DomainHttpError(
        'permission-denied',
        `Role ${role} is not permitted to confirm ${intent} actions`,
      );
    }
  }
}

async function consumeDailyAiQuota(
  db: Firestore,
  businessId: string,
  now: Date,
): Promise<{ used: number; limit: number }> {
  const dayKey = now.toISOString().slice(0, 10);
  const bizRef = db.doc(`businesses/${businessId}`);
  const usageRef = db.doc(`businesses/${businessId}/aiUsage/${dayKey}`);

  return db.runTransaction(async (tx) => {
    const [bizSnap, usageSnap] = await Promise.all([tx.get(bizRef), tx.get(usageRef)]);
    const configuredLimit = (bizSnap.data() as { dailyAiQuota?: number } | undefined)?.dailyAiQuota;
    const limit =
      typeof configuredLimit === 'number' && configuredLimit > 0
        ? configuredLimit
        : DEFAULT_DAILY_AI_QUOTA;
    const currentCount = usageSnap.exists
      ? ((usageSnap.data() as { count?: number }).count ?? 0)
      : 0;
    if (currentCount >= limit) {
      throw new DomainHttpError(
        'resource-exhausted',
        `Daily AI Copilot quota (${limit}) reached for this business.`,
      );
    }
    const nextCount = currentCount + 1;
    tx.set(
      usageRef,
      {
        dayKey,
        businessId,
        count: nextCount,
        limit,
        updatedAt: now.toISOString(),
      },
      { merge: true },
    );
    return { used: nextCount, limit };
  });
}

async function buildGroundedQueryReply(
  db: Firestore,
  businessId: string,
  intent: CopilotIntent,
  queryFilterTerm: string | undefined,
  products: Product[],
  customers: Customer[],
): Promise<{ reply: string; readOnlyData: Record<string, unknown> }> {
  if (intent === 'customer_lookup' || intent === 'pending_payment_query') {
    const filtered = queryFilterTerm
      ? customers.filter((c) => c.name.toLowerCase().includes(queryFilterTerm.toLowerCase()))
      : customers.filter((c) => c.balanceProjectionMinor > 0);
    const matches = (
      filtered.length > 0 ? filtered : customers.filter((c) => c.balanceProjectionMinor > 0)
    )
      .slice(0, 5)
      .map((c) => ({
        id: c.id,
        name: c.name,
        phone: c.phoneE164 ?? '',
        balanceMinor: c.balanceProjectionMinor,
      }));
    const totalPendingMinor = customers.reduce(
      (sum, c) => sum + Math.max(0, c.balanceProjectionMinor),
      0,
    );
    const lines = matches.map((m) => `${m.name}: ${formatInr(m.balanceMinor)}`);
    const reply =
      matches.length > 0
        ? `Pending khata balances (${formatInr(totalPendingMinor)} total): ${lines.join(' | ')}`
        : 'No pending customer balances found.';
    return { reply, readOnlyData: { totalPendingMinor, customers: matches } };
  }

  if (intent === 'stock_query') {
    const term = queryFilterTerm?.toLowerCase() ?? '';
    const matching = products.filter(
      (p) =>
        p.name.toLowerCase().includes(term) ||
        p.aliases.some((a) => term.includes(a.toLowerCase()) || a.toLowerCase().includes(term)),
    );
    const lowStock = products.filter((p) => p.stockQty <= p.reorderPoint);
    const list = (matching.length > 0 ? matching : lowStock.length > 0 ? lowStock : products).slice(
      0,
      5,
    );
    const reply =
      list.length > 0
        ? `Live stock: ${list.map((p) => `${p.name} = ${p.stockQty} ${p.baseUnit}`).join(' | ')}`
        : 'No matching products in catalog.';
    return {
      reply,
      readOnlyData: {
        products: list.map((p) => ({
          id: p.id,
          name: p.name,
          stockQty: p.stockQty,
          baseUnit: p.baseUnit,
          sellingPriceMinor: p.sellingPriceMinor,
        })),
      },
    };
  }

  // sales_summary
  const [summarySnap, salesSnap] = await Promise.all([
    db.doc(`businesses/${businessId}/dashboardSummary/current`).get(),
    db.collection(`businesses/${businessId}/sales`).orderBy('createdAt', 'desc').limit(20).get(),
  ]);
  const summary = summarySnap.exists ? (summarySnap.data() as DashboardSummary) : null;
  const recentPosted = salesSnap.docs
    .map((d) => d.data() as Sale)
    .filter((s) => s.status === 'posted');
  const recentTotalMinor = recentPosted.reduce((acc, s) => acc + s.grandTotalMinor, 0);
  const reply = `Summary — Today Sales: ${formatInr(summary?.todaySalesMinor ?? recentTotalMinor)}, Credit Given: ${formatInr(summary?.creditGivenMinor ?? 0)}, Payments Collected: ${formatInr(summary?.paymentsReceivedMinor ?? 0)} (${recentPosted.length} recent posted bill(s)).`;
  return {
    reply,
    readOnlyData: {
      todaySalesMinor: summary?.todaySalesMinor ?? recentTotalMinor,
      creditGivenMinor: summary?.creditGivenMinor ?? 0,
      paymentsReceivedMinor: summary?.paymentsReceivedMinor ?? 0,
      recentPostedCount: recentPosted.length,
    },
  };
}

export async function proposeOrAnswerCopilot(
  db: Firestore,
  actor: AuthActor,
  rawInput: unknown,
  aiProvider: AIProvider = getServerAIProvider(),
  now: Date = new Date(),
): Promise<{
  conversation: CopilotConversation;
  action: CopilotAction | null;
  quota: { used: number; limit: number };
  readOnlyData?: Record<string, unknown>;
}> {
  const parsedInput = ProposeCopilotInputSchema.safeParse(rawInput);
  if (!parsedInput.success) {
    throw new DomainHttpError('invalid-argument', parsedInput.error.message);
  }
  const input = parsedInput.data;
  const member = await requireBusinessMember(db, input.businessId, actor.uid);
  const quota = await consumeDailyAiQuota(db, input.businessId, now);

  const [prodSnap, custSnap, supSnap] = await Promise.all([
    db
      .collection(`businesses/${input.businessId}/products`)
      .where('status', '==', 'active')
      .limit(120)
      .get(),
    db
      .collection(`businesses/${input.businessId}/customers`)
      .where('status', '==', 'active')
      .limit(120)
      .get(),
    db
      .collection(`businesses/${input.businessId}/suppliers`)
      .where('status', '==', 'active')
      .limit(60)
      .get(),
  ]);

  const products = prodSnap.docs.map((d) => d.data() as Product);
  const customers = custSnap.docs.map((d) => d.data() as Customer);
  const suppliers = supSnap.docs.map((d) => d.data() as Supplier);

  const aiResult = await aiProvider.parseCopilotInput({
    utterance: input.utterance,
    language: input.language,
    mode: input.mode,
    catalogHints: products.map((p) => ({
      id: p.id,
      name: p.name,
      aliases: p.aliases,
      baseUnit: p.baseUnit,
      sellingPriceMinor: p.sellingPriceMinor,
      stockQty: p.stockQty,
    })),
    customerHints: customers.map((c) => ({
      id: c.id,
      name: c.name,
      phone: c.phoneE164 ?? '',
      currentBalanceMinor: c.balanceProjectionMinor,
    })),
    supplierHints: suppliers.map((s) => ({
      id: s.id,
      name: s.name,
    })),
  });

  const nowIso = now.toISOString();
  const expiresIso = new Date(now.getTime() + ACTION_TTL_MS).toISOString();
  const convRef = input.conversationId
    ? db.doc(`businesses/${input.businessId}/aiConversations/${input.conversationId}`)
    : db.collection(`businesses/${input.businessId}/aiConversations`).doc();

  let assistantText = aiResult.assistantReply;
  let readOnlyData: Record<string, unknown> | undefined;
  let actionToSave: CopilotAction | null = null;

  if (
    aiResult.intent === 'customer_lookup' ||
    aiResult.intent === 'stock_query' ||
    aiResult.intent === 'sales_summary' ||
    aiResult.intent === 'pending_payment_query'
  ) {
    const grounded = await buildGroundedQueryReply(
      db,
      input.businessId,
      aiResult.intent,
      aiResult.queryFilterTerm,
      products,
      customers,
    );
    assistantText = grounded.reply;
    readOnlyData = grounded.readOnlyData;
  } else if (MUTATING_COPILOT_INTENTS.includes(aiResult.intent) && aiResult.payload) {
    // Check role early so an inventory-blocked cashier sees an explicit denial rather than an invalid draft
    assertRoleAllowedForCopilotIntent(member.role, aiResult.intent);

    const payloadHash = computeCopilotPayloadHash(aiResult.payload);
    const actRef = db.collection(`businesses/${input.businessId}/aiActions`).doc();
    const draftAction: CopilotAction = stripUndefined({
      id: actRef.id,
      businessId: input.businessId,
      conversationId: convRef.id,
      intent: aiResult.intent,
      status: 'pending_confirmation' as const,
      confidence: aiResult.confidence,
      warnings: aiResult.warnings,
      humanSummary: buildCopilotHumanSummary(aiResult.payload, input.language),
      payload: aiResult.payload,
      payloadHash,
      createdByUid: actor.uid,
      createdAt: nowIso,
      updatedAt: nowIso,
      expiresAt: expiresIso,
    });
    actionToSave = draftAction;
  }

  const savedConversation = await db.runTransaction(async (tx) => {
    const convSnap = await tx.get(convRef);
    const existingConv = convSnap.exists ? (convSnap.data() as CopilotConversation) : null;
    const prevMessages = existingConv?.messages ?? [];

    const userMsg: CopilotMessage = {
      id: `msg_${now.getTime()}_u`,
      role: 'user',
      text: input.utterance,
      mode: input.mode,
      language: input.language,
      createdByUid: actor.uid,
      createdAt: nowIso,
    };
    const assistantMsg: CopilotMessage = stripUndefined({
      id: `msg_${now.getTime()}_a`,
      role: 'assistant',
      text: assistantText,
      mode: input.mode,
      language: input.language,
      intent: aiResult.intent,
      actionId: actionToSave?.id,
      createdByUid: actor.uid,
      createdAt: nowIso,
    });

    const nextConversation: CopilotConversation = {
      id: convRef.id,
      businessId: input.businessId,
      title: existingConv?.title ?? input.utterance.slice(0, 60),
      language: input.language,
      messages: [...prevMessages.slice(-28), userMsg, assistantMsg],
      createdByUid: existingConv?.createdByUid ?? actor.uid,
      createdAt: existingConv?.createdAt ?? nowIso,
      updatedAt: nowIso,
    };

    tx.set(convRef, nextConversation);
    if (actionToSave) {
      tx.set(db.doc(`businesses/${input.businessId}/aiActions/${actionToSave.id}`), actionToSave);
    }

    writeAuditLogInTx(tx, db, {
      businessId: input.businessId,
      actorUid: actor.uid,
      action: actionToSave ? 'copilot.action_proposed' : 'copilot.query_answered',
      targetType: actionToSave ? 'aiAction' : 'aiConversation',
      targetId: actionToSave ? actionToSave.id : convRef.id,
      metadata: {
        intent: aiResult.intent,
        mode: input.mode,
        confidence: aiResult.confidence,
      },
      nowIso,
    });

    return nextConversation;
  });

  return {
    conversation: savedConversation,
    action: actionToSave,
    quota,
    readOnlyData,
  };
}

export async function reviseCopilotAction(
  db: Firestore,
  actor: AuthActor,
  rawInput: unknown,
  now: Date = new Date(),
): Promise<CopilotAction> {
  const parsed = ReviseCopilotActionInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainHttpError('invalid-argument', parsed.error.message);
  }
  const input = parsed.data;
  const member = await requireBusinessMember(db, input.businessId, actor.uid);

  const actRef = db.doc(`businesses/${input.businessId}/aiActions/${input.actionId}`);
  const nowIso = now.toISOString();

  return db.runTransaction(async (tx) => {
    const actSnap = await tx.get(actRef);
    if (!actSnap.exists) {
      throw new DomainHttpError('not-found', 'AI draft action not found');
    }
    const existing = actSnap.data() as CopilotAction;
    if (existing.createdByUid !== actor.uid) {
      throw new DomainHttpError('permission-denied', 'Only the creator can revise this AI draft');
    }
    if (existing.status !== 'pending_confirmation') {
      throw new DomainHttpError(
        'failed-precondition',
        `Cannot revise action in status ${existing.status}`,
      );
    }
    if (existing.payload.kind !== input.payload.kind) {
      throw new DomainHttpError(
        'invalid-argument',
        'Cannot change action intent kind during revision',
      );
    }
    assertRoleAllowedForCopilotIntent(member.role, existing.intent);

    const updatedHash = computeCopilotPayloadHash(input.payload);
    const updated: CopilotAction = {
      ...existing,
      payload: input.payload,
      payloadHash: updatedHash,
      humanSummary: buildCopilotHumanSummary(input.payload, 'en'),
      updatedAt: nowIso,
      expiresAt: new Date(now.getTime() + ACTION_TTL_MS).toISOString(),
    };
    tx.set(actRef, updated);
    return updated;
  });
}

async function computeAuthoritativeSaleTotalMinor(
  db: Firestore,
  businessId: string,
  lines: Array<{ productId: string; quantity: number; unit: Product['baseUnit'] }>,
): Promise<number> {
  let grandTotalMinor = 0;
  for (const line of lines) {
    const snap = await db.doc(`businesses/${businessId}/products/${line.productId}`).get();
    if (!snap.exists) {
      throw new DomainHttpError('not-found', `Product ${line.productId} not found`);
    }
    const product = snap.data() as Product;
    const baseQuantity = resolveProductBaseQuantity(product, line.quantity, line.unit);
    const amounts = computeSaleLineAmounts({
      baseQuantity,
      unitPriceMinor: product.sellingPriceMinor,
      purchaseCostMinor: product.purchaseCostMinor,
      taxRateBps: product.taxRateBps,
    });
    grandTotalMinor += amounts.lineTotalMinor;
  }
  return grandTotalMinor;
}

export async function confirmCopilotAction(
  db: Firestore,
  actor: AuthActor,
  rawInput: unknown,
  now: Date = new Date(),
): Promise<CopilotAction> {
  const parsed = ConfirmCopilotActionInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainHttpError('invalid-argument', parsed.error.message);
  }
  const input = parsed.data;
  const member = await requireBusinessMember(db, input.businessId, actor.uid);

  const actRef = db.doc(`businesses/${input.businessId}/aiActions/${input.actionId}`);
  const nowIso = now.toISOString();

  // Phase 1: Atomic verification + lock inside transaction
  const lockOutcome = await db.runTransaction(async (tx) => {
    const actSnap = await tx.get(actRef);
    if (!actSnap.exists) {
      throw new DomainHttpError('not-found', 'AI action draft not found');
    }
    const action = actSnap.data() as CopilotAction;

    if (action.status === 'confirmed') {
      if (action.idempotencyKey === input.idempotencyKey) {
        return { alreadyConfirmed: true as const, action };
      }
      throw new DomainHttpError('failed-precondition', 'AI action was already confirmed');
    }
    if (action.status !== 'pending_confirmation') {
      throw new DomainHttpError(
        'failed-precondition',
        `AI action cannot be confirmed from status ${action.status}`,
      );
    }
    if (action.createdByUid !== actor.uid) {
      throw new DomainHttpError(
        'permission-denied',
        'Only the merchant user who created this AI draft can confirm it',
      );
    }
    assertRoleAllowedForCopilotIntent(member.role, action.intent);

    if (new Date(action.expiresAt).getTime() <= now.getTime()) {
      tx.set(actRef, { ...action, status: 'expired', updatedAt: nowIso });
      throw new DomainHttpError(
        'failed-precondition',
        'AI confirmation draft expired; please ask Copilot again.',
      );
    }

    const actualHash = computeCopilotPayloadHash(action.payload);
    if (actualHash !== input.expectedPayloadHash || actualHash !== action.payloadHash) {
      throw new DomainHttpError(
        'failed-precondition',
        'Confirmation rejected: payload hash mismatch detected.',
      );
    }

    tx.set(actRef, {
      ...action,
      status: 'executing',
      idempotencyKey: input.idempotencyKey,
      updatedAt: nowIso,
    });
    return { alreadyConfirmed: false as const, action };
  });

  if (lockOutcome.alreadyConfirmed) {
    return lockOutcome.action;
  }

  const lockedAction = lockOutcome.action;
  const derivedKey = `cop_${lockedAction.id}_${input.idempotencyKey}`.slice(0, 128);

  let executedRefId = '';
  let executionMessage = '';

  try {
    const p: CopilotProposedPayload = lockedAction.payload;
    if (p.kind === 'sale') {
      const grandTotalMinor = await computeAuthoritativeSaleTotalMinor(
        db,
        input.businessId,
        p.lines,
      );
      const { sale } = await salesService.createSale(
        db,
        actor,
        {
          businessId: input.businessId,
          customerId: p.customerId,
          items: p.lines.map((l) => ({
            productId: l.productId,
            quantity: l.quantity,
            unit: l.unit,
          })),
          discountMinor: 0,
          tenders: [{ method: p.paymentMethod, amountMinor: grandTotalMinor }],
          idempotencyKey: derivedKey,
        },
        now,
      );
      executedRefId = sale.id;
      executionMessage = `Posted sale ${sale.receiptNumber} (${formatInr(sale.grandTotalMinor)})`;
    } else if (p.kind === 'udhar') {
      const grandTotalMinor = await computeAuthoritativeSaleTotalMinor(
        db,
        input.businessId,
        p.lines,
      );
      const { sale } = await salesService.createSale(
        db,
        actor,
        {
          businessId: input.businessId,
          customerId: p.customerId,
          items: p.lines.map((l) => ({
            productId: l.productId,
            quantity: l.quantity,
            unit: l.unit,
          })),
          discountMinor: 0,
          tenders: [{ method: 'credit', amountMinor: grandTotalMinor }],
          idempotencyKey: derivedKey,
        },
        now,
      );
      executedRefId = sale.id;
      executionMessage = `Posted udhar sale ${sale.receiptNumber} (${formatInr(sale.grandTotalMinor)}) to ${p.customerName}`;
    } else if (p.kind === 'payment') {
      const { event, updatedBalanceMinor } = await ledgerService.recordCustomerPayment(
        db,
        actor,
        {
          businessId: input.businessId,
          customerId: p.customerId,
          amountMinor: p.amountMinor,
          method: p.method,
          notes: p.note ?? 'Confirmed via AI Copilot',
          idempotencyKey: derivedKey,
        },
        now,
      );
      executedRefId = event.id;
      executionMessage = `Recorded payment ${formatInr(p.amountMinor)}; updated balance ${formatInr(updatedBalanceMinor)}`;
    } else if (p.kind === 'stock_update') {
      const { movement } = await inventoryService.adjustStock(
        db,
        actor,
        {
          businessId: input.businessId,
          productId: p.productId,
          direction: p.deltaQty > 0 ? 'adjustment_in' : 'adjustment_out',
          quantity: Math.abs(p.deltaQty),
          unit: p.unit,
          reason: `${p.reason} (Copilot confirmed)`,
          idempotencyKey: derivedKey,
        },
        now,
      );
      executedRefId = movement.id;
      executionMessage = `Adjusted stock for ${p.productName} by ${p.deltaQty > 0 ? `+${p.deltaQty}` : p.deltaQty} ${p.unit}`;
    } else {
      const bill = await billScannerService.scanSupplierBill(
        db,
        actor,
        {
          businessId: input.businessId,
          rawBillText: p.rawBillText,
          mimeType: 'text/plain',
        },
        getServerAIProvider(),
        now,
      );
      executedRefId = bill.id;
      executionMessage = `Created pending supplier bill draft (${bill.supplierName}) for Margin Guard review`;
    }
  } catch (err) {
    // Roll back executing lock on domain error (e.g. insufficient stock) so user can revise or cancel
    await actRef.set(
      {
        status: 'pending_confirmation',
        updatedAt: new Date().toISOString(),
      },
      { merge: true },
    );
    throw err;
  }

  const confirmedAction: CopilotAction = await db.runTransaction(async (tx) => {
    const done: CopilotAction = {
      ...lockedAction,
      status: 'confirmed',
      idempotencyKey: input.idempotencyKey,
      executedRefId,
      executionMessage,
      confirmedAt: nowIso,
      updatedAt: nowIso,
    };
    tx.set(actRef, done);
    writeAuditLogInTx(tx, db, {
      businessId: input.businessId,
      actorUid: actor.uid,
      action: 'copilot.action_confirmed',
      targetType: 'aiAction',
      targetId: lockedAction.id,
      metadata: {
        intent: lockedAction.intent,
        executedRefId,
        executionMessage,
      },
      nowIso,
    });
    return done;
  });

  return confirmedAction;
}

export async function cancelCopilotAction(
  db: Firestore,
  actor: AuthActor,
  rawInput: unknown,
  now: Date = new Date(),
): Promise<CopilotAction> {
  const parsed = CancelCopilotActionInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainHttpError('invalid-argument', parsed.error.message);
  }
  const input = parsed.data;
  await requireBusinessMember(db, input.businessId, actor.uid);

  const actRef = db.doc(`businesses/${input.businessId}/aiActions/${input.actionId}`);
  const nowIso = now.toISOString();

  return db.runTransaction(async (tx) => {
    const actSnap = await tx.get(actRef);
    if (!actSnap.exists) {
      throw new DomainHttpError('not-found', 'AI action draft not found');
    }
    const existing = actSnap.data() as CopilotAction;
    if (existing.createdByUid !== actor.uid) {
      throw new DomainHttpError('permission-denied', 'Only creator can cancel this draft');
    }
    if (existing.status === 'cancelled') {
      return existing;
    }
    if (existing.status !== 'pending_confirmation') {
      throw new DomainHttpError(
        'failed-precondition',
        `Cannot cancel action in status ${existing.status}`,
      );
    }
    const cancelled: CopilotAction = {
      ...existing,
      status: 'cancelled',
      cancelledAt: nowIso,
      updatedAt: nowIso,
    };
    tx.set(actRef, cancelled);
    writeAuditLogInTx(tx, db, {
      businessId: input.businessId,
      actorUid: actor.uid,
      action: 'copilot.action_cancelled',
      targetType: 'aiAction',
      targetId: existing.id,
      metadata: { reason: input.reason ?? 'merchant_cancelled' },
      nowIso,
    });
    return cancelled;
  });
}

export async function listAiConversations(
  db: Firestore,
  actor: AuthActor,
  rawInput: unknown,
): Promise<{ conversations: CopilotConversation[]; pendingActions: CopilotAction[] }> {
  const parsed = ListAiConversationsInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainHttpError('invalid-argument', parsed.error.message);
  }
  const input = parsed.data;
  await requireBusinessMember(db, input.businessId, actor.uid);

  const [convSnap, actionsSnap] = await Promise.all([
    db
      .collection(`businesses/${input.businessId}/aiConversations`)
      .orderBy('updatedAt', 'desc')
      .limit(input.limit)
      .get(),
    db
      .collection(`businesses/${input.businessId}/aiActions`)
      .where('status', '==', 'pending_confirmation')
      .orderBy('createdAt', 'desc')
      .limit(20)
      .get(),
  ]);

  return {
    conversations: convSnap.docs.map((d) => d.data() as CopilotConversation),
    pendingActions: actionsSnap.docs.map((d) => d.data() as CopilotAction),
  };
}
