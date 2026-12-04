'use client';

import { useState } from 'react';
import { SUPPORTED_LANGUAGES, formatInr, type SupportedLanguage } from '@dukaan-niti/domain';
import { getDictionary } from '@dukaan-niti/localization';
import { colors } from '@dukaan-niti/ui-tokens';

export default function MerchantHomePage() {
  const [language, setLanguage] = useState<SupportedLanguage>('en');
  const dict = getDictionary(language);
  const useEmulator = process.env.NEXT_PUBLIC_FIREBASE_USE_EMULATOR !== 'false';

  return (
    <main className="mx-auto flex min-h-screen max-w-4xl flex-col gap-6 px-4 py-8 sm:px-6">
      <header
        className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-5 shadow-xs"
        style={{ backgroundColor: colors.surface, borderColor: colors.border }}
      >
        <div>
          <span
            className="inline-block rounded-full px-3 py-1 text-xs font-semibold"
            style={{ backgroundColor: colors.brandSoft, color: colors.brandPrimary }}
          >
            {useEmulator ? dict.emulatorReady : 'Cloud Mode'}
          </span>
          <h1 className="mt-2 text-2xl font-bold tracking-tight">{dict.appName}</h1>
          <p className="text-sm" style={{ color: colors.textSecondary }}>
            {dict.tagline}
          </p>
        </div>

        <div className="flex flex-wrap gap-2" role="group" aria-label="Language switcher">
          {SUPPORTED_LANGUAGES.map((lang) => {
            const active = lang === language;
            return (
              <button
                key={lang}
                type="button"
                onClick={() => setLanguage(lang)}
                className="min-h-11 rounded-xl border px-3.5 py-2 text-sm font-medium transition-colors"
                style={{
                  backgroundColor: active ? colors.brandPrimary : colors.surface,
                  color: active ? colors.textOnBrand : colors.textPrimary,
                  borderColor: active ? colors.brandPrimary : colors.border,
                }}
              >
                {getDictionary(lang).languageLabel}
              </button>
            );
          })}
        </div>
      </header>

      <section
        className="rounded-2xl border p-6"
        style={{ backgroundColor: colors.surface, borderColor: colors.border }}
      >
        <h2 className="text-lg font-semibold">{dict.foundationStatusTitle}</h2>
        <p className="mt-1 text-sm" style={{ color: colors.textSecondary }}>
          {dict.foundationStatusBody}
        </p>

        <div className="mt-5 grid gap-4 sm:grid-cols-3">
          <div
            className="rounded-xl border p-4"
            style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border }}
          >
            <p className="text-xs font-medium" style={{ color: colors.textSecondary }}>
              INR Paise Formatting
            </p>
            <p className="mt-1 text-xl font-bold">{formatInr(124550)}</p>
          </div>
          <div
            className="rounded-xl border p-4"
            style={{ backgroundColor: colors.successSoft, borderColor: colors.border }}
          >
            <p className="text-xs font-medium" style={{ color: colors.success }}>
              Security Rules
            </p>
            <p className="mt-1 text-sm font-semibold" style={{ color: colors.textPrimary }}>
              Default Deny Active
            </p>
          </div>
          <div
            className="rounded-xl border p-4"
            style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border }}
          >
            <p className="text-xs font-medium" style={{ color: colors.textSecondary }}>
              Primary Navigation
            </p>
            <p className="mt-1 text-sm font-medium">
              {dict.navHome} · {dict.navCopilot} · {dict.navInventory} · {dict.navKhata}
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
