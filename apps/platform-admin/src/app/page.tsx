import { PLATFORM_ROLES } from '@dukaan-niti/domain';
import { getDictionary } from '@dukaan-niti/localization';
import { colors } from '@dukaan-niti/ui-tokens';

export default function AdminHomePage() {
  const dict = getDictionary('en');

  return (
    <div className="min-h-screen">
      <header
        className="px-6 py-4"
        style={{ backgroundColor: colors.adminHeader, color: colors.textOnBrand }}
      >
        <div className="mx-auto flex max-w-5xl items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider opacity-80">
              Restricted Internal Console
            </p>
            <h1 className="text-xl font-bold">{dict.adminConsoleTitle}</h1>
          </div>
          <span
            className="rounded-full px-3 py-1 text-xs font-semibold"
            style={{ backgroundColor: colors.brandPrimary, color: colors.textOnBrand }}
          >
            {dict.emulatorReady}
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-8">
        <section
          className="rounded-2xl border p-6"
          style={{ backgroundColor: colors.surface, borderColor: colors.border }}
        >
          <h2 className="text-lg font-semibold">{dict.adminConsoleSubtitle}</h2>
          <p className="mt-1 text-sm" style={{ color: colors.textSecondary }}>
            Separate admin origin and bundle. Merchant data access remains denied until Phase 1
            verified platform roles and audit logging are enabled.
          </p>

          <div className="mt-4 flex flex-wrap gap-2">
            {PLATFORM_ROLES.map((role) => (
              <span
                key={role}
                className="rounded-lg border px-3 py-1.5 font-mono text-xs"
                style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border }}
              >
                {role}
              </span>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
