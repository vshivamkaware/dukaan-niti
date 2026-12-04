import type { MedusaRequest, MedusaResponse } from '@medusajs/framework/http';
import { handleStoreCatalog, resolvePoolFromMedusaReq } from '../../shared-handlers.js';

export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const pool = resolvePoolFromMedusaReq(req);
  const businessId = typeof req.query.businessId === 'string' ? req.query.businessId : undefined;
  const search = typeof req.query.search === 'string' ? req.query.search : undefined;
  res.status(200).json(await handleStoreCatalog(pool, { businessId, search }));
}
