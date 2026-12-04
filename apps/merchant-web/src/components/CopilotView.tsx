'use client';

import { useCallback, useEffect, useState } from 'react';
import { Mic, Send } from 'lucide-react';
import { formatUserFriendlyError } from '@dukaan-niti/api-client';
import {
  formatInr,
  type BusinessMember,
  type CopilotAction,
  type CopilotConversation,
  type CopilotInputMode,
  type SupportedLanguage,
} from '@dukaan-niti/domain';
import { getDictionary } from '@dukaan-niti/localization';
import { colors } from '@dukaan-niti/ui-tokens';
import { getWebFirebase } from '../lib/firebase';

const SAMPLE_COMMANDS: Record<SupportedLanguage, string[]> = {
  mr: ['रमेश पाटील ला 2 किलो तांदूळ उधार द्या', 'आजची विक्री किती झाली?', 'कोणाचे पैसे बाकी आहेत?'],
  hi: ['रमेश को 2 किलो चावल उधार दो', 'आज की बिक्री कितनी हुई?', 'किसका बकाया है?'],
  hinglish: ['Ramesh ko 2 kg rice udhar de', 'Aaj ki total sale batao', 'Ramesh ka kitna baki hai'],
  en: ['Sell 2 kg Indrayani Rice cash', 'Today sales summary', 'Check pending customer balances'],
};

export function CopilotView({
  language,
  businessId,
  membership,
  onLedgerUpdated,
}: {
  language: SupportedLanguage;
  businessId: string;
  membership: BusinessMember;
  onLedgerUpdated: () => Promise<void>;
}) {
  const dict = getDictionary(language);
  const [conversations, setConversations] = useState<CopilotConversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | undefined>(undefined);
  const [pendingActions, setPendingActions] = useState<CopilotAction[]>([]);
  const [utterance, setUtterance] = useState('');
  const [mode, setMode] = useState<CopilotInputMode>('text');
  const [recordingSim, setRecordingSim] = useState(false);
  const [quotaInfo, setQuotaInfo] = useState<{ used: number; limit: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [editQty, setEditQty] = useState('');
  const [editAmountInr, setEditAmountInr] = useState('');
  const [editingActionId, setEditingActionId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { api } = getWebFirebase();
      const data = await api.listAiConversations({ businessId, limit: 15 });
      setConversations(data.conversations);
      setPendingActions(data.pendingActions);
      if (data.conversations.length > 0 && !activeConvId) {
        setActiveConvId(data.conversations[0]?.id);
      }
    } catch (err) {
      setError(formatUserFriendlyError(err));
    } finally {
      setLoading(false);
    }
  }, [activeConvId, businessId]);

  useEffect(() => {
    let cancelled = false;
    async function run() {
      await Promise.resolve();
      if (!cancelled) await loadData();
    }
    void run();
    return () => {
      cancelled = true;
    };
  }, [loadData]);

  async function handleSend(textOverride?: string) {
    const clean = (textOverride ?? utterance).trim();
    if (!clean) return;
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const { api } = getWebFirebase();
      const res = await api.proposeOrAnswerCopilot({
        businessId,
        conversationId: activeConvId,
        utterance: clean,
        language,
        mode,
      });
      setActiveConvId(res.conversation.id);
      setQuotaInfo(res.quota);
      setUtterance('');
      await loadData();
      if (res.action) {
        setFeedback('Draft prepared. Review carefully and confirm before posting.');
      }
    } catch (err) {
      setError(formatUserFriendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  function handleVoiceToggle() {
    const next = !recordingSim;
    setRecordingSim(next);
    setMode(next ? 'voice_transcript' : 'text');
    if (next && typeof window !== 'undefined') {
      const win = window as unknown as {
        SpeechRecognition?: new () => {
          lang: string;
          onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
          onerror: () => void;
          start: () => void;
        };
        webkitSpeechRecognition?: new () => {
          lang: string;
          onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
          onerror: () => void;
          start: () => void;
        };
      };
      const RecognitionCtor = win.SpeechRecognition ?? win.webkitSpeechRecognition;
      if (RecognitionCtor) {
        try {
          const rec = new RecognitionCtor();
          rec.lang = language === 'mr' ? 'mr-IN' : language === 'hi' ? 'hi-IN' : 'en-IN';
          rec.onresult = (ev) => {
            const txt = ev.results?.[0]?.[0]?.transcript;
            if (txt) setUtterance(txt);
            setRecordingSim(false);
          };
          rec.onerror = () => setRecordingSim(false);
          rec.start();
          return;
        } catch {
          // Fall back to sample transcript prompt below.
        }
      }
    }
    if (next && !utterance.trim()) {
      setUtterance(SAMPLE_COMMANDS[language][0] ?? '');
    }
  }

  function beginEdit(action: CopilotAction) {
    setEditingActionId(action.id);
    if (action.payload.kind === 'payment') {
      setEditAmountInr((action.payload.amountMinor / 100).toFixed(2));
    } else if (action.payload.kind === 'sale' || action.payload.kind === 'udhar') {
      setEditQty(String(action.payload.lines[0]?.quantity ?? 1));
    } else if (action.payload.kind === 'stock_update') {
      setEditQty(String(action.payload.deltaQty));
    }
  }

  async function handleSaveRevision(action: CopilotAction) {
    setBusy(true);
    setError(null);
    try {
      const { api } = getWebFirebase();
      let nextPayload = action.payload;
      if (action.payload.kind === 'payment') {
        const rs = Number(editAmountInr);
        if (!Number.isFinite(rs) || rs <= 0) {
          throw new Error('Enter a valid positive ₹ amount.');
        }
        nextPayload = { ...action.payload, amountMinor: Math.round(rs * 100) };
      } else if (action.payload.kind === 'sale' || action.payload.kind === 'udhar') {
        const q = Number(editQty);
        if (!Number.isFinite(q) || q <= 0) {
          throw new Error('Enter a valid positive quantity.');
        }
        const [first, ...rest] = action.payload.lines;
        if (first) {
          nextPayload = {
            ...action.payload,
            lines: [{ ...first, quantity: q }, ...rest],
          };
        }
      } else if (action.payload.kind === 'stock_update') {
        const q = Number(editQty);
        if (!Number.isFinite(q) || q === 0) {
          throw new Error('Enter a non-zero quantity.');
        }
        nextPayload = { ...action.payload, deltaQty: q };
      }

      await api.reviseCopilotAction({
        businessId,
        actionId: action.id,
        payload: nextPayload,
      });
      setEditingActionId(null);
      setFeedback('Draft updated with fresh confirmation hash.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to revise draft.');
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirm(action: CopilotAction) {
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const { api } = getWebFirebase();
      const confirmed = await api.confirmCopilotAction({
        businessId,
        actionId: action.id,
        expectedPayloadHash: action.payloadHash,
        idempotencyKey: `web_cop_${action.id}_${action.payloadHash.slice(0, 8)}`,
      });
      setFeedback(confirmed.executionMessage ?? 'Confirmed & posted.');
      await loadData();
      await onLedgerUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to confirm draft.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCancel(action: CopilotAction) {
    setBusy(true);
    setError(null);
    try {
      const { api } = getWebFirebase();
      await api.cancelCopilotAction({
        businessId,
        actionId: action.id,
        reason: 'Cancelled from web console',
      });
      setFeedback('Draft cancelled. No ledger or stock changes made.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to cancel draft.');
    } finally {
      setBusy(false);
    }
  }

  const activeConversation = conversations.find((c) => c.id === activeConvId) ?? conversations[0];

  return (
    <div className="flex flex-col gap-6">
      <section
        className="rounded-2xl border p-5"
        style={{ backgroundColor: colors.surface, borderColor: colors.border }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold">{dict.navCopilot}</h2>
            <p className="text-xs" style={{ color: colors.textSecondary }}>
              Marathi / Hindi / Hinglish / English · Signed in as {dict.roles[membership.role]} ·
              All financial & stock actions require confirmation.
            </p>
          </div>
          {quotaInfo && (
            <span
              className="rounded-full px-3 py-1 text-xs font-semibold"
              style={{ backgroundColor: colors.surfaceSubtle, color: colors.textSecondary }}
            >
              Quota today: {quotaInfo.used}/{quotaInfo.limit}
            </span>
          )}
        </div>

        {error && (
          <p
            className="mt-3 rounded-xl p-3 text-sm"
            style={{ backgroundColor: colors.dangerSoft, color: colors.danger }}
          >
            {error}
          </p>
        )}
        {feedback && (
          <p
            className="mt-3 rounded-xl p-3 text-sm"
            style={{ backgroundColor: colors.successSoft, color: colors.success }}
          >
            {feedback}
          </p>
        )}

        <div className="mt-4 flex flex-wrap gap-2">
          {SAMPLE_COMMANDS[language].map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => setUtterance(sample)}
              className="rounded-full border px-3 py-1.5 text-xs font-medium"
              style={{ borderColor: colors.border, backgroundColor: colors.surfaceSubtle }}
            >
              {sample}
            </button>
          ))}
        </div>

        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
          <div className="flex flex-1 flex-col gap-2">
            <textarea
              rows={2}
              value={utterance}
              onChange={(e) => setUtterance(e.target.value)}
              placeholder="Type or dictate Marathi / Hindi / Hinglish / English command..."
              className="w-full rounded-xl border p-3 text-sm"
              style={{ borderColor: colors.border }}
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleVoiceToggle}
                className="flex min-h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold"
                style={{
                  borderColor: recordingSim ? colors.brandPrimary : colors.border,
                  backgroundColor: recordingSim ? colors.brandSoft : colors.surfaceSubtle,
                  color: recordingSim ? colors.brandPrimary : colors.textPrimary,
                }}
              >
                <Mic className="h-3.5 w-3.5" />
                {recordingSim ? 'Voice Transcript Mode: ON' : 'Voice Input'}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setActiveConvId(undefined);
                  setUtterance('');
                }}
                className="min-h-10 rounded-xl border px-3 text-xs"
                style={{ borderColor: colors.border }}
              >
                New Chat
              </button>
            </div>
          </div>

          <button
            type="button"
            disabled={busy || !utterance.trim()}
            onClick={() => void handleSend()}
            className="flex min-h-11 items-center gap-1.5 self-start rounded-xl px-5 text-sm font-semibold disabled:opacity-60"
            style={{ backgroundColor: colors.brandPrimary, color: colors.textOnBrand }}
          >
            <Send className="h-4 w-4" />
            {busy ? dict.loadingLabel : 'Analyze / Draft'}
          </button>
        </div>
      </section>

      {pendingActions.length > 0 && (
        <section
          className="rounded-2xl border p-5"
          style={{ backgroundColor: colors.surface, borderColor: colors.warning }}
        >
          <h3 className="text-base font-bold" style={{ color: colors.warning }}>
            Pending Confirmation Drafts ({pendingActions.length})
          </h3>
          <div className="mt-3 flex flex-col gap-3">
            {pendingActions.map((act) => (
              <div
                key={act.id}
                className="rounded-xl border p-4"
                style={{ borderColor: colors.border, backgroundColor: colors.surfaceSubtle }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className="text-xs font-bold uppercase tracking-wide"
                    style={{ color: colors.brandPrimary }}
                  >
                    {act.intent} · Confidence {Math.round(act.confidence * 100)}%
                  </span>
                  <span className="text-xs" style={{ color: colors.textSecondary }}>
                    Hash: {act.payloadHash.slice(0, 12)}… · Expires {act.expiresAt.slice(11, 16)}{' '}
                    UTC
                  </span>
                </div>
                <p className="mt-2 text-sm font-semibold">{act.humanSummary}</p>

                {act.warnings.length > 0 && (
                  <p className="mt-1 text-xs" style={{ color: colors.warning }}>
                    {act.warnings.join(' · ')}
                  </p>
                )}

                {editingActionId === act.id ? (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {act.payload.kind === 'payment' ? (
                      <label className="text-xs">
                        Amount (₹)
                        <input
                          value={editAmountInr}
                          onChange={(e) => setEditAmountInr(e.target.value)}
                          className="ml-2 rounded-lg border px-2 py-1 text-sm"
                          style={{ borderColor: colors.border }}
                        />
                      </label>
                    ) : act.payload.kind === 'sale' ||
                      act.payload.kind === 'udhar' ||
                      act.payload.kind === 'stock_update' ? (
                      <label className="text-xs">
                        Quantity
                        <input
                          value={editQty}
                          onChange={(e) => setEditQty(e.target.value)}
                          className="ml-2 rounded-lg border px-2 py-1 text-sm"
                          style={{ borderColor: colors.border }}
                        />
                      </label>
                    ) : null}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleSaveRevision(act)}
                      className="min-h-9 rounded-lg px-3 text-xs font-semibold"
                      style={{ backgroundColor: colors.brandPrimary, color: colors.textOnBrand }}
                    >
                      Save Revision
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingActionId(null)}
                      className="min-h-9 rounded-lg border px-3 text-xs"
                      style={{ borderColor: colors.border }}
                    >
                      Cancel Edit
                    </button>
                  </div>
                ) : (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleConfirm(act)}
                      className="min-h-10 rounded-xl px-4 text-xs font-semibold disabled:opacity-60"
                      style={{ backgroundColor: colors.success, color: '#FFFFFF' }}
                    >
                      Confirm & Post
                    </button>
                    {act.payload.kind !== 'purchase_draft' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => beginEdit(act)}
                        className="min-h-10 rounded-xl border px-4 text-xs font-semibold"
                        style={{ borderColor: colors.border }}
                      >
                        Edit Draft
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleCancel(act)}
                      className="min-h-10 rounded-xl border px-4 text-xs font-semibold"
                      style={{ borderColor: colors.danger, color: colors.danger }}
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      <section
        className="rounded-2xl border p-5"
        style={{ backgroundColor: colors.surface, borderColor: colors.border }}
      >
        <h3 className="text-base font-bold">Conversation Feed</h3>
        {loading ? (
          <p className="mt-3 text-sm" style={{ color: colors.textSecondary }}>
            {dict.loadingLabel}
          </p>
        ) : !activeConversation ? (
          <p className="mt-3 text-sm" style={{ color: colors.textSecondary }}>
            No AI Copilot conversations yet. Try a Marathi, Hindi, Hinglish, or English prompt
            above.
          </p>
        ) : (
          <div className="mt-3 flex flex-col gap-2">
            {activeConversation.messages.map((m) => (
              <div
                key={m.id}
                className="rounded-xl p-3 text-sm"
                style={{
                  backgroundColor: m.role === 'user' ? colors.brandSoft : colors.surfaceSubtle,
                }}
              >
                <p className="text-xs font-bold" style={{ color: colors.textSecondary }}>
                  {m.role === 'user'
                    ? `You (${m.mode})`
                    : `Dukaan-Niti Copilot · ${m.intent ?? ''}`}
                </p>
                <p className="mt-1 whitespace-pre-wrap">{m.text}</p>
              </div>
            ))}
          </div>
        )}
        <p className="mt-3 text-xs" style={{ color: colors.textSecondary }}>
          Note: All monetary formatting uses integer paise ({formatInr(0)} baseline) and
          deterministic server pricing.
        </p>
      </section>
    </div>
  );
}
