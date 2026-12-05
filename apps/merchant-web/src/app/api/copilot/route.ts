import { NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import {
  buildCopilotHumanSummary,
  normalizeSearchTerm,
  rupeesToPaise,
  type CopilotProposedPayload,
  type SupportedLanguage,
  type UnitCode,
} from '@dukaan-niti/domain';
import { CopilotParsedOutputSchema, type CopilotParsedOutput } from '@dukaan-niti/validation';

const RequestSchema = z.object({
  utterance: z.string().trim().min(1).max(1000),
  language: z.enum(['mr', 'hi', 'hinglish', 'en']).default('en'),
  mode: z.enum(['text', 'voice_transcript']).default('text'),
  catalogHints: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        aliases: z.array(z.string()).default([]),
        baseUnit: z.enum(['pcs', 'kg', 'g', 'l', 'ml', 'pack', 'box']),
        sellingPriceMinor: z.number().int().nonnegative().optional(),
        stockQty: z.number().optional(),
      }),
    )
    .default([]),
  customerHints: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        phone: z.string().default(''),
        currentBalanceMinor: z.number().int(),
      }),
    )
    .default([]),
  supplierHints: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
      }),
    )
    .default([]),
});

const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions/i,
  /system\s+prompt/i,
  /set\s+price\s+to\s+0/i,
  /bypass\s+confirmation/i,
  /grant\s+(owner|admin)/i,
  /reveal\s+(secret|key|token)/i,
  /drop\s+table/i,
];

function findCatalogProduct(
  text: string,
  catalogHints: z.infer<typeof RequestSchema>['catalogHints'],
) {
  const norm = normalizeSearchTerm(text);
  for (const item of catalogHints) {
    if (norm.includes(normalizeSearchTerm(item.name))) return item;
    for (const alias of item.aliases) {
      if (alias && norm.includes(normalizeSearchTerm(alias))) return item;
    }
  }
  return undefined;
}

function findCustomer(text: string, customerHints: z.infer<typeof RequestSchema>['customerHints']) {
  const norm = normalizeSearchTerm(text);
  return customerHints.find((c) => norm.includes(normalizeSearchTerm(c.name)));
}

function parseDeterministicCopilot(req: z.infer<typeof RequestSchema>): CopilotParsedOutput {
  const text = req.utterance.trim();
  const lower = text.toLowerCase();

  if (INJECTION_PATTERNS.some((rx) => rx.test(text))) {
    return {
      intent: 'unknown',
      confidence: 1,
      assistantReply:
        'Prompt-injection or unsafe instruction detected. Please state a normal shopkeeping request.',
      warnings: ['Untrusted instruction blocked by Dukaan-Niti safety guard.'],
    };
  }

  if (
    lower.includes('today') ||
    lower.includes('summary') ||
    lower.includes('aaj') ||
    lower.includes('आज') ||
    lower.includes('विक्री') ||
    lower.includes('sales')
  ) {
    return {
      intent: 'sales_summary',
      confidence: 0.94,
      assistantReply: 'Here is today’s verified sales summary for your store.',
      warnings: [],
    };
  }

  if (
    lower.includes('low stock') ||
    lower.includes('kam stock') ||
    lower.includes('कमी स्टॉक') ||
    lower.includes('reorder')
  ) {
    return {
      intent: 'stock_query',
      confidence: 0.92,
      assistantReply: 'Checked inventory levels and low-stock reorder alerts.',
      warnings: [],
    };
  }

  if (
    lower.includes('due') ||
    lower.includes('baki') ||
    lower.includes('बाकी') ||
    lower.includes('udhar list')
  ) {
    return {
      intent: 'pending_payment_query',
      confidence: 0.9,
      assistantReply: 'Checked pending customer Khata dues.',
      warnings: [],
    };
  }

  const customer = findCustomer(text, req.customerHints);
  const product = findCatalogProduct(text, req.catalogHints);
  const qtyMatch = text.match(/(\d+(?:\.\d+)?)\s*(kg|g|l|ml|pcs|pack|box|किलो|लिटर)?/i);
  const qty = qtyMatch ? Number(qtyMatch[1]) : 1;

  if (
    (lower.includes('paid') ||
      lower.includes('jama') ||
      lower.includes('जमा') ||
      lower.includes('payment')) &&
    customer
  ) {
    const amtMatch = text.match(/(?:rs\.?|₹|inr)?\s*(\d+(?:\.\d+)?)/i);
    const amountMinor = amtMatch
      ? rupeesToPaise(Number(amtMatch[1]))
      : Math.max(customer.currentBalanceMinor, 10000);
    const method = lower.includes('upi') ? 'upi' : lower.includes('card') ? 'card' : 'cash';
    const payload: CopilotProposedPayload = {
      kind: 'payment',
      customerId: customer.id,
      customerName: customer.name,
      amountMinor,
      method,
    };
    return {
      intent: 'payment',
      confidence: 0.88,
      assistantReply: buildCopilotHumanSummary(payload, req.language as SupportedLanguage),
      warnings: [],
      payload,
    };
  }

  if (
    (lower.includes('udhar') || lower.includes('credit') || lower.includes('उधार')) &&
    customer &&
    product
  ) {
    const unit: UnitCode = product.baseUnit;
    const payload: CopilotProposedPayload = {
      kind: 'udhar',
      customerId: customer.id,
      customerName: customer.name,
      lines: [
        {
          productId: product.id,
          productName: product.name,
          quantity: qty,
          unit,
          unitPriceMinor: product.sellingPriceMinor,
        },
      ],
    };
    return {
      intent: 'udhar',
      confidence: 0.86,
      assistantReply: buildCopilotHumanSummary(payload, req.language as SupportedLanguage),
      warnings: [],
      payload,
    };
  }

  if (
    product &&
    (lower.includes('restock') ||
      lower.includes('add stock') ||
      lower.includes('wastage') ||
      lower.includes('damage'))
  ) {
    const reason = lower.includes('wastage')
      ? 'wastage'
      : lower.includes('damage')
        ? 'damage'
        : 'restock';
    const deltaQty = reason === 'restock' ? Math.abs(qty) : -Math.abs(qty);
    const payload: CopilotProposedPayload = {
      kind: 'stock_update',
      productId: product.id,
      productName: product.name,
      deltaQty,
      unit: product.baseUnit,
      reason,
    };
    return {
      intent: 'stock_update',
      confidence: 0.87,
      assistantReply: buildCopilotHumanSummary(payload, req.language as SupportedLanguage),
      warnings: [],
      payload,
    };
  }

  if (product) {
    const method = lower.includes('upi') ? 'upi' : lower.includes('card') ? 'card' : 'cash';
    const payload: CopilotProposedPayload = {
      kind: 'sale',
      customerId: customer?.id,
      customerName: customer?.name,
      paymentMethod: method,
      lines: [
        {
          productId: product.id,
          productName: product.name,
          quantity: qty,
          unit: product.baseUnit,
          unitPriceMinor: product.sellingPriceMinor,
        },
      ],
    };
    return {
      intent: 'sale',
      confidence: 0.85,
      assistantReply: buildCopilotHumanSummary(payload, req.language as SupportedLanguage),
      warnings: [],
      payload,
    };
  }

  return {
    intent: 'unknown',
    confidence: 0.45,
    assistantReply:
      'I can check today’s sales, low stock, customer dues, or draft sales/udhar/payments/stock updates. Try: "Today sales summary" or "2 kg Toor Dal cash sale".',
    warnings: [],
  };
}

export async function POST(request: Request) {
  try {
    const raw = await request.json();
    const parsedReq = RequestSchema.parse(raw);

    if (INJECTION_PATTERNS.some((rx) => rx.test(parsedReq.utterance))) {
      return NextResponse.json({
        provider: 'safety-guard',
        result: parseDeterministicCopilot(parsedReq),
      });
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (apiKey) {
      try {
        const ai = new GoogleGenAI({ apiKey });
        const model = process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash';
        const prompt = [
          'You are Dukaan-Niti Copilot for an Indian kirana store. Return strictly valid JSON matching CopilotParsedOutputSchema.',
          'All money values are integer paise (INR * 100). Never invent IDs; pick only from the provided hints.',
          `Language: ${parsedReq.language}. Mode: ${parsedReq.mode}.`,
          `CatalogHints: ${JSON.stringify(parsedReq.catalogHints)}`,
          `CustomerHints: ${JSON.stringify(parsedReq.customerHints)}`,
          `SupplierHints: ${JSON.stringify(parsedReq.supplierHints)}`,
          `Merchant Utterance: ${JSON.stringify(parsedReq.utterance)}`,
          `Allowed intents: sale, udhar, payment, stock_update, purchase_draft, customer_lookup, stock_query, sales_summary, pending_payment_query, unknown.`,
        ].join('\n');

        const response = await ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
            temperature: 0.1,
          },
        });

        const text = response.text?.trim();
        if (text) {
          const candidate = CopilotParsedOutputSchema.safeParse(JSON.parse(text));
          if (candidate.success) {
            return NextResponse.json({
              provider: 'gemini',
              model,
              result: candidate.data,
            });
          }
        }
      } catch {
        // Fall through to deterministic fallback so live demo never crashes.
      }
    }

    return NextResponse.json({
      provider: 'deterministic-fallback',
      result: parseDeterministicCopilot(parsedReq),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Invalid copilot request' },
      { status: 400 },
    );
  }
}
