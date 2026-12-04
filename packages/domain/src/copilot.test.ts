import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  buildCopilotHumanSummary,
  canonicalJsonStringify,
  computeCopilotPayloadHash,
  sha256Hex,
  type CopilotProposedPayload,
} from './copilot.js';

describe('copilot domain helpers', () => {
  it('computes SHA-256 identical to Node crypto across UTF-8 Devanagari and JSON', () => {
    const sample = 'रमेश पाटील उधार विक्री 2 kg Indrayani Rice ₹500';
    const expected = createHash('sha256').update(sample, 'utf8').digest('hex');
    expect(sha256Hex(sample)).toBe(expected);
  });

  it('produces identical payload hashes regardless of object key order and detects changes', () => {
    const p1: CopilotProposedPayload = {
      kind: 'payment',
      customerId: 'cust_1',
      customerName: 'Ramesh Patil',
      amountMinor: 50000,
      method: 'upi',
    };
    const p2 = {
      method: 'upi',
      amountMinor: 50000,
      customerName: 'Ramesh Patil',
      customerId: 'cust_1',
      kind: 'payment',
    } as CopilotProposedPayload;
    const tampered: CopilotProposedPayload = {
      ...p1,
      amountMinor: 55000,
    };

    expect(canonicalJsonStringify(p1)).toBe(canonicalJsonStringify(p2));
    expect(computeCopilotPayloadHash(p1)).toBe(computeCopilotPayloadHash(p2));
    expect(computeCopilotPayloadHash(tampered)).not.toBe(computeCopilotPayloadHash(p1));
  });

  it('formats localized human confirmation summaries', () => {
    const summaryMr = buildCopilotHumanSummary(
      {
        kind: 'payment',
        customerId: 'c1',
        customerName: 'सुनीता',
        amountMinor: 25000,
        method: 'cash',
      },
      'mr',
    );
    expect(summaryMr).toContain('₹250.00');
    expect(summaryMr).toContain('सुनीता');
  });
});
