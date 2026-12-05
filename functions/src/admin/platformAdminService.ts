import type { Firestore } from 'firebase-admin/firestore';
import type {
  Business,
  PlatformAuditRecord,
  PlatformRoleRecord,
  PlatformTenantSummary,
} from '@dukaan-niti/domain';
import {
  AdminListAuditLogsInputSchema,
  AdminListTenantsInputSchema,
  AdminUpdateTenantConfigInputSchema,
} from '@dukaan-niti/validation';
import { requirePlatformRole, type AuthActor } from '../lib/auth.js';
import { DomainHttpError } from '../lib/errors.js';

export async function getPlatformOperatorContext(
  db: Firestore,
  actor: AuthActor,
): Promise<{ operator: PlatformRoleRecord }> {
  const operator = await requirePlatformRole(db, actor.uid);
  return { operator };
}

export async function adminListTenants(
  db: Firestore,
  actor: AuthActor,
  rawInput: unknown,
): Promise<PlatformTenantSummary[]> {
  const parsed = AdminListTenantsInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainHttpError('invalid-argument', parsed.error.message);
  }
  await requirePlatformRole(db, actor.uid, ['platform_owner', 'platform_admin', 'support_agent']);

  const snap = await db
    .collection('businesses')
    .orderBy('createdAt', 'desc')
    .limit(parsed.data.limit)
    .get();

  return snap.docs.map((d) => {
    const b = d.data() as Business & { dailyAiQuota?: number; suspended?: boolean };
    return {
      id: b.id,
      name: b.name,
      city: b.city,
      state: b.state,
      businessType: b.businessType,
      defaultLanguage: b.defaultLanguage,
      isDemo: Boolean(b.isDemo),
      dailyAiQuota: typeof b.dailyAiQuota === 'number' ? b.dailyAiQuota : 200,
      suspended: Boolean(b.suspended),
      createdAt: b.createdAt,
    };
  });
}

export async function adminUpdateTenantConfig(
  db: Firestore,
  actor: AuthActor,
  rawInput: unknown,
  now: Date = new Date(),
): Promise<PlatformTenantSummary> {
  const parsed = AdminUpdateTenantConfigInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainHttpError('invalid-argument', parsed.error.message);
  }
  const input = parsed.data;
  const operator = await requirePlatformRole(db, actor.uid, ['platform_owner', 'platform_admin']);

  const nowIso = now.toISOString();
  const bizRef = db.doc(`businesses/${input.businessId}`);

  return db.runTransaction(async (tx) => {
    const bizSnap = await tx.get(bizRef);
    if (!bizSnap.exists) {
      throw new DomainHttpError('not-found', 'Business tenant not found');
    }
    const existing = bizSnap.data() as Business & {
      dailyAiQuota?: number;
      suspended?: boolean;
    };

    const nextQuota =
      input.dailyAiQuota !== undefined
        ? input.dailyAiQuota
        : typeof existing.dailyAiQuota === 'number'
          ? existing.dailyAiQuota
          : 200;
    const nextSuspended =
      input.suspended !== undefined ? input.suspended : Boolean(existing.suspended);

    tx.set(
      bizRef,
      {
        dailyAiQuota: nextQuota,
        suspended: nextSuspended,
        updatedAt: nowIso,
      },
      { merge: true },
    );

    const logRef = db.collection('platformAuditLogs').doc();
    const auditRecord: PlatformAuditRecord = {
      id: logRef.id,
      actorUid: actor.uid,
      actorRole: operator.role,
      action: 'platform.tenant_config_updated',
      targetBusinessId: existing.id,
      metadata: {
        dailyAiQuota: nextQuota,
        suspended: nextSuspended,
        reason: input.reason,
      },
      createdAt: nowIso,
    };
    tx.set(logRef, auditRecord);

    return {
      id: existing.id,
      name: existing.name,
      city: existing.city,
      state: existing.state,
      businessType: existing.businessType,
      defaultLanguage: existing.defaultLanguage,
      isDemo: Boolean(existing.isDemo),
      dailyAiQuota: nextQuota,
      suspended: nextSuspended,
      createdAt: existing.createdAt,
    };
  });
}

export async function adminListAuditLogs(
  db: Firestore,
  actor: AuthActor,
  rawInput: unknown,
): Promise<PlatformAuditRecord[]> {
  const parsed = AdminListAuditLogsInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainHttpError('invalid-argument', parsed.error.message);
  }
  await requirePlatformRole(db, actor.uid, ['platform_owner', 'platform_admin', 'support_agent']);

  const snap = await db
    .collection('platformAuditLogs')
    .orderBy('createdAt', 'desc')
    .limit(parsed.data.limit)
    .get();
  return snap.docs.map((d) => d.data() as PlatformAuditRecord);
}

/**
 * Local Firebase Emulator convenience only: grants `platform_owner` to the authenticated emulator user.
 * Strictly rejected outside Firebase Emulators so production remains fail-closed.
 */
export async function bootstrapEmulatorOperator(
  db: Firestore,
  actor: AuthActor,
  now: Date = new Date(),
): Promise<{ operator: PlatformRoleRecord }> {
  if (process.env.FUNCTIONS_EMULATOR !== 'true') {
    throw new DomainHttpError(
      'permission-denied',
      'Emulator operator bootstrap is disabled outside local Firebase Emulators.',
    );
  }
  const nowIso = now.toISOString();
  const ref = db.doc(`platformRoles/${actor.uid}`);
  const existing = await ref.get();
  if (existing.exists) {
    return { operator: existing.data() as PlatformRoleRecord };
  }
  const record: PlatformRoleRecord = {
    uid: actor.uid,
    role: 'platform_owner',
    status: 'active',
    displayName: actor.displayName ?? 'Emulator Platform Owner',
    updatedAt: nowIso,
  };
  await ref.set(record);
  return { operator: record };
}
