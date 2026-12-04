'use client';

import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  SUPPORTED_LANGUAGES,
  formatInr,
  type BusinessNotification,
  type Sale,
  type SupportedLanguage,
} from '@dukaan-niti/domain';
import type { BusinessContextPayload } from '@dukaan-niti/api-client';
import { getDictionary } from '@dukaan-niti/localization';
import { colors } from '@dukaan-niti/ui-tokens';
import { AuthView } from '../components/AuthView';
import { CopilotView } from '../components/CopilotView';
import { CustomersView } from '../components/CustomersView';
import { FinanceReportsView } from '../components/FinanceReportsView';
import { InventoryView } from '../components/InventoryView';
import { KhataView } from '../components/KhataView';
import { MarketingStudioView } from '../components/MarketingStudioView';
import { OnboardingView } from '../components/OnboardingView';
import { PosView } from '../components/PosView';
import { SettingsStaffView } from '../components/SettingsStaffView';
import { SuppliersBillsView } from '../components/SuppliersBillsView';
import { getWebFirebase } from '../lib/firebase';

export default function MerchantHomePage() {
  const [language, setLanguage] = useState<SupportedLanguage>('en');
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [context, setContext] = useState<BusinessContextPayload | null>(null);
  const [loadingContext, setLoadingContext] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<BusinessNotification[]>([]);
  const [recentSales, setRecentSales] = useState<Sale[]>([]);
  const [section, setSection] = useState<
    | 'overview'
    | 'copilot'
    | 'pos'
    | 'inventory'
    | 'khata'
    | 'suppliers'
    | 'reports'
    | 'marketing'
    | 'customers'
    | 'settings'
  >('overview');
  const [showOnboarding, setShowOnboarding] = useState(false);

  const dict = getDictionary(language);

  const loadContext = useCallback(async (businessId?: string) => {
    setLoadingContext(true);
    setError(null);
    try {
      const { api } = getWebFirebase();
      const data = await api.getBusinessContext(businessId ? { businessId } : {});
      setContext(data);
      if (data.activeBusiness?.defaultLanguage) {
        setLanguage(data.activeBusiness.defaultLanguage);
      } else if (data.userProfile?.preferredLanguage) {
        setLanguage(data.userProfile.preferredLanguage);
      }
      setShowOnboarding(!data.activeBusiness);
      if (data.activeBusiness) {
        const [notifs, sales] = await Promise.all([
          api.listBusinessNotifications({ businessId: data.activeBusiness.id, limit: 8 }),
          api.listSales({ businessId: data.activeBusiness.id, limit: 6 }),
        ]);
        setNotifications(notifs);
        setRecentSales(sales);
      } else {
        setNotifications([]);
        setRecentSales([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load shop workspace.');
    } finally {
      setLoadingContext(false);
    }
  }, []);

  useEffect(() => {
    const { auth } = getWebFirebase();
    const unsub = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      setAuthReady(true);
      if (user) {
        void loadContext();
      } else {
        setContext(null);
      }
    });
    return () => unsub();
  }, [loadContext]);

  if (!authReady) {
    return (
      <main className="flex min-h-screen items-center justify-center p-6">
        <p className="text-sm font-medium" style={{ color: colors.textSecondary }}>
          {dict.loadingLabel}
        </p>
      </main>
    );
  }

  if (!authUser) {
    return (
      <AuthView
        language={language}
        onChangeLanguage={setLanguage}
        onAuthenticated={async () => {
          await loadContext();
        }}
      />
    );
  }

  if (loadingContext && !context) {
    return (
      <main className="flex min-h-screen items-center justify-center p-6">
        <p className="text-sm font-medium" style={{ color: colors.textSecondary }}>
          {dict.loadingLabel}
        </p>
      </main>
    );
  }

  if (error && !context) {
    return (
      <main className="mx-auto flex min-h-screen max-w-lg flex-col items-center justify-center gap-4 p-6">
        <p className="text-center text-sm" style={{ color: colors.danger }}>
          {error}
        </p>
        <button
          type="button"
          onClick={() => void loadContext()}
          className="min-h-11 rounded-xl px-5 font-semibold"
          style={{ backgroundColor: colors.brandPrimary, color: colors.textOnBrand }}
        >
          {dict.retryButton}
        </button>
      </main>
    );
  }

  if (showOnboarding || !context?.activeBusiness || !context.activeMembership) {
    return (
      <OnboardingView
        language={language}
        onCompleted={async (businessId) => {
          setShowOnboarding(false);
          await loadContext(businessId);
        }}
        onCancel={context?.activeBusiness ? () => setShowOnboarding(false) : undefined}
      />
    );
  }

  const business = context.activeBusiness;
  const membership = context.activeMembership;
  const summary = context.dashboardSummary;

  return (
    <div className="min-h-screen md:flex">
      <aside
        className="border-b p-5 md:min-h-screen md:w-64 md:border-r md:border-b-0"
        style={{ backgroundColor: colors.surface, borderColor: colors.border }}
      >
        <p className="text-xl font-bold" style={{ color: colors.brandPrimary }}>
          {dict.appName}
        </p>
        <p className="mt-1 truncate text-sm font-semibold">{business.name}</p>
        <p className="text-xs" style={{ color: colors.textSecondary }}>
          {dict.roles[membership.role]} · {business.city}
        </p>

        {context.memberships.length > 1 && (
          <label className="mt-4 flex flex-col gap-1 text-xs font-medium">
            Switch Shop
            <select
              value={business.id}
              onChange={(e) => void loadContext(e.target.value)}
              className="min-h-10 rounded-lg border px-2 text-xs"
              style={{ borderColor: colors.border }}
            >
              {context.memberships.map((m) => (
                <option key={m.businessId} value={m.businessId}>
                  {m.isDemo ? `[DEMO] ${m.businessName}` : m.businessName}
                </option>
              ))}
            </select>
          </label>
        )}

        <nav className="mt-5 flex flex-row gap-2 md:flex-col">
          <button
            type="button"
            onClick={() => setSection('overview')}
            className="min-h-11 flex-1 rounded-xl px-3.5 text-left text-sm font-semibold md:flex-none"
            style={{
              backgroundColor: section === 'overview' ? colors.brandSoft : 'transparent',
              color: section === 'overview' ? colors.brandPrimary : colors.textPrimary,
            }}
          >
            {dict.navHome}
          </button>
          <button
            type="button"
            onClick={() => setSection('copilot')}
            className="min-h-11 flex-1 rounded-xl px-3.5 text-left text-sm font-semibold md:flex-none"
            style={{
              backgroundColor: section === 'copilot' ? colors.brandSoft : 'transparent',
              color: section === 'copilot' ? colors.brandPrimary : colors.textPrimary,
            }}
          >
            {dict.navCopilot}
          </button>
          <button
            type="button"
            onClick={() => setSection('pos')}
            className="min-h-11 flex-1 rounded-xl px-3.5 text-left text-sm font-semibold md:flex-none"
            style={{
              backgroundColor: section === 'pos' ? colors.brandSoft : 'transparent',
              color: section === 'pos' ? colors.brandPrimary : colors.textPrimary,
            }}
          >
            {dict.newSaleButton}
          </button>
          <button
            type="button"
            onClick={() => setSection('inventory')}
            className="min-h-11 flex-1 rounded-xl px-3.5 text-left text-sm font-semibold md:flex-none"
            style={{
              backgroundColor: section === 'inventory' ? colors.brandSoft : 'transparent',
              color: section === 'inventory' ? colors.brandPrimary : colors.textPrimary,
            }}
          >
            {dict.navInventory}
          </button>
          <button
            type="button"
            onClick={() => setSection('khata')}
            className="min-h-11 flex-1 rounded-xl px-3.5 text-left text-sm font-semibold md:flex-none"
            style={{
              backgroundColor: section === 'khata' ? colors.brandSoft : 'transparent',
              color: section === 'khata' ? colors.brandPrimary : colors.textPrimary,
            }}
          >
            {dict.navKhata}
          </button>
          <button
            type="button"
            onClick={() => setSection('suppliers')}
            className="min-h-11 flex-1 rounded-xl px-3.5 text-left text-sm font-semibold md:flex-none"
            style={{
              backgroundColor: section === 'suppliers' ? colors.brandSoft : 'transparent',
              color: section === 'suppliers' ? colors.brandPrimary : colors.textPrimary,
            }}
          >
            Bill Scanner & Suppliers
          </button>
          <button
            type="button"
            onClick={() => setSection('reports')}
            className="min-h-11 flex-1 rounded-xl px-3.5 text-left text-sm font-semibold md:flex-none"
            style={{
              backgroundColor: section === 'reports' ? colors.brandSoft : 'transparent',
              color: section === 'reports' ? colors.brandPrimary : colors.textPrimary,
            }}
          >
            Expenses & Reports
          </button>
          <button
            type="button"
            onClick={() => setSection('marketing')}
            className="min-h-11 flex-1 rounded-xl px-3.5 text-left text-sm font-semibold md:flex-none"
            style={{
              backgroundColor: section === 'marketing' ? colors.brandSoft : 'transparent',
              color: section === 'marketing' ? colors.brandPrimary : colors.textPrimary,
            }}
          >
            Marketing Studio
          </button>
          <button
            type="button"
            onClick={() => setSection('customers')}
            className="min-h-11 flex-1 rounded-xl px-3.5 text-left text-sm font-semibold md:flex-none"
            style={{
              backgroundColor: section === 'customers' ? colors.brandSoft : 'transparent',
              color: section === 'customers' ? colors.brandPrimary : colors.textPrimary,
            }}
          >
            {dict.customersTitle}
          </button>
          <button
            type="button"
            onClick={() => setSection('settings')}
            className="min-h-11 flex-1 rounded-xl px-3.5 text-left text-sm font-semibold md:flex-none"
            style={{
              backgroundColor: section === 'settings' ? colors.brandSoft : 'transparent',
              color: section === 'settings' ? colors.brandPrimary : colors.textPrimary,
            }}
          >
            {dict.shopProfileTitle}
          </button>
          <button
            type="button"
            onClick={() => setShowOnboarding(true)}
            className="min-h-11 flex-1 rounded-xl border px-3.5 text-left text-sm font-medium md:flex-none"
            style={{ borderColor: colors.border }}
          >
            + {dict.createShopTab}
          </button>
        </nav>

        <div className="mt-6 flex flex-wrap gap-1.5">
          {SUPPORTED_LANGUAGES.map((l) => (
            <button
              key={l}
              type="button"
              onClick={() => setLanguage(l)}
              className="rounded-lg border px-2 py-1 text-xs"
              style={{
                backgroundColor: l === language ? colors.brandPrimary : colors.surfaceSubtle,
                color: l === language ? colors.textOnBrand : colors.textPrimary,
                borderColor: colors.border,
              }}
            >
              {getDictionary(l).languageLabel}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => void signOut(getWebFirebase().auth)}
          className="mt-5 min-h-11 w-full rounded-xl border px-3 text-sm font-medium"
          style={{ borderColor: colors.border, color: colors.danger }}
        >
          {dict.signOutButton}
        </button>
      </aside>

      <main className="flex-1 p-5 sm:p-8">
        {business.isDemo && (
          <div
            role="status"
            className="mb-6 rounded-2xl border p-4"
            style={{ backgroundColor: colors.warningSoft, borderColor: colors.warning }}
          >
            <p className="text-sm font-bold" style={{ color: colors.warning }}>
              {dict.demoBannerTitle}
            </p>
            <p className="mt-0.5 text-sm">{dict.demoBannerBody}</p>
          </div>
        )}

        {section === 'overview' ? (
          <div className="flex flex-col gap-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {[
                [dict.todaySalesLabel, summary?.todaySalesMinor ?? 0],
                [dict.paymentsReceivedLabel, summary?.paymentsReceivedMinor ?? 0],
                [dict.creditGivenLabel, summary?.creditGivenMinor ?? 0],
                [dict.expensesLabel, summary?.expensesMinor ?? 0],
                [dict.estimatedProfitLabel, summary?.estimatedGrossProfitMinor ?? 0],
              ].map(([label, minor]) => (
                <div
                  key={String(label)}
                  className="rounded-2xl border p-4"
                  style={{ backgroundColor: colors.surface, borderColor: colors.border }}
                >
                  <p className="text-xs font-medium" style={{ color: colors.textSecondary }}>
                    {label}
                  </p>
                  <p className="mt-1 text-xl font-bold">{formatInr(Number(minor))}</p>
                </div>
              ))}
            </div>

            <p className="text-xs" style={{ color: colors.textSecondary }}>
              {dict.profitDisclaimer}
            </p>

            <div className="grid gap-4 md:grid-cols-2">
              <section
                className="rounded-2xl border p-5"
                style={{ backgroundColor: colors.surface, borderColor: colors.border }}
              >
                <h2 className="text-base font-bold">
                  {dict.alertsTitle} ({notifications.length})
                </h2>
                {notifications.length === 0 ? (
                  <p className="mt-2 text-sm" style={{ color: colors.textSecondary }}>
                    {dict.alertsEmpty}
                  </p>
                ) : (
                  <div className="mt-3 flex flex-col gap-2">
                    {notifications.slice(0, 5).map((n) => (
                      <div
                        key={n.id}
                        className="rounded-xl border p-3 text-sm"
                        style={{
                          borderColor: n.severity === 'danger' ? colors.danger : colors.border,
                          backgroundColor: colors.surfaceSubtle,
                        }}
                      >
                        <p className="font-semibold">{n.title}</p>
                        <p className="text-xs" style={{ color: colors.textSecondary }}>
                          {n.body}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </section>
              <section
                className="rounded-2xl border p-5"
                style={{ backgroundColor: colors.surface, borderColor: colors.border }}
              >
                <h2 className="text-base font-bold">
                  {dict.recentActivityTitle} ({recentSales.length})
                </h2>
                {recentSales.length === 0 ? (
                  <p className="mt-2 text-sm" style={{ color: colors.textSecondary }}>
                    {dict.recentActivityEmpty}
                  </p>
                ) : (
                  <div className="mt-3 flex flex-col gap-2">
                    {recentSales.slice(0, 5).map((s) => (
                      <div
                        key={s.id}
                        className="flex items-center justify-between rounded-xl border p-3 text-sm"
                        style={{
                          borderColor: colors.border,
                          backgroundColor: colors.surfaceSubtle,
                        }}
                      >
                        <div>
                          <p className="font-semibold">
                            {s.receiptNumber} · {s.customerName ?? 'Walk-in'}
                          </p>
                          <p className="text-xs" style={{ color: colors.textSecondary }}>
                            {s.status.toUpperCase()} · {s.createdAt.slice(0, 10)}
                          </p>
                        </div>
                        <span className="font-bold">{formatInr(s.grandTotalMinor)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>
        ) : section === 'copilot' ? (
          <CopilotView
            key={`cop_${business.id}`}
            language={language}
            businessId={business.id}
            membership={membership}
            onLedgerUpdated={() => loadContext(business.id)}
          />
        ) : section === 'pos' ? (
          <PosView
            key={`pos_${business.id}`}
            language={language}
            businessId={business.id}
            membership={membership}
            onSalePosted={() => loadContext(business.id)}
          />
        ) : section === 'khata' ? (
          <KhataView
            key={`khata_${business.id}`}
            language={language}
            businessId={business.id}
            shopName={business.name}
            onPaymentRecorded={() => loadContext(business.id)}
          />
        ) : section === 'suppliers' ? (
          <SuppliersBillsView
            key={`sup_${business.id}`}
            language={language}
            businessId={business.id}
            membership={membership}
            onUpdated={() => loadContext(business.id)}
          />
        ) : section === 'reports' ? (
          <FinanceReportsView
            key={`rep_${business.id}`}
            language={language}
            businessId={business.id}
            membership={membership}
            onUpdated={() => loadContext(business.id)}
          />
        ) : section === 'marketing' ? (
          <MarketingStudioView
            key={`mkt_${business.id}`}
            language={language}
            businessId={business.id}
            membership={membership}
          />
        ) : section === 'inventory' ? (
          <InventoryView
            key={`inv_${business.id}`}
            language={language}
            businessId={business.id}
            membership={membership}
            onSummaryChanged={() => loadContext(business.id)}
          />
        ) : section === 'customers' ? (
          <CustomersView
            key={`cust_${business.id}`}
            language={language}
            businessId={business.id}
            membership={membership}
          />
        ) : (
          <SettingsStaffView
            key={business.id}
            language={language}
            business={business}
            membership={membership}
            staffMembers={context.staffMembers}
            pendingInvites={context.pendingInvites}
            onRefresh={() => loadContext(business.id)}
            onChangeLanguage={setLanguage}
          />
        )}
      </main>
    </div>
  );
}
