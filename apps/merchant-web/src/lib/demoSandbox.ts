import {
  addPaise,
  buildCopilotHumanSummary,
  buildLocalizedCampaignMessage,
  buildWhatsAppShareUrl,
  computeCopilotPayloadHash,
  computeFinancialReportSummary,
  evaluateMarginGuardLine,
  normalizeSearchTerm,
  subtractPaise,
  type Business,
  type BusinessMember,
  type BusinessNotification,
  type CopilotAction,
  type CopilotConversation,
  type CopilotProposedPayload,
  type Customer,
  type DashboardSummary,
  type Expense,
  type FinancialReportSummary,
  type InventoryMovement,
  type Invoice,
  type LedgerEvent,
  type MarketingCampaign,
  type PlatformAuditRecord,
  type PlatformRoleRecord,
  type PlatformTenantSummary,
  type Product,
  type PurchaseOrder,
  type PushTokenRegistration,
  type Sale,
  type SaleLineItem,
  type StaffInvite,
  type Supplier,
  type SupplierBill,
  type SupplierPayment,
  type UserMembershipSummary,
  type UserProfile,
} from '@dukaan-niti/domain';
import type { BusinessContextPayload, createMerchantApiClient } from '@dukaan-niti/api-client';
import type {
  AcceptStaffInviteInput,
  AdjustStockInput,
  AdminListAuditLogsInput,
  AdminListTenantsInput,
  AdminUpdateTenantConfigInput,
  BootstrapDemoBusinessInput,
  CancelCopilotActionInput,
  ConfirmCopilotActionInput,
  ConfirmSupplierBillInput,
  CopilotParsedOutput,
  CreateBusinessInput,
  CreateCampaignDraftInput,
  CreateExpenseInput,
  CreatePurchaseOrderInput,
  CreateSaleInput,
  GetBusinessContextInput,
  GetFinancialReportInput,
  ImportProductsCsvInput,
  InviteStaffInput,
  ListAiConversationsInput,
  ListCampaignDraftsInput,
  ListCustomersInput,
  ListExpensesInput,
  ListLedgerEventsInput,
  ListNotificationsInput,
  ListProductMovementsInput,
  ListProductsInput,
  ListPurchaseOrdersInput,
  ListSalesInput,
  ListSupplierBillsInput,
  ListSuppliersInput,
  MarkCampaignRecipientSharedInput,
  MarkNotificationReadInput,
  ProposeCopilotInput,
  ReconcileCustomerBalanceInput,
  RecordCustomerPaymentInput,
  RecordSupplierPaymentInput,
  RegisterPushTokenInput,
  ReverseSaleInput,
  ReviseCopilotActionInput,
  RevokeMemberInput,
  ScanSupplierBillInput,
  UpdateMemberRoleInput,
  UpdatePurchaseOrderStatusInput,
  UpdateShopProfileInput,
  UpsertCustomerInput,
  UpsertProductInput,
  UpsertSupplierInput,
  UpsertUserProfileInput,
  VoidExpenseInput,
} from '@dukaan-niti/validation';

export type MerchantApiClient = ReturnType<typeof createMerchantApiClient>;

const SANDBOX_STORAGE_KEY = 'dukaan_niti_judge_sandbox';

export function isSandboxModeActive(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(SANDBOX_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setSandboxModeActive(active: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (active) {
      window.sessionStorage.setItem(SANDBOX_STORAGE_KEY, '1');
    } else {
      window.sessionStorage.removeItem(SANDBOX_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors in private browsing.
  }
}

interface SandboxState {
  business: Business;
  userProfile: UserProfile;
  memberships: UserMembershipSummary[];
  staffMembers: BusinessMember[];
  pendingInvites: StaffInvite[];
  products: Product[];
  movements: InventoryMovement[];
  customers: Customer[];
  sales: Sale[];
  invoices: Invoice[];
  ledgerEvents: LedgerEvent[];
  suppliers: Supplier[];
  supplierBills: SupplierBill[];
  expenses: Expense[];
  purchaseOrders: PurchaseOrder[];
  supplierPayments: SupplierPayment[];
  campaigns: MarketingCampaign[];
  notifications: BusinessNotification[];
  conversations: CopilotConversation[];
  actions: CopilotAction[];
  aiQuotaUsed: number;
}

function createInitialSandboxState(): SandboxState {
  const now = new Date();
  const todayIso = now.toISOString();
  const yesterdayIso = new Date(now.getTime() - 86_400_000).toISOString();
  const bizId = 'demo_kirana_pune';
  const ownerUid = 'judge_sandbox_owner';

  const business: Business = {
    id: bizId,
    name: 'Demo Kirana — Shivajinagar, Pune (Sample)',
    slug: 'demo-kirana-pune',
    businessType: 'kirana',
    address: 'Shop 4, FC Road, Shivajinagar',
    city: 'Pune',
    state: 'Maharashtra',
    pincode: '411004',
    phone: '+919822011223',
    openingHours: '7:00 AM - 10:30 PM',
    currency: 'INR',
    timezone: 'Asia/Kolkata',
    defaultLanguage: 'en',
    taxMode: 'gst_regular',
    isDemo: true,
    demoLabel: 'Judge Sandbox',
    status: 'active',
    createdBy: ownerUid,
    createdAt: yesterdayIso,
    updatedAt: todayIso,
  };

  const userProfile: UserProfile = {
    uid: ownerUid,
    displayName: 'Pune Kirana Demo Owner (Judge Sandbox)',
    preferredLanguage: 'en',
    status: 'active',
    activeBusinessId: bizId,
    createdAt: yesterdayIso,
    updatedAt: todayIso,
  };

  const ownerMember: BusinessMember = {
    uid: ownerUid,
    businessId: bizId,
    role: 'business_owner',
    status: 'active',
    displayName: userProfile.displayName,
    invitedBy: ownerUid,
    createdAt: yesterdayIso,
    updatedAt: todayIso,
  };

  const products: Product[] = [
    {
      id: 'prod_rice_indrayani',
      businessId: bizId,
      name: 'Indrayani Rice (5 kg)',
      normalizedName: 'indrayani rice 5 kg',
      aliases: ['इंद्रायणी तांदूळ', 'चावल', 'rice', 'tandal'],
      sku: 'DN-RICE-05',
      barcode: '8901234500011',
      category: 'grains_pulses',
      baseUnit: 'pack',
      unitConversions: [],
      sellingPriceMinor: 36000,
      purchaseCostMinor: 31000,
      taxRateBps: 0,
      currency: 'INR',
      stockQty: 24,
      reorderPoint: 8,
      trackExpiry: false,
      status: 'active',
      createdAt: yesterdayIso,
      updatedAt: todayIso,
    },
    {
      id: 'prod_toor_dal',
      businessId: bizId,
      name: 'Unpolished Toor Dal',
      normalizedName: 'unpolished toor dal',
      aliases: ['तूर डाळ', 'तूर दाल', 'dal', 'toor'],
      sku: 'DN-DAL-01',
      barcode: '8901234500028',
      category: 'grains_pulses',
      baseUnit: 'kg',
      unitConversions: [{ fromUnit: 'g', toBaseMultiplier: 0.001 }],
      sellingPriceMinor: 16800,
      purchaseCostMinor: 14500,
      taxRateBps: 0,
      currency: 'INR',
      stockQty: 38,
      reorderPoint: 12,
      trackExpiry: false,
      status: 'active',
      createdAt: yesterdayIso,
      updatedAt: todayIso,
    },
    {
      id: 'prod_sunflower_oil',
      businessId: bizId,
      name: 'Sunpure Sunflower Oil (1 L)',
      normalizedName: 'sunpure sunflower oil 1 l',
      aliases: ['तेल', 'oil', 'sunpure'],
      sku: 'DN-OIL-01',
      barcode: '8901234500035',
      category: 'oils_ghee',
      baseUnit: 'l',
      unitConversions: [{ fromUnit: 'ml', toBaseMultiplier: 0.001 }],
      sellingPriceMinor: 14200,
      purchaseCostMinor: 12800,
      taxRateBps: 500,
      currency: 'INR',
      stockQty: 6,
      reorderPoint: 10,
      trackExpiry: false,
      status: 'active',
      createdAt: yesterdayIso,
      updatedAt: todayIso,
    },
    {
      id: 'prod_chitale_milk',
      businessId: bizId,
      name: 'Chitale Full Cream Milk (500 ml)',
      normalizedName: 'chitale full cream milk 500 ml',
      aliases: ['दूध', 'milk', 'chitale'],
      sku: 'DN-MILK-05',
      barcode: '8901234500042',
      category: 'dairy_bakery',
      baseUnit: 'pack',
      unitConversions: [],
      sellingPriceMinor: 3400,
      purchaseCostMinor: 3100,
      taxRateBps: 0,
      currency: 'INR',
      stockQty: 18,
      reorderPoint: 10,
      trackExpiry: true,
      expiryDateIso: new Date(now.getTime() + 2 * 86_400_000).toISOString(),
      status: 'active',
      createdAt: yesterdayIso,
      updatedAt: todayIso,
    },
  ];

  const customers: Customer[] = [
    {
      id: 'cust_ramesh',
      businessId: bizId,
      name: 'Ramesh Kulkarni',
      normalizedName: 'ramesh kulkarni',
      phoneE164: '+919822100001',
      preferredLanguage: 'mr',
      communicationConsent: true,
      creditLimitMinor: 500000,
      balanceProjectionMinor: 18980,
      status: 'active',
      createdAt: yesterdayIso,
      updatedAt: todayIso,
    },
    {
      id: 'cust_sneha',
      businessId: bizId,
      name: 'Sneha Joshi',
      normalizedName: 'sneha joshi',
      phoneE164: '+919822100002',
      preferredLanguage: 'en',
      communicationConsent: true,
      creditLimitMinor: 300000,
      balanceProjectionMinor: 0,
      status: 'active',
      createdAt: yesterdayIso,
      updatedAt: todayIso,
    },
  ];

  const sales: Sale[] = [
    {
      id: 'sale_demo_1',
      businessId: bizId,
      receiptNumber: 'DN-1001',
      customerId: 'cust_sneha',
      customerName: 'Sneha Joshi',
      items: [
        {
          productId: 'prod_rice_indrayani',
          productName: 'Indrayani Rice (5 kg)',
          quantity: 1,
          unit: 'pack',
          baseUnit: 'pack',
          baseQuantity: 1,
          unitPriceMinor: 36000,
          purchaseCostMinor: 31000,
          taxRateBps: 0,
          lineSubtotalMinor: 36000,
          lineTaxMinor: 0,
          lineTotalMinor: 36000,
        },
      ],
      subtotalMinor: 36000,
      discountMinor: 0,
      taxMinor: 0,
      grandTotalMinor: 36000,
      paidMinor: 36000,
      creditMinor: 0,
      estimatedCogsMinor: 31000,
      estimatedGrossProfitMinor: 5000,
      tenders: [{ method: 'upi', amountMinor: 36000 }],
      currency: 'INR',
      status: 'posted',
      idempotencyKey: 'demo_sale_1',
      createdBy: ownerUid,
      createdAt: todayIso,
    },
    {
      id: 'sale_demo_2',
      businessId: bizId,
      receiptNumber: 'DN-1002',
      customerId: 'cust_ramesh',
      customerName: 'Ramesh Kulkarni',
      items: [
        {
          productId: 'prod_sunflower_oil',
          productName: 'Sunpure Sunflower Oil (1 L)',
          quantity: 1,
          unit: 'l',
          baseUnit: 'l',
          baseQuantity: 1,
          unitPriceMinor: 14200,
          purchaseCostMinor: 12800,
          taxRateBps: 500,
          lineSubtotalMinor: 14200,
          lineTaxMinor: 710,
          lineTotalMinor: 14910,
        },
        {
          productId: 'prod_chitale_milk',
          productName: 'Chitale Full Cream Milk (500 ml)',
          quantity: 1,
          unit: 'pack',
          baseUnit: 'pack',
          baseQuantity: 1,
          unitPriceMinor: 3400,
          purchaseCostMinor: 3100,
          taxRateBps: 0,
          lineSubtotalMinor: 3400,
          lineTaxMinor: 0,
          lineTotalMinor: 3400,
        },
      ],
      subtotalMinor: 17600,
      discountMinor: 0,
      taxMinor: 710,
      grandTotalMinor: 18310,
      paidMinor: 0,
      creditMinor: 18310,
      estimatedCogsMinor: 15900,
      estimatedGrossProfitMinor: 2410,
      tenders: [{ method: 'credit', amountMinor: 18310 }],
      currency: 'INR',
      status: 'posted',
      idempotencyKey: 'demo_sale_2',
      createdBy: ownerUid,
      createdAt: todayIso,
    },
  ];

  const ledgerEvents: LedgerEvent[] = [
    {
      id: 'led_demo_1',
      businessId: bizId,
      customerId: 'cust_ramesh',
      customerName: 'Ramesh Kulkarni',
      eventType: 'sale_debit',
      sourceType: 'sale',
      sourceId: 'sale_demo_2',
      amountMinor: 18980,
      currency: 'INR',
      direction: 'debit',
      occurredAt: todayIso,
      recordedAt: todayIso,
      createdBy: ownerUid,
      idempotencyKey: 'demo_led_1',
      reason: 'Grocery Udhar #DN-1002',
    },
  ];

  const suppliers: Supplier[] = [
    {
      id: 'sup_pune_agro',
      businessId: bizId,
      name: 'Pune Agro Wholesale Traders',
      normalizedName: 'pune agro wholesale traders',
      phoneE164: '+919822099887',
      gstin: '27AAACP1234F1Z5',
      address: 'Market Yard, Gultekdi, Pune',
      payableMinor: 420000,
      status: 'active',
      createdAt: yesterdayIso,
      updatedAt: todayIso,
    },
  ];

  const expenses: Expense[] = [
    {
      id: 'exp_demo_1',
      businessId: bizId,
      category: 'electricity',
      description: 'MSEDCL Shop Meter Bill',
      paidTo: 'MSEDCL',
      amountMinor: 45000,
      method: 'upi',
      currency: 'INR',
      incurredAt: todayIso,
      status: 'active',
      idempotencyKey: 'demo_exp_1',
      createdBy: ownerUid,
      createdAt: todayIso,
    },
  ];

  const notifications: BusinessNotification[] = [
    {
      id: 'notif_low_oil',
      businessId: bizId,
      type: 'low_stock',
      title: 'Low Stock Alert: Sunpure Sunflower Oil (1 L)',
      body: 'Only 6 l remaining (reorder point: 10 l).',
      severity: 'warning',
      read: false,
      createdAt: todayIso,
    },
  ];

  return {
    business,
    userProfile,
    memberships: [
      {
        businessId: bizId,
        businessName: business.name,
        businessType: 'kirana',
        role: 'business_owner',
        status: 'active',
        isDemo: true,
        updatedAt: todayIso,
      },
    ],
    staffMembers: [ownerMember],
    pendingInvites: [],
    products,
    movements: [],
    customers,
    sales,
    invoices: [],
    ledgerEvents,
    suppliers,
    supplierBills: [],
    expenses,
    purchaseOrders: [],
    supplierPayments: [],
    campaigns: [],
    notifications,
    conversations: [],
    actions: [],
    aiQuotaUsed: 0,
  };
}

function buildDashboardSummary(state: SandboxState): DashboardSummary {
  const todayPrefix = new Date().toISOString().slice(0, 10);
  const postedToday = state.sales.filter(
    (s) => s.status === 'posted' && s.createdAt.startsWith(todayPrefix),
  );
  const todaySalesMinor = postedToday.reduce((sum, s) => addPaise(sum, s.grandTotalMinor), 0);
  const paymentsReceivedMinor = postedToday.reduce((sum, s) => addPaise(sum, s.paidMinor), 0);
  const creditGivenMinor = postedToday.reduce((sum, s) => addPaise(sum, s.creditMinor), 0);
  const estimatedGrossProfitMinor = postedToday.reduce(
    (sum, s) => addPaise(sum, s.estimatedGrossProfitMinor),
    0,
  );
  const outstandingReceivablesMinor = state.customers.reduce(
    (sum, c) => addPaise(sum, Math.max(0, c.balanceProjectionMinor)),
    0,
  );
  const expensesMinor = state.expenses
    .filter((e) => e.status === 'active')
    .reduce((sum, e) => addPaise(sum, e.amountMinor), 0);
  const lowStockCount = state.products.filter(
    (p) => p.status === 'active' && p.stockQty <= p.reorderPoint,
  ).length;
  const expiryAlertCount = state.products.filter((p) => p.trackExpiry && p.expiryDateIso).length;
  const supplierAlertCount = state.supplierBills.filter(
    (b) => b.reviewStatus === 'pending_review',
  ).length;

  return {
    businessId: state.business.id,
    todaySalesMinor,
    paymentsReceivedMinor,
    creditGivenMinor,
    outstandingReceivablesMinor,
    expensesMinor,
    estimatedGrossProfitMinor,
    lowStockCount,
    expiryAlertCount,
    supplierAlertCount,
    isDemo: true,
    updatedAt: new Date().toISOString(),
  };
}

function nextId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function createDemoSandboxApiClient(): MerchantApiClient {
  const state = createInitialSandboxState();

  const applySaleInternal = (input: {
    customerId?: string;
    customerName?: string;
    tenders: Array<{ method: 'cash' | 'upi' | 'card' | 'credit'; amountMinor: number }>;
    lines: Array<{ productId: string; quantity: number }>;
    idempotencyKey: string;
    discountMinor?: number;
  }): { sale: Sale; invoice: Invoice } => {
    const existing = state.sales.find((s) => s.idempotencyKey === input.idempotencyKey);
    if (existing) {
      return {
        sale: existing,
        invoice: {
          id: `inv_${existing.id}`,
          businessId: state.business.id,
          saleId: existing.id,
          receiptNumber: existing.receiptNumber,
          issuedAt: existing.createdAt,
          grandTotalMinor: existing.grandTotalMinor,
          paidMinor: existing.paidMinor,
          creditMinor: existing.creditMinor,
          currency: 'INR',
          status: existing.status === 'reversed' ? 'reversed' : 'issued',
        },
      };
    }

    const items: SaleLineItem[] = input.lines.map((line) => {
      const prod = state.products.find((p) => p.id === line.productId);
      if (!prod) throw new Error(`Product ${line.productId} not found`);
      const lineSubtotalMinor = Math.round(prod.sellingPriceMinor * line.quantity);
      const lineTaxMinor = Math.round((lineSubtotalMinor * prod.taxRateBps) / 10_000);
      const lineTotalMinor = addPaise(lineSubtotalMinor, lineTaxMinor);
      prod.stockQty = Math.max(0, Number((prod.stockQty - line.quantity).toFixed(3)));
      prod.updatedAt = new Date().toISOString();
      return {
        productId: prod.id,
        productName: prod.name,
        quantity: line.quantity,
        unit: prod.baseUnit,
        baseUnit: prod.baseUnit,
        baseQuantity: line.quantity,
        unitPriceMinor: prod.sellingPriceMinor,
        purchaseCostMinor: prod.purchaseCostMinor,
        taxRateBps: prod.taxRateBps,
        lineSubtotalMinor,
        lineTaxMinor,
        lineTotalMinor,
      };
    });

    const subtotalMinor = items.reduce((sum, i) => addPaise(sum, i.lineSubtotalMinor), 0);
    const taxMinor = items.reduce((sum, i) => addPaise(sum, i.lineTaxMinor), 0);
    const discountMinor = input.discountMinor ?? 0;
    const grandTotalMinor = Math.max(
      0,
      subtractPaise(addPaise(subtotalMinor, taxMinor), discountMinor),
    );
    const creditMinor = input.tenders
      .filter((t) => t.method === 'credit')
      .reduce((sum, t) => addPaise(sum, t.amountMinor), 0);
    const paidMinor = Math.max(0, subtractPaise(grandTotalMinor, creditMinor));
    const estimatedCogsMinor = items.reduce(
      (sum, i) => addPaise(sum, Math.round(i.purchaseCostMinor * i.quantity)),
      0,
    );
    const nowIso = new Date().toISOString();
    const saleId = nextId('sale');
    const receiptNumber = `DN-${1001 + state.sales.length}`;

    let resolvedCustomerName = input.customerName;
    if (input.customerId && creditMinor > 0) {
      const customer = state.customers.find((c) => c.id === input.customerId);
      if (customer) {
        resolvedCustomerName = customer.name;
        customer.balanceProjectionMinor = addPaise(customer.balanceProjectionMinor, creditMinor);
        customer.updatedAt = nowIso;
        state.ledgerEvents.unshift({
          id: nextId('led'),
          businessId: state.business.id,
          customerId: customer.id,
          customerName: customer.name,
          eventType: 'sale_debit',
          sourceType: 'sale',
          sourceId: saleId,
          amountMinor: creditMinor,
          currency: 'INR',
          direction: 'debit',
          occurredAt: nowIso,
          recordedAt: nowIso,
          createdBy: state.userProfile.uid,
          idempotencyKey: `${input.idempotencyKey}_udhar`,
          reason: `POS Udhar #${receiptNumber}`,
        });
      }
    }

    const sale: Sale = {
      id: saleId,
      businessId: state.business.id,
      receiptNumber,
      customerId: input.customerId,
      customerName: resolvedCustomerName,
      items,
      subtotalMinor,
      discountMinor,
      taxMinor,
      grandTotalMinor,
      paidMinor,
      creditMinor,
      estimatedCogsMinor,
      estimatedGrossProfitMinor: subtractPaise(grandTotalMinor, estimatedCogsMinor),
      tenders: input.tenders,
      currency: 'INR',
      status: 'posted',
      idempotencyKey: input.idempotencyKey,
      createdBy: state.userProfile.uid,
      createdAt: nowIso,
    };

    state.sales.unshift(sale);
    const invoice: Invoice = {
      id: `inv_${sale.id}`,
      businessId: state.business.id,
      saleId: sale.id,
      receiptNumber,
      issuedAt: nowIso,
      customerId: input.customerId,
      customerName: resolvedCustomerName,
      grandTotalMinor,
      paidMinor,
      creditMinor,
      currency: 'INR',
      status: 'issued',
    };
    state.invoices.unshift(invoice);
    return { sale, invoice };
  };

  return {
    async upsertUserProfile(input: UpsertUserProfileInput): Promise<UserProfile> {
      state.userProfile = {
        ...state.userProfile,
        displayName: input.displayName,
        preferredLanguage: input.preferredLanguage,
        updatedAt: new Date().toISOString(),
      };
      return state.userProfile;
    },

    async createBusiness(
      input: CreateBusinessInput,
    ): Promise<{ business: Business; membership: BusinessMember }> {
      state.business = {
        ...state.business,
        name: input.name,
        businessType: input.businessType,
        address: input.address,
        city: input.city,
        state: input.state,
        phone: input.phone,
        defaultLanguage: input.defaultLanguage,
        updatedAt: new Date().toISOString(),
      };
      return { business: state.business, membership: state.staffMembers[0]! };
    },

    async bootstrapDemoBusiness(
      _input: BootstrapDemoBusinessInput,
    ): Promise<{ business: Business; membership: BusinessMember }> {
      return { business: state.business, membership: state.staffMembers[0]! };
    },

    async updateShopProfile(input: UpdateShopProfileInput): Promise<Business> {
      state.business = {
        ...state.business,
        name: input.name ?? state.business.name,
        city: input.city ?? state.business.city,
        state: input.state ?? state.business.state,
        defaultLanguage: input.defaultLanguage ?? state.business.defaultLanguage,
        updatedAt: new Date().toISOString(),
      };
      return state.business;
    },

    async inviteStaff(input: InviteStaffInput): Promise<StaffInvite> {
      const nowIso = new Date().toISOString();
      const invite: StaffInvite = {
        id: nextId('inv'),
        businessId: state.business.id,
        businessName: state.business.name,
        inviteCode: Math.random().toString(36).slice(2, 10).toUpperCase(),
        role: input.role,
        targetEmail: input.targetEmail,
        targetPhoneE164: input.targetPhoneE164,
        invitedBy: state.userProfile.uid,
        status: 'pending',
        expiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      state.pendingInvites.unshift(invite);
      return invite;
    },

    async acceptStaffInvite(_input: AcceptStaffInviteInput) {
      return {
        businessId: state.business.id,
        membership: state.staffMembers[0]!,
      };
    },

    async updateMemberRole(input: UpdateMemberRoleInput): Promise<BusinessMember> {
      const m = state.staffMembers.find((x) => x.uid === input.targetUid) ?? state.staffMembers[0]!;
      m.role = input.nextRole;
      m.updatedAt = new Date().toISOString();
      return m;
    },

    async revokeMember(input: RevokeMemberInput): Promise<BusinessMember> {
      const m = state.staffMembers.find((x) => x.uid === input.targetUid) ?? state.staffMembers[0]!;
      m.status = 'revoked';
      m.updatedAt = new Date().toISOString();
      return m;
    },

    async getBusinessContext(_input: GetBusinessContextInput = {}): Promise<BusinessContextPayload> {
      return {
        userProfile: state.userProfile,
        memberships: state.memberships,
        activeBusiness: state.business,
        activeMembership: state.staffMembers[0]!,
        dashboardSummary: buildDashboardSummary(state),
        staffMembers: state.staffMembers,
        pendingInvites: state.pendingInvites,
      };
    },

    async upsertProduct(input: UpsertProductInput): Promise<Product> {
      const nowIso = new Date().toISOString();
      const existing = input.productId
        ? state.products.find((p) => p.id === input.productId)
        : undefined;
      if (existing) {
        Object.assign(existing, {
          name: input.name,
          normalizedName: normalizeSearchTerm(input.name),
          aliases: input.aliases ?? existing.aliases,
          sku: input.sku,
          barcode: input.barcode,
          category: input.category,
          baseUnit: input.baseUnit,
          sellingPriceMinor: input.sellingPriceMinor,
          purchaseCostMinor: input.purchaseCostMinor,
          taxRateBps: input.taxRateBps,
          reorderPoint: input.reorderPoint,
          status: input.status ?? existing.status,
          updatedAt: nowIso,
        });
        return existing;
      }
      const created: Product = {
        id: nextId('prod'),
        businessId: state.business.id,
        name: input.name,
        normalizedName: normalizeSearchTerm(input.name),
        aliases: input.aliases ?? [],
        sku: input.sku,
        barcode: input.barcode,
        category: input.category,
        baseUnit: input.baseUnit,
        unitConversions: [],
        sellingPriceMinor: input.sellingPriceMinor,
        purchaseCostMinor: input.purchaseCostMinor,
        taxRateBps: input.taxRateBps,
        currency: 'INR',
        stockQty: 0,
        reorderPoint: input.reorderPoint ?? 5,
        trackExpiry: input.trackExpiry ?? false,
        status: input.status ?? 'active',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      state.products.unshift(created);
      return created;
    },

    async adjustStock(
      input: AdjustStockInput,
    ): Promise<{ product: Product; movement: InventoryMovement }> {
      const prod = state.products.find((p) => p.id === input.productId);
      if (!prod) throw new Error('Product not found');
      const nowIso = new Date().toISOString();
      const delta = input.direction === 'adjustment_in' ? input.quantity : -input.quantity;
      prod.stockQty = Math.max(0, Number((prod.stockQty + delta).toFixed(3)));
      prod.updatedAt = nowIso;
      const movement: InventoryMovement = {
        id: nextId('mov'),
        businessId: state.business.id,
        productId: prod.id,
        productName: prod.name,
        movementType: input.direction,
        quantity: input.quantity,
        unit: input.unit,
        baseUnit: prod.baseUnit,
        baseQuantityDelta: delta,
        sourceType: 'manual',
        reason: input.reason,
        occurredAt: nowIso,
        idempotencyKey: input.idempotencyKey,
        createdBy: state.userProfile.uid,
        createdAt: nowIso,
      };
      state.movements.unshift(movement);
      return { product: prod, movement };
    },

    async listProducts(
      input: ListProductsInput,
    ): Promise<{ items: Product[]; nextCursorId: string | null }> {
      const q = input.search ? normalizeSearchTerm(input.search) : '';
      const filtered = state.products.filter((p) => {
        if (p.status !== 'active') return false;
        if (input.lowStockOnly && p.stockQty > p.reorderPoint) return false;
        if (!q) return true;
        return (
          p.normalizedName.includes(q) ||
          (p.barcode && p.barcode.includes(q)) ||
          p.aliases.some((a) => normalizeSearchTerm(a).includes(q))
        );
      });
      return { items: filtered.slice(0, input.limit ?? 50), nextCursorId: null };
    },

    async listProductMovements(input: ListProductMovementsInput): Promise<InventoryMovement[]> {
      return state.movements.filter((m) => m.productId === input.productId);
    },

    async importProductsCsv(input: ImportProductsCsvInput): Promise<{ importedCount: number }> {
      let count = 0;
      for (const row of input.rows) {
        const prod = await this.upsertProduct({
          businessId: state.business.id,
          name: row.name,
          category: row.category,
          baseUnit: row.baseUnit,
          unitConversions: [],
          sellingPriceMinor: row.sellingPriceMinor,
          purchaseCostMinor: row.purchaseCostMinor,
          taxRateBps: 0,
          reorderPoint: row.reorderPoint,
          trackExpiry: false,
          aliases: row.aliases ?? [],
          status: 'active',
        });
        if (row.stockQty > 0) {
          await this.adjustStock({
            businessId: state.business.id,
            productId: prod.id,
            direction: 'adjustment_in',
            quantity: row.stockQty,
            unit: row.baseUnit,
            reason: 'csv_import',
            idempotencyKey: nextId('csv'),
          });
        }
        count += 1;
      }
      return { importedCount: count };
    },

    async upsertCustomer(input: UpsertCustomerInput): Promise<Customer> {
      const nowIso = new Date().toISOString();
      const existing = input.customerId
        ? state.customers.find((c) => c.id === input.customerId)
        : undefined;
      if (existing) {
        existing.name = input.name;
        existing.normalizedName = normalizeSearchTerm(input.name);
        existing.phoneE164 = input.phoneE164;
        existing.preferredLanguage = input.preferredLanguage;
        existing.creditLimitMinor = input.creditLimitMinor;
        existing.updatedAt = nowIso;
        return existing;
      }
      const created: Customer = {
        id: nextId('cust'),
        businessId: state.business.id,
        name: input.name,
        normalizedName: normalizeSearchTerm(input.name),
        phoneE164: input.phoneE164,
        preferredLanguage: input.preferredLanguage,
        communicationConsent: input.communicationConsent,
        creditLimitMinor: input.creditLimitMinor,
        balanceProjectionMinor: 0,
        status: 'active',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      state.customers.unshift(created);
      return created;
    },

    async listCustomers(_input: ListCustomersInput): Promise<Customer[]> {
      return state.customers.map((c) => ({ ...c }));
    },

    async createSale(input: CreateSaleInput): Promise<{ sale: Sale; invoice: Invoice }> {
      return applySaleInternal({
        customerId: input.customerId,
        tenders: input.tenders,
        lines: input.items.map((l) => ({ productId: l.productId, quantity: l.quantity })),
        idempotencyKey: input.idempotencyKey,
        discountMinor: input.discountMinor,
      });
    },

    async reverseSale(input: ReverseSaleInput): Promise<Sale> {
      const sale = state.sales.find((s) => s.id === input.saleId);
      if (!sale) throw new Error('Sale not found');
      if (sale.status === 'reversed') return sale;
      sale.status = 'reversed';
      sale.reversedBy = state.userProfile.uid;
      sale.reversalReason = input.reason;
      sale.reversedAt = new Date().toISOString();
      return sale;
    },

    async listSales(input: ListSalesInput): Promise<Sale[]> {
      return state.sales.slice(0, input.limit ?? 30);
    },

    async recordCustomerPayment(
      input: RecordCustomerPaymentInput,
    ): Promise<{ event: LedgerEvent; updatedBalanceMinor: number }> {
      const customer = state.customers.find((c) => c.id === input.customerId);
      if (!customer) throw new Error('Customer not found');
      const nowIso = new Date().toISOString();
      customer.balanceProjectionMinor = subtractPaise(
        customer.balanceProjectionMinor,
        input.amountMinor,
      );
      customer.updatedAt = nowIso;
      const event: LedgerEvent = {
        id: nextId('led'),
        businessId: state.business.id,
        customerId: customer.id,
        customerName: customer.name,
        eventType: 'payment_credit',
        sourceType: 'payment',
        sourceId: nextId('pay'),
        amountMinor: input.amountMinor,
        currency: 'INR',
        direction: 'credit',
        occurredAt: nowIso,
        recordedAt: nowIso,
        createdBy: state.userProfile.uid,
        idempotencyKey: input.idempotencyKey,
        reason: input.notes,
      };
      state.ledgerEvents.unshift(event);
      return { event, updatedBalanceMinor: customer.balanceProjectionMinor };
    },

    async listLedgerEvents(input: ListLedgerEventsInput): Promise<LedgerEvent[]> {
      return input.customerId
        ? state.ledgerEvents.filter((e) => e.customerId === input.customerId)
        : [...state.ledgerEvents];
    },

    async reconcileCustomerBalance(input: ReconcileCustomerBalanceInput) {
      const customer = state.customers.find((c) => c.id === input.customerId);
      const bal = customer?.balanceProjectionMinor ?? 0;
      return {
        customerId: input.customerId,
        projectedMinor: bal,
        authoritativeMinor: bal,
        inSync: true,
      };
    },

    async upsertSupplier(input: UpsertSupplierInput): Promise<Supplier> {
      const nowIso = new Date().toISOString();
      const created: Supplier = {
        id: input.supplierId ?? nextId('sup'),
        businessId: state.business.id,
        name: input.name,
        normalizedName: normalizeSearchTerm(input.name),
        phoneE164: input.phoneE164,
        gstin: input.gstin,
        address: input.address,
        payableMinor: 0,
        status: input.status ?? 'active',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      state.suppliers.unshift(created);
      return created;
    },

    async listSuppliers(_input: ListSuppliersInput): Promise<Supplier[]> {
      return [...state.suppliers];
    },

    async scanSupplierBill(input: ScanSupplierBillInput): Promise<SupplierBill> {
      const rawText =
        input.rawBillText ||
        'Supplier: Pune Agro Wholesale Traders\nSunpure Sunflower Oil 10 l @ 136\nUnpolished Toor Dal 15 kg @ 148';

      const res = await fetch('/api/bill-scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rawBillText: rawText,
          catalogHints: state.products.map((p) => ({
            id: p.id,
            name: p.name,
            aliases: p.aliases,
            baseUnit: p.baseUnit,
          })),
        }),
      });
      const json = (await res.json()) as {
        result: {
          supplierName: string;
          billNumber?: string;
          billDateIso?: string;
          overallConfidence: number;
          uncertain: boolean;
          uncertaintyReasons: string[];
          items: Array<{
            rawItemName: string;
            matchedProductId?: string;
            quantity: number;
            unit: Product['baseUnit'];
            unitCostMinor: number;
            lineTotalMinor: number;
            confidence: number;
            uncertainFields: string[];
          }>;
          subtotalMinor: number;
          taxMinor: number;
          grandTotalMinor: number;
        };
      };

      const extracted = json.result;
      const items = extracted.items.map((item) => {
        const matched = item.matchedProductId
          ? state.products.find((p) => p.id === item.matchedProductId)
          : undefined;
        const marginEvaluation = evaluateMarginGuardLine({
          product: matched,
          extractedQuantity: item.quantity,
          extractedUnit: item.unit,
          extractedUnitCostMinor: item.unitCostMinor,
        });
        return {
          ...item,
          marginEvaluation,
        };
      });

      const nowIso = new Date().toISOString();
      const bill: SupplierBill = {
        id: nextId('bill'),
        businessId: state.business.id,
        supplierName: extracted.supplierName,
        billNumber: extracted.billNumber,
        billDateIso: extracted.billDateIso,
        extractionStatus: extracted.uncertain ? 'uncertain' : 'extracted',
        overallConfidence: extracted.overallConfidence,
        uncertaintyReasons: extracted.uncertaintyReasons,
        items,
        subtotalMinor: extracted.subtotalMinor,
        taxMinor: extracted.taxMinor,
        grandTotalMinor: extracted.grandTotalMinor,
        paidMinor: 0,
        currency: 'INR',
        reviewStatus: 'pending_review',
        createdBy: state.userProfile.uid,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      state.supplierBills.unshift(bill);
      return bill;
    },

    async confirmSupplierBill(input: ConfirmSupplierBillInput): Promise<SupplierBill> {
      const bill = state.supplierBills.find((b) => b.id === input.billId);
      if (!bill) throw new Error('Bill not found');
      const nowIso = new Date().toISOString();
      for (const item of input.items) {
        const prod = state.products.find((p) => p.id === item.matchedProductId);
        if (prod) {
          prod.stockQty = Number((prod.stockQty + item.quantity).toFixed(3));
          prod.purchaseCostMinor = item.unitCostMinor;
          prod.updatedAt = nowIso;
        }
      }
      bill.reviewStatus = 'confirmed';
      bill.confirmedBy = state.userProfile.uid;
      bill.confirmedAt = nowIso;
      bill.updatedAt = nowIso;
      return bill;
    },

    async listSupplierBills(_input: ListSupplierBillsInput): Promise<SupplierBill[]> {
      return [...state.supplierBills];
    },

    async proposeOrAnswerCopilot(input: ProposeCopilotInput) {
      state.aiQuotaUsed += 1;
      const res = await fetch('/api/copilot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          utterance: input.utterance,
          language: input.language,
          mode: input.mode,
          catalogHints: state.products.map((p) => ({
            id: p.id,
            name: p.name,
            aliases: p.aliases,
            baseUnit: p.baseUnit,
            sellingPriceMinor: p.sellingPriceMinor,
            stockQty: p.stockQty,
          })),
          customerHints: state.customers.map((c) => ({
            id: c.id,
            name: c.name,
            phone: c.phoneE164 ?? '',
            currentBalanceMinor: c.balanceProjectionMinor,
          })),
          supplierHints: state.suppliers.map((s) => ({
            id: s.id,
            name: s.name,
          })),
        }),
      });
      const json = (await res.json()) as { result: CopilotParsedOutput };
      const parsed = json.result;
      const nowIso = new Date().toISOString();

      let readOnlyData: Record<string, unknown> | undefined;
      if (parsed.intent === 'sales_summary') {
        const summary = buildDashboardSummary(state);
        readOnlyData = {
          todaySalesMinor: summary.todaySalesMinor,
          paymentsReceivedMinor: summary.paymentsReceivedMinor,
          creditGivenMinor: summary.creditGivenMinor,
          outstandingReceivablesMinor: summary.outstandingReceivablesMinor,
        };
      } else if (parsed.intent === 'stock_query') {
        readOnlyData = {
          lowStockProducts: state.products
            .filter((p) => p.stockQty <= p.reorderPoint)
            .map((p) => ({ name: p.name, stockQty: p.stockQty, unit: p.baseUnit })),
        };
      } else if (parsed.intent === 'pending_payment_query') {
        readOnlyData = {
          pendingCustomers: state.customers
            .filter((c) => c.balanceProjectionMinor > 0)
            .map((c) => ({ name: c.name, balanceMinor: c.balanceProjectionMinor })),
        };
      }

      let action: CopilotAction | null = null;
      if (parsed.payload) {
        const payload = parsed.payload as CopilotProposedPayload;
        action = {
          id: nextId('act'),
          businessId: state.business.id,
          conversationId: input.conversationId ?? nextId('conv'),
          intent: parsed.intent,
          status: 'pending_confirmation',
          confidence: parsed.confidence,
          payload,
          payloadHash: computeCopilotPayloadHash(payload),
          humanSummary: buildCopilotHumanSummary(payload, input.language),
          warnings: parsed.warnings,
          expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
          createdByUid: state.userProfile.uid,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        state.actions.unshift(action);
      }

      const conversation: CopilotConversation = {
        id: action?.conversationId ?? input.conversationId ?? nextId('conv'),
        businessId: state.business.id,
        title: input.utterance.slice(0, 60),
        createdByUid: state.userProfile.uid,
        language: input.language,
        messages: [
          {
            id: nextId('msg'),
            role: 'user',
            text: input.utterance,
            language: input.language,
            mode: input.mode,
            createdByUid: state.userProfile.uid,
            createdAt: nowIso,
          },
          {
            id: nextId('msg'),
            role: 'assistant',
            text: parsed.assistantReply,
            language: input.language,
            mode: 'text',
            actionId: action?.id,
            createdByUid: 'copilot',
            createdAt: nowIso,
          },
        ],
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      state.conversations.unshift(conversation);

      return {
        conversation,
        action,
        quota: { used: state.aiQuotaUsed, limit: 100 },
        readOnlyData,
      };
    },

    async reviseCopilotAction(input: ReviseCopilotActionInput): Promise<CopilotAction> {
      const act = state.actions.find((a) => a.id === input.actionId);
      if (!act) throw new Error('Action not found');
      act.payload = input.payload as CopilotProposedPayload;
      act.payloadHash = computeCopilotPayloadHash(act.payload);
      act.humanSummary = buildCopilotHumanSummary(act.payload, 'en');
      act.updatedAt = new Date().toISOString();
      return act;
    },

    async confirmCopilotAction(input: ConfirmCopilotActionInput): Promise<CopilotAction> {
      const act = state.actions.find((a) => a.id === input.actionId);
      if (!act) throw new Error('Action not found');
      if (act.payloadHash !== input.expectedPayloadHash) {
        throw new Error('Payload hash mismatch — please review updated draft');
      }
      if (act.status === 'confirmed') return act;

      const p = act.payload;
      if (p.kind === 'sale') {
        const total = p.lines.reduce((sum, l) => {
          const prod = state.products.find((x) => x.id === l.productId);
          return addPaise(
            sum,
            Math.round((l.unitPriceMinor ?? prod?.sellingPriceMinor ?? 0) * l.quantity),
          );
        }, 0);
        applySaleInternal({
          customerId: p.customerId,
          customerName: p.customerName,
          tenders: [{ method: p.paymentMethod, amountMinor: total }],
          lines: p.lines.map((l) => ({ productId: l.productId, quantity: l.quantity })),
          idempotencyKey: input.idempotencyKey,
        });
      } else if (p.kind === 'udhar') {
        const total = p.lines.reduce((sum, l) => {
          const prod = state.products.find((x) => x.id === l.productId);
          return addPaise(
            sum,
            Math.round((l.unitPriceMinor ?? prod?.sellingPriceMinor ?? 0) * l.quantity),
          );
        }, 0);
        applySaleInternal({
          customerId: p.customerId,
          customerName: p.customerName,
          tenders: [{ method: 'credit', amountMinor: total }],
          lines: p.lines.map((l) => ({ productId: l.productId, quantity: l.quantity })),
          idempotencyKey: input.idempotencyKey,
        });
      } else if (p.kind === 'payment') {
        await this.recordCustomerPayment({
          businessId: state.business.id,
          customerId: p.customerId,
          amountMinor: p.amountMinor,
          method: p.method,
          idempotencyKey: input.idempotencyKey,
        });
      } else if (p.kind === 'stock_update') {
        await this.adjustStock({
          businessId: state.business.id,
          productId: p.productId,
          direction: p.deltaQty >= 0 ? 'adjustment_in' : 'adjustment_out',
          quantity: Math.abs(p.deltaQty),
          unit: p.unit,
          reason: p.reason,
          idempotencyKey: input.idempotencyKey,
        });
      }

      act.status = 'confirmed';
      act.confirmedAt = new Date().toISOString();
      act.updatedAt = act.confirmedAt;
      return act;
    },

    async cancelCopilotAction(input: CancelCopilotActionInput): Promise<CopilotAction> {
      const act = state.actions.find((a) => a.id === input.actionId);
      if (!act) throw new Error('Action not found');
      act.status = 'cancelled';
      act.cancelledAt = new Date().toISOString();
      act.updatedAt = act.cancelledAt;
      return act;
    },

    async listAiConversations(_input: ListAiConversationsInput) {
      return {
        conversations: [...state.conversations],
        pendingActions: state.actions.filter((a) => a.status === 'pending_confirmation'),
      };
    },

    async createExpense(input: CreateExpenseInput): Promise<Expense> {
      const nowIso = new Date().toISOString();
      const exp: Expense = {
        id: nextId('exp'),
        businessId: state.business.id,
        category: input.category,
        description: input.description,
        paidTo: input.paidTo,
        amountMinor: input.amountMinor,
        method: input.method,
        currency: 'INR',
        incurredAt: input.incurredAt ?? nowIso,
        status: 'active',
        idempotencyKey: input.idempotencyKey,
        createdBy: state.userProfile.uid,
        createdAt: nowIso,
      };
      state.expenses.unshift(exp);
      return exp;
    },

    async voidExpense(input: VoidExpenseInput): Promise<Expense> {
      const exp = state.expenses.find((e) => e.id === input.expenseId);
      if (!exp) throw new Error('Expense not found');
      exp.status = 'voided';
      exp.voidReason = input.reason;
      exp.voidedBy = state.userProfile.uid;
      exp.voidedAt = new Date().toISOString();
      return exp;
    },

    async listExpenses(_input: ListExpensesInput): Promise<Expense[]> {
      return [...state.expenses];
    },

    async createPurchaseOrder(input: CreatePurchaseOrderInput): Promise<PurchaseOrder> {
      const nowIso = new Date().toISOString();
      const items = input.items.map((l) => {
        const prod = state.products.find((p) => p.id === l.productId);
        return {
          productId: l.productId,
          productName: prod?.name ?? l.productId,
          quantity: l.quantity,
          unit: l.unit,
          unitCostMinor: l.unitCostMinor,
          lineTotalMinor: Math.round(l.quantity * l.unitCostMinor),
        };
      });
      const totalMinor = items.reduce((sum, l) => addPaise(sum, l.lineTotalMinor), 0);
      const sup = state.suppliers.find((s) => s.id === input.supplierId);
      const po: PurchaseOrder = {
        id: nextId('po'),
        businessId: state.business.id,
        poNumber: `PO-${101 + state.purchaseOrders.length}`,
        supplierId: input.supplierId,
        supplierName: sup?.name ?? 'Supplier',
        status: 'draft',
        items,
        totalMinor,
        currency: 'INR',
        notes: input.notes,
        idempotencyKey: input.idempotencyKey,
        createdBy: state.userProfile.uid,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      state.purchaseOrders.unshift(po);
      return po;
    },

    async updatePurchaseOrderStatus(input: UpdatePurchaseOrderStatusInput): Promise<PurchaseOrder> {
      const po = state.purchaseOrders.find((x) => x.id === input.purchaseOrderId);
      if (!po) throw new Error('PO not found');
      po.status = input.nextStatus;
      po.updatedAt = new Date().toISOString();
      return po;
    },

    async listPurchaseOrders(_input: ListPurchaseOrdersInput): Promise<PurchaseOrder[]> {
      return [...state.purchaseOrders];
    },

    async recordSupplierPayment(
      input: RecordSupplierPaymentInput,
    ): Promise<{ payment: SupplierPayment; updatedPayableMinor: number }> {
      const sup = state.suppliers.find((s) => s.id === input.supplierId);
      if (!sup) throw new Error('Supplier not found');
      sup.payableMinor = Math.max(0, subtractPaise(sup.payableMinor, input.amountMinor));
      const payment: SupplierPayment = {
        id: nextId('spay'),
        businessId: state.business.id,
        supplierId: sup.id,
        supplierName: sup.name,
        amountMinor: input.amountMinor,
        method: input.method,
        reference: input.reference,
        notes: input.notes,
        currency: 'INR',
        idempotencyKey: input.idempotencyKey,
        createdBy: state.userProfile.uid,
        recordedAt: new Date().toISOString(),
      };
      state.supplierPayments.unshift(payment);
      return { payment, updatedPayableMinor: sup.payableMinor };
    },

    async getFinancialReport(
      input: GetFinancialReportInput,
    ): Promise<{ summary: FinancialReportSummary; csvContent: string; expenses: Expense[] }> {
      const summary = computeFinancialReportSummary({
        startDateIso: input.startDateIso,
        endDateIso: input.endDateIso,
        sales: state.sales,
        expenses: state.expenses,
        ledgerEvents: state.ledgerEvents,
        supplierPayments: state.supplierPayments,
        products: state.products,
      });
      const csvContent = [
        'Metric,Amount (INR)',
        `Gross Sales,${(summary.grossSalesMinor / 100).toFixed(2)}`,
        `Estimated COGS,${(summary.estimatedCogsMinor / 100).toFixed(2)}`,
        `Operating Expenses,${(summary.totalExpensesMinor / 100).toFixed(2)}`,
        `Net Cash Flow,${(summary.netCashFlowMinor / 100).toFixed(2)}`,
      ].join('\n');
      return { summary, csvContent, expenses: [...state.expenses] };
    },

    async createCampaignDraft(input: CreateCampaignDraftInput): Promise<MarketingCampaign> {
      const nowIso = new Date().toISOString();
      const eligibleCustomers = state.customers.filter(
        (c) =>
          c.communicationConsent &&
          (input.goal !== 'khata_reminder' || c.balanceProjectionMinor > 0),
      );
      const recipients = eligibleCustomers.map((c) => {
        const msg = buildLocalizedCampaignMessage({
          shopName: state.business.name,
          customerName: c.name,
          language: input.language,
          goal: input.goal,
          offerHeadline: input.offerHeadline,
          balanceMinor: c.balanceProjectionMinor,
        });
        return {
          customerId: c.id,
          customerName: c.name,
          phoneE164: c.phoneE164,
          language: input.language,
          balanceMinor: c.balanceProjectionMinor,
          messageText: msg,
          whatsappUrl: buildWhatsAppShareUrl(c.phoneE164, msg),
        };
      });
      const campaign: MarketingCampaign = {
        id: nextId('camp'),
        businessId: state.business.id,
        title: input.title,
        goal: input.goal,
        language: input.language,
        offerHeadline: input.offerHeadline,
        recipients,
        eligibleCount: recipients.length,
        skippedNoConsentCount: 0,
        skippedCooldownCount: 0,
        cooldownHours: 24,
        status: 'draft',
        createdBy: state.userProfile.uid,
        idempotencyKey: input.idempotencyKey,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      state.campaigns.unshift(campaign);
      return campaign;
    },

    async markCampaignRecipientShared(
      input: MarkCampaignRecipientSharedInput,
    ): Promise<MarketingCampaign> {
      const camp = state.campaigns.find((c) => c.id === input.campaignId);
      if (!camp) throw new Error('Campaign not found');
      const rec = camp.recipients.find((r) => r.customerId === input.customerId);
      if (rec) {
        rec.sharedAt = new Date().toISOString();
      }
      camp.updatedAt = new Date().toISOString();
      return camp;
    },

    async listCampaignDrafts(_input: ListCampaignDraftsInput): Promise<MarketingCampaign[]> {
      return [...state.campaigns];
    },

    async registerPushToken(input: RegisterPushTokenInput): Promise<PushTokenRegistration> {
      return {
        id: nextId('push'),
        uid: state.userProfile.uid,
        token: input.token,
        platform: input.platform,
        updatedAt: new Date().toISOString(),
      };
    },

    async listBusinessNotifications(_input: ListNotificationsInput): Promise<BusinessNotification[]> {
      return [...state.notifications];
    },

    async markNotificationRead(input: MarkNotificationReadInput) {
      const n = state.notifications.find((x) => x.id === input.notificationId);
      if (n) n.read = true;
      return { id: input.notificationId, read: true };
    },

    async getPlatformOperatorContext(): Promise<{ operator: PlatformRoleRecord }> {
      throw new Error('Platform admin requires operator login');
    },
    async bootstrapEmulatorOperator(): Promise<{ operator: PlatformRoleRecord }> {
      throw new Error('Platform admin requires operator login');
    },
    async adminListTenants(_input: AdminListTenantsInput): Promise<PlatformTenantSummary[]> {
      return [];
    },
    async adminUpdateTenantConfig(_input: AdminUpdateTenantConfigInput): Promise<PlatformTenantSummary> {
      throw new Error('Platform admin requires operator login');
    },
    async adminListAuditLogs(_input: AdminListAuditLogsInput): Promise<PlatformAuditRecord[]> {
      return [];
    },
  };
}

let cachedSandboxApi: MerchantApiClient | null = null;

export function getDemoSandboxApiClient(): MerchantApiClient {
  if (!cachedSandboxApi) {
    cachedSandboxApi = createDemoSandboxApiClient();
  }
  return cachedSandboxApi;
}

export function resetDemoSandboxApiClient(): void {
  cachedSandboxApi = null;
}
