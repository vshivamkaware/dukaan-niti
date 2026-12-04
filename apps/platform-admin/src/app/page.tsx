'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  PLATFORM_ROLES,
  type PlatformAuditRecord,
  type PlatformRoleRecord,
  type PlatformTenantSummary,
} from '@dukaan-niti/domain';
import { signInWithEmail, signOutClient, subscribeAuthState } from '@dukaan-niti/api-client';
import { getDictionary } from '@dukaan-niti/localization';
import { colors } from '@dukaan-niti/ui-tokens';
import { getAdminFirebase } from '../lib/firebase';

export default function AdminHomePage() {
  const dict = getDictionary('en');
  const [signedInUid, setSignedInUid] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [operator, setOperator] = useState<PlatformRoleRecord | null>(null);
  const [tenants, setTenants] = useState<PlatformTenantSummary[]>([]);
  const [auditLogs, setAuditLogs] = useState<PlatformAuditRecord[]>([]);
  const [quotaDrafts, setQuotaDrafts] = useState<Record<string, string>>({});

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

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
      setError(
        err instanceof Error
          ? err.message
          : 'Access denied: verified platform operator role required.',
      );
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    const { auth } = getAdminFirebase();
    const unsub = subscribeAuthState(auth, (user) => {
      setSignedInUid(user?.uid ?? null);
      setAuthReady(true);
      if (user) {
        void loadConsoleData();
      } else {
        setOperator(null);
        setTenants([]);
        setAuditLogs([]);
      }
    });
    return () => unsub();
  }, [loadConsoleData]);

  async function handleSignIn() {
    setBusy(true);
    setError(null);
    try {
      const { auth } = getAdminFirebase();
      await signInWithEmail(auth, email.trim(), password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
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
        reason: 'Updated via Platform Admin Console',
      });
      setFeedback(`Updated tenant ${tenant.name}.`);
      await loadConsoleData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Tenant update failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen">
      <header
        className="px-6 py-4"
        style={{ backgroundColor: colors.adminHeader, color: colors.textOnBrand }}
      >
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider opacity-80">
              Restricted Internal Console
            </p>
            <h1 className="text-xl font-bold">{dict.adminConsoleTitle}</h1>
          </div>
          <div className="flex items-center gap-2">
            <span
              className="rounded-full px-3 py-1 text-xs font-semibold"
              style={{ backgroundColor: colors.brandPrimary, color: colors.textOnBrand }}
            >
              {operator ? operator.role : dict.emulatorReady}
            </span>
            {signedInUid && (
              <button
                type="button"
                onClick={() => void signOutClient(getAdminFirebase().auth)}
                className="rounded-lg border border-white/30 px-3 py-1 text-xs font-semibold"
              >
                Sign Out
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-5xl flex-col gap-6 px-6 py-8">
        {!authReady ? (
          <p className="text-sm">{dict.loadingLabel}</p>
        ) : !signedInUid ? (
          <section
            className="mx-auto w-full max-w-md rounded-2xl border p-6"
            style={{ backgroundColor: colors.surface, borderColor: colors.border }}
          >
            <h2 className="text-lg font-semibold">Platform Operator Sign-In</h2>
            <p className="mt-1 text-xs" style={{ color: colors.textSecondary }}>
              Supported platform roles: {PLATFORM_ROLES.join(', ')}
            </p>
            {error && (
              <p className="mt-3 text-sm font-semibold" style={{ color: colors.danger }}>
                {error}
              </p>
            )}
            <div className="mt-4 flex flex-col gap-3">
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="operator@dukaan-niti.internal"
                className="min-h-11 rounded-xl border px-3 text-sm"
                style={{ borderColor: colors.border }}
              />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                className="min-h-11 rounded-xl border px-3 text-sm"
                style={{ borderColor: colors.border }}
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSignIn()}
                className="min-h-11 rounded-xl font-semibold"
                style={{ backgroundColor: colors.brandPrimary, color: colors.textOnBrand }}
              >
                {busy ? dict.loadingLabel : 'Sign In'}
              </button>
            </div>
          </section>
        ) : !operator ? (
          <section
            className="rounded-2xl border p-6"
            style={{ backgroundColor: colors.dangerSoft, borderColor: colors.danger }}
          >
            <h2 className="text-base font-bold" style={{ color: colors.danger }}>
              Access Denied (Fail-Closed)
            </h2>
            <p className="mt-1 text-sm">{error ?? 'No active platform operator role assigned.'}</p>
          </section>
        ) : (
          <>
            {error && (
              <p
                className="rounded-xl p-3 text-sm"
                style={{ backgroundColor: colors.dangerSoft, color: colors.danger }}
              >
                {error}
              </p>
            )}
            {feedback && (
              <p
                className="rounded-xl p-3 text-sm"
                style={{ backgroundColor: colors.successSoft, color: colors.success }}
              >
                {feedback}
              </p>
            )}

            <section
              className="rounded-2xl border p-6"
              style={{ backgroundColor: colors.surface, borderColor: colors.border }}
            >
              <h2 className="text-lg font-semibold">
                Tenant Directory & Quotas ({tenants.length})
              </h2>
              <p className="mt-1 text-xs" style={{ color: colors.textSecondary }}>
                Metadata only — merchant customer lists and private ledger amounts are excluded.
              </p>
              <div className="mt-4 flex flex-col gap-3">
                {tenants.map((t) => (
                  <div
                    key={t.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3 text-sm"
                    style={{ borderColor: colors.border, backgroundColor: colors.surfaceSubtle }}
                  >
                    <div>
                      <p className="font-bold">
                        {t.name} {t.isDemo ? '[DEMO]' : ''} {t.suspended ? '[SUSPENDED]' : ''}
                      </p>
                      <p className="text-xs" style={{ color: colors.textSecondary }}>
                        {t.id} · {t.city}, {t.state} · {t.businessType}
                      </p>
                    </div>
                    {(operator.role === 'platform_owner' || operator.role === 'platform_admin') && (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          value={quotaDrafts[t.id] ?? String(t.dailyAiQuota)}
                          onChange={(e) =>
                            setQuotaDrafts((prev) => ({ ...prev, [t.id]: e.target.value }))
                          }
                          aria-label={`AI quota for ${t.name}`}
                          className="w-20 rounded-lg border px-2 py-1 text-xs"
                          style={{ borderColor: colors.border }}
                        />
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleUpdateTenant(t)}
                          className="rounded-lg px-3 py-1 text-xs font-semibold"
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
                          className="rounded-lg border px-3 py-1 text-xs font-semibold"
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
              <h2 className="text-lg font-semibold">Platform Audit Log ({auditLogs.length})</h2>
              <div className="mt-3 flex flex-col gap-2">
                {auditLogs.map((log) => (
                  <div
                    key={log.id}
                    className="rounded-xl border p-3 text-xs"
                    style={{ borderColor: colors.border }}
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
    </div>
  );
}
