import type { MedusaRequest, MedusaResponse } from '@medusajs/framework/http';
import { handlePosCheckout, resolvePoolFromMedusaReq } from '../../../shared-handlers.js';
import type { PosCheckoutWorkflowInput } from '../../../../workflows/pos-checkout.js';

export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const pool = resolvePoolFromMedusaReq(req);
  const body = (req.body ?? {}) as PosCheckoutWorkflowInput;
  if (!body.businessId || !Array.isArray(body.items) || body.items.length === 0) {
    res.status(400).json({ message: 'businessId and non-empty items are required' });
    return;
  }
  const result = await handlePosCheckout(pool, body);
  res.status(200).json(result);
}
