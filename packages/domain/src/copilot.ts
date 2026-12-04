import { assertSafePaise, type Paise, type SupportedLanguage, type UnitCode } from './index.js';
import type { PaymentMethod } from './pos.js';

export const COPILOT_INTENTS = [
  'sale',
  'udhar',
  'payment',
  'stock_update',
  'purchase_draft',
  'customer_lookup',
  'stock_query',
  'sales_summary',
  'pending_payment_query',
  'unknown',
] as const;

export type CopilotIntent = (typeof COPILOT_INTENTS)[number];

export const MUTATING_COPILOT_INTENTS: readonly CopilotIntent[] = [
  'sale',
  'udhar',
  'payment',
  'stock_update',
  'purchase_draft',
];

export const READONLY_COPILOT_INTENTS: readonly CopilotIntent[] = [
  'customer_lookup',
  'stock_query',
  'sales_summary',
  'pending_payment_query',
];

export type CopilotInputMode = 'text' | 'voice_transcript';

export type CopilotActionStatus =
  'pending_confirmation' | 'executing' | 'confirmed' | 'cancelled' | 'expired' | 'rejected';

export interface CopilotSaleLineProposal {
  productId: string;
  productName: string;
  quantity: number;
  unit: UnitCode;
  unitPriceMinor?: Paise;
}

export type CopilotProposedPayload =
  | {
      kind: 'sale';
      customerId?: string;
      customerName?: string;
      paymentMethod: Extract<PaymentMethod, 'cash' | 'upi' | 'card'>;
      lines: CopilotSaleLineProposal[];
      note?: string;
    }
  | {
      kind: 'udhar';
      customerId: string;
      customerName: string;
      lines: CopilotSaleLineProposal[];
      dueDateIso?: string;
      note?: string;
    }
  | {
      kind: 'payment';
      customerId: string;
      customerName: string;
      amountMinor: Paise;
      method: Extract<PaymentMethod, 'cash' | 'upi' | 'card'>;
      reference?: string;
      note?: string;
    }
  | {
      kind: 'stock_update';
      productId: string;
      productName: string;
      deltaQty: number;
      unit: UnitCode;
      reason: 'restock' | 'wastage' | 'damage' | 'audit';
      note?: string;
    }
  | {
      kind: 'purchase_draft';
      supplierId?: string;
      supplierName: string;
      rawBillText: string;
      items: Array<{
        rawItemName: string;
        matchedProductId?: string;
        quantity: number;
        unit: UnitCode;
        unitCostMinor: Paise;
      }>;
    };

export interface CopilotAction {
  id: string;
  businessId: string;
  conversationId: string;
  intent: CopilotIntent;
  status: CopilotActionStatus;
  confidence: number;
  warnings: string[];
  humanSummary: string;
  payload: CopilotProposedPayload;
  payloadHash: string;
  createdByUid: string;
  idempotencyKey?: string;
  executedRefId?: string;
  executionMessage?: string;
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
  confirmedAt?: string;
  cancelledAt?: string;
}

export interface CopilotMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  mode: CopilotInputMode;
  language: SupportedLanguage;
  intent?: CopilotIntent;
  actionId?: string;
  createdByUid: string;
  createdAt: string;
}

export interface CopilotConversation {
  id: string;
  businessId: string;
  title: string;
  language: SupportedLanguage;
  messages: CopilotMessage[];
  createdByUid: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * Deterministic canonical JSON serializer sorting object keys lexicographically
 * so client & server compute byte-identical hashes across runtimes.
 */
export function canonicalJsonStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJsonStringify(item)).join(',')}]`;
  }
  const record = value as Record<string, unknown>;
  const sortedKeys = Object.keys(record)
    .filter((k) => record[k] !== undefined)
    .sort();
  const entries = sortedKeys.map(
    (k) => `${JSON.stringify(k)}:${canonicalJsonStringify(record[k])}`,
  );
  return `{${entries.join(',')}}`;
}

const SHA256_K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

function rotr(value: number, bits: number): number {
  return (value >>> bits) | (value << (32 - bits));
}

function encodeUtf8Bytes(input: string): Uint8Array {
  const utf8: number[] = [];
  for (let i = 0; i < input.length; i += 1) {
    let charcode = input.charCodeAt(i);
    if (charcode < 0x80) {
      utf8.push(charcode);
    } else if (charcode < 0x800) {
      utf8.push(0xc0 | (charcode >> 6), 0x80 | (charcode & 0x3f));
    } else if (charcode < 0xd800 || charcode >= 0xe000) {
      utf8.push(0xe0 | (charcode >> 12), 0x80 | ((charcode >> 6) & 0x3f), 0x80 | (charcode & 0x3f));
    } else {
      i += 1;
      charcode = 0x10000 + (((charcode & 0x3ff) << 10) | (input.charCodeAt(i) & 0x3ff));
      utf8.push(
        0xf0 | (charcode >> 18),
        0x80 | ((charcode >> 12) & 0x3f),
        0x80 | ((charcode >> 6) & 0x3f),
        0x80 | (charcode & 0x3f),
      );
    }
  }
  return Uint8Array.from(utf8);
}

/**
 * Pure TypeScript SHA-256 hex digest (cross-runtime: Node, Browser, React Native Hermes).
 */
export function sha256Hex(input: string): string {
  const bytes = encodeUtf8Bytes(input);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;

  const highBits = Math.floor(bitLen / 0x100000000);
  const lowBits = bitLen >>> 0;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, highBits, false);
  view.setUint32(paddedLen - 4, lowBits, false);

  const h = [
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ];
  const w = new Uint32Array(64);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(w[i - 15]!, 7) ^ rotr(w[i - 15]!, 18) ^ (w[i - 15]! >>> 3);
      const s1 = rotr(w[i - 2]!, 17) ^ rotr(w[i - 2]!, 19) ^ (w[i - 2]! >>> 10);
      w[i] = (w[i - 16]! + s0 + w[i - 7]! + s1) >>> 0;
    }

    let [a, b, c, d, e, f, g, hh] = h as [
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
    ];

    for (let i = 0; i < 64; i += 1) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (hh + S1 + ch + SHA256_K[i]! + w[i]!) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      hh = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h[0] = (h[0]! + a) >>> 0;
    h[1] = (h[1]! + b) >>> 0;
    h[2] = (h[2]! + c) >>> 0;
    h[3] = (h[3]! + d) >>> 0;
    h[4] = (h[4]! + e) >>> 0;
    h[5] = (h[5]! + f) >>> 0;
    h[6] = (h[6]! + g) >>> 0;
    h[7] = (h[7]! + hh) >>> 0;
  }

  return h.map((v) => v.toString(16).padStart(8, '0')).join('');
}

export function computeCopilotPayloadHash(payload: CopilotProposedPayload): string {
  if (payload.kind === 'payment') {
    assertSafePaise(payload.amountMinor, 'payment.amountMinor');
  }
  return sha256Hex(canonicalJsonStringify(payload));
}

export function buildCopilotHumanSummary(
  payload: CopilotProposedPayload,
  language: SupportedLanguage,
): string {
  if (payload.kind === 'sale' || payload.kind === 'udhar') {
    const itemsText = payload.lines
      .map((l) => `${l.productName} × ${l.quantity} ${l.unit}`)
      .join(', ');
    if (payload.kind === 'udhar') {
      if (language === 'mr') {
        return `उधार विक्री मसुदा (${payload.customerName}): ${itemsText}`;
      }
      if (language === 'hi') {
        return `उधार बिक्री ड्राफ्ट (${payload.customerName}): ${itemsText}`;
      }
      return `Credit (Udhar) sale draft for ${payload.customerName}: ${itemsText}`;
    }
    if (language === 'mr') {
      return `विक्री मसुदा (${payload.paymentMethod.toUpperCase()}): ${itemsText}`;
    }
    if (language === 'hi') {
      return `बिक्री ड्राफ्ट (${payload.paymentMethod.toUpperCase()}): ${itemsText}`;
    }
    return `Sale draft (${payload.paymentMethod.toUpperCase()}): ${itemsText}`;
  }

  if (payload.kind === 'payment') {
    const rs = (payload.amountMinor / 100).toFixed(2);
    if (language === 'mr') {
      return `पेमेंट नोंद मसुदा: ${payload.customerName} कडून ₹${rs} (${payload.method.toUpperCase()})`;
    }
    if (language === 'hi') {
      return `भुगतान ड्राफ्ट: ${payload.customerName} से ₹${rs} (${payload.method.toUpperCase()})`;
    }
    return `Payment receipt draft from ${payload.customerName}: ₹${rs} via ${payload.method.toUpperCase()}`;
  }

  if (payload.kind === 'stock_update') {
    const sign = payload.deltaQty >= 0 ? `+${payload.deltaQty}` : String(payload.deltaQty);
    return `Stock adjustment (${payload.reason}): ${payload.productName} (${sign} ${payload.unit})`;
  }

  return `Purchase bill draft from ${payload.supplierName} (${payload.items.length} item(s))`;
}
