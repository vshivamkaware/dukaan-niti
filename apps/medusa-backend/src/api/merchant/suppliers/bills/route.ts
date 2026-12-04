import type { MedusaRequest, MedusaResponse } from '@medusajs/framework/http';
import { handleListSupplierBills, resolvePoolFromMedusaReq } from '../../../shared-handlers.js';

export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const businessId = typeof req.query.businessId === 'string' ? req.query.businessId.trim() : '';
  if (!businessId) {
    res.status(400).json({ message: 'businessId query parameter is required' });
    return;
  }
  const pool = resolvePoolFromMedusaReq(req);
  res.status(200).json(await handleListSupplierBills(pool, businessId));
}
