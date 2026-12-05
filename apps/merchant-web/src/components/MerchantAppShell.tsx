'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  BarChart3,
  Bell,
  BookOpen,
  Bot,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Package,
  ReceiptIndianRupee,
  Settings,
  ShoppingCart,
  Store,
  X,
} from 'lucide-react';
import { SUPPORTED_LANGUAGES } from '@dukaan-niti/domain';
import { getDictionary } from '@dukaan-niti/localization';
import { colors } from '@dukaan-niti/ui-tokens';
import { useMerchantSession } from '../context/MerchantSessionContext';
import { formatUserFriendlyError } from '@dukaan-niti/api-client';
import { AuthView } from './AuthView';
import { LandingPage } from './LandingPage';
import { OnboardingView } from './OnboardingView';

export function MerchantAppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname() || '/';
  const router = useRouter();
  const {
    firebaseUser,
    sandboxMode,
    authReady,
    language,
    setLanguage,
    context,
    activeBusiness,
    activeMembership,
    notifications,
    unreadCount,
    loadingContext,
    error,
    clearError,
    addingShop,
    setAddingShop,
    loadContext,
    markNotificationRead,
    enterSandboxDemo,
    signOut,
  } = useMerchantSession();

  const dict = getDictionary(language);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showNotifs, setShowNotifs] = useState(false);
  const [showAuthScreen, setShowAuthScreen] = useState(false);
  const [landingDemoBusy, setLandingDemoBusy] = useState(false);
  const [landingError, setLandingError] = useState<string | null>(null);
  const isEmulatorMode = process.env.NEXT_PUBLIC_FIREBASE_USE_EMULATOR !== 'false';

  async function handleLandingDemoLaunch() {
    setLandingError(null);
    setLandingDemoBusy(true);
    try {
      await enterSandboxDemo();
    } catch (err) {
      setLandingError(formatUserFriendlyError(err));
    } finally {
      setLandingDemoBusy(false);
    }
  }

  if (!authReady) {
    return (
      <main className="flex min-h-screen items-center justify-center p-6">
        <div
          className="flex items-center gap-3 rounded-2xl border px-6 py-4 text-sm font-medium shadow-sm"
          style={{ backgroundColor: colors.surface, borderColor: colors.border }}
        >
          <span
            className="h-4 w-4 animate-spin rounded-full border-2 border-t-transparent"
            style={{ borderColor: colors.brandPrimary, borderTopColor: 'transparent' }}
          />
          {dict.loadingLabel}
        </div>
      </main>
    );
  }

  if (!firebaseUser && !sandboxMode) {
    if ((pathname === '/' || pathname === '/guide') && !showAuthScreen) {
      return (
        <LandingPage
          language={language}
          onChangeLanguage={setLanguage}
          isAuthenticated={false}
          isEmulatorMode={isEmulatorMode}
          busy={landingDemoBusy}
          error={landingError}
          onOpenAuth={() => setShowAuthScreen(true)}
          onLaunchDemo={handleLandingDemoLaunch}
        />
      );
    }
    return (
      <div>
        <div className="mx-auto flex max-w-lg flex-wrap items-center justify-between gap-2 px-4 pt-6">
          {(pathname === '/' || pathname === '/guide') && (
            <button
              type="button"
              onClick={() => setShowAuthScreen(false)}
              className="text-xs font-semibold"
              style={{ color: colors.brandPrimary }}
            >
              ← Back to Landing Page & Guide
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleLandingDemoLaunch()}
            className="ml-auto rounded-xl px-3.5 py-2 text-xs font-bold"
            style={{ backgroundColor: colors.brandSoft, color: colors.brandPrimary }}
          >
            Try Live Demo (No Login Required)
          </button>
        </div>
        <AuthView
          language={language}
          onChangeLanguage={setLanguage}
          onAuthenticated={async () => {
            setShowAuthScreen(false);
            await loadContext();
          }}
        />
      </div>
    );
  }

  if (loadingContext && !context) {
    return (
      <main className="flex min-h-screen items-center justify-center p-6">
        <div
          className="flex items-center gap-3 rounded-2xl border px-6 py-4 text-sm font-medium shadow-sm"
          style={{ backgroundColor: colors.surface, borderColor: colors.border }}
        >
          <span
            className="h-4 w-4 animate-spin rounded-full border-2 border-t-transparent"
            style={{ borderColor: colors.brandPrimary, borderTopColor: 'transparent' }}
          />
          {dict.loadingLabel}
        </div>
      </main>
    );
  }

  if (pathname === '/guide') {
    return (
      <LandingPage
        language={language}
        onChangeLanguage={setLanguage}
        isAuthenticated={Boolean(firebaseUser || sandboxMode)}
        isEmulatorMode={isEmulatorMode}
        busy={landingDemoBusy}
        error={landingError}
        onOpenAuth={() => {
          setShowAuthScreen(true);
          router.push('/');
        }}
        onLaunchDemo={handleLandingDemoLaunch}
      />
    );
  }

  if (!activeBusiness || !activeMembership || addingShop) {
    return (
      <OnboardingView
        language={language}
        onCancel={activeBusiness ? () => setAddingShop(false) : undefined}
        onSignOut={signOut}
        onCompleted={async (bizId) => {
          setAddingShop(false);
          await loadContext(bizId);
        }}
      />
    );
  }

  const navItems: Array<{ href: string; label: string; icon: ReactNode }> = [
    { href: '/', label: dict.navHome, icon: <LayoutDashboard className="h-4 w-4 shrink-0" /> },
    { href: '/pos', label: dict.posTitle, icon: <ShoppingCart className="h-4 w-4 shrink-0" /> },
    {
      href: '/inventory',
      label: dict.navInventory,
      icon: <Package className="h-4 w-4 shrink-0" />,
    },
    { href: '/khata', label: dict.navKhata, icon: <BookOpen className="h-4 w-4 shrink-0" /> },
    {
      href: '/suppliers',
      label: dict.navSuppliers,
      icon: <ReceiptIndianRupee className="h-4 w-4 shrink-0" />,
    },
    { href: '/copilot', label: dict.navCopilot, icon: <Bot className="h-4 w-4 shrink-0" /> },
    { href: '/reports', label: dict.navReports, icon: <BarChart3 className="h-4 w-4 shrink-0" /> },
    {
      href: '/marketing',
      label: dict.navMarketing,
      icon: <Megaphone className="h-4 w-4 shrink-0" />,
    },
    { href: '/settings', label: dict.navMore, icon: <Settings className="h-4 w-4 shrink-0" /> },
    { href: '/guide', label: 'How to Use', icon: <HelpCircle className="h-4 w-4 shrink-0" /> },
  ];

  const isRouteActive = (href: string) =>
    href === '/' ? pathname === '/' : pathname.startsWith(href);

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside
        className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col justify-between border-r p-3.5 lg:flex"
        style={{ backgroundColor: colors.surface, borderColor: colors.border }}
      >
        <div className="flex min-h-0 flex-col gap-3 overflow-y-auto">
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-2">
              <div
                className="flex h-8 w-8 items-center justify-center rounded-xl"
                style={{ backgroundColor: colors.brandPrimary, color: colors.textOnBrand }}
              >
                <Store className="h-4 w-4" />
              </div>
              <div>
                <p
                  className="text-sm font-bold leading-tight"
                  style={{ color: colors.brandPrimary }}
                >
                  {dict.appName}
                </p>
                <p className="text-[11px]" style={{ color: colors.textSecondary }}>
                  Merchant OS
                </p>
              </div>
            </div>
          </div>

          <div
            className="rounded-xl border p-2.5"
            style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border }}
          >
            <label
              htmlFor="sidebar-shop-select"
              className="text-[10px] font-semibold uppercase tracking-wide"
              style={{ color: colors.textSecondary }}
            >
              Active Store
            </label>
            <select
              id="sidebar-shop-select"
              value={activeBusiness.id}
              onChange={(e) => {
                if (e.target.value === '__add__') {
                  setAddingShop(true);
                  return;
                }
                void loadContext(e.target.value);
              }}
              className="mt-1 w-full rounded-lg border px-2 py-1.5 text-xs font-semibold"
              style={{ backgroundColor: colors.surface, borderColor: colors.border }}
            >
              {(context?.memberships ?? []).map((m) => (
                <option key={m.businessId} value={m.businessId}>
                  {m.businessName} {m.isDemo ? '(DEMO)' : ''}
                </option>
              ))}
              <option value="__add__">+ {dict.createShopTab}</option>
            </select>
            <p className="mt-1 truncate text-[11px]" style={{ color: colors.textSecondary }}>
              {dict.roles[activeMembership.role]} · {activeBusiness.city}
            </p>
          </div>

          <nav aria-label="Primary navigation" className="flex flex-col gap-1">
            {navItems.map((item) => {
              const active = isRouteActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="flex min-h-10 items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold transition-colors"
                  style={{
                    backgroundColor: active ? colors.brandSoft : 'transparent',
                    color: active ? colors.brandPrimary : colors.textPrimary,
                  }}
                >
                  {item.icon}
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div
          className="mb-10 mt-2 shrink-0 rounded-xl border p-2.5"
          style={{ borderColor: colors.border, backgroundColor: colors.surfaceSubtle }}
        >
          <p className="truncate text-xs font-semibold">
            {firebaseUser?.email ?? 'judge-sandbox@dukaanniti.local'}
          </p>
          <p className="text-[11px]" style={{ color: colors.textSecondary }}>
            {activeBusiness.isDemo ? 'Demo Sandbox Tenant' : 'Verified Workspace'}
          </p>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Sticky Top Bar */}
        <header
          className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5 lg:px-6"
          style={{ backgroundColor: colors.surface, borderColor: colors.border }}
        >
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="flex h-10 w-10 items-center justify-center rounded-xl border lg:hidden"
              style={{ borderColor: colors.border }}
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-bold lg:text-base">{activeBusiness.name}</h1>
              <p className="truncate text-xs" style={{ color: colors.textSecondary }}>
                {activeBusiness.address}, {activeBusiness.city}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Language Switcher Pills */}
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
                    onClick={() => setLanguage(lang)}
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

            {/* Notification Bell */}
            <div className="relative">
              {sandboxMode && (
                <div className="hidden items-center gap-2 sm:flex">
                  <span
                    className="rounded-full px-2.5 py-1 text-[11px] font-bold"
                    style={{ backgroundColor: colors.brandSoft, color: colors.brandPrimary }}
                  >
                    Judge Sandbox (No Login)
                  </span>
                  <button
                    type="button"
                    onClick={() => void signOut()}
                    className="rounded-lg border px-2.5 py-1 text-xs font-semibold"
                    style={{ borderColor: colors.border, color: colors.textSecondary }}
                  >
                    Exit Demo
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => setShowNotifs((v) => !v)}
                aria-label="Alerts and Notifications"
                className="relative flex h-10 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold"
                style={{ borderColor: colors.border, backgroundColor: colors.surface }}
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span
                    className="rounded-full px-1.5 py-0.5 text-[10px] font-bold"
                    style={{ backgroundColor: colors.danger, color: '#FFFFFF' }}
                  >
                    {unreadCount}
                  </span>
                )}
              </button>

              {showNotifs && (
                <div
                  className="absolute right-0 z-30 mt-2 flex w-80 flex-col gap-2 rounded-2xl border p-3.5 shadow-xl"
                  style={{ backgroundColor: colors.surface, borderColor: colors.border }}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold">{dict.alertsTitle}</span>
                    <button
                      type="button"
                      onClick={() => setShowNotifs(false)}
                      className="text-xs font-semibold"
                      style={{ color: colors.textSecondary }}
                    >
                      Close
                    </button>
                  </div>
                  {notifications.length === 0 ? (
                    <p className="text-xs" style={{ color: colors.textSecondary }}>
                      {dict.alertsEmpty}
                    </p>
                  ) : (
                    notifications.slice(0, 6).map((n) => (
                      <div
                        key={n.id}
                        className="flex flex-col gap-1 rounded-xl border p-2.5 text-xs"
                        style={{
                          backgroundColor: n.read ? colors.surfaceSubtle : colors.brandSoft,
                          borderColor: colors.border,
                        }}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-semibold">{n.title}</span>
                          {!n.read && (
                            <button
                              type="button"
                              onClick={() => void markNotificationRead(n.id)}
                              className="shrink-0 font-semibold"
                              style={{ color: colors.brandPrimary }}
                            >
                              Mark read
                            </button>
                          )}
                        </div>
                        <p style={{ color: colors.textSecondary }}>{n.body}</p>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* Always visible Sign Out */}
            <button
              type="button"
              onClick={() => void signOut()}
              className="flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold"
              style={{ borderColor: colors.border, backgroundColor: colors.surface }}
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{dict.signOutButton}</span>
            </button>
          </div>
        </header>

        {/* Mobile Drawer Navigation */}
        {mobileMenuOpen && (
          <nav
            aria-label="Mobile navigation"
            className="grid grid-cols-2 gap-1.5 border-b p-3 lg:hidden"
            style={{ backgroundColor: colors.surface, borderColor: colors.border }}
          >
            {navItems.map((item) => {
              const active = isRouteActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex min-h-10 items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold"
                  style={{
                    backgroundColor: active ? colors.brandSoft : colors.surfaceSubtle,
                    color: active ? colors.brandPrimary : colors.textPrimary,
                  }}
                >
                  {item.icon}
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </nav>
        )}

        {/* Demo Sandbox Banner */}
        {activeBusiness.isDemo && (
          <div
            className="border-b px-4 py-2 text-xs font-medium lg:px-6"
            style={{
              backgroundColor: colors.warningSoft,
              borderColor: colors.border,
              color: colors.textPrimary,
            }}
          >
            <strong style={{ color: colors.warning }}>{dict.demoBannerTitle}:</strong>{' '}
            {dict.demoBannerBody}
          </div>
        )}

        {/* Dismissible Context Error */}
        {error && (
          <div
            role="alert"
            className="mx-4 mt-4 flex items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-sm lg:mx-6"
            style={{
              backgroundColor: colors.dangerSoft,
              borderColor: colors.danger,
              color: colors.danger,
            }}
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={clearError}
              className="rounded-lg border px-2 py-0.5 text-xs font-semibold"
              style={{ borderColor: colors.danger }}
            >
              Dismiss
            </button>
          </div>
        )}

        <main className="mx-auto w-full max-w-6xl flex-1 p-4 lg:p-6">{children}</main>
      </div>
    </div>
  );
}
