import { NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { normalizeSearchTerm, rupeesToPaise, type UnitCode } from '@dukaan-niti/domain';
import { ExtractedBillResultSchema } from '@dukaan-niti/validation';

const RequestSchema = z.object({
  rawBillText: z.string().trim().min(4).max(8000),
  catalogHints: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        aliases: z.array(z.string()).default([]),
        baseUnit: z.enum(['pcs', 'kg', 'g', 'l', 'ml', 'pack', 'box']),
      }),
    )
    .default([]),
});

function parseDeterministicBill(
  rawBillText: string,
  catalogHints: z.infer<typeof RequestSchema>['catalogHints'],
) {
  const lines = rawBillText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  let supplierName = 'Pune Wholesale Supplier';
  const items: z.infer<typeof ExtractedBillResultSchema>['items'] = [];

  for (const line of lines) {
    if (/^(supplier|vendor|from)[:\-]/i.test(line)) {
      supplierName = line.replace(/^(supplier|vendor|from)[:\-]\s*/i, '').trim() || supplierName;
      continue;
    }
    const match = line.match(
      /^(.+?)\s+(\d+(?:\.\d+)?)\s*(kg|g|l|ml|pcs|pack|box)?\s*(?:x|@|at)?\s*(?:rs\.?|₹)?\s*(\d+(?:\.\d+)?)/i,
    );
    if (!match || !match[1]) continue;
    const rawItemName = match[1].trim();
    const quantity = Number(match[2] ?? '1');
    const unit = (match[3] || 'pcs').toLowerCase() as UnitCode;
    const unitCostMinor = rupeesToPaise(Number(match[4] ?? '0'));
    const lineTotalMinor = Math.round(quantity * unitCostMinor);
    const norm = normalizeSearchTerm(rawItemName);
    const matched = catalogHints.find(
      (c) =>
        normalizeSearchTerm(c.name).includes(norm) ||
        norm.includes(normalizeSearchTerm(c.name)) ||
        c.aliases.some((a) => norm.includes(normalizeSearchTerm(a))),
    );

    items.push({
      rawItemName,
      matchedProductId: matched?.id,
      quantity,
      unit,
      unitCostMinor,
      lineTotalMinor,
      confidence: matched ? 0.92 : 0.72,
      uncertainFields: matched ? [] : ['matchedProductId'],
    });
  }

  const subtotalMinor = items.reduce((sum, i) => sum + i.lineTotalMinor, 0);
  return {
    supplierName,
    billNumber: `BILL-${Date.now().toString().slice(-6)}`,
    billDateIso: new Date().toISOString().slice(0, 10),
    overallConfidence: items.length > 0 ? 0.88 : 0.4,
    uncertain: items.some((i) => !i.matchedProductId) || items.length === 0,
    uncertaintyReasons:
      items.length === 0 ? ['No structured line items detected in bill text.'] : [],
    items,
    subtotalMinor,
    taxMinor: 0,
    grandTotalMinor: subtotalMinor,
  };
}

export async function POST(request: Request) {
  try {
    const raw = await request.json();
    const parsedReq = RequestSchema.parse(raw);

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (apiKey) {
      try {
        const ai = new GoogleGenAI({ apiKey });
        const model = process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash';
        const prompt = [
          'Extract supplier bill line items into strictly valid JSON matching ExtractedBillResultSchema.',
          'All money values must be integer paise (INR * 100).',
          `CatalogHints: ${JSON.stringify(parsedReq.catalogHints)}`,
          `RawBillText:\n${parsedReq.rawBillText}`,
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
          const candidate = ExtractedBillResultSchema.safeParse(JSON.parse(text));
          if (candidate.success) {
            return NextResponse.json({
              provider: 'gemini',
              model,
              result: candidate.data,
            });
          }
        }
      } catch {
        // Fall through to deterministic extraction fallback.
      }
    }

    return NextResponse.json({
      provider: 'deterministic-fallback',
      result: parseDeterministicBill(parsedReq.rawBillText, parsedReq.catalogHints),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Invalid bill scan request' },
      { status: 400 },
    );
  }
}
