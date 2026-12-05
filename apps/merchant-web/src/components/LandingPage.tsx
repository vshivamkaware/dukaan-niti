'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Bot,
  CheckCircle2,
  Code2,
  Package,
  ReceiptIndianRupee,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Store,
} from 'lucide-react';
import { SUPPORTED_LANGUAGES, type SupportedLanguage } from '@dukaan-niti/domain';
import { getDictionary } from '@dukaan-niti/localization';
import { colors } from '@dukaan-niti/ui-tokens';

interface LandingPageProps {
  language: SupportedLanguage;
  onChangeLanguage: (lang: SupportedLanguage) => void;
  isAuthenticated?: boolean;
  isEmulatorMode?: boolean;
  busy?: boolean;
  error?: string | null;
  onOpenAuth?: () => void;
  onLaunchDemo?: () => Promise<void>;
}

const FEATURES = [
  {
    icon: ShoppingCart,
    title: '2-Column Counter POS & GST',
    desc: 'Search by English, Marathi, or Hindi alias, scan barcodes, step quantities with +/- buttons, split Cash + Khata tenders, and save offline drafts.',
    route: '/pos',
  },
  {
    icon: Bot,
    title: 'Multilingual AI Copilot',
    desc: 'Speak or type commands in मराठी, हिन्दी, Hinglish, or English. Mutating ledger drafts use SHA-256 payload verification and require your explicit tap.',
    route: '/copilot',
  },
  {
    icon: ReceiptIndianRupee,
    title: 'Bill Scanner & Margin Guard',
    desc: 'Attach wholesale supplier bill photos or text. Margin Guard highlights rate hikes and low margins before you confirm stock check-in.',
    route: '/suppliers',
  },
  {
    icon: Package,
    title: 'Inventory & Batch Audit',
    desc: 'Track stock units, purchase costs, reorder thresholds, wastage/audit adjustments with mandatory reasons, and CSV batch imports.',
    route: '/inventory',
  },
  {
    icon: BookOpen,
    title: 'Append-Only Customer Khata',
    desc: 'Immutable debit/credit ledger events, Cash/UPI/Card payment recording, balance reconciliation, and preview-only WhatsApp reminder drafts.',
    route: '/khata',
  },
  {
    icon: BarChart3,
    title: 'P&L Reports & Platform Admin',
    desc: 'Integer-paise Accrual P&L separated from Cash Flow, formula-safe CSV exports, Purchase Orders, plus multi-tenant governance on port 3001.',
    route: '/reports',
  },
];

const HOW_TO_STEPS = [
  {
    step: '01',
    title: 'Sign In, Create a Shop, or Launch Demo',
    detail:
      'Pick मराठी / हिन्दी / Hinglish / English. Click "Launch Sample Pune Kirana Demo" to explore pre-seeded Indrayani Rice, Oil, Salt, Milk, sales, and Khata data — or create your own store and invite staff with 8-character codes.',
  },
  {
    step: '02',
    title: 'Bill Customers Fast on POS (/pos)',
    detail:
      'Tap items on the left catalog or scan a barcode, adjust quantities with +/- steppers, choose Cash / UPI / Khata Credit, review Subtotal + GST, and post. Offline drafts queue safely in browser storage.',
  },
  {
    step: '03',
    title: 'Ask AI Copilot (/copilot)',
    detail:
      'Ask read-only questions like "Today sales summary" or dictate credit sales ("रमेश ला 2 किलो साखर उधार द्या"). Review the SHA-256 confirmation card, edit if needed, and click Confirm.',
  },
  {
    step: '04',
    title: 'Scan Supplier Bills & Guard Margins (/suppliers)',
    detail:
      'Upload a supplier bill photo or paste bill text. Inspect cost delta badges (+%) and gross margin %, draft a polite negotiation message if rates jumped, and confirm stock & cost updates.',
  },
  {
    step: '05',
    title: 'Settle Khata & Export Reports (/khata, /reports)',
    detail:
      'Record customer payments, reconcile ledger balances, log shop electricity/rent expenses, track 7-day Sales vs. Expenses charts on Overview, and export clean CSV reports.',
  },
];

const API_ENDPOINTS_SUMMARY = [
  {
    method: 'GET',
    path: 'http://127.0.0.1:9000/health',
    purpose: 'Medusa + Postgres + Gemini readiness',
  },
  {
    method: 'GET',
    path: 'http://127.0.0.1:9000/merchant/advisor?businessId=<id>',
    purpose: 'AI Retail Advisor margin & expiry insights',
  },
  {
    method: 'POST',
    path: 'http://127.0.0.1:9000/merchant/pos/sales',
    purpose: 'Transactional Postgres POS checkout',
  },
  {
    method: 'POST',
    path: 'http://127.0.0.1:5001/demo-dukaan-niti/asia-south1/proposeOrAnswerCopilot',
    purpose: 'Multilingual AI Copilot query & SHA-256 draft',
  },
  {
    method: 'POST',
    path: 'http://127.0.0.1:5001/demo-dukaan-niti/asia-south1/createSale',
    purpose: 'Idempotent Firebase POS sale + invoice',
  },
  {
    method: 'GET',
    path: 'http://127.0.0.1:9000/store/catalog',
    purpose: 'Public storefront catalog (no cost/Khata leaks)',
  },
];

export function LandingPage({
  language,
  onChangeLanguage,
  isAuthenticated = false,
  isEmulatorMode = false,
  busy = false,
  error = null,
  onOpenAuth,
  onLaunchDemo,
}: LandingPageProps) {
  const dict = getDictionary(language);
  const [copiedCurl, setCopiedCurl] = useState(false);

  const curlSample = `curl -s http://127.0.0.1:9000/health`;

  function handleCopyCurl() {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(curlSample);
      setCopiedCurl(true);
      setTimeout(() => setCopiedCurl(false), 1800);
    }
  }

  return (
    <div className="min-h-screen" style={{ backgroundColor: colors.surfaceSubtle }}>
      {/* Public Top Navigation */}
      <header
        className="sticky top-0 z-20 border-b px-4 py-3 backdrop-blur-md lg:px-8"
        style={{ backgroundColor: 'rgba(255,255,255,0.92)', borderColor: colors.border }}
      >
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-9 w-9 items-center justify-center rounded-xl"
              style={{ backgroundColor: colors.brandPrimary, color: colors.textOnBrand }}
            >
              <Store className="h-5 w-5" />
            </div>
            <div>
              <span className="text-base font-bold" style={{ color: colors.brandPrimary }}>
                {dict.appName}
              </span>
              <span
                className="ml-2 hidden rounded-full px-2 py-0.5 text-[11px] font-semibold sm:inline-block"
                style={{ backgroundColor: colors.brandSoft, color: colors.brandPrimary }}
              >
                Merchant OS
              </span>
            </div>
          </div>

          <nav className="hidden items-center gap-5 text-sm font-semibold md:flex">
            <a href="#features" style={{ color: colors.textSecondary }}>
              Features
            </a>
            <a href="#how-to-use" style={{ color: colors.textSecondary }}>
              How to Use
            </a>
            <a href="#api-docs" style={{ color: colors.textSecondary }}>
              API Reference
            </a>
          </nav>

          <div className="flex flex-wrap items-center gap-2">
            <div
              className="flex items-center gap-1 rounded-xl border p-0.5"
              style={{ borderColor: colors.border, backgroundColor: colors.surfaceSubtle }}
              role="group"
              aria-label={dict.chooseLanguageTitle}
            >
              {SUPPORTED_LANGUAGES.map((lang) => {
                const active = lang === language;
                return (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => onChangeLanguage(lang)}
                    className="rounded-lg px-2 py-1 text-xs font-semibold transition-colors"
                    style={{
                      backgroundColor: active ? colors.brandPrimary : 'transparent',
                      color: active ? colors.textOnBrand : colors.textSecondary,
                    }}
                  >
                    {lang === 'hinglish' ? 'Hinglish' : getDictionary(lang).languageLabel}
                  </button>
                );
              })}
            </div>

            {isAuthenticated ? (
              <Link
                href="/"
                className="flex min-h-10 items-center gap-1.5 rounded-xl px-4 text-xs font-bold"
                style={{ backgroundColor: colors.brandPrimary, color: colors.textOnBrand }}
              >
                Back to Dashboard
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : (
              <div className="flex items-center gap-2">
                {onLaunchDemo && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void onLaunchDemo()}
                    className="min-h-10 rounded-xl px-4 text-xs font-bold disabled:opacity-60"
                    style={{ backgroundColor: colors.brandPrimary, color: colors.textOnBrand }}
                  >
                    {busy ? dict.loadingLabel : 'Try Live Demo (No Login)'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="min-h-10 rounded-xl border px-4 text-xs font-bold"
                  style={{
                    borderColor: colors.border,
                    backgroundColor: colors.surface,
                    color: colors.textPrimary,
                  }}
                >
                  {dict.signInButton}
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-6xl flex-col gap-12 px-4 py-10 lg:px-8">
        {error && (
          <div
            role="alert"
            className="rounded-xl border px-4 py-3 text-sm font-medium"
            style={{
              backgroundColor: colors.dangerSoft,
              borderColor: colors.danger,
              color: colors.danger,
            }}
          >
            {error}
          </div>
        )}

        {/* Hero Section */}
        <section
          className="grid gap-8 rounded-3xl border p-6 shadow-xs lg:grid-cols-12 lg:items-center lg:p-10"
          style={{ backgroundColor: colors.surface, borderColor: colors.border }}
        >
          <div className="flex flex-col gap-4 lg:col-span-7">
            <div
              className="inline-flex w-fit items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold"
              style={{ backgroundColor: colors.brandSoft, color: colors.brandPrimary }}
            >
              <Sparkles className="h-3.5 w-3.5" />
              मराठी · हिन्दी · Hinglish · English
            </div>
            <h1 className="text-3xl font-extrabold leading-tight tracking-tight lg:text-4xl">
              {dict.tagline}
            </h1>
            <p className="text-sm leading-6 lg:text-base" style={{ color: colors.textSecondary }}>
              Dukaan-Niti unifies fast counter POS billing, append-only customer Khata, Gemini AI
              voice-to-ledger, supplier bill scanning with Margin Guard, and MedusaJS v2 +
              PostgreSQL commerce into one retail operating system built for Indian kirana &
              independent stores.
            </p>

            <div className="flex flex-wrap gap-3 pt-1">
              {isAuthenticated ? (
                <Link
                  href="/pos"
                  className="flex min-h-11 items-center gap-2 rounded-xl px-5 text-sm font-bold"
                  style={{ backgroundColor: colors.brandPrimary, color: colors.textOnBrand }}
                >
                  Open Counter POS
                  <ArrowRight className="h-4 w-4" />
                </Link>
              ) : (
                <>
                  {onLaunchDemo && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void onLaunchDemo()}
                      className="flex min-h-11 items-center gap-2 rounded-xl px-5 text-sm font-bold disabled:opacity-60"
                      style={{ backgroundColor: colors.brandPrimary, color: colors.textOnBrand }}
                    >
                      {busy ? dict.loadingLabel : 'Try Live Demo (No Login Required)'}
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onOpenAuth}
                    className="flex min-h-11 items-center gap-2 rounded-xl border px-5 text-sm font-bold"
                    style={{
                      borderColor: colors.brandPrimary,
                      backgroundColor: colors.brandSoft,
                      color: colors.brandPrimary,
                    }}
                  >
                    {dict.signInButton} / {dict.createShopTab}
                  </button>
                </>
              )}
              <a
                href="#how-to-use"
                className="flex min-h-11 items-center rounded-xl border px-4 text-sm font-semibold"
                style={{ borderColor: colors.border, backgroundColor: colors.surfaceSubtle }}
              >
                How to Use
              </a>
            </div>
          </div>

          <div
            className="flex flex-col gap-3 rounded-2xl border p-5 lg:col-span-5"
            style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border }}
          >
            <p
              className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider"
              style={{ color: colors.brandPrimary }}
            >
              <ShieldCheck className="h-4 w-4" />
              Production Financial Guarantees
            </p>
            {[
              'Integer paise (INR) server-verified totals & GST calculations',
              'Append-only sales, stock movements & Khata ledger history',
              'SHA-256 human confirmation before any AI mutation commits',
              'Tenant-isolated Firebase rules + MedusaJS v2 PostgreSQL core',
              'Offline POS bill queue with idempotent retry safety',
            ].map((item) => (
              <div key={item} className="flex items-start gap-2 text-xs">
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0"
                  style={{ color: colors.success }}
                />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </section>

        {/* Features Grid */}
        <section id="features" className="flex flex-col gap-5">
          <div>
            <h2 className="text-2xl font-bold">Everything Your Store Needs</h2>
            <p className="text-sm" style={{ color: colors.textSecondary }}>
              Built around daily Indian kirana workflows on web and Android.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feat) => {
              const Icon = feat.icon;
              return (
                <div
                  key={feat.title}
                  className="flex flex-col justify-between gap-3 rounded-2xl border p-5"
                  style={{ backgroundColor: colors.surface, borderColor: colors.border }}
                >
                  <div>
                    <div
                      className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl"
                      style={{ backgroundColor: colors.brandSoft, color: colors.brandPrimary }}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="text-base font-bold">{feat.title}</h3>
                    <p className="mt-1.5 text-xs leading-5" style={{ color: colors.textSecondary }}>
                      {feat.desc}
                    </p>
                  </div>
                  {isAuthenticated && (
                    <Link
                      href={feat.route}
                      className="inline-flex items-center gap-1 text-xs font-bold"
                      style={{ color: colors.brandPrimary }}
                    >
                      Open Module <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Step-by-Step How to Use */}
        <section
          id="how-to-use"
          className="flex flex-col gap-5 rounded-3xl border p-6 lg:p-8"
          style={{ backgroundColor: colors.surface, borderColor: colors.border }}
        >
          <div>
            <h2 className="text-2xl font-bold">How to Use the Website</h2>
            <p className="text-sm" style={{ color: colors.textSecondary }}>
              Follow these 5 steps from first sign-in to daily counter operations.
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {HOW_TO_STEPS.map((s) => (
              <div
                key={s.step}
                className="flex flex-col gap-2 rounded-2xl border p-4"
                style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border }}
              >
                <span
                  className="w-fit rounded-lg px-2.5 py-1 text-xs font-extrabold"
                  style={{ backgroundColor: colors.brandPrimary, color: colors.textOnBrand }}
                >
                  STEP {s.step}
                </span>
                <h3 className="text-sm font-bold">{s.title}</h3>
                <p className="text-xs leading-5" style={{ color: colors.textSecondary }}>
                  {s.detail}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* API Quick Reference */}
        <section
          id="api-docs"
          className="flex flex-col gap-4 rounded-3xl border p-6 lg:p-8"
          style={{ backgroundColor: colors.surface, borderColor: colors.border }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-2xl font-bold">
                <Code2 className="h-5 w-5" style={{ color: colors.brandPrimary }} />
                API Quick Reference
              </h2>
              <p className="text-sm" style={{ color: colors.textSecondary }}>
                Full schemas, payloads, and 42 Cloud Functions are documented in{' '}
                <code>docs/API_DOCUMENTATION.md</code>.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <code
                className="rounded-xl border px-3 py-2 text-xs"
                style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border }}
              >
                {curlSample}
              </code>
              <button
                type="button"
                onClick={handleCopyCurl}
                className="min-h-9 rounded-xl border px-3 text-xs font-semibold"
                style={{ borderColor: colors.border }}
              >
                {copiedCurl ? 'Copied!' : 'Copy'}
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr
                  className="border-b uppercase"
                  style={{
                    backgroundColor: colors.surfaceSubtle,
                    borderColor: colors.border,
                    color: colors.textSecondary,
                  }}
                >
                  <th className="px-3 py-2.5 font-semibold">Method</th>
                  <th className="px-3 py-2.5 font-semibold">Endpoint</th>
                  <th className="px-3 py-2.5 font-semibold">Purpose</th>
                </tr>
              </thead>
              <tbody>
                {API_ENDPOINTS_SUMMARY.map((ep) => (
                  <tr
                    key={ep.path}
                    className="border-b last:border-b-0"
                    style={{ borderColor: colors.border }}
                  >
                    <td className="px-3 py-2.5 font-bold" style={{ color: colors.brandPrimary }}>
                      {ep.method}
                    </td>
                    <td className="px-3 py-2.5 font-mono">{ep.path}</td>
                    <td className="px-3 py-2.5" style={{ color: colors.textSecondary }}>
                      {ep.purpose}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
}
