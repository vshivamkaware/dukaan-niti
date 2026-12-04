import { randomBytes } from 'node:crypto';
import type { Firestore } from 'firebase-admin/firestore';
import {
  canChangeMemberRole,
  canInviteRole,
  canRevokeMember,
  canViewStaffDirectory,
  CURRENCY_CODE,
  slugifyShopName,
  type Business,
  type BusinessMember,
  type Customer,
  type DashboardSummary,
  type InventoryMovement,
  type Product,
  type StaffInvite,
  type UserMembershipSummary,
  type UserProfile,
} from '@dukaan-niti/domain';
import {
  AcceptStaffInviteInputSchema,
  BootstrapDemoBusinessInputSchema,
  CreateBusinessInputSchema,
  GetBusinessContextInputSchema,
  InviteStaffInputSchema,
  RevokeMemberInputSchema,
  UpdateMemberRoleInputSchema,
  UpdateShopProfileInputSchema,
  UpsertUserProfileInputSchema,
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

function generateInviteCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = randomBytes(8);
  let code = '';
  for (let i = 0; i < 8; i += 1) {
    const byte = bytes[i] ?? 0;
    code += alphabet[byte % alphabet.length];
  }
  return code;
}

export async function upsertUserProfile(
  db: Firestore,
  actor: AuthActor,
  rawInput: unknown,
  now: Date = new Date(),
): Promise<UserProfile> {
  const parsed = UpsertUserProfileInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainHttpError('invalid-argument', parsed.error.message);
  }
  const input = parsed.data;
  const nowIso = now.toISOString();
  const userRef = db.doc(`users/${actor.uid}`);

  if (input.activeBusinessId) {
    await requireBusinessMember(db, input.activeBusinessId, actor.uid);
  }

  return db.runTransaction(async (tx) => {
    const snap = await tx.get(userRef);
    const existing = snap.exists ? (snap.data() as UserProfile) : undefined;
    const profile = stripUndefined<UserProfile>({
      uid: actor.uid,
      displayName: input.displayName,
      email: actor.email ?? existing?.email,
      phoneE164: input.phoneE164 ?? actor.phoneE164 ?? existing?.phoneE164,
      preferredLanguage: input.preferredLanguage,
      status: existing?.status ?? 'active',
      activeBusinessId: input.activeBusinessId ?? existing?.activeBusinessId,
      createdAt: existing?.createdAt ?? nowIso,
      updatedAt: nowIso,
    });
    tx.set(userRef, profile);
    return profile;
  });
}

export async function createBusiness(
  db: Firestore,
  actor: AuthActor,
  rawInput: unknown,
  now: Date = new Date(),
): Promise<{ business: Business; membership: BusinessMember }> {
  const parsed = CreateBusinessInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainHttpError('invalid-argument', parsed.error.message);
  }
  const input = parsed.data;
  const nowIso = now.toISOString();
  const idemRef = db.doc(`idempotency/${actor.uid}_createBiz_${input.idempotencyKey}`);

  return db.runTransaction(async (tx) => {
    const idemSnap = await tx.get(idemRef);
    if (idemSnap.exists) {
      const existingData = idemSnap.data() as { businessId: string };
      const bizSnap = await tx.get(db.doc(`businesses/${existingData.businessId}`));
      const memSnap = await tx.get(
        db.doc(`businesses/${existingData.businessId}/members/${actor.uid}`),
      );
      if (bizSnap.exists && memSnap.exists) {
        return {
          business: bizSnap.data() as Business,
          membership: memSnap.data() as BusinessMember,
        };
      }
    }

    const userRef = db.doc(`users/${actor.uid}`);
    const userSnap = await tx.get(userRef);
    const existingUser = userSnap.exists ? (userSnap.data() as UserProfile) : undefined;

    const bizRef = db.collection('businesses').doc();
    const business = stripUndefined<Business>({
      id: bizRef.id,
      name: input.name,
      slug: slugifyShopName(input.name),
      businessType: input.businessType,
      address: input.address,
      city: input.city,
      state: input.state,
      pincode: input.pincode,
      phone: input.phone,
      openingHours: input.openingHours,
      currency: CURRENCY_CODE,
      timezone: 'Asia/Kolkata',
      defaultLanguage: input.defaultLanguage,
      taxMode: input.taxMode,
      gstin: input.gstin,
      isDemo: false,
      status: 'active',
      createdBy: actor.uid,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    const displayName =
      existingUser?.displayName || actor.displayName || actor.email || 'Merchant Owner';

    const membership = stripUndefined<BusinessMember>({
      uid: actor.uid,
      businessId: bizRef.id,
      displayName,
      email: actor.email ?? existingUser?.email,
      phoneE164: actor.phoneE164 ?? existingUser?.phoneE164,
      role: 'business_owner',
      status: 'active',
      invitedBy: actor.uid,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    const userMembership: UserMembershipSummary = {
      businessId: bizRef.id,
      businessName: business.name,
      businessType: business.businessType,
      role: 'business_owner',
      status: 'active',
      isDemo: false,
      updatedAt: nowIso,
    };

    const summary: DashboardSummary = {
      businessId: bizRef.id,
      todaySalesMinor: 0,
      paymentsReceivedMinor: 0,
      creditGivenMinor: 0,
      outstandingReceivablesMinor: 0,
      expensesMinor: 0,
      estimatedGrossProfitMinor: 0,
      lowStockCount: 0,
      expiryAlertCount: 0,
      supplierAlertCount: 0,
      isDemo: false,
      updatedAt: nowIso,
    };

    const userProfile = stripUndefined<UserProfile>({
      uid: actor.uid,
      displayName,
      email: actor.email ?? existingUser?.email,
      phoneE164: actor.phoneE164 ?? existingUser?.phoneE164,
      preferredLanguage: existingUser?.preferredLanguage ?? input.defaultLanguage,
      status: existingUser?.status ?? 'active',
      activeBusinessId: bizRef.id,
      createdAt: existingUser?.createdAt ?? nowIso,
      updatedAt: nowIso,
    });

    tx.set(bizRef, business);
    tx.set(db.doc(`businesses/${bizRef.id}/members/${actor.uid}`), membership);
    tx.set(db.doc(`users/${actor.uid}/memberships/${bizRef.id}`), userMembership);
    tx.set(db.doc(`businesses/${bizRef.id}/dashboardSummary/current`), summary);
    tx.set(userRef, userProfile);
    tx.set(idemRef, { businessId: bizRef.id, createdAt: nowIso });
    writeAuditLogInTx(tx, db, {
      businessId: bizRef.id,
      actorUid: actor.uid,
      action: 'business.created',
      targetType: 'business',
      targetId: bizRef.id,
      metadata: { isDemo: false, businessType: business.businessType },
      nowIso,
    });

    return { business, membership };
  });
}

export async function bootstrapDemoBusiness(
  db: Firestore,
  actor: AuthActor,
  rawInput: unknown,
  now: Date = new Date(),
): Promise<{ business: Business; membership: BusinessMember }> {
  const parsed = BootstrapDemoBusinessInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainHttpError('invalid-argument', parsed.error.message);
  }
  const input = parsed.data;
  const nowIso = now.toISOString();
  const idemRef = db.doc(`idempotency/${actor.uid}_demoBiz_${input.idempotencyKey}`);

  return db.runTransaction(async (tx) => {
    const idemSnap = await tx.get(idemRef);
    if (idemSnap.exists) {
      const existingData = idemSnap.data() as { businessId: string };
      const bizSnap = await tx.get(db.doc(`businesses/${existingData.businessId}`));
      const memSnap = await tx.get(
        db.doc(`businesses/${existingData.businessId}/members/${actor.uid}`),
      );
      if (bizSnap.exists && memSnap.exists) {
        return {
          business: bizSnap.data() as Business,
          membership: memSnap.data() as BusinessMember,
        };
      }
    }

    const userRef = db.doc(`users/${actor.uid}`);
    const userSnap = await tx.get(userRef);
    const existingUser = userSnap.exists ? (userSnap.data() as UserProfile) : undefined;

    const bizRef = db.collection('businesses').doc();
    const business: Business = {
      id: bizRef.id,
      name: 'Demo Kirana — Shivajinagar, Pune (Sample)',
      slug: 'demo-kirana-pune',
      businessType: 'kirana',
      address: 'Shop 12, Goodluck Chowk, Deccan Gymkhana',
      city: 'Pune',
      state: 'Maharashtra',
      pincode: '411004',
      phone: '+912025550101',
      openingHours: '07:30 - 22:00',
      currency: CURRENCY_CODE,
      timezone: 'Asia/Kolkata',
      defaultLanguage: input.preferredLanguage,
      taxMode: 'none',
      isDemo: true,
      demoLabel: 'DEMO — Sample Pune Kirana Data',
      status: 'active',
      createdBy: actor.uid,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const displayName =
      existingUser?.displayName || actor.displayName || actor.email || 'Demo Shopkeeper';

    const membership = stripUndefined<BusinessMember>({
      uid: actor.uid,
      businessId: bizRef.id,
      displayName,
      email: actor.email ?? existingUser?.email,
      role: 'business_owner',
      status: 'active',
      invitedBy: actor.uid,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    const userMembership: UserMembershipSummary = {
      businessId: bizRef.id,
      businessName: business.name,
      businessType: 'kirana',
      role: 'business_owner',
      status: 'active',
      isDemo: true,
      updatedAt: nowIso,
    };

    // Real consistent sample figures computed from seeded sales, ledger events, and expenses below:
    // Sale 1 (cash/UPI): 4 kg Indrayani Rice @ ₹68 = ₹272 (COGS ₹232, GP ₹40)
    // Sale 2 (credit/udhar): 2 L Oil @ ₹138 + 5% GST = ₹289.80 (COGS ₹248, Tax ₹13.80, GP ₹28)
    // Khata Payment 1: Suresh pays ₹100 cash towards Sale 2 (Balance left = ₹189.80)
    // Expense 1: MSEB Shop Electricity ₹450
    const summary: DashboardSummary = {
      businessId: bizRef.id,
      todaySalesMinor: 56180,
      paymentsReceivedMinor: 37200,
      creditGivenMinor: 28980,
      outstandingReceivablesMinor: 18980,
      expensesMinor: 45000,
      estimatedGrossProfitMinor: 8180,
      lowStockCount: 2,
      expiryAlertCount: 1,
      supplierAlertCount: 0,
      isDemo: true,
      updatedAt: nowIso,
    };

    const userProfile = stripUndefined<UserProfile>({
      uid: actor.uid,
      displayName,
      email: actor.email ?? existingUser?.email,
      preferredLanguage: existingUser?.preferredLanguage ?? input.preferredLanguage,
      status: existingUser?.status ?? 'active',
      activeBusinessId: bizRef.id,
      createdAt: existingUser?.createdAt ?? nowIso,
      updatedAt: nowIso,
    });

    tx.set(bizRef, business);
    tx.set(db.doc(`businesses/${bizRef.id}/members/${actor.uid}`), membership);
    tx.set(db.doc(`users/${actor.uid}/memberships/${bizRef.id}`), userMembership);
    tx.set(db.doc(`businesses/${bizRef.id}/dashboardSummary/current`), summary);
    tx.set(userRef, userProfile);
    tx.set(idemRef, { businessId: bizRef.id, createdAt: nowIso });
    writeAuditLogInTx(tx, db, {
      businessId: bizRef.id,
      actorUid: actor.uid,
      action: 'business.demo_bootstrapped',
      targetType: 'business',
      targetId: bizRef.id,
      metadata: { isDemo: true },
      nowIso,
    });

    const demoProducts: Array<Omit<Product, 'id' | 'businessId' | 'createdAt' | 'updatedAt'>> = [
      {
        name: 'Indrayani Rice',
        normalizedName: 'indrayani rice',
        aliases: ['इंद्रायणी तांदूळ', 'chawal'],
        barcode: '890100000001',
        category: 'grains_pulses',
        baseUnit: 'kg',
        unitConversions: [],
        purchaseCostMinor: 5800,
        sellingPriceMinor: 6800,
        taxRateBps: 0,
        currency: CURRENCY_CODE,
        stockQty: 42,
        reorderPoint: 10,
        trackExpiry: false,
        status: 'active',
      },
      {
        name: 'Fortune Sunflower Oil 1L',
        normalizedName: 'fortune sunflower oil 1l',
        aliases: ['तेल', 'tel'],
        barcode: '890100000002',
        category: 'oils_ghee',
        baseUnit: 'l',
        unitConversions: [],
        purchaseCostMinor: 12400,
        sellingPriceMinor: 13800,
        taxRateBps: 500,
        currency: CURRENCY_CODE,
        stockQty: 4,
        reorderPoint: 6,
        trackExpiry: false,
        status: 'active',
      },
      {
        name: 'Tata Salt 1kg',
        normalizedName: 'tata salt 1kg',
        aliases: ['मीठ', 'namak'],
        barcode: '890100000003',
        category: 'spices_masala',
        baseUnit: 'kg',
        unitConversions: [],
        purchaseCostMinor: 2200,
        sellingPriceMinor: 2800,
        taxRateBps: 0,
        currency: CURRENCY_CODE,
        stockQty: 18,
        reorderPoint: 5,
        trackExpiry: false,
        status: 'active',
      },
      {
        name: 'Amul Taaza Milk 500ml',
        normalizedName: 'amul taaza milk 500ml',
        aliases: ['दूध', 'doodh'],
        barcode: '890100000004',
        category: 'dairy_bakery',
        baseUnit: 'pack',
        unitConversions: [],
        purchaseCostMinor: 2500,
        sellingPriceMinor: 2700,
        taxRateBps: 0,
        currency: CURRENCY_CODE,
        stockQty: 3,
        reorderPoint: 8,
        trackExpiry: true,
        status: 'active',
      },
    ];

    const seededProducts: Product[] = [];
    for (const dp of demoProducts) {
      const pRef = db.collection(`businesses/${bizRef.id}/products`).doc();
      const prod: Product = {
        ...dp,
        id: pRef.id,
        businessId: bizRef.id,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      seededProducts.push(prod);
      tx.set(pRef, prod);
      const movRef = db.collection(`businesses/${bizRef.id}/inventoryMovements`).doc();
      const mov: InventoryMovement = {
        id: movRef.id,
        businessId: bizRef.id,
        productId: pRef.id,
        productName: prod.name,
        movementType: 'opening',
        quantity: prod.stockQty,
        unit: prod.baseUnit,
        baseUnit: prod.baseUnit,
        baseQuantityDelta: prod.stockQty,
        sourceType: 'manual',
        reason: 'Demo sample opening stock',
        occurredAt: nowIso,
        createdBy: actor.uid,
        idempotencyKey: `demo_${pRef.id}`,
        createdAt: nowIso,
      };
      tx.set(movRef, mov);
    }

    const demoCustomers: Array<Omit<Customer, 'id' | 'businessId' | 'createdAt' | 'updatedAt'>> = [
      {
        name: 'Suresh Deshmukh (Demo)',
        normalizedName: 'suresh deshmukh (demo)',
        phoneE164: '+919822000111',
        preferredLanguage: 'mr',
        communicationConsent: true,
        creditLimitMinor: 300000,
        balanceProjectionMinor: 18980,
        status: 'active',
      },
      {
        name: 'Anita Kulkarni (Demo)',
        normalizedName: 'anita kulkarni (demo)',
        phoneE164: '+919822000222',
        preferredLanguage: 'mr',
        communicationConsent: false,
        creditLimitMinor: 200000,
        balanceProjectionMinor: 0,
        status: 'active',
      },
    ];

    const seededCustomerIds: string[] = [];
    for (const dc of demoCustomers) {
      const cRef = db.collection(`businesses/${bizRef.id}/customers`).doc();
      seededCustomerIds.push(cRef.id);
      tx.set(cRef, {
        ...dc,
        id: cRef.id,
        businessId: bizRef.id,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }

    // Seed matching real demo sales, khata ledger events, and 1 expense so Dashboard, Recent Activity & Reports agree 100%
    const rice = seededProducts[0]!;
    const oil = seededProducts[1]!;
    const sureshId = seededCustomerIds[0]!;
    const cashSaleRef = db.collection(`businesses/${bizRef.id}/sales`).doc();
    const udharSaleRef = db.collection(`businesses/${bizRef.id}/sales`).doc();

    tx.set(cashSaleRef, {
      id: cashSaleRef.id,
      businessId: bizRef.id,
      receiptNumber: `DN-${nowIso.slice(0, 10).replaceAll('-', '')}-D001`,
      items: [
        {
          productId: rice.id,
          productName: rice.name,
          quantity: 4,
          unit: 'kg',
          baseUnit: 'kg',
          baseQuantity: 4,
          unitPriceMinor: 6800,
          purchaseCostMinor: 5800,
          taxRateBps: 0,
          lineSubtotalMinor: 27200,
          lineTaxMinor: 0,
          lineTotalMinor: 27200,
        },
      ],
      subtotalMinor: 27200,
      discountMinor: 0,
      taxMinor: 0,
      grandTotalMinor: 27200,
      paidMinor: 27200,
      creditMinor: 0,
      estimatedCogsMinor: 23200,
      estimatedGrossProfitMinor: 4000,
      tenders: [{ method: 'upi', amountMinor: 27200 }],
      currency: CURRENCY_CODE,
      status: 'posted',
      idempotencyKey: `demo_sale_1_${bizRef.id}`,
      createdBy: actor.uid,
      createdAt: nowIso,
    });

    tx.set(udharSaleRef, {
      id: udharSaleRef.id,
      businessId: bizRef.id,
      receiptNumber: `DN-${nowIso.slice(0, 10).replaceAll('-', '')}-D002`,
      customerId: sureshId,
      customerName: 'Suresh Deshmukh (Demo)',
      items: [
        {
          productId: oil.id,
          productName: oil.name,
          quantity: 2,
          unit: 'l',
          baseUnit: 'l',
          baseQuantity: 2,
          unitPriceMinor: 13800,
          purchaseCostMinor: 12400,
          taxRateBps: 500,
          lineSubtotalMinor: 27600,
          lineTaxMinor: 1380,
          lineTotalMinor: 28980,
        },
      ],
      subtotalMinor: 27600,
      discountMinor: 0,
      taxMinor: 1380,
      grandTotalMinor: 28980,
      paidMinor: 0,
      creditMinor: 28980,
      estimatedCogsMinor: 24800,
      estimatedGrossProfitMinor: 2800,
      tenders: [{ method: 'credit', amountMinor: 28980 }],
      currency: CURRENCY_CODE,
      status: 'posted',
      idempotencyKey: `demo_sale_2_${bizRef.id}`,
      createdBy: actor.uid,
      createdAt: nowIso,
    });

    const debitRef = db.collection(`businesses/${bizRef.id}/ledgerEvents`).doc();
    const payRef = db.collection(`businesses/${bizRef.id}/ledgerEvents`).doc();
    tx.set(debitRef, {
      id: debitRef.id,
      businessId: bizRef.id,
      customerId: sureshId,
      customerName: 'Suresh Deshmukh (Demo)',
      eventType: 'sale_debit',
      sourceType: 'sale',
      sourceId: udharSaleRef.id,
      amountMinor: 28980,
      currency: CURRENCY_CODE,
      direction: 'debit',
      occurredAt: nowIso,
      recordedAt: nowIso,
      createdBy: actor.uid,
      idempotencyKey: `demo_deb_${bizRef.id}`,
    });
    tx.set(payRef, {
      id: payRef.id,
      businessId: bizRef.id,
      customerId: sureshId,
      customerName: 'Suresh Deshmukh (Demo)',
      eventType: 'payment_credit',
      sourceType: 'payment',
      sourceId: payRef.id,
      amountMinor: 10000,
      currency: CURRENCY_CODE,
      direction: 'credit',
      occurredAt: nowIso,
      recordedAt: nowIso,
      createdBy: actor.uid,
      idempotencyKey: `demo_pay_${bizRef.id}`,
    });

    const expRef = db.collection(`businesses/${bizRef.id}/expenses`).doc();
    tx.set(expRef, {
      id: expRef.id,
      businessId: bizRef.id,
      category: 'electricity',
      description: 'MSEB Shop Electricity (Demo)',
      amountMinor: 45000,
      method: 'upi',
      currency: CURRENCY_CODE,
      incurredAt: nowIso,
      status: 'active',
      idempotencyKey: `demo_exp_${bizRef.id}`,
      createdBy: actor.uid,
      createdAt: nowIso,
    });

    return { business, membership };
  });
}

export async function updateShopProfile(
  db: Firestore,
  actor: AuthActor,
  rawInput: unknown,
  now: Date = new Date(),
): Promise<Business> {
  const parsed = UpdateShopProfileInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainHttpError('invalid-argument', parsed.error.message);
  }
  const input = parsed.data;
  await requireBusinessMember(db, input.businessId, actor.uid, [
    'business_owner',
    'business_admin',
  ]);

  const nowIso = now.toISOString();
  const bizRef = db.doc(`businesses/${input.businessId}`);

  return db.runTransaction(async (tx) => {
    const bizSnap = await tx.get(bizRef);
    if (!bizSnap.exists) {
      throw new DomainHttpError('not-found', 'Business not found');
    }
    const existing = bizSnap.data() as Business;
    const updated = stripUndefined<Business>({
      ...existing,
      name: input.name,
      slug: slugifyShopName(input.name),
      businessType: input.businessType,
      address: input.address,
      city: input.city,
      state: input.state,
      pincode: input.pincode,
      phone: input.phone,
      openingHours: input.openingHours,
      defaultLanguage: input.defaultLanguage,
      taxMode: input.taxMode,
      gstin: input.gstin,
      updatedAt: nowIso,
    });

    const activeMembersSnap = await tx.get(
      db.collection(`businesses/${input.businessId}/members`).where('status', '==', 'active'),
    );

    tx.set(bizRef, updated);
    for (const memberDoc of activeMembersSnap.docs) {
      const m = memberDoc.data() as BusinessMember;
      tx.set(
        db.doc(`users/${m.uid}/memberships/${input.businessId}`),
        {
          businessId: input.businessId,
          businessName: updated.name,
          businessType: updated.businessType,
          role: m.role,
          status: m.status,
          isDemo: updated.isDemo,
          updatedAt: nowIso,
        },
        { merge: true },
      );
    }

    writeAuditLogInTx(tx, db, {
      businessId: input.businessId,
      actorUid: actor.uid,
      action: 'business.profile_updated',
      targetType: 'business',
      targetId: input.businessId,
      nowIso,
    });
    return updated;
  });
}

export async function inviteStaff(
  db: Firestore,
  actor: AuthActor,
  rawInput: unknown,
  now: Date = new Date(),
): Promise<StaffInvite> {
  const parsed = InviteStaffInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainHttpError('invalid-argument', parsed.error.message);
  }
  const input = parsed.data;
  const actorMember = await requireBusinessMember(db, input.businessId, actor.uid, [
    'business_owner',
    'business_admin',
  ]);
  if (!canInviteRole(actorMember.role, input.role)) {
    throw new DomainHttpError(
      'permission-denied',
      'Only the business owner can invite another business_admin',
    );
  }

  const nowIso = now.toISOString();
  const expiresAt = new Date(now.getTime() + input.expiresInHours * 3600 * 1000).toISOString();

  return db.runTransaction(async (tx) => {
    const bizSnap = await tx.get(db.doc(`businesses/${input.businessId}`));
    if (!bizSnap.exists) {
      throw new DomainHttpError('not-found', 'Business not found');
    }
    const business = bizSnap.data() as Business;
    const inviteCode = generateInviteCode();
    const inviteRef = db.collection(`businesses/${input.businessId}/staffInvites`).doc();

    const invite = stripUndefined<StaffInvite>({
      id: inviteRef.id,
      businessId: input.businessId,
      businessName: business.name,
      inviteCode,
      role: input.role,
      targetEmail: input.targetEmail,
      targetPhoneE164: input.targetPhoneE164,
      status: 'pending',
      invitedBy: actor.uid,
      expiresAt,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    tx.set(inviteRef, invite);
    tx.set(db.doc(`inviteCodes/${inviteCode}`), {
      inviteCode,
      businessId: input.businessId,
      inviteId: inviteRef.id,
      createdAt: nowIso,
    });
    writeAuditLogInTx(tx, db, {
      businessId: input.businessId,
      actorUid: actor.uid,
      action: 'staff.invited',
      targetType: 'staffInvite',
      targetId: inviteRef.id,
      metadata: { role: input.role },
      nowIso,
    });
    return invite;
  });
}

export async function acceptStaffInvite(
  db: Firestore,
  actor: AuthActor,
  rawInput: unknown,
  now: Date = new Date(),
): Promise<{ businessId: string; membership: BusinessMember }> {
  const parsed = AcceptStaffInviteInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainHttpError('invalid-argument', parsed.error.message);
  }
  const input = parsed.data;
  const nowIso = now.toISOString();

  return db.runTransaction(async (tx) => {
    const codeRef = db.doc(`inviteCodes/${input.inviteCode}`);
    const codeSnap = await tx.get(codeRef);
    if (!codeSnap.exists) {
      throw new DomainHttpError('not-found', 'Invite code is invalid');
    }
    const { businessId, inviteId } = codeSnap.data() as {
      businessId: string;
      inviteId: string;
    };

    const inviteRef = db.doc(`businesses/${businessId}/staffInvites/${inviteId}`);
    const inviteSnap = await tx.get(inviteRef);
    if (!inviteSnap.exists) {
      throw new DomainHttpError('not-found', 'Invite record not found');
    }
    const invite = inviteSnap.data() as StaffInvite;

    if (invite.status !== 'pending') {
      throw new DomainHttpError('failed-precondition', `Invite is already ${invite.status}`);
    }
    if (Date.parse(invite.expiresAt) <= now.getTime()) {
      throw new DomainHttpError('failed-precondition', 'Invite has expired');
    }
    if (invite.targetEmail && actor.email !== invite.targetEmail.toLowerCase()) {
      throw new DomainHttpError(
        'permission-denied',
        'This invite is restricted to a different email address',
      );
    }

    const memberRef = db.doc(`businesses/${businessId}/members/${actor.uid}`);
    const existingMemberSnap = await tx.get(memberRef);
    if (existingMemberSnap.exists) {
      const existingMember = existingMemberSnap.data() as BusinessMember;
      if (existingMember.status === 'active') {
        throw new DomainHttpError(
          'already-exists',
          'You are already an active member of this shop',
        );
      }
    }

    const bizSnap = await tx.get(db.doc(`businesses/${businessId}`));
    if (!bizSnap.exists) {
      throw new DomainHttpError('not-found', 'Business no longer exists');
    }
    const business = bizSnap.data() as Business;

    const userRef = db.doc(`users/${actor.uid}`);
    const userSnap = await tx.get(userRef);
    const existingUser = userSnap.exists ? (userSnap.data() as UserProfile) : undefined;
    const displayName = existingUser?.displayName || actor.displayName || actor.email || 'Staff';

    // Role is read strictly from server invite record, never from client input
    const membership = stripUndefined<BusinessMember>({
      uid: actor.uid,
      businessId,
      displayName,
      email: actor.email ?? existingUser?.email,
      phoneE164: actor.phoneE164 ?? existingUser?.phoneE164,
      role: invite.role,
      status: 'active',
      invitedBy: invite.invitedBy,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    const userMembership: UserMembershipSummary = {
      businessId,
      businessName: business.name,
      businessType: business.businessType,
      role: invite.role,
      status: 'active',
      isDemo: business.isDemo,
      updatedAt: nowIso,
    };

    const userProfile = stripUndefined<UserProfile>({
      uid: actor.uid,
      displayName,
      email: actor.email ?? existingUser?.email,
      phoneE164: actor.phoneE164 ?? existingUser?.phoneE164,
      preferredLanguage: existingUser?.preferredLanguage ?? business.defaultLanguage,
      status: existingUser?.status ?? 'active',
      activeBusinessId: businessId,
      createdAt: existingUser?.createdAt ?? nowIso,
      updatedAt: nowIso,
    });

    tx.set(memberRef, membership);
    tx.set(db.doc(`users/${actor.uid}/memberships/${businessId}`), userMembership);
    tx.set(userRef, userProfile);
    tx.set(
      inviteRef,
      {
        status: 'accepted',
        acceptedBy: actor.uid,
        updatedAt: nowIso,
      },
      { merge: true },
    );
    writeAuditLogInTx(tx, db, {
      businessId,
      actorUid: actor.uid,
      action: 'staff.invite_accepted',
      targetType: 'member',
      targetId: actor.uid,
      metadata: { role: invite.role, inviteId },
      nowIso,
    });

    return { businessId, membership };
  });
}

export async function updateMemberRole(
  db: Firestore,
  actor: AuthActor,
  rawInput: unknown,
  now: Date = new Date(),
): Promise<BusinessMember> {
  const parsed = UpdateMemberRoleInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainHttpError('invalid-argument', parsed.error.message);
  }
  const input = parsed.data;
  const actorMember = await requireBusinessMember(db, input.businessId, actor.uid, [
    'business_owner',
    'business_admin',
  ]);
  const nowIso = now.toISOString();
  const targetRef = db.doc(`businesses/${input.businessId}/members/${input.targetUid}`);

  return db.runTransaction(async (tx) => {
    const targetSnap = await tx.get(targetRef);
    if (!targetSnap.exists) {
      throw new DomainHttpError('not-found', 'Member not found');
    }
    const target = targetSnap.data() as BusinessMember;
    if (target.status !== 'active') {
      throw new DomainHttpError('failed-precondition', 'Cannot change role of inactive member');
    }
    if (!canChangeMemberRole(actorMember.role, target.role, input.nextRole)) {
      throw new DomainHttpError('permission-denied', 'Role change is not permitted');
    }

    const updated: BusinessMember = {
      ...target,
      role: input.nextRole,
      updatedAt: nowIso,
    };
    tx.set(targetRef, updated);
    tx.set(
      db.doc(`users/${input.targetUid}/memberships/${input.businessId}`),
      { role: input.nextRole, updatedAt: nowIso },
      { merge: true },
    );
    writeAuditLogInTx(tx, db, {
      businessId: input.businessId,
      actorUid: actor.uid,
      action: 'staff.role_updated',
      targetType: 'member',
      targetId: input.targetUid,
      metadata: { fromRole: target.role, toRole: input.nextRole },
      nowIso,
    });
    return updated;
  });
}

export async function revokeMember(
  db: Firestore,
  actor: AuthActor,
  rawInput: unknown,
  now: Date = new Date(),
): Promise<BusinessMember> {
  const parsed = RevokeMemberInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainHttpError('invalid-argument', parsed.error.message);
  }
  const input = parsed.data;
  const actorMember = await requireBusinessMember(db, input.businessId, actor.uid, [
    'business_owner',
    'business_admin',
  ]);
  const nowIso = now.toISOString();
  const targetRef = db.doc(`businesses/${input.businessId}/members/${input.targetUid}`);

  return db.runTransaction(async (tx) => {
    const targetSnap = await tx.get(targetRef);
    if (!targetSnap.exists) {
      throw new DomainHttpError('not-found', 'Member not found');
    }
    const target = targetSnap.data() as BusinessMember;
    if (!canRevokeMember(actor.uid, actorMember.role, target.uid, target.role)) {
      throw new DomainHttpError('permission-denied', 'Cannot revoke this member');
    }

    const updated: BusinessMember = {
      ...target,
      status: 'revoked',
      updatedAt: nowIso,
    };
    tx.set(targetRef, updated);
    tx.set(
      db.doc(`users/${input.targetUid}/memberships/${input.businessId}`),
      { status: 'revoked', updatedAt: nowIso },
      { merge: true },
    );
    writeAuditLogInTx(tx, db, {
      businessId: input.businessId,
      actorUid: actor.uid,
      action: 'staff.revoked',
      targetType: 'member',
      targetId: input.targetUid,
      nowIso,
    });
    return updated;
  });
}

export interface BusinessContextResponse {
  userProfile: UserProfile | null;
  memberships: UserMembershipSummary[];
  activeBusiness: Business | null;
  activeMembership: BusinessMember | null;
  dashboardSummary: DashboardSummary | null;
  staffMembers: BusinessMember[];
  pendingInvites: StaffInvite[];
}

export async function getBusinessContext(
  db: Firestore,
  actor: AuthActor,
  rawInput: unknown = {},
): Promise<BusinessContextResponse> {
  const parsed = GetBusinessContextInputSchema.safeParse(rawInput ?? {});
  if (!parsed.success) {
    throw new DomainHttpError('invalid-argument', parsed.error.message);
  }
  const requestedBusinessId = parsed.data.businessId;

  const userSnap = await db.doc(`users/${actor.uid}`).get();
  const userProfile = userSnap.exists ? (userSnap.data() as UserProfile) : null;

  const membershipsSnap = await db
    .collection(`users/${actor.uid}/memberships`)
    .where('status', '==', 'active')
    .get();
  const memberships = membershipsSnap.docs.map((d) => d.data() as UserMembershipSummary);

  const selectedBusinessId =
    requestedBusinessId ??
    (userProfile?.activeBusinessId &&
    memberships.some((m) => m.businessId === userProfile.activeBusinessId)
      ? userProfile.activeBusinessId
      : memberships[0]?.businessId);

  if (!selectedBusinessId) {
    return {
      userProfile,
      memberships,
      activeBusiness: null,
      activeMembership: null,
      dashboardSummary: null,
      staffMembers: [],
      pendingInvites: [],
    };
  }

  // Always verify authoritative membership document even if requestedBusinessId was supplied
  const activeMembership = await requireBusinessMember(db, selectedBusinessId, actor.uid);

  const [bizSnap, summarySnap] = await Promise.all([
    db.doc(`businesses/${selectedBusinessId}`).get(),
    db.doc(`businesses/${selectedBusinessId}/dashboardSummary/current`).get(),
  ]);

  const activeBusiness = bizSnap.exists ? (bizSnap.data() as Business) : null;
  const dashboardSummary = summarySnap.exists ? (summarySnap.data() as DashboardSummary) : null;

  let staffMembers: BusinessMember[] = [];
  let pendingInvites: StaffInvite[] = [];

  if (canViewStaffDirectory(activeMembership.role)) {
    const membersSnap = await db
      .collection(`businesses/${selectedBusinessId}/members`)
      .where('status', '==', 'active')
      .get();
    staffMembers = membersSnap.docs.map((d) => d.data() as BusinessMember);

    if (activeMembership.role === 'business_owner' || activeMembership.role === 'business_admin') {
      const invitesSnap = await db
        .collection(`businesses/${selectedBusinessId}/staffInvites`)
        .where('status', '==', 'pending')
        .get();
      pendingInvites = invitesSnap.docs.map((d) => d.data() as StaffInvite);
    }
  }

  return {
    userProfile,
    memberships,
    activeBusiness,
    activeMembership,
    dashboardSummary,
    staffMembers,
    pendingInvites,
  };
}
