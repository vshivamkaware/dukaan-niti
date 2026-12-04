import type { MedusaRequest, MedusaResponse } from '@medusajs/framework/http';
import { handleAdminTenants, resolvePoolFromMedusaReq } from '../../../shared-handlers.js';

export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const pool = resolvePoolFromMedusaReq(req);
  res.status(200).json(await handleAdminTenants(pool));
}
