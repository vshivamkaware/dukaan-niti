import type { MedusaRequest, MedusaResponse } from '@medusajs/framework/http';
import {
  handleListInventory,
  handleUpsertProduct,
  resolvePoolFromMedusaReq,
} from '../../../shared-handlers.js';

export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const businessId = typeof req.query.businessId === 'string' ? req.query.businessId.trim() : '';
  if (!businessId) {
    res.status(400).json({ message: 'businessId query parameter is required' });
    return;
  }
  const search = typeof req.query.search === 'string' ? req.query.search : undefined;
  const pool = resolvePoolFromMedusaReq(req);
  res.status(200).json(await handleListInventory(pool, { businessId, search }));
}

export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const pool = resolvePoolFromMedusaReq(req);
  const body = (req.body ?? {}) as Parameters<typeof handleUpsertProduct>[1];
  if (!body.businessId || !body.name) {
    res.status(400).json({ message: 'businessId and name are required' });
    return;
  }
  res.status(200).json(await handleUpsertProduct(pool, body));
}
