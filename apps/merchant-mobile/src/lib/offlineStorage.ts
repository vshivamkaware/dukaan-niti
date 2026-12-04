import AsyncStorage from '@react-native-async-storage/async-storage';
import type { OfflineSaleDraft, SupportedLanguage } from '@dukaan-niti/domain';

function draftKeyForBusiness(businessId: string): string {
  return `dukaan_niti_mobile_offline_drafts_${businessId}`;
}

const LANG_KEY = 'dukaan_niti_mobile_lang';

export async function loadSavedLanguage(): Promise<SupportedLanguage | null> {
  try {
    const val = await AsyncStorage.getItem(LANG_KEY);
    if (val === 'mr' || val === 'hi' || val === 'hinglish' || val === 'en') {
      return val;
    }
    return null;
  } catch {
    return null;
  }
}

export async function saveLanguagePreference(lang: SupportedLanguage): Promise<void> {
  try {
    await AsyncStorage.setItem(LANG_KEY, lang);
  } catch {
    // Ignore persistence failure on restricted storage.
  }
}

export async function loadMobileOfflineDrafts(businessId: string): Promise<OfflineSaleDraft[]> {
  try {
    const raw = await AsyncStorage.getItem(draftKeyForBusiness(businessId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as OfflineSaleDraft[]) : [];
  } catch {
    return [];
  }
}

export async function enqueueMobileOfflineSaleDraft(
  draft: OfflineSaleDraft,
): Promise<OfflineSaleDraft[]> {
  const existing = await loadMobileOfflineDrafts(draft.businessId);
  const next = [...existing, draft];
  await AsyncStorage.setItem(draftKeyForBusiness(draft.businessId), JSON.stringify(next));
  return next;
}

export async function syncMobileOfflineSaleDrafts(
  businessId: string,
  submitDraft: (draft: OfflineSaleDraft) => Promise<void>,
): Promise<{ syncedCount: number; failedCount: number; remainingDrafts: OfflineSaleDraft[] }> {
  const drafts = await loadMobileOfflineDrafts(businessId);
  const remaining: OfflineSaleDraft[] = [];
  let syncedCount = 0;
  let failedCount = 0;

  for (const draft of drafts) {
    try {
      await submitDraft(draft);
      syncedCount += 1;
    } catch (err) {
      failedCount += 1;
      remaining.push({
        ...draft,
        syncStatus: 'failed',
        lastError: err instanceof Error ? err.message : 'Sync failed',
      });
    }
  }

  await AsyncStorage.setItem(draftKeyForBusiness(businessId), JSON.stringify(remaining));
  return { syncedCount, failedCount, remainingDrafts: remaining };
}
