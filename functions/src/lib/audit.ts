import type { Firestore, Transaction } from 'firebase-admin/firestore';

export interface AuditLogInput {
  businessId: string;
  actorUid: string;
  action: string;
  targetType: string;
  targetId: string;
  metadata?: Record<string, unknown>;
  nowIso: string;
}

export function writeAuditLogInTx(tx: Transaction, db: Firestore, input: AuditLogInput): void {
  const ref = db.collection(`businesses/${input.businessId}/auditLogs`).doc();
  tx.set(ref, {
    id: ref.id,
    businessId: input.businessId,
    actorUid: input.actorUid,
    action: input.action,
    targetType: input.targetType,
    targetId: input.targetId,
    metadata: input.metadata ?? {},
    createdAt: input.nowIso,
  });
}
