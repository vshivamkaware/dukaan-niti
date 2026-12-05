import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

if (process.env.FUNCTIONS_EMULATOR === 'true') {
  for (const candidate of [resolve(process.cwd(), '../.env'), resolve(process.cwd(), '.env')]) {
    if (existsSync(candidate) && typeof process.loadEnvFile === 'function') {
      try {
        process.loadEnvFile(candidate);
      } catch {
        // Ignore .env load failures when env vars are already injected.
      }
      break;
    }
  }
}
import { setGlobalOptions } from 'firebase-functions/v2';
import { onCall, onRequest, type CallableRequest } from 'firebase-functions/v2/https';
import * as platformAdminService from './admin/platformAdminService.js';
import * as copilotService from './ai/copilotService.js';
import * as billScannerService from './bill-scanner/billScannerService.js';
import * as businessService from './businesses/businessService.js';
import * as customerService from './customers/customerService.js';
import * as expenseService from './expenses/expenseService.js';
import * as inventoryService from './inventory/inventoryService.js';
import * as ledgerService from './ledger/ledgerService.js';
import { requireAuthActor } from './lib/auth.js';
import { toHttpsError } from './lib/errors.js';
import * as marketingService from './marketing/marketingService.js';
import * as notificationService from './notifications/notificationService.js';
import * as reportsService from './reports/reportsService.js';
import * as salesService from './sales/salesService.js';
import * as suppliersService from './suppliers/suppliersService.js';

if (getApps().length === 0) {
  initializeApp();
}

setGlobalOptions({
  region: 'asia-south1',
  maxInstances: 10,
});

const db = getFirestore();

export interface HealthPayload {
  status: 'ok';
  service: 'dukaan-niti-functions';
  emulator: boolean;
  timestampIso: string;
}

export function buildHealthPayload(now: Date = new Date()): HealthPayload {
  return {
    status: 'ok',
    service: 'dukaan-niti-functions',
    emulator: process.env.FUNCTIONS_EMULATOR === 'true',
    timestampIso: now.toISOString(),
  };
}

function wrapAuthedCallable<TResult>(
  handler: (actor: ReturnType<typeof requireAuthActor>, data: unknown) => Promise<TResult>,
) {
  return onCall({ cors: true }, async (request: CallableRequest<unknown>) => {
    try {
      const actor = requireAuthActor(request.auth);
      return await handler(actor, request.data);
    } catch (error) {
      throw toHttpsError(error);
    }
  });
}

export const healthCheck = onRequest({ cors: false }, (_req, res) => {
  res.status(200).json(buildHealthPayload());
});

export const upsertUserProfile = wrapAuthedCallable((actor, data) =>
  businessService.upsertUserProfile(db, actor, data),
);

export const createBusiness = wrapAuthedCallable((actor, data) =>
  businessService.createBusiness(db, actor, data),
);

export const bootstrapDemoBusiness = wrapAuthedCallable((actor, data) =>
  businessService.bootstrapDemoBusiness(db, actor, data),
);

export const updateShopProfile = wrapAuthedCallable((actor, data) =>
  businessService.updateShopProfile(db, actor, data),
);

export const inviteStaff = wrapAuthedCallable((actor, data) =>
  businessService.inviteStaff(db, actor, data),
);

export const acceptStaffInvite = wrapAuthedCallable((actor, data) =>
  businessService.acceptStaffInvite(db, actor, data),
);

export const updateMemberRole = wrapAuthedCallable((actor, data) =>
  businessService.updateMemberRole(db, actor, data),
);

export const revokeMember = wrapAuthedCallable((actor, data) =>
  businessService.revokeMember(db, actor, data),
);

export const getBusinessContext = wrapAuthedCallable((actor, data) =>
  businessService.getBusinessContext(db, actor, data),
);

export const upsertProduct = wrapAuthedCallable((actor, data) =>
  inventoryService.upsertProduct(db, actor, data),
);

export const adjustStock = wrapAuthedCallable((actor, data) =>
  inventoryService.adjustStock(db, actor, data),
);

export const listProducts = wrapAuthedCallable((actor, data) =>
  inventoryService.listProducts(db, actor, data),
);

export const listProductMovements = wrapAuthedCallable((actor, data) =>
  inventoryService.listProductMovements(db, actor, data),
);

export const importProductsCsv = wrapAuthedCallable((actor, data) =>
  inventoryService.importProductsCsv(db, actor, data),
);

export const upsertCustomer = wrapAuthedCallable((actor, data) =>
  customerService.upsertCustomer(db, actor, data),
);

export const listCustomers = wrapAuthedCallable((actor, data) =>
  customerService.listCustomers(db, actor, data),
);

export const createSale = wrapAuthedCallable((actor, data) =>
  salesService.createSale(db, actor, data),
);

export const reverseSale = wrapAuthedCallable((actor, data) =>
  salesService.reverseSale(db, actor, data),
);

export const listSales = wrapAuthedCallable((actor, data) =>
  salesService.listSales(db, actor, data),
);

export const recordCustomerPayment = wrapAuthedCallable((actor, data) =>
  ledgerService.recordCustomerPayment(db, actor, data),
);

export const listLedgerEvents = wrapAuthedCallable((actor, data) =>
  ledgerService.listLedgerEvents(db, actor, data),
);

export const reconcileCustomerBalance = wrapAuthedCallable((actor, data) =>
  ledgerService.reconcileCustomerBalance(db, actor, data),
);

export const upsertSupplier = wrapAuthedCallable((actor, data) =>
  suppliersService.upsertSupplier(db, actor, data),
);

export const listSuppliers = wrapAuthedCallable((actor, data) =>
  suppliersService.listSuppliers(db, actor, data),
);

export const scanSupplierBill = wrapAuthedCallable((actor, data) =>
  billScannerService.scanSupplierBill(db, actor, data),
);

export const confirmSupplierBill = wrapAuthedCallable((actor, data) =>
  billScannerService.confirmSupplierBill(db, actor, data),
);

export const listSupplierBills = wrapAuthedCallable((actor, data) =>
  billScannerService.listSupplierBills(db, actor, data),
);

export const proposeOrAnswerCopilot = wrapAuthedCallable((actor, data) =>
  copilotService.proposeOrAnswerCopilot(db, actor, data),
);

export const reviseCopilotAction = wrapAuthedCallable((actor, data) =>
  copilotService.reviseCopilotAction(db, actor, data),
);

export const confirmCopilotAction = wrapAuthedCallable((actor, data) =>
  copilotService.confirmCopilotAction(db, actor, data),
);

export const cancelCopilotAction = wrapAuthedCallable((actor, data) =>
  copilotService.cancelCopilotAction(db, actor, data),
);

export const listAiConversations = wrapAuthedCallable((actor, data) =>
  copilotService.listAiConversations(db, actor, data),
);

export const createExpense = wrapAuthedCallable((actor, data) =>
  expenseService.createExpense(db, actor, data),
);

export const voidExpense = wrapAuthedCallable((actor, data) =>
  expenseService.voidExpense(db, actor, data),
);

export const listExpenses = wrapAuthedCallable((actor, data) =>
  expenseService.listExpenses(db, actor, data),
);

export const createPurchaseOrder = wrapAuthedCallable((actor, data) =>
  suppliersService.createPurchaseOrder(db, actor, data),
);

export const updatePurchaseOrderStatus = wrapAuthedCallable((actor, data) =>
  suppliersService.updatePurchaseOrderStatus(db, actor, data),
);

export const listPurchaseOrders = wrapAuthedCallable((actor, data) =>
  suppliersService.listPurchaseOrders(db, actor, data),
);

export const recordSupplierPayment = wrapAuthedCallable((actor, data) =>
  suppliersService.recordSupplierPayment(db, actor, data),
);

export const getFinancialReport = wrapAuthedCallable((actor, data) =>
  reportsService.getFinancialReport(db, actor, data),
);

export const createCampaignDraft = wrapAuthedCallable((actor, data) =>
  marketingService.createCampaignDraft(db, actor, data),
);

export const markCampaignRecipientShared = wrapAuthedCallable((actor, data) =>
  marketingService.markCampaignRecipientShared(db, actor, data),
);

export const listCampaignDrafts = wrapAuthedCallable((actor, data) =>
  marketingService.listCampaignDrafts(db, actor, data),
);

export const registerPushToken = wrapAuthedCallable((actor, data) =>
  notificationService.registerPushToken(db, actor, data),
);

export const listBusinessNotifications = wrapAuthedCallable((actor, data) =>
  notificationService.listBusinessNotifications(db, actor, data),
);

export const markNotificationRead = wrapAuthedCallable((actor, data) =>
  notificationService.markNotificationRead(db, actor, data),
);

export const getPlatformOperatorContext = wrapAuthedCallable((actor) =>
  platformAdminService.getPlatformOperatorContext(db, actor),
);

export const adminListTenants = wrapAuthedCallable((actor, data) =>
  platformAdminService.adminListTenants(db, actor, data),
);

export const adminUpdateTenantConfig = wrapAuthedCallable((actor, data) =>
  platformAdminService.adminUpdateTenantConfig(db, actor, data),
);

export const adminListAuditLogs = wrapAuthedCallable((actor, data) =>
  platformAdminService.adminListAuditLogs(db, actor, data),
);

export const bootstrapEmulatorOperator = wrapAuthedCallable((actor) =>
  platformAdminService.bootstrapEmulatorOperator(db, actor),
);
