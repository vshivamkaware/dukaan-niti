import type { MedusaRequest, MedusaResponse } from '@medusajs/framework/http';
import { handleMerchantReports, resolvePoolFromMedusaReq } from '../../shared-handlers.js';

export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const businessId = typeof req.query.businessId === 'string' ? req.query.businessId.trim() : '';
  if (!businessId) {
    res.status(400).json({ message: 'businessId query parameter is required' });
    return;
  }
  const startDateIso =
    typeof req.query.startDateIso === 'string' ? req.query.startDateIso : undefined;
  const endDateIso = typeof req.query.endDateIso === 'string' ? req.query.endDateIso : undefined;
  const pool = resolvePoolFromMedusaReq(req);
  res.status(200).json(await handleMerchantReports(pool, { businessId, startDateIso, endDateIso }));
}
