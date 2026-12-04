import { describe, expect, it } from 'vitest';
import {
  createMemoryStorageAdapter,
  enqueueOfflineSaleDraft,
  loadOfflineDrafts,
  syncOfflineSaleDrafts,
} from './offlineQueue';

describe('offline sale draft queue', () => {
  it('enqueues drafts with stable idempotencyKey and retains failed drafts on sync error', async () => {
    const storage = createMemoryStorageAdapter();
    enqueueOfflineSaleDraft(storage, {
      draftId: 'd1',
      businessId: 'biz_1',
      idempotencyKey: 'off_sale_0001_abc',
      items: [
        {
          productId: 'p1',
          productName: 'Rice',
          quantity: 1,
          unit: 'kg',
          displayPriceMinor: 6800,
        },
      ],
      discountMinor: 0,
      tenders: [{ method: 'cash', amountMinor: 6800 }],
      createdAt: '2026-12-05T00:00:00.000Z',
      syncStatus: 'unsynced',
    });
    enqueueOfflineSaleDraft(storage, {
      draftId: 'd2',
      businessId: 'biz_1',
      idempotencyKey: 'off_sale_0002_def',
      items: [
        {
          productId: 'p2',
          productName: 'Oil',
          quantity: 1,
          unit: 'l',
          displayPriceMinor: 13800,
        },
      ],
      discountMinor: 0,
      tenders: [{ method: 'cash', amountMinor: 13800 }],
      createdAt: '2026-12-05T00:01:00.000Z',
      syncStatus: 'unsynced',
    });

    expect(loadOfflineDrafts(storage, 'biz_1')).toHaveLength(2);

    const res = await syncOfflineSaleDrafts(storage, 'biz_1', async (draft) => {
      if (draft.draftId === 'd2') {
        throw new Error('Insufficient stock on server');
      }
    });

    expect(res.syncedCount).toBe(1);
    expect(res.remainingDrafts).toHaveLength(1);
    expect(res.remainingDrafts[0]?.syncStatus).toBe('failed');
    expect(res.remainingDrafts[0]?.lastError).toContain('Insufficient stock');
  });
});
