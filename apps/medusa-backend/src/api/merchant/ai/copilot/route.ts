import type { MedusaRequest, MedusaResponse } from '@medusajs/framework/http';
import {
  handleAiCopilotConfirm,
  handleAiCopilotPropose,
  resolvePoolFromMedusaReq,
} from '../../../shared-handlers.js';

export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const pool = resolvePoolFromMedusaReq(req);
  const body = (req.body ?? {}) as Record<string, unknown>;
  if (
    typeof body.proposalId === 'string' &&
    (typeof body.expectedPayloadHash === 'string' || typeof body.payloadHash === 'string')
  ) {
    const confirmed = await handleAiCopilotConfirm(
      pool,
      body as Parameters<typeof handleAiCopilotConfirm>[1],
    );
    res.status(200).json(confirmed);
    return;
  }
  if (typeof body.businessId !== 'string' || typeof body.utterance !== 'string') {
    res.status(400).json({ message: 'businessId and utterance are required' });
    return;
  }
  res
    .status(200)
    .json(await handleAiCopilotPropose(pool, body as Parameters<typeof handleAiCopilotPropose>[1]));
}
