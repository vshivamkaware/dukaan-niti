import type { OfflineSaleDraft } from '@dukaan-niti/domain';

export interface OfflineStorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function createMemoryStorageAdapter(): OfflineStorageAdapter {
  const store = new Map<string, string>();
  return {
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

function keyForBusiness(businessId: string): string {
  return `dukaan_niti_offline_drafts_${businessId}`;
}

export function loadOfflineDrafts(
  storage: OfflineStorageAdapter,
  businessId: string,
): OfflineSaleDraft[] {
  const raw = storage.getItem(keyForBusiness(businessId));
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as OfflineSaleDraft[]) : [];
  } catch {
    return [];
  }
}

export function saveOfflineDrafts(
  storage: OfflineStorageAdapter,
  businessId: string,
  drafts: OfflineSaleDraft[],
): void {
  storage.setItem(keyForBusiness(businessId), JSON.stringify(drafts));
}

export function enqueueOfflineSaleDraft(
  storage: OfflineStorageAdapter,
  draft: OfflineSaleDraft,
): OfflineSaleDraft[] {
  const existing = loadOfflineDrafts(storage, draft.businessId);
  const next = [...existing, draft];
  saveOfflineDrafts(storage, draft.businessId, next);
  return next;
}

export async function syncOfflineSaleDrafts(
  storage: OfflineStorageAdapter,
  businessId: string,
  submitDraft: (draft: OfflineSaleDraft) => Promise<void>,
): Promise<{
  syncedCount: number;
  remainingDrafts: OfflineSaleDraft[];
}> {
  const drafts = loadOfflineDrafts(storage, businessId);
  const remaining: OfflineSaleDraft[] = [];
  let syncedCount = 0;

  for (const draft of drafts) {
    try {
      await submitDraft(draft);
      syncedCount += 1;
    } catch (err) {
      remaining.push({
        ...draft,
        syncStatus: 'failed',
        lastError: err instanceof Error ? err.message : 'Sync failed',
      });
    }
  }

  saveOfflineDrafts(storage, businessId, remaining);
  return { syncedCount, remainingDrafts: remaining };
}
