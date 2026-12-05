'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import {
  Activity,
  BadgeCheck,
  Building2,
  Eye,
  EyeOff,
  LogOut,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  createUserWithEmail,
  formatUserFriendlyError,
  signInWithEmail,
  signOutClient,
  subscribeAuthState,
} from '@dukaan-niti/api-client';
import type {
  PlatformAuditRecord,
  PlatformRoleRecord,
  PlatformTenantSummary,
} from '@dukaan-niti/domain';
import { getDictionary } from '@dukaan-niti/localization';
import { colors } from '@dukaan-niti/ui-tokens';
import { getAdminFirebase, getAdminFirebaseSafe, getAdminMedusaClient } from '../lib/firebase';

const SUBSCRIPTION_PLANS = [
  { id: 'starter_kirana', label: 'Starter Kirana (Free)' },
  { id: 'growth_ai', label: 'Growth AI (₹499/mo)' },
  { id: 'enterprise_network', label: 'Multi-Shop Network' },
] as const;

function AdminConsoleInner() {
  const dict = getDictionary('en');
  const [signedInUid, setSignedInUid] = useState<string | null>(null);
  const [signedInEmail, setSignedInEmail] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [operator, setOperator] = useState<PlatformRoleRecord | null>(null);
  const [tenants, setTenants] = useState<PlatformTenantSummary[]>([]);
  const [auditLogs, setAuditLogs] = useState<PlatformAuditRecord[]>([]);
  const [quotaDrafts, setQuotaDrafts] = useState<Record<string, string>>({});
  const [planOverrides, setPlanOverrides] = useState<Record<string, string>>({});

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const emulatorBootstrappingRef = useRef(false);
  const isEmulatorMode = process.env.NEXT_PUBLIC_FIREBASE_USE_EMULATOR !== 'false';

  const medusaTenantsQuery = useQuery({
    queryKey: ['admin-medusa-tenants'],
    enabled: Boolean(operator),
    retry: false,
    queryFn: async () => {
      try {
        return await getAdminMedusaClient().getAdminTenants();
      } catch {
        return null;
      }
    },
  });

  const loadConsoleData = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const { api } = getAdminFirebase();
      const ctx = await api.getPlatformOperatorContext();
      setOperator(ctx.operator);
      const [tenantList, logs] = await Promise.all([
        api.adminListTenants({ limit: 50 }),
        api.adminListAuditLogs({ limit: 40 }),
      ]);
      setTenants(tenantList);
      setAuditLogs(logs);
      const qMap: Record<string, string> = {};
      for (const t of tenantList) qMap[t.id] = String(t.dailyAiQuota);
      setQuotaDrafts(qMap);
    } catch (err) {
      setOperator(null);
      setTenants([]);
      setAuditLogs([]);
      setError(formatUserFriendlyError(err));
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    const firebase = getAdminFirebaseSafe();
    if (!firebase) {
      queueMicrotask(() => {
        setAuthReady(true);
        setError('Firebase client configuration is not set for this deployment.');
      });
      return;
    }
    const unsub = subscribeAuthState(firebase.auth, (user) => {
      setSignedInUid(user?.uid ?? null);
      setSignedInEmail(user?.email ?? null);
      setAuthReady(true);
      if (user) {
        if (!emulatorBootstrappingRef.current) {
          void loadConsoleData();
        }
      } else {
        setOperator(null);
        setTenants([]);
        setAuditLogs([]);
        setError(null);
      }
    });
    return () => unsub();
  }, [loadConsoleData]);

  async function handleSignIn(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { auth } = getAdminFirebase();
      await signInWithEmail(auth, email.trim(), password);
    } catch (err) {
      setError(formatUserFriendlyError(err));
      setBusy(false);
    }
  }

  async function handleEmulatorOperatorLogin() {
    emulatorBootstrappingRef.current = true;
    setBusy(true);
    setError(null);
    try {
      const { auth, api } = getAdminFirebase();
      const opEmail = 'operator@dukaan.local';
      const opPass = 'AdminPass123!';
      try {
        await signInWithEmail(auth, opEmail, opPass);
      } catch {
        await createUserWithEmail(auth, opEmail, opPass);
      }
      await api.bootstrapEmulatorOperator();
      await loadConsoleData();
    } catch (err) {
      setError(formatUserFriendlyError(err));
    } finally {
      emulatorBootstrappingRef.current = false;
      setBusy(false);
    }
  }

  async function handleGrantEmulatorRole() {
    setBusy(true);
    setError(null);
    try {
      const { api } = getAdminFirebase();
      await api.bootstrapEmulatorOperator();
      await loadConsoleData();
    } catch (err) {
      setError(formatUserFriendlyError(err));
      setBusy(false);
    }
  }

  async function handleUpdateTenant(tenant: PlatformTenantSummary, toggleSuspend?: boolean) {
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const { api } = getAdminFirebase();
      const nextQuota = Math.max(1, Number(quotaDrafts[tenant.id]) || tenant.dailyAiQuota);
      await api.adminUpdateTenantConfig({
        businessId: tenant.id,
        dailyAiQuota: nextQuota,
        suspended: toggleSuspend !== undefined ? toggleSuspend : tenant.suspended,
        reason: `Updated via Platform Admin Console (Plan: ${planOverrides[tenant.id] ?? 'growth_ai'})`,
      });
      setFeedback(`Updated tenant configuration for ${tenant.name}.`);
      await loadConsoleData();
    } catch (err) {
      setError(formatUserFriendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  const activeCount = tenants.filter((t) => !t.suspended).length;
  const suspendedCount = tenants.filter((t) => t.suspended).length;
  const demoCount = tenants.filter((t) => t.isDemo).length;
  const medusaAiTotal = (medusaTenantsQuery.data?.tenants ?? []).reduce(
    (acc, row) => acc + Number(row.ai_requests_total ?? 0),
    0,
  );

  return (
    <main className="mx-auto flex min-h-screen max-w-6xl flex-col gap-6 px-5 py-8">
      <header
        className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-6 shadow-xs"
        style={{ backgroundColor: colors.surface, borderColor: colors.border }}
      >
        <div>
          <p
            className="text-xs font-bold uppercase tracking-wider"
            style={{ color: colors.brandPrimary }}
          >
            {dict.appName} Governance
          </p>
          <h1 className="text-2xl font-bold">{dict.adminConsoleTitle}</h1>
          <p className="text-sm" style={{ color: colors.textSecondary }}>
            {dict.adminConsoleSubtitle}
          </p>
        </div>
        {signedInUid && (
          <div className="flex items-center gap-3">
            {signedInEmail && (
              <span
                className="rounded-xl border px-3 py-1.5 text-xs font-semibold"
                style={{ borderColor: colors.border, backgroundColor: colors.surfaceSubtle }}
              >
                {signedInEmail}
              </span>
            )}
            <button
              type="button"
              onClick={() => void signOutClient(getAdminFirebase().auth)}
              className="flex min-h-10 items-center gap-1.5 rounded-xl border px-4 text-xs font-semibold"
              style={{ borderColor: colors.border, backgroundColor: colors.surface }}
            >
              <LogOut className="h-3.5 w-3.5" />
              {dict.signOutButton}
            </button>
          </div>
        )}
      </header>

      {!authReady ? (
        <section
          className="rounded-2xl border p-6 text-sm"
          style={{ backgroundColor: colors.surface, borderColor: colors.border }}
        >
          {dict.loadingLabel}
        </section>
      ) : !signedInUid ? (
        <section
          className="mx-auto w-full max-w-md rounded-2xl border p-6 shadow-xs"
          style={{ backgroundColor: colors.surface, borderColor: colors.border }}
        >
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5" style={{ color: colors.brandPrimary }} />
            <h2 className="text-lg font-bold">Platform Operator Sign In</h2>
          </div>
          <p className="mt-1 text-xs" style={{ color: colors.textSecondary }}>
            Restricted to authorized internal operations, support, and moderation staff.
          </p>

          <form onSubmit={handleSignIn} className="mt-4 flex flex-col gap-3">
            <label className="flex flex-col gap-1 text-xs font-semibold">
              Operator Email
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="operator@dukaanniti.internal"
                className="min-h-11 rounded-xl border px-3 text-sm"
                style={{ borderColor: colors.border, backgroundColor: colors.surfaceSubtle }}
              />
            </label>

            <label className="flex flex-col gap-1 text-xs font-semibold">
              Password
              <div className="relative flex items-center">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="min-h-11 w-full rounded-xl border px-3 pr-10 text-sm"
                  style={{ borderColor: colors.border, backgroundColor: colors.surfaceSubtle }}
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2 rounded-lg p-2"
                  style={{ color: colors.textSecondary }}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </label>

            {error && (
              <p
                role="alert"
                className="rounded-xl px-3 py-2 text-xs font-medium"
                style={{ backgroundColor: colors.dangerSoft, color: colors.danger }}
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="mt-1 min-h-11 rounded-xl px-4 text-sm font-bold disabled:opacity-60"
              style={{ backgroundColor: colors.brandPrimary, color: colors.textOnBrand }}
            >
              {busy ? dict.loadingLabel : 'Sign In to Governance Console'}
            </button>
          </form>

          {isEmulatorMode && (
            <div className="mt-4 border-t pt-4" style={{ borderColor: colors.border }}>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleEmulatorOperatorLogin()}
                className="min-h-10 w-full rounded-xl border px-4 text-xs font-semibold disabled:opacity-60"
                style={{
                  borderColor: colors.brandPrimary,
                  backgroundColor: colors.brandSoft,
                  color: colors.brandPrimary,
                }}
              >
                Local Emulator Operator Sign-In (Demo)
              </button>
            </div>
          )}
        </section>
      ) : !operator ? (
        <section
          className="rounded-2xl border p-6"
          style={{ backgroundColor: colors.dangerSoft, borderColor: colors.danger }}
        >
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" style={{ color: colors.danger }} />
            <div className="flex flex-col gap-2">
              <h2 className="text-lg font-bold" style={{ color: colors.danger }}>
                Unauthorized — Server Fail-Closed Access Check
              </h2>
              <p className="text-sm" style={{ color: colors.textPrimary }}>
                {error ?? 'No active platform operator role assigned to this account.'}
              </p>
              <p className="text-xs" style={{ color: colors.textSecondary }}>
                Signed in as <strong>{signedInEmail ?? signedInUid}</strong>. Standard merchant
                owners cannot access platform-wide tenant directories.
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                {isEmulatorMode && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleGrantEmulatorRole()}
                    className="min-h-10 rounded-xl px-4 text-xs font-bold disabled:opacity-60"
                    style={{
                      backgroundColor: colors.brandPrimary,
                      color: colors.textOnBrand,
                    }}
                  >
                    Grant Local Emulator Operator Role
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void signOutClient(getAdminFirebase().auth)}
                  className="min-h-10 rounded-xl border px-4 text-xs font-bold"
                  style={{ borderColor: colors.danger, backgroundColor: colors.surface }}
                >
                  Sign Out & Switch Operator Account
                </button>
              </div>
            </div>
          </div>
        </section>
      ) : (
        <>
          {error && (
            <p
              role="alert"
              className="rounded-xl px-4 py-3 text-sm font-medium"
              style={{ backgroundColor: colors.dangerSoft, color: colors.danger }}
            >
              {error}
            </p>
          )}
          {feedback && (
            <p
              className="rounded-xl px-4 py-3 text-sm font-medium"
              style={{ backgroundColor: colors.successSoft, color: colors.success }}
            >
              {feedback}
            </p>
          )}

          {/* Operator Metrics Row */}
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div
              className="rounded-2xl border p-4"
              style={{ backgroundColor: colors.surface, borderColor: colors.border }}
            >
              <p
                className="flex items-center gap-1.5 text-xs font-semibold"
                style={{ color: colors.textSecondary }}
              >
                <Building2 className="h-3.5 w-3.5" /> Total Retail Tenants
              </p>
              <p className="mt-2 text-2xl font-bold" style={{ color: colors.brandPrimary }}>
                {tenants.length}
              </p>
              <p className="mt-1 text-xs" style={{ color: colors.textSecondary }}>
                {demoCount} demo sandbox(es)
              </p>
            </div>

            <div
              className="rounded-2xl border p-4"
              style={{ backgroundColor: colors.surface, borderColor: colors.border }}
            >
              <p
                className="flex items-center gap-1.5 text-xs font-semibold"
                style={{ color: colors.textSecondary }}
              >
                <BadgeCheck className="h-3.5 w-3.5" /> Active Workspaces
              </p>
              <p className="mt-2 text-2xl font-bold" style={{ color: colors.success }}>
                {activeCount}
              </p>
              <p className="mt-1 text-xs" style={{ color: colors.textSecondary }}>
                {suspendedCount} suspended
              </p>
            </div>

            <div
              className="rounded-2xl border p-4"
              style={{ backgroundColor: colors.surface, borderColor: colors.border }}
            >
              <p
                className="flex items-center gap-1.5 text-xs font-semibold"
                style={{ color: colors.textSecondary }}
              >
                <Sparkles className="h-3.5 w-3.5" /> AI Telemetry Requests
              </p>
              <p className="mt-2 text-2xl font-bold" style={{ color: colors.brandAccent }}>
                {medusaAiTotal}
              </p>
              <p className="mt-1 text-xs" style={{ color: colors.textSecondary }}>
                {medusaTenantsQuery.data ? 'Medusa Postgres live' : 'Firebase governance'}
              </p>
            </div>

            <div
              className="rounded-2xl border p-4"
              style={{ backgroundColor: colors.surface, borderColor: colors.border }}
            >
              <p
                className="flex items-center gap-1.5 text-xs font-semibold"
                style={{ color: colors.textSecondary }}
              >
                <Activity className="h-3.5 w-3.5" /> Audit Trail Entries
              </p>
              <p className="mt-2 text-2xl font-bold">{auditLogs.length}</p>
              <p className="mt-1 text-xs" style={{ color: colors.textSecondary }}>
                Operator role verified server-side
              </p>
            </div>
          </section>

          <section
            className="rounded-2xl border p-6"
            style={{ backgroundColor: colors.surface, borderColor: colors.border }}
          >
            <h2 className="text-lg font-bold">
              Tenant Directory, Plans & Quotas ({tenants.length})
            </h2>
            <p className="mt-1 text-xs" style={{ color: colors.textSecondary }}>
              Privacy-preserving metadata only — customer khata & shop private ledgers remain
              strictly isolated.
            </p>
            <div className="mt-4 flex flex-col gap-3">
              {tenants.map((t) => (
                <div
                  key={t.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 text-sm"
                  style={{ borderColor: colors.border, backgroundColor: colors.surfaceSubtle }}
                >
                  <div>
                    <p className="font-bold">
                      {t.name}{' '}
                      {t.isDemo && (
                        <span
                          className="ml-1 rounded px-1.5 py-0.5 text-[10px] font-bold"
                          style={{ backgroundColor: colors.warningSoft, color: colors.warning }}
                        >
                          DEMO
                        </span>
                      )}
                      {t.suspended && (
                        <span
                          className="ml-1 rounded px-1.5 py-0.5 text-[10px] font-bold"
                          style={{ backgroundColor: colors.dangerSoft, color: colors.danger }}
                        >
                          SUSPENDED
                        </span>
                      )}
                    </p>
                    <p className="text-xs" style={{ color: colors.textSecondary }}>
                      {t.id} · {t.city}, {t.state} · {t.businessType.replace(/_/g, ' ')}
                    </p>
                  </div>
                  {(operator.role === 'platform_owner' || operator.role === 'platform_admin') && (
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={planOverrides[t.id] ?? (t.isDemo ? 'starter_kirana' : 'growth_ai')}
                        onChange={(e) =>
                          setPlanOverrides((prev) => ({ ...prev, [t.id]: e.target.value }))
                        }
                        aria-label={`Subscription plan for ${t.name}`}
                        className="min-h-9 rounded-lg border px-2 text-xs"
                        style={{ borderColor: colors.border, backgroundColor: colors.surface }}
                      >
                        {SUBSCRIPTION_PLANS.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.label}
                          </option>
                        ))}
                      </select>

                      <input
                        type="number"
                        min={1}
                        value={quotaDrafts[t.id] ?? String(t.dailyAiQuota)}
                        onChange={(e) =>
                          setQuotaDrafts((prev) => ({ ...prev, [t.id]: e.target.value }))
                        }
                        aria-label={`AI quota for ${t.name}`}
                        className="min-h-9 w-20 rounded-lg border px-2 text-xs"
                        style={{ borderColor: colors.border, backgroundColor: colors.surface }}
                      />
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleUpdateTenant(t)}
                        className="min-h-9 rounded-lg px-3 text-xs font-semibold"
                        style={{
                          backgroundColor: colors.brandPrimary,
                          color: colors.textOnBrand,
                        }}
                      >
                        Save Quota
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleUpdateTenant(t, !t.suspended)}
                        className="min-h-9 rounded-lg border px-3 text-xs font-semibold"
                        style={{ borderColor: colors.danger, color: colors.danger }}
                      >
                        {t.suspended ? 'Resume' : 'Suspend'}
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>

          <section
            className="rounded-2xl border p-6"
            style={{ backgroundColor: colors.surface, borderColor: colors.border }}
          >
            <h2 className="text-lg font-bold">Platform Audit Log ({auditLogs.length})</h2>
            <div className="mt-3 flex flex-col gap-2">
              {auditLogs.map((log) => (
                <div
                  key={log.id}
                  className="rounded-xl border p-3 text-xs"
                  style={{ borderColor: colors.border, backgroundColor: colors.surfaceSubtle }}
                >
                  <p className="font-bold">
                    {log.action} · {log.actorRole} · Tenant {log.targetBusinessId ?? 'N/A'}
                  </p>
                  <p style={{ color: colors.textSecondary }}>
                    {log.createdAt} · {JSON.stringify(log.metadata ?? {})}
                  </p>
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </main>
  );
}

export default function AdminHomePage() {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { staleTime: 20_000, retry: 1 } },
      }),
  );
  return (
    <QueryClientProvider client={queryClient}>
      <AdminConsoleInner />
    </QueryClientProvider>
  );
}
