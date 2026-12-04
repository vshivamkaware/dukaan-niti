import type { Firestore } from 'firebase-admin/firestore';
import {
  buildLocalizedCampaignMessage,
  buildWhatsAppShareUrl,
  filterEligibleCampaignRecipients,
  type Business,
  type BusinessRole,
  type Customer,
  type MarketingCampaign,
} from '@dukaan-niti/domain';
import {
  CreateCampaignDraftInputSchema,
  ListCampaignDraftsInputSchema,
  MarkCampaignRecipientSharedInputSchema,
} from '@dukaan-niti/validation';
import { writeAuditLogInTx } from '../lib/audit.js';
import { requireBusinessMember, type AuthActor } from '../lib/auth.js';
import { DomainHttpError } from '../lib/errors.js';

const MARKETING_ROLES: readonly BusinessRole[] = ['business_owner', 'business_admin', 'manager'];

function stripUndefined<T extends object>(obj: T): T {
  const result: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) result[k] = v;
  }
  return result as T;
}

export async function createCampaignDraft(
  db: Firestore,
  actor: AuthActor,
  rawInput: unknown,
  now: Date = new Date(),
): Promise<MarketingCampaign> {
  const parsed = CreateCampaignDraftInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainHttpError('invalid-argument', parsed.error.message);
  }
  const input = parsed.data;
  const member = await requireBusinessMember(db, input.businessId, actor.uid);
  if (!MARKETING_ROLES.includes(member.role)) {
    throw new DomainHttpError(
      'permission-denied',
      'Insufficient role to generate customer marketing drafts',
    );
  }

  const nowIso = now.toISOString();
  const idemRef = db.doc(`idempotency/${actor.uid}_cmp_${input.idempotencyKey}`);
  const bizRef = db.doc(`businesses/${input.businessId}`);

  const custSnap = await db
    .collection(`businesses/${input.businessId}/customers`)
    .where('status', '==', 'active')
    .limit(200)
    .get();
  const customers = custSnap.docs.map(
    (d) => d.data() as Customer & { lastMarketingDraftAt?: string },
  );

  return db.runTransaction(async (tx) => {
    const [idemSnap, bizSnap] = await Promise.all([tx.get(idemRef), tx.get(bizRef)]);
    if (idemSnap.exists) {
      const { campaignId } = idemSnap.data() as { campaignId: string };
      const existingSnap = await tx.get(
        db.doc(`businesses/${input.businessId}/marketingCampaigns/${campaignId}`),
      );
      if (existingSnap.exists) {
        return existingSnap.data() as MarketingCampaign;
      }
    }

    const shopName = bizSnap.exists ? (bizSnap.data() as Business).name : 'Dukaan-Niti Shop';
    const filtered = filterEligibleCampaignRecipients({
      customers,
      goal: input.goal,
      now,
      cooldownHours: input.cooldownHours,
    });

    const recipients = filtered.eligible.map((c) => {
      const messageText = buildLocalizedCampaignMessage({
        shopName,
        customerName: c.name,
        language: input.language,
        goal: input.goal,
        offerHeadline: input.offerHeadline,
        balanceMinor: c.balanceProjectionMinor,
      });
      return stripUndefined({
        customerId: c.id,
        customerName: c.name,
        phoneE164: c.phoneE164,
        language: input.language,
        balanceMinor: c.balanceProjectionMinor,
        messageText,
        whatsappUrl: buildWhatsAppShareUrl(c.phoneE164, messageText),
      });
    });

    const cmpRef = db.collection(`businesses/${input.businessId}/marketingCampaigns`).doc();
    const campaign: MarketingCampaign = {
      id: cmpRef.id,
      businessId: input.businessId,
      title: input.title,
      goal: input.goal,
      language: input.language,
      offerHeadline: input.offerHeadline,
      status: 'draft',
      recipients,
      eligibleCount: recipients.length,
      skippedNoConsentCount: filtered.skippedNoConsentCount,
      skippedCooldownCount: filtered.skippedCooldownCount,
      cooldownHours: input.cooldownHours,
      createdBy: actor.uid,
      idempotencyKey: input.idempotencyKey,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    tx.set(cmpRef, campaign);
    tx.set(idemRef, { campaignId: cmpRef.id, createdAt: nowIso });
    writeAuditLogInTx(tx, db, {
      businessId: input.businessId,
      actorUid: actor.uid,
      action: 'marketing.campaign_draft_created',
      targetType: 'marketingCampaign',
      targetId: cmpRef.id,
      metadata: {
        goal: input.goal,
        eligibleCount: campaign.eligibleCount,
        skippedNoConsentCount: campaign.skippedNoConsentCount,
        skippedCooldownCount: campaign.skippedCooldownCount,
      },
      nowIso,
    });

    return campaign;
  });
}

export async function markCampaignRecipientShared(
  db: Firestore,
  actor: AuthActor,
  rawInput: unknown,
  now: Date = new Date(),
): Promise<MarketingCampaign> {
  const parsed = MarkCampaignRecipientSharedInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainHttpError('invalid-argument', parsed.error.message);
  }
  const input = parsed.data;
  const member = await requireBusinessMember(db, input.businessId, actor.uid);
  if (!MARKETING_ROLES.includes(member.role)) {
    throw new DomainHttpError('permission-denied', 'Insufficient role to record campaign handoff');
  }

  const nowIso = now.toISOString();
  const cmpRef = db.doc(`businesses/${input.businessId}/marketingCampaigns/${input.campaignId}`);
  const custRef = db.doc(`businesses/${input.businessId}/customers/${input.customerId}`);

  return db.runTransaction(async (tx) => {
    const [cmpSnap, custSnap] = await Promise.all([tx.get(cmpRef), tx.get(custRef)]);
    if (!cmpSnap.exists) {
      throw new DomainHttpError('not-found', 'Campaign draft not found');
    }
    if (!custSnap.exists) {
      throw new DomainHttpError('not-found', 'Customer not found');
    }

    const campaign = cmpSnap.data() as MarketingCampaign;
    const customer = custSnap.data() as Customer & { lastMarketingDraftAt?: string };
    if (!customer.communicationConsent) {
      throw new DomainHttpError(
        'failed-precondition',
        'Customer opted out of marketing communications; sharing blocked.',
      );
    }

    const recipient = campaign.recipients.find((r) => r.customerId === input.customerId);
    if (!recipient) {
      throw new DomainHttpError('not-found', 'Recipient is not part of this campaign draft');
    }
    if (recipient.sharedAt) {
      return campaign;
    }

    if (customer.lastMarketingDraftAt && campaign.cooldownHours > 0) {
      const elapsedMs = now.getTime() - Date.parse(customer.lastMarketingDraftAt);
      if (Number.isFinite(elapsedMs) && elapsedMs < campaign.cooldownHours * 3_600_000) {
        throw new DomainHttpError(
          'failed-precondition',
          `Frequency cap active: wait ${campaign.cooldownHours}h between customer campaign messages.`,
        );
      }
    }

    const updatedRecipients = campaign.recipients.map((r) =>
      r.customerId === input.customerId ? { ...r, sharedAt: nowIso } : r,
    );
    const updatedCampaign: MarketingCampaign = {
      ...campaign,
      recipients: updatedRecipients,
      updatedAt: nowIso,
    };

    tx.set(cmpRef, updatedCampaign);
    tx.set(custRef, { lastMarketingDraftAt: nowIso, updatedAt: nowIso }, { merge: true });
    writeAuditLogInTx(tx, db, {
      businessId: input.businessId,
      actorUid: actor.uid,
      action: 'marketing.recipient_draft_opened',
      targetType: 'marketingCampaign',
      targetId: campaign.id,
      metadata: { customerId: input.customerId },
      nowIso,
    });

    return updatedCampaign;
  });
}

export async function listCampaignDrafts(
  db: Firestore,
  actor: AuthActor,
  rawInput: unknown,
): Promise<MarketingCampaign[]> {
  const parsed = ListCampaignDraftsInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainHttpError('invalid-argument', parsed.error.message);
  }
  const input = parsed.data;
  const member = await requireBusinessMember(db, input.businessId, actor.uid);
  if (!MARKETING_ROLES.includes(member.role)) {
    throw new DomainHttpError('permission-denied', 'Insufficient role to view marketing drafts');
  }

  const snap = await db
    .collection(`businesses/${input.businessId}/marketingCampaigns`)
    .orderBy('createdAt', 'desc')
    .limit(input.limit)
    .get();
  return snap.docs.map((d) => d.data() as MarketingCampaign);
}
