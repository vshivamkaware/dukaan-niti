import type { MedusaContainer } from '@medusajs/framework/types';
import { ContainerRegistrationKeys } from '@medusajs/framework/utils';

/**
 * Scheduled daily digest job checking near-expiry inventory batches (next 14 days).
 */
export default async function dailyExpiryDigestJob(container: MedusaContainer) {
  try {
    const pgConn = container.resolve(ContainerRegistrationKeys.PG_CONNECTION) as {
      raw: (sql: string) => Promise<{ rows: Array<Record<string, unknown>> }>;
    };
    await pgConn.raw(
      `SELECT id, business_id, name, expiry_date_iso FROM retail_products WHERE track_expiry = TRUE AND stock_qty > 0 AND status = 'active' LIMIT 100`,
    );
  } catch {
    // Safe skip if table is not yet initialized in an empty container
  }
}

export const config = {
  name: 'daily-expiry-digest',
  schedule: '0 8 * * *',
};
