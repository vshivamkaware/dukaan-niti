import {
  getApp,
  getApps,
  initializeApp,
  type FirebaseApp,
  type FirebaseOptions,
} from 'firebase/app';
import {
  connectAuthEmulator,
  createUserWithEmailAndPassword,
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
  if (env.useEmulator) {
    // Local Firebase Emulators in this repo run under `demo-dukaan-niti` (`.firebaserc`).
    const projectId = 'demo-dukaan-niti';
    return {
      apiKey: env.apiKey?.trim() || 'demo-api-key',
      authDomain: env.authDomain?.trim() || `${projectId}.firebaseapp.com`,
      projectId,
      storageBucket: env.storageBucket?.trim() || `${projectId}.firebasestorage.app`,
      messagingSenderId: env.messagingSenderId?.trim() || '000000000000',
      appId: env.appId?.trim() || '1:000000000000:web:demo',
    };
  }

  const projectId = env.projectId?.trim();
  if (!env.apiKey || !projectId || !env.appId) {
    throw new Error(
      'Missing required Firebase client configuration (apiKey, projectId, appId) when emulator mode is disabled.',
    );
  }

  return {
    apiKey: env.apiKey,
    authDomain: env.authDomain,
    projectId,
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

  const g = globalThis as typeof globalThis & { __dukaanNitiEmulatorsConnected?: boolean };
  if (env.useEmulator && !emulatorsConnected && !g.__dukaanNitiEmulatorsConnected) {
    const host = env.emulatorHost?.trim() || '127.0.0.1';
    try {
      connectAuthEmulator(auth, `http://${host}:9099`, { disableWarnings: true });
    } catch {
      // Auth emulator already attached across HMR reload.
    }
    try {
      connectFirestoreEmulator(db, host, 8080);
    } catch {
      // Firestore emulator already attached.
    }
    try {
      connectFunctionsEmulator(functions, host, 5001);
    } catch {
      // Functions emulator already attached.
    }
    emulatorsConnected = true;
    g.__dukaanNitiEmulatorsConnected = true;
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

export async function createUserWithEmail(auth: Auth, email: string, password: string) {
  return createUserWithEmailAndPassword(auth, email, password);
}

export async function signOutClient(auth: Auth): Promise<void> {
  return signOut(auth);
}

/**
 * Recursively omit null/undefined object keys before Zod validation and Cloud Functions serialization.
 * Firebase `httpsCallable` serializes explicit `null` values verbatim, which fails `.optional()` fields on the server.
 */
export function stripNullishDeep<T>(value: T): T {
  if (value === null || value === undefined) {
    return undefined as T;
  }
  if (Array.isArray(value)) {
    return value
      .map((item) => stripNullishDeep(item))
      .filter((item) => item !== undefined) as unknown as T;
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      if (entry === null || entry === undefined) {
        continue;
      }
      const cleaned = stripNullishDeep(entry);
      if (cleaned !== undefined) {
        out[key] = cleaned;
      }
    }
    return out as T;
  }
  return value;
}

/**
 * Convert raw Zod JSON arrays and Firebase callable errors into readable user-facing messages.
 */
export function formatUserFriendlyError(err: unknown): string {
  const errCode =
    typeof err === 'object' && err !== null && 'code' in err && typeof err.code === 'string'
      ? err.code.trim()
      : '';
  const rawMessage = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  const trimmed = rawMessage.trim();
  if (!trimmed && !errCode) {
    return 'Something went wrong. Please check your connection and try again.';
  }

  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    try {
      const issues = JSON.parse(trimmed) as Array<{ path?: string[]; message?: string }>;
      if (Array.isArray(issues) && issues.length > 0) {
        const first = issues[0];
        const field = first?.path?.filter(Boolean).join('.');
        if (first?.message) {
          return field ? `${field}: ${first.message}` : first.message;
        }
      }
    } catch {
      // Fall back to regular error parsing below.
    }
  }

  const normalized = trimmed
    .replace(/^FirebaseError:\s*/i, '')
    .replace(/^functions\/[a-z-]+:\s*/i, '')
    .replace(/\s*\(functions\/[a-z-]+\)\.?$/i, '')
    .trim();

  const lower = `${errCode} ${normalized}`.toLowerCase();
  if (
    lower.includes('auth/invalid-credential') ||
    lower.includes('auth/invalid-login-credentials') ||
    lower.includes('invalid_login_credentials') ||
    lower.includes('auth/wrong-password') ||
    lower.includes('auth/user-not-found')
  ) {
    return 'Incorrect email or password. If this is a new account, switch to Create Account first.';
  }
  if (lower.includes('auth/email-already-in-use')) {
    return 'An account with this email already exists. Please use Sign In instead.';
  }
  if (lower.includes('auth/weak-password')) {
    return 'Password must be at least 6 characters long.';
  }
  if (lower.includes('auth/invalid-email')) {
    return 'Please enter a valid email address.';
  }
  if (lower.includes('auth/network-request-failed')) {
    return 'Cannot reach Firebase Auth. Check your network or ensure Firebase Emulators are running.';
  }
  if (lower.includes('auth/too-many-requests')) {
    return 'Too many login attempts. Please wait a moment and try again.';
  }
  if (lower.includes('unauthenticated') || lower.includes('auth-invalid')) {
    return 'Please sign in again to continue.';
  }
  if (lower.includes('permission-denied') || lower.includes('platform operator access required')) {
    return normalized || 'You do not have permission to perform this action.';
  }
  if (lower.includes('resource-exhausted') || lower.includes('quota')) {
    return 'Daily AI or request limit reached. Please retry shortly or confirm manually.';
  }
  if (lower === 'internal' || lower.includes('functions/internal')) {
    return 'Unable to reach Dukaan-Niti Cloud Functions. Ensure Firebase Emulators are running cleanly.';
  }
  if (
    lower.includes('failed to fetch') ||
    lower.includes('network') ||
    lower.includes('unavailable')
  ) {
    return 'Cannot reach Dukaan-Niti API. Check your internet connection or local Firebase Emulators.';
  }
  return normalized || 'Request could not be completed. Please try again.';
}

async function invokeCallable<TInput, TOutput>(
  functions: Functions,
  name: string,
  schema: { parse: (val: unknown) => TInput },
  rawInput: TInput,
): Promise<TOutput> {
  const cleaned = stripNullishDeep(rawInput);
  const payload = stripNullishDeep(schema.parse(cleaned));
  const fn = httpsCallable<TInput, TOutput>(functions, name);
  const res = await fn(payload);
  return res.data;
}

export function createMerchantApiClient(functions: Functions) {
  return {
    async upsertUserProfile(input: UpsertUserProfileInput): Promise<UserProfile> {
      return invokeCallable(functions, 'upsertUserProfile', UpsertUserProfileInputSchema, input);
    },

    async createBusiness(
      input: CreateBusinessInput,
    ): Promise<{ business: Business; membership: BusinessMember }> {
      return invokeCallable(functions, 'createBusiness', CreateBusinessInputSchema, input);
    },

    async bootstrapDemoBusiness(
      input: BootstrapDemoBusinessInput,
    ): Promise<{ business: Business; membership: BusinessMember }> {
      return invokeCallable(
        functions,
        'bootstrapDemoBusiness',
        BootstrapDemoBusinessInputSchema,
        input,
      );
    },

    async updateShopProfile(input: UpdateShopProfileInput): Promise<Business> {
      return invokeCallable(functions, 'updateShopProfile', UpdateShopProfileInputSchema, input);
    },

    async inviteStaff(input: InviteStaffInput): Promise<StaffInvite> {
      return invokeCallable(functions, 'inviteStaff', InviteStaffInputSchema, input);
    },

    async acceptStaffInvite(
      input: AcceptStaffInviteInput,
    ): Promise<{ businessId: string; membership: BusinessMember }> {
      return invokeCallable(functions, 'acceptStaffInvite', AcceptStaffInviteInputSchema, input);
    },

    async updateMemberRole(input: UpdateMemberRoleInput): Promise<BusinessMember> {
      return invokeCallable(functions, 'updateMemberRole', UpdateMemberRoleInputSchema, input);
    },

    async revokeMember(input: RevokeMemberInput): Promise<BusinessMember> {
      return invokeCallable(functions, 'revokeMember', RevokeMemberInputSchema, input);
    },

    async getBusinessContext(input: GetBusinessContextInput = {}): Promise<BusinessContextPayload> {
      return invokeCallable(functions, 'getBusinessContext', GetBusinessContextInputSchema, input);
    },

    async upsertProduct(input: UpsertProductInput): Promise<Product> {
      return invokeCallable(functions, 'upsertProduct', UpsertProductInputSchema, input);
    },

    async adjustStock(
      input: AdjustStockInput,
    ): Promise<{ product: Product; movement: InventoryMovement }> {
      return invokeCallable(functions, 'adjustStock', AdjustStockInputSchema, input);
    },

    async listProducts(
      input: ListProductsInput,
    ): Promise<{ items: Product[]; nextCursorId: string | null }> {
      return invokeCallable(functions, 'listProducts', ListProductsInputSchema, input);
    },

    async listProductMovements(input: ListProductMovementsInput): Promise<InventoryMovement[]> {
      return invokeCallable(
        functions,
        'listProductMovements',
        ListProductMovementsInputSchema,
        input,
      );
    },

    async importProductsCsv(input: ImportProductsCsvInput): Promise<{ importedCount: number }> {
      return invokeCallable(functions, 'importProductsCsv', ImportProductsCsvInputSchema, input);
    },

    async upsertCustomer(input: UpsertCustomerInput): Promise<Customer> {
      return invokeCallable(functions, 'upsertCustomer', UpsertCustomerInputSchema, input);
    },

    async listCustomers(input: ListCustomersInput): Promise<Customer[]> {
      return invokeCallable(functions, 'listCustomers', ListCustomersInputSchema, input);
    },

    async createSale(input: CreateSaleInput): Promise<{ sale: Sale; invoice: Invoice }> {
      return invokeCallable(functions, 'createSale', CreateSaleInputSchema, input);
    },

    async reverseSale(input: ReverseSaleInput): Promise<Sale> {
      return invokeCallable(functions, 'reverseSale', ReverseSaleInputSchema, input);
    },

    async listSales(input: ListSalesInput): Promise<Sale[]> {
      return invokeCallable(functions, 'listSales', ListSalesInputSchema, input);
    },

    async recordCustomerPayment(
      input: RecordCustomerPaymentInput,
    ): Promise<{ event: LedgerEvent; updatedBalanceMinor: number }> {
      return invokeCallable(
        functions,
        'recordCustomerPayment',
        RecordCustomerPaymentInputSchema,
        input,
      );
    },

    async listLedgerEvents(input: ListLedgerEventsInput): Promise<LedgerEvent[]> {
      return invokeCallable(functions, 'listLedgerEvents', ListLedgerEventsInputSchema, input);
    },

    async reconcileCustomerBalance(input: ReconcileCustomerBalanceInput): Promise<{
      customerId: string;
      projectedMinor: number;
      authoritativeMinor: number;
      inSync: boolean;
    }> {
      return invokeCallable(
        functions,
        'reconcileCustomerBalance',
        ReconcileCustomerBalanceInputSchema,
        input,
      );
    },

    async upsertSupplier(input: UpsertSupplierInput): Promise<Supplier> {
      return invokeCallable(functions, 'upsertSupplier', UpsertSupplierInputSchema, input);
    },

    async listSuppliers(input: ListSuppliersInput): Promise<Supplier[]> {
      return invokeCallable(functions, 'listSuppliers', ListSuppliersInputSchema, input);
    },

    async scanSupplierBill(input: ScanSupplierBillInput): Promise<SupplierBill> {
      return invokeCallable(functions, 'scanSupplierBill', ScanSupplierBillInputSchema, input);
    },

    async confirmSupplierBill(input: ConfirmSupplierBillInput): Promise<SupplierBill> {
      return invokeCallable(
        functions,
        'confirmSupplierBill',
        ConfirmSupplierBillInputSchema,
        input,
      );
    },

    async listSupplierBills(input: ListSupplierBillsInput): Promise<SupplierBill[]> {
      return invokeCallable(functions, 'listSupplierBills', ListSupplierBillsInputSchema, input);
    },

    async proposeOrAnswerCopilot(input: ProposeCopilotInput): Promise<{
      conversation: CopilotConversation;
      action: CopilotAction | null;
      quota: { used: number; limit: number };
      readOnlyData?: Record<string, unknown>;
    }> {
      return invokeCallable(functions, 'proposeOrAnswerCopilot', ProposeCopilotInputSchema, input);
    },

    async reviseCopilotAction(input: ReviseCopilotActionInput): Promise<CopilotAction> {
      return invokeCallable(
        functions,
        'reviseCopilotAction',
        ReviseCopilotActionInputSchema,
        input,
      );
    },

    async confirmCopilotAction(input: ConfirmCopilotActionInput): Promise<CopilotAction> {
      return invokeCallable(
        functions,
        'confirmCopilotAction',
        ConfirmCopilotActionInputSchema,
        input,
      );
    },

    async cancelCopilotAction(input: CancelCopilotActionInput): Promise<CopilotAction> {
      return invokeCallable(
        functions,
        'cancelCopilotAction',
        CancelCopilotActionInputSchema,
        input,
      );
    },

    async listAiConversations(
      input: ListAiConversationsInput,
    ): Promise<{ conversations: CopilotConversation[]; pendingActions: CopilotAction[] }> {
      return invokeCallable(
        functions,
        'listAiConversations',
        ListAiConversationsInputSchema,
        input,
      );
    },

    async createExpense(input: CreateExpenseInput): Promise<Expense> {
      return invokeCallable(functions, 'createExpense', CreateExpenseInputSchema, input);
    },

    async voidExpense(input: VoidExpenseInput): Promise<Expense> {
      return invokeCallable(functions, 'voidExpense', VoidExpenseInputSchema, input);
    },

    async listExpenses(input: ListExpensesInput): Promise<Expense[]> {
      return invokeCallable(functions, 'listExpenses', ListExpensesInputSchema, input);
    },

    async createPurchaseOrder(input: CreatePurchaseOrderInput): Promise<PurchaseOrder> {
      return invokeCallable(
        functions,
        'createPurchaseOrder',
        CreatePurchaseOrderInputSchema,
        input,
      );
    },

    async updatePurchaseOrderStatus(input: UpdatePurchaseOrderStatusInput): Promise<PurchaseOrder> {
      return invokeCallable(
        functions,
        'updatePurchaseOrderStatus',
        UpdatePurchaseOrderStatusInputSchema,
        input,
      );
    },

    async listPurchaseOrders(input: ListPurchaseOrdersInput): Promise<PurchaseOrder[]> {
      return invokeCallable(functions, 'listPurchaseOrders', ListPurchaseOrdersInputSchema, input);
    },

    async recordSupplierPayment(
      input: RecordSupplierPaymentInput,
    ): Promise<{ payment: SupplierPayment; updatedPayableMinor: number }> {
      return invokeCallable(
        functions,
        'recordSupplierPayment',
        RecordSupplierPaymentInputSchema,
        input,
      );
    },

    async getFinancialReport(
      input: GetFinancialReportInput,
    ): Promise<{ summary: FinancialReportSummary; csvContent: string; expenses: Expense[] }> {
      return invokeCallable(functions, 'getFinancialReport', GetFinancialReportInputSchema, input);
    },

    async createCampaignDraft(input: CreateCampaignDraftInput): Promise<MarketingCampaign> {
      return invokeCallable(
        functions,
        'createCampaignDraft',
        CreateCampaignDraftInputSchema,
        input,
      );
    },

    async markCampaignRecipientShared(
      input: MarkCampaignRecipientSharedInput,
    ): Promise<MarketingCampaign> {
      return invokeCallable(
        functions,
        'markCampaignRecipientShared',
        MarkCampaignRecipientSharedInputSchema,
        input,
      );
    },

    async listCampaignDrafts(input: ListCampaignDraftsInput): Promise<MarketingCampaign[]> {
      return invokeCallable(functions, 'listCampaignDrafts', ListCampaignDraftsInputSchema, input);
    },

    async registerPushToken(input: RegisterPushTokenInput): Promise<PushTokenRegistration> {
      return invokeCallable(functions, 'registerPushToken', RegisterPushTokenInputSchema, input);
    },

    async listBusinessNotifications(
      input: ListNotificationsInput,
    ): Promise<BusinessNotification[]> {
      return invokeCallable(
        functions,
        'listBusinessNotifications',
        ListNotificationsInputSchema,
        input,
      );
    },

    async markNotificationRead(
      input: MarkNotificationReadInput,
    ): Promise<{ id: string; read: boolean }> {
      return invokeCallable(
        functions,
        'markNotificationRead',
        MarkNotificationReadInputSchema,
        input,
      );
    },

    async getPlatformOperatorContext(): Promise<{ operator: PlatformRoleRecord }> {
      const fn = httpsCallable<Record<string, never>, { operator: PlatformRoleRecord }>(
        functions,
        'getPlatformOperatorContext',
      );
      const res = await fn({});
      return res.data;
    },

    async bootstrapEmulatorOperator(): Promise<{ operator: PlatformRoleRecord }> {
      const fn = httpsCallable<Record<string, never>, { operator: PlatformRoleRecord }>(
        functions,
        'bootstrapEmulatorOperator',
      );
      const res = await fn({});
      return res.data;
    },

    async adminListTenants(input: AdminListTenantsInput): Promise<PlatformTenantSummary[]> {
      return invokeCallable(functions, 'adminListTenants', AdminListTenantsInputSchema, input);
    },

    async adminUpdateTenantConfig(
      input: AdminUpdateTenantConfigInput,
    ): Promise<PlatformTenantSummary> {
      return invokeCallable(
        functions,
        'adminUpdateTenantConfig',
        AdminUpdateTenantConfigInputSchema,
        input,
      );
    },

    async adminListAuditLogs(input: AdminListAuditLogsInput): Promise<PlatformAuditRecord[]> {
      return invokeCallable(functions, 'adminListAuditLogs', AdminListAuditLogsInputSchema, input);
    },
  };
}

export * from './offlineQueue.js';
export * from './medusaClient.js';
