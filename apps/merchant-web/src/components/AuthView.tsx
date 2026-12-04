'use client';

import { useState, type FormEvent } from 'react';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile,
} from 'firebase/auth';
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
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
      setError(err instanceof Error ? err.message : 'Authentication failed. Please retry.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center gap-5 px-4 py-8">
      <section
        className="rounded-2xl border p-5"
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
      </section>

      <section
        className="rounded-2xl border p-6 shadow-xs"
        style={{ backgroundColor: colors.surface, borderColor: colors.border }}
      >
        <h1 className="text-2xl font-bold">
          {mode === 'signin' ? dict.signInTitle : dict.signUpTitle}
        </h1>
        <p className="mt-1 text-sm" style={{ color: colors.textSecondary }}>
          {dict.tagline}
        </p>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-xl border px-4 py-3 text-sm"
            style={{
              backgroundColor: colors.dangerSoft,
              borderColor: colors.danger,
              color: colors.danger,
            }}
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-4">
          {mode === 'signup' && (
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              {dict.fullNameLabel}
              <input
                type="text"
                required
                minLength={2}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="min-h-11 rounded-xl border px-3.5 py-2 text-base"
                style={{ borderColor: colors.border }}
              />
            </label>
          )}

          <label className="flex flex-col gap-1.5 text-sm font-medium">
            {dict.emailLabel}
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="min-h-11 rounded-xl border px-3.5 py-2 text-base"
              style={{ borderColor: colors.border }}
            />
          </label>

          <label className="flex flex-col gap-1.5 text-sm font-medium">
            {dict.passwordLabel}
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="min-h-11 rounded-xl border px-3.5 py-2 text-base"
              style={{ borderColor: colors.border }}
            />
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="mt-1 min-h-12 rounded-xl px-4 py-3 text-base font-semibold transition-opacity disabled:opacity-60"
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
          className="mt-4 min-h-11 w-full text-center text-sm font-medium"
          style={{ color: colors.brandPrimary }}
        >
          {mode === 'signin' ? dict.switchToSignUp : dict.switchToSignIn}
        </button>

        <div
          className="mt-5 rounded-xl border p-4"
          style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border }}
        >
          <p className="text-xs font-semibold">{dict.permissionRationaleTitle}</p>
          <p className="mt-1 text-xs leading-relaxed" style={{ color: colors.textSecondary }}>
            {dict.permissionRationaleBody}
          </p>
        </div>
      </section>
    </main>
  );
}
