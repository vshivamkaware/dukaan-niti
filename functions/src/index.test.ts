import { describe, expect, it } from 'vitest';
import { buildHealthPayload } from './index';

describe('functions healthCheck', () => {
  it('returns deterministic ok payload without leaking env secrets', () => {
    const fixedDate = new Date('2026-12-05T00:00:00.000Z');
    const payload = buildHealthPayload(fixedDate);
    expect(payload).toEqual({
      status: 'ok',
      service: 'dukaan-niti-functions',
      emulator: false,
      timestampIso: '2026-12-05T00:00:00.000Z',
    });
  });
});
