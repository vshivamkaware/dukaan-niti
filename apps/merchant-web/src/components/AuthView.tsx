'use client';

import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, ShieldCheck } from 'lucide-react';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile,
} from 'firebase/auth';
import { formatUserFriendlyError } from '@dukaan-niti/api-client';
import { SUPPORTED_LANGUAGES, type SupportedLanguage } from '@dukaan-niti/domain';
import { getDictionary } from '@dukaan-niti/localization';
import { colors } from '@dukaan-niti/ui-tokens';
import { getWebFirebase } from '../lib/firebase';

interface AuthViewProps {
  language: SupportedLanguage;
  onChangeLanguage: (lang: SupportedLanguage) => void;
  onAuthenticated: () => Promise<void>;
}

export function AuthView({ language, onChangeLanguage, onAuthenticated }: AuthViewProps) {
  const dict = getDictionary(language);
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isEmulatorMode = process.env.NEXT_PUBLIC_FIREBASE_USE_EMULATOR !== 'false';

  async function handleDemoQuickLogin() {
    setError(null);
    setSubmitting(true);
    try {
      const { auth, api } = getWebFirebase();
      const demoEmail = 'demo.merchant@dukaan.local';
      const demoPass = 'DemoPass123!';
      try {
        await signInWithEmailAndPassword(auth, demoEmail, demoPass);
      } catch {
        const cred = await createUserWithEmailAndPassword(auth, demoEmail, demoPass);
        await updateProfile(cred.user, { displayName: 'Pune Kirana Demo Owner' });
        await api.upsertUserProfile({
          displayName: 'Pune Kirana Demo Owner',
          preferredLanguage: language,
        });
        await api.bootstrapDemoBusiness({
          preferredLanguage: language,
          idempotencyKey: `web_quick_demo_${cred.user.uid}`,
        });
      }
      await onAuthenticated();
    } catch (err) {
      setError(formatUserFriendlyError(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const { auth, api } = getWebFirebase();
      if (mode === 'signup') {
        const cleanName = displayName.trim();
        if (cleanName.length < 2) {
          throw new Error('Please enter your name (at least 2 characters).');
        }
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await updateProfile(cred.user, { displayName: cleanName });
        await api.upsertUserProfile({
          displayName: cleanName,
          preferredLanguage: language,
        });
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      }
      await onAuthenticated();
    } catch (err) {
      setError(formatUserFriendlyError(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center gap-5 px-4 py-8">
      <section
        className="rounded-2xl border p-5 shadow-xs"
        style={{ backgroundColor: colors.surface, borderColor: colors.border }}
      >
        <p
          className="text-xs font-semibold uppercase tracking-wider"
          style={{ color: colors.brandPrimary }}
        >
          1. {dict.chooseLanguageTitle}
        </p>
        <p className="mt-0.5 text-xs" style={{ color: colors.textSecondary }}>
          {dict.chooseLanguageSubtitle}
        </p>
        <div
          className="mt-3 flex flex-wrap gap-2"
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
                className="min-h-11 rounded-xl border px-3.5 py-2 text-sm font-semibold transition-colors"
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
      </section>

      <section
        className="rounded-2xl border p-6 shadow-xs"
        style={{ backgroundColor: colors.surface, borderColor: colors.border }}
      >
        <div className="mb-4">
          <h1 className="text-2xl font-bold" style={{ color: colors.brandPrimary }}>
            {dict.appName}
          </h1>
          <p className="text-sm" style={{ color: colors.textSecondary }}>
            {mode === 'signin' ? dict.signInTitle : dict.signUpTitle}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          {mode === 'signup' && (
            <label className="flex flex-col gap-1 text-sm font-medium">
              {dict.fullNameLabel}
              <input
                type="text"
                required
                minLength={2}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Ramesh Kulkarni"
                className="min-h-11 rounded-xl border px-3.5 text-base"
                style={{ borderColor: colors.border, backgroundColor: colors.surfaceSubtle }}
              />
            </label>
          )}

          <label className="flex flex-col gap-1 text-sm font-medium">
            {dict.emailLabel}
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="owner@pune-kirana.in"
              className="min-h-11 rounded-xl border px-3.5 text-base"
              style={{ borderColor: colors.border, backgroundColor: colors.surfaceSubtle }}
            />
          </label>

          <label className="flex flex-col gap-1 text-sm font-medium">
            {dict.passwordLabel}
            <div className="relative flex items-center">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="min-h-11 w-full rounded-xl border px-3.5 pr-11 text-base"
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
              className="rounded-xl px-3 py-2 text-sm font-medium"
              style={{ backgroundColor: colors.dangerSoft, color: colors.danger }}
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="mt-1 min-h-11 rounded-xl px-4 py-2.5 text-base font-semibold transition-opacity disabled:opacity-60"
            style={{ backgroundColor: colors.brandPrimary, color: colors.textOnBrand }}
          >
            {submitting
              ? dict.loadingLabel
              : mode === 'signin'
                ? dict.signInButton
                : dict.signUpButton}
          </button>
        </form>

        <button
          type="button"
          onClick={() => {
            setError(null);
            setMode(mode === 'signin' ? 'signup' : 'signin');
          }}
          className="mt-4 w-full text-center text-sm font-semibold"
          style={{ color: colors.brandAccent }}
        >
          {mode === 'signin' ? dict.switchToSignUp : dict.switchToSignIn}
        </button>

        {isEmulatorMode && (
          <div className="mt-4 border-t pt-4" style={{ borderColor: colors.border }}>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleDemoQuickLogin()}
              className="min-h-11 w-full rounded-xl border px-4 text-sm font-semibold transition-colors disabled:opacity-60"
              style={{
                borderColor: colors.brandPrimary,
                backgroundColor: colors.brandSoft,
                color: colors.brandPrimary,
              }}
            >
              {dict.launchDemoButton}
            </button>
          </div>
        )}
      </section>

      <section
        className="flex items-start gap-2.5 rounded-2xl border p-4 text-xs"
        style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border }}
      >
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" style={{ color: colors.success }} />
        <div>
          <p className="font-semibold" style={{ color: colors.textPrimary }}>
            {dict.permissionRationaleTitle}
          </p>
          <p className="mt-1 leading-5" style={{ color: colors.textSecondary }}>
            {dict.permissionRationaleBody}
          </p>
        </div>
      </section>
    </main>
  );
}
