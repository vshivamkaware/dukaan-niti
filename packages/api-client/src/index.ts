import {
  getApp,
  getApps,
  initializeApp,
  type FirebaseApp,
  type FirebaseOptions,
} from 'firebase/app';
import {
  connectAuthEmulator,
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  type Auth,
  type Unsubscribe,
  type User,
} from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore, type Firestore } from 'firebase/firestore';
import {
  connectFunctionsEmulator,
  getFunctions,
  httpsCallable,
  type Functions,
} from 'firebase/functions';
import type {
  Business,
  BusinessMember,
  BusinessNotification,
  CopilotAction,
  CopilotConversation,
  Customer,
  DashboardSummary,
  Expense,
  FinancialReportSummary,
  InventoryMovement,
  Invoice,
  LedgerEvent,
  MarketingCampaign,
  PlatformAuditRecord,
  PlatformRoleRecord,
  PlatformTenantSummary,
  Product,
  PurchaseOrder,
  PushTokenRegistration,
  Sale,
  StaffInvite,
  Supplier,
  SupplierBill,
  SupplierPayment,
  UserMembershipSummary,
  UserProfile,
} from '@dukaan-niti/domain';
import {
  AcceptStaffInviteInputSchema,
  AdjustStockInputSchema,
  AdminListAuditLogsInputSchema,
  AdminListTenantsInputSchema,
  AdminUpdateTenantConfigInputSchema,
  BootstrapDemoBusinessInputSchema,
  CancelCopilotActionInputSchema,
  ConfirmCopilotActionInputSchema,
  ConfirmSupplierBillInputSchema,
  CreateBusinessInputSchema,
  CreateCampaignDraftInputSchema,
  CreateExpenseInputSchema,
  CreatePurchaseOrderInputSchema,
  CreateSaleInputSchema,
  GetBusinessContextInputSchema,
  GetFinancialReportInputSchema,
  ImportProductsCsvInputSchema,
  InviteStaffInputSchema,
  ListAiConversationsInputSchema,
  ListCampaignDraftsInputSchema,
  ListCustomersInputSchema,
  ListExpensesInputSchema,
  ListLedgerEventsInputSchema,
  ListNotificationsInputSchema,
  ListProductMovementsInputSchema,
  ListProductsInputSchema,
  ListPurchaseOrdersInputSchema,
  ListSalesInputSchema,
  ListSupplierBillsInputSchema,
  ListSuppliersInputSchema,
  MarkCampaignRecipientSharedInputSchema,
  MarkNotificationReadInputSchema,
  ProposeCopilotInputSchema,
  ReconcileCustomerBalanceInputSchema,
  RecordCustomerPaymentInputSchema,
  RecordSupplierPaymentInputSchema,
  RegisterPushTokenInputSchema,
  ReverseSaleInputSchema,
  ReviseCopilotActionInputSchema,
  RevokeMemberInputSchema,
  ScanSupplierBillInputSchema,
  UpdateMemberRoleInputSchema,
  UpdatePurchaseOrderStatusInputSchema,
  UpdateShopProfileInputSchema,
  UpsertCustomerInputSchema,
  UpsertProductInputSchema,
  UpsertSupplierInputSchema,
  UpsertUserProfileInputSchema,
  VoidExpenseInputSchema,
  type AcceptStaffInviteInput,
  type AdjustStockInput,
  type AdminListAuditLogsInput,
  type AdminListTenantsInput,
  type AdminUpdateTenantConfigInput,
  type BootstrapDemoBusinessInput,
  type CancelCopilotActionInput,
  type ConfirmCopilotActionInput,
  type ConfirmSupplierBillInput,
  type CreateBusinessInput,
  type CreateCampaignDraftInput,
  type CreateExpenseInput,
  type CreatePurchaseOrderInput,
  type CreateSaleInput,
  type GetBusinessContextInput,
  type GetFinancialReportInput,
  type ImportProductsCsvInput,
  type InviteStaffInput,
  type ListAiConversationsInput,
  type ListCampaignDraftsInput,
  type ListCustomersInput,
  type ListExpensesInput,
  type ListLedgerEventsInput,
  type ListNotificationsInput,
  type ListProductMovementsInput,
  type ListProductsInput,
  type ListPurchaseOrdersInput,
  type ListSalesInput,
  type ListSupplierBillsInput,
  type ListSuppliersInput,
  type MarkCampaignRecipientSharedInput,
  type MarkNotificationReadInput,
  type ProposeCopilotInput,
  type ReconcileCustomerBalanceInput,
  type RecordCustomerPaymentInput,
  type RecordSupplierPaymentInput,
  type RegisterPushTokenInput,
  type ReverseSaleInput,
  type ReviseCopilotActionInput,
  type RevokeMemberInput,
  type ScanSupplierBillInput,
  type UpdatePurchaseOrderStatusInput,
  type VoidExpenseInput,
  type UpdateMemberRoleInput,
  type UpdateShopProfileInput,
  type UpsertCustomerInput,
  type UpsertProductInput,
  type UpsertSupplierInput,
  type UpsertUserProfileInput,
} from '@dukaan-niti/validation';

export interface FirebaseClientEnv {
  apiKey?: string;
  authDomain?: string;
  projectId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId?: string;
  useEmulator: boolean;
  emulatorHost?: string;
}

export interface HealthCheckResponse {
  status: 'ok';
  service: 'dukaan-niti-functions';
  emulator: boolean;
  timestampIso: string;
}

export interface BusinessContextPayload {
  userProfile: UserProfile | null;
  memberships: UserMembershipSummary[];
  activeBusiness: Business | null;
  activeMembership: BusinessMember | null;
  dashboardSummary: DashboardSummary | null;
  staffMembers: BusinessMember[];
  pendingInvites: StaffInvite[];
}

export function resolveFirebaseOptions(env: FirebaseClientEnv): FirebaseOptions {
  const projectId = env.projectId?.trim() || 'demo-dukaan-niti';
  if (env.useEmulator) {
    return {
      apiKey: env.apiKey?.trim() || 'demo-api-key',
      authDomain: env.authDomain?.trim() || `${projectId}.firebaseapp.com`,
      projectId,
      storageBucket: env.storageBucket?.trim() || `${projectId}.firebasestorage.app`,
      messagingSenderId: env.messagingSenderId?.trim() || '000000000000',
      appId: env.appId?.trim() || '1:000000000000:web:demo',
    };
  }

  if (!env.apiKey || !env.projectId || !env.appId) {
    throw new Error(
      'Missing required Firebase client configuration (apiKey, projectId, appId) when emulator mode is disabled.',
    );
  }

  return {
    apiKey: env.apiKey,
    authDomain: env.authDomain,
    projectId: env.projectId,
    storageBucket: env.storageBucket,
    messagingSenderId: env.messagingSenderId,
    appId: env.appId,
  };
}

let emulatorsConnected = false;

export interface FirebaseClientServices {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
  functions: Functions;
}

export function getFirebaseClient(env: FirebaseClientEnv): FirebaseClientServices {
  const app = getApps().length > 0 ? getApp() : initializeApp(resolveFirebaseOptions(env));
  const auth = getAuth(app);
  const db = getFirestore(app);
  const functions = getFunctions(app, 'asia-south1');

  if (env.useEmulator && !emulatorsConnected) {
    const host = env.emulatorHost?.trim() || '127.0.0.1';
    connectAuthEmulator(auth, `http://${host}:9099`, { disableWarnings: true });
    connectFirestoreEmulator(db, host, 8080);
    connectFunctionsEmulator(functions, host, 5001);
    emulatorsConnected = true;
  }

  return { app, auth, db, functions };
}

export function createIdempotencyKey(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`;
}

export function subscribeAuthState(auth: Auth, listener: (user: User | null) => void): Unsubscribe {
  return onAuthStateChanged(auth, listener);
}

export async function signInWithEmail(auth: Auth, email: string, password: string) {
  return signInWithEmailAndPassword(auth, email, password);
}

export async function signOutClient(auth: Auth): Promise<void> {
  return signOut(auth);
}

export function createMerchantApiClient(functions: Functions) {
  return {
    async upsertUserProfile(input: UpsertUserProfileInput): Promise<UserProfile> {
      const payload = UpsertUserProfileInputSchema.parse(input);
      const fn = httpsCallable<UpsertUserProfileInput, UserProfile>(functions, 'upsertUserProfile');
      const res = await fn(payload);
      return res.data;
    },

    async createBusiness(
      input: CreateBusinessInput,
    ): Promise<{ business: Business; membership: BusinessMember }> {
      const payload = CreateBusinessInputSchema.parse(input);
      const fn = httpsCallable<
        CreateBusinessInput,
        { business: Business; membership: BusinessMember }
      >(functions, 'createBusiness');
      const res = await fn(payload);
      return res.data;
    },

    async bootstrapDemoBusiness(
      input: BootstrapDemoBusinessInput,
    ): Promise<{ business: Business; membership: BusinessMember }> {
      const payload = BootstrapDemoBusinessInputSchema.parse(input);
      const fn = httpsCallable<
        BootstrapDemoBusinessInput,
        { business: Business; membership: BusinessMember }
      >(functions, 'bootstrapDemoBusiness');
      const res = await fn(payload);
      return res.data;
    },

    async updateShopProfile(input: UpdateShopProfileInput): Promise<Business> {
      const payload = UpdateShopProfileInputSchema.parse(input);
      const fn = httpsCallable<UpdateShopProfileInput, Business>(functions, 'updateShopProfile');
      const res = await fn(payload);
      return res.data;
    },

    async inviteStaff(input: InviteStaffInput): Promise<StaffInvite> {
      const payload = InviteStaffInputSchema.parse(input);
      const fn = httpsCallable<InviteStaffInput, StaffInvite>(functions, 'inviteStaff');
      const res = await fn(payload);
      return res.data;
    },

    async acceptStaffInvite(
      input: AcceptStaffInviteInput,
    ): Promise<{ businessId: string; membership: BusinessMember }> {
      const payload = AcceptStaffInviteInputSchema.parse(input);
      const fn = httpsCallable<
        AcceptStaffInviteInput,
        { businessId: string; membership: BusinessMember }
      >(functions, 'acceptStaffInvite');
      const res = await fn(payload);
      return res.data;
    },

    async updateMemberRole(input: UpdateMemberRoleInput): Promise<BusinessMember> {
      const payload = UpdateMemberRoleInputSchema.parse(input);
      const fn = httpsCallable<UpdateMemberRoleInput, BusinessMember>(
        functions,
        'updateMemberRole',
      );
      const res = await fn(payload);
      return res.data;
    },

    async revokeMember(input: RevokeMemberInput): Promise<BusinessMember> {
      const payload = RevokeMemberInputSchema.parse(input);
      const fn = httpsCallable<RevokeMemberInput, BusinessMember>(functions, 'revokeMember');
      const res = await fn(payload);
      return res.data;
    },

    async getBusinessContext(input: GetBusinessContextInput = {}): Promise<BusinessContextPayload> {
      const payload = GetBusinessContextInputSchema.parse(input);
      const fn = httpsCallable<GetBusinessContextInput, BusinessContextPayload>(
        functions,
        'getBusinessContext',
      );
      const res = await fn(payload);
      return res.data;
    },

    async upsertProduct(input: UpsertProductInput): Promise<Product> {
      const payload = UpsertProductInputSchema.parse(input);
      const fn = httpsCallable<UpsertProductInput, Product>(functions, 'upsertProduct');
      const res = await fn(payload);
      return res.data;
    },

    async adjustStock(
      input: AdjustStockInput,
    ): Promise<{ product: Product; movement: InventoryMovement }> {
      const payload = AdjustStockInputSchema.parse(input);
      const fn = httpsCallable<AdjustStockInput, { product: Product; movement: InventoryMovement }>(
        functions,
        'adjustStock',
      );
      const res = await fn(payload);
      return res.data;
    },

    async listProducts(
      input: ListProductsInput,
    ): Promise<{ items: Product[]; nextCursorId: string | null }> {
      const payload = ListProductsInputSchema.parse(input);
      const fn = httpsCallable<
        ListProductsInput,
        { items: Product[]; nextCursorId: string | null }
      >(functions, 'listProducts');
      const res = await fn(payload);
      return res.data;
    },

    async listProductMovements(input: ListProductMovementsInput): Promise<InventoryMovement[]> {
      const payload = ListProductMovementsInputSchema.parse(input);
      const fn = httpsCallable<ListProductMovementsInput, InventoryMovement[]>(
        functions,
        'listProductMovements',
      );
      const res = await fn(payload);
      return res.data;
    },

    async importProductsCsv(input: ImportProductsCsvInput): Promise<{ importedCount: number }> {
      const payload = ImportProductsCsvInputSchema.parse(input);
      const fn = httpsCallable<ImportProductsCsvInput, { importedCount: number }>(
        functions,
        'importProductsCsv',
      );
      const res = await fn(payload);
      return res.data;
    },

    async upsertCustomer(input: UpsertCustomerInput): Promise<Customer> {
      const payload = UpsertCustomerInputSchema.parse(input);
      const fn = httpsCallable<UpsertCustomerInput, Customer>(functions, 'upsertCustomer');
      const res = await fn(payload);
      return res.data;
    },

    async listCustomers(input: ListCustomersInput): Promise<Customer[]> {
      const payload = ListCustomersInputSchema.parse(input);
      const fn = httpsCallable<ListCustomersInput, Customer[]>(functions, 'listCustomers');
      const res = await fn(payload);
      return res.data;
    },

    async createSale(input: CreateSaleInput): Promise<{ sale: Sale; invoice: Invoice }> {
      const payload = CreateSaleInputSchema.parse(input);
      const fn = httpsCallable<CreateSaleInput, { sale: Sale; invoice: Invoice }>(
        functions,
        'createSale',
      );
      const res = await fn(payload);
      return res.data;
    },

    async reverseSale(input: ReverseSaleInput): Promise<Sale> {
      const payload = ReverseSaleInputSchema.parse(input);
      const fn = httpsCallable<ReverseSaleInput, Sale>(functions, 'reverseSale');
      const res = await fn(payload);
      return res.data;
    },

    async listSales(input: ListSalesInput): Promise<Sale[]> {
      const payload = ListSalesInputSchema.parse(input);
      const fn = httpsCallable<ListSalesInput, Sale[]>(functions, 'listSales');
      const res = await fn(payload);
      return res.data;
    },

    async recordCustomerPayment(
      input: RecordCustomerPaymentInput,
    ): Promise<{ event: LedgerEvent; updatedBalanceMinor: number }> {
      const payload = RecordCustomerPaymentInputSchema.parse(input);
      const fn = httpsCallable<
        RecordCustomerPaymentInput,
        { event: LedgerEvent; updatedBalanceMinor: number }
      >(functions, 'recordCustomerPayment');
      const res = await fn(payload);
      return res.data;
    },

    async listLedgerEvents(input: ListLedgerEventsInput): Promise<LedgerEvent[]> {
      const payload = ListLedgerEventsInputSchema.parse(input);
      const fn = httpsCallable<ListLedgerEventsInput, LedgerEvent[]>(functions, 'listLedgerEvents');
      const res = await fn(payload);
      return res.data;
    },

    async reconcileCustomerBalance(input: ReconcileCustomerBalanceInput): Promise<{
      customerId: string;
      projectedMinor: number;
      authoritativeMinor: number;
      inSync: boolean;
    }> {
      const payload = ReconcileCustomerBalanceInputSchema.parse(input);
      const fn = httpsCallable<
        ReconcileCustomerBalanceInput,
        {
          customerId: string;
          projectedMinor: number;
          authoritativeMinor: number;
          inSync: boolean;
        }
      >(functions, 'reconcileCustomerBalance');
      const res = await fn(payload);
      return res.data;
    },

    async upsertSupplier(input: UpsertSupplierInput): Promise<Supplier> {
      const payload = UpsertSupplierInputSchema.parse(input);
      const fn = httpsCallable<UpsertSupplierInput, Supplier>(functions, 'upsertSupplier');
      const res = await fn(payload);
      return res.data;
    },

    async listSuppliers(input: ListSuppliersInput): Promise<Supplier[]> {
      const payload = ListSuppliersInputSchema.parse(input);
      const fn = httpsCallable<ListSuppliersInput, Supplier[]>(functions, 'listSuppliers');
      const res = await fn(payload);
      return res.data;
    },

    async scanSupplierBill(input: ScanSupplierBillInput): Promise<SupplierBill> {
      const payload = ScanSupplierBillInputSchema.parse(input);
      const fn = httpsCallable<ScanSupplierBillInput, SupplierBill>(functions, 'scanSupplierBill');
      const res = await fn(payload);
      return res.data;
    },

    async confirmSupplierBill(input: ConfirmSupplierBillInput): Promise<SupplierBill> {
      const payload = ConfirmSupplierBillInputSchema.parse(input);
      const fn = httpsCallable<ConfirmSupplierBillInput, SupplierBill>(
        functions,
        'confirmSupplierBill',
      );
      const res = await fn(payload);
      return res.data;
    },

    async listSupplierBills(input: ListSupplierBillsInput): Promise<SupplierBill[]> {
      const payload = ListSupplierBillsInputSchema.parse(input);
      const fn = httpsCallable<ListSupplierBillsInput, SupplierBill[]>(
        functions,
        'listSupplierBills',
      );
      const res = await fn(payload);
      return res.data;
    },

    async proposeOrAnswerCopilot(input: ProposeCopilotInput): Promise<{
      conversation: CopilotConversation;
      action: CopilotAction | null;
      quota: { used: number; limit: number };
      readOnlyData?: Record<string, unknown>;
    }> {
      const payload = ProposeCopilotInputSchema.parse(input);
      const fn = httpsCallable<
        ProposeCopilotInput,
        {
          conversation: CopilotConversation;
          action: CopilotAction | null;
          quota: { used: number; limit: number };
          readOnlyData?: Record<string, unknown>;
        }
      >(functions, 'proposeOrAnswerCopilot');
      const res = await fn(payload);
      return res.data;
    },

    async reviseCopilotAction(input: ReviseCopilotActionInput): Promise<CopilotAction> {
      const payload = ReviseCopilotActionInputSchema.parse(input);
      const fn = httpsCallable<ReviseCopilotActionInput, CopilotAction>(
        functions,
        'reviseCopilotAction',
      );
      const res = await fn(payload);
      return res.data;
    },

    async confirmCopilotAction(input: ConfirmCopilotActionInput): Promise<CopilotAction> {
      const payload = ConfirmCopilotActionInputSchema.parse(input);
      const fn = httpsCallable<ConfirmCopilotActionInput, CopilotAction>(
        functions,
        'confirmCopilotAction',
      );
      const res = await fn(payload);
      return res.data;
    },

    async cancelCopilotAction(input: CancelCopilotActionInput): Promise<CopilotAction> {
      const payload = CancelCopilotActionInputSchema.parse(input);
      const fn = httpsCallable<CancelCopilotActionInput, CopilotAction>(
        functions,
        'cancelCopilotAction',
      );
      const res = await fn(payload);
      return res.data;
    },

    async listAiConversations(
      input: ListAiConversationsInput,
    ): Promise<{ conversations: CopilotConversation[]; pendingActions: CopilotAction[] }> {
      const payload = ListAiConversationsInputSchema.parse(input);
      const fn = httpsCallable<
        ListAiConversationsInput,
        { conversations: CopilotConversation[]; pendingActions: CopilotAction[] }
      >(functions, 'listAiConversations');
      const res = await fn(payload);
      return res.data;
    },

    async createExpense(input: CreateExpenseInput): Promise<Expense> {
      const payload = CreateExpenseInputSchema.parse(input);
      const fn = httpsCallable<CreateExpenseInput, Expense>(functions, 'createExpense');
      const res = await fn(payload);
      return res.data;
    },

    async voidExpense(input: VoidExpenseInput): Promise<Expense> {
      const payload = VoidExpenseInputSchema.parse(input);
      const fn = httpsCallable<VoidExpenseInput, Expense>(functions, 'voidExpense');
      const res = await fn(payload);
      return res.data;
    },

    async listExpenses(input: ListExpensesInput): Promise<Expense[]> {
      const payload = ListExpensesInputSchema.parse(input);
      const fn = httpsCallable<ListExpensesInput, Expense[]>(functions, 'listExpenses');
      const res = await fn(payload);
      return res.data;
    },

    async createPurchaseOrder(input: CreatePurchaseOrderInput): Promise<PurchaseOrder> {
      const payload = CreatePurchaseOrderInputSchema.parse(input);
      const fn = httpsCallable<CreatePurchaseOrderInput, PurchaseOrder>(
        functions,
        'createPurchaseOrder',
      );
      const res = await fn(payload);
      return res.data;
    },

    async updatePurchaseOrderStatus(input: UpdatePurchaseOrderStatusInput): Promise<PurchaseOrder> {
      const payload = UpdatePurchaseOrderStatusInputSchema.parse(input);
      const fn = httpsCallable<UpdatePurchaseOrderStatusInput, PurchaseOrder>(
        functions,
        'updatePurchaseOrderStatus',
      );
      const res = await fn(payload);
      return res.data;
    },

    async listPurchaseOrders(input: ListPurchaseOrdersInput): Promise<PurchaseOrder[]> {
      const payload = ListPurchaseOrdersInputSchema.parse(input);
      const fn = httpsCallable<ListPurchaseOrdersInput, PurchaseOrder[]>(
        functions,
        'listPurchaseOrders',
      );
      const res = await fn(payload);
      return res.data;
    },

    async recordSupplierPayment(
      input: RecordSupplierPaymentInput,
    ): Promise<{ payment: SupplierPayment; updatedPayableMinor: number }> {
      const payload = RecordSupplierPaymentInputSchema.parse(input);
      const fn = httpsCallable<
        RecordSupplierPaymentInput,
        { payment: SupplierPayment; updatedPayableMinor: number }
      >(functions, 'recordSupplierPayment');
      const res = await fn(payload);
      return res.data;
    },

    async getFinancialReport(
      input: GetFinancialReportInput,
    ): Promise<{ summary: FinancialReportSummary; csvContent: string; expenses: Expense[] }> {
      const payload = GetFinancialReportInputSchema.parse(input);
      const fn = httpsCallable<
        GetFinancialReportInput,
        { summary: FinancialReportSummary; csvContent: string; expenses: Expense[] }
      >(functions, 'getFinancialReport');
      const res = await fn(payload);
      return res.data;
    },

    async createCampaignDraft(input: CreateCampaignDraftInput): Promise<MarketingCampaign> {
      const payload = CreateCampaignDraftInputSchema.parse(input);
      const fn = httpsCallable<CreateCampaignDraftInput, MarketingCampaign>(
        functions,
        'createCampaignDraft',
      );
      const res = await fn(payload);
      return res.data;
    },

    async markCampaignRecipientShared(
      input: MarkCampaignRecipientSharedInput,
    ): Promise<MarketingCampaign> {
      const payload = MarkCampaignRecipientSharedInputSchema.parse(input);
      const fn = httpsCallable<MarkCampaignRecipientSharedInput, MarketingCampaign>(
        functions,
        'markCampaignRecipientShared',
      );
      const res = await fn(payload);
      return res.data;
    },

    async listCampaignDrafts(input: ListCampaignDraftsInput): Promise<MarketingCampaign[]> {
      const payload = ListCampaignDraftsInputSchema.parse(input);
      const fn = httpsCallable<ListCampaignDraftsInput, MarketingCampaign[]>(
        functions,
        'listCampaignDrafts',
      );
      const res = await fn(payload);
      return res.data;
    },

    async registerPushToken(input: RegisterPushTokenInput): Promise<PushTokenRegistration> {
      const payload = RegisterPushTokenInputSchema.parse(input);
      const fn = httpsCallable<RegisterPushTokenInput, PushTokenRegistration>(
        functions,
        'registerPushToken',
      );
      const res = await fn(payload);
      return res.data;
    },

    async listBusinessNotifications(
      input: ListNotificationsInput,
    ): Promise<BusinessNotification[]> {
      const payload = ListNotificationsInputSchema.parse(input);
      const fn = httpsCallable<ListNotificationsInput, BusinessNotification[]>(
        functions,
        'listBusinessNotifications',
      );
      const res = await fn(payload);
      return res.data;
    },

    async markNotificationRead(
      input: MarkNotificationReadInput,
    ): Promise<{ id: string; read: boolean }> {
      const payload = MarkNotificationReadInputSchema.parse(input);
      const fn = httpsCallable<MarkNotificationReadInput, { id: string; read: boolean }>(
        functions,
        'markNotificationRead',
      );
      const res = await fn(payload);
      return res.data;
    },

    async getPlatformOperatorContext(): Promise<{ operator: PlatformRoleRecord }> {
      const fn = httpsCallable<Record<string, never>, { operator: PlatformRoleRecord }>(
        functions,
        'getPlatformOperatorContext',
      );
      const res = await fn({});
      return res.data;
    },

    async adminListTenants(input: AdminListTenantsInput): Promise<PlatformTenantSummary[]> {
      const payload = AdminListTenantsInputSchema.parse(input);
      const fn = httpsCallable<AdminListTenantsInput, PlatformTenantSummary[]>(
        functions,
        'adminListTenants',
      );
      const res = await fn(payload);
      return res.data;
    },

    async adminUpdateTenantConfig(
      input: AdminUpdateTenantConfigInput,
    ): Promise<PlatformTenantSummary> {
      const payload = AdminUpdateTenantConfigInputSchema.parse(input);
      const fn = httpsCallable<AdminUpdateTenantConfigInput, PlatformTenantSummary>(
        functions,
        'adminUpdateTenantConfig',
      );
      const res = await fn(payload);
      return res.data;
    },

    async adminListAuditLogs(input: AdminListAuditLogsInput): Promise<PlatformAuditRecord[]> {
      const payload = AdminListAuditLogsInputSchema.parse(input);
      const fn = httpsCallable<AdminListAuditLogsInput, PlatformAuditRecord[]>(
        functions,
        'adminListAuditLogs',
      );
      const res = await fn(payload);
      return res.data;
    },
  };
}

export * from './offlineQueue.js';
