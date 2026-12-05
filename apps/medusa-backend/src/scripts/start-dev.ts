import { existsSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { resolve } from 'node:path';
import type { Pool } from 'pg';
import {
  handleAdminTenants,
  handleAiCopilotConfirm,
  handleAiCopilotPropose,
  handleHealth,
  handleListInventory,
  handleListKhata,
  handleListSupplierBills,
  handleMerchantAdvisor,
  handleMerchantReports,
  handlePosCheckout,
  handleStoreCatalog,
  handleUpsertProduct,
} from '../api/shared-handlers.js';
import { startEmbeddedPostgres } from '../db/pglite-runner.js';
import { ensureDukaanPostgresSchema } from '../db/schema-bootstrap.js';
import { seedDemoPuneKiranaPostgres } from '../workflows/demo-seed.js';

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const text = Buffer.concat(chunks).toString('utf8').trim();
  if (!text) return {};
  return JSON.parse(text) as Record<string, unknown>;
}

function sendJson(res: ServerResponse, statusCode: number, data: unknown) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type,Authorization',
  });
  res.end(JSON.stringify(data));
}

export function createMedusaLocalHttpServer(pool: Pool) {
  return createServer(async (req, res) => {
    if (req.method === 'OPTIONS') {
      sendJson(res, 204, {});
      return;
    }

    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    const path = url.pathname;
    const method = (req.method ?? 'GET').toUpperCase();

    try {
      if (method === 'GET' && path === '/health') {
        sendJson(res, 200, await handleHealth(pool));
        return;
      }

      if (method === 'GET' && path === '/store/catalog') {
        sendJson(
          res,
          200,
          await handleStoreCatalog(pool, {
            businessId: url.searchParams.get('businessId') ?? undefined,
            search: url.searchParams.get('search') ?? undefined,
          }),
        );
        return;
      }

      if (method === 'GET' && path === '/merchant/advisor') {
        const businessId = url.searchParams.get('businessId')?.trim() ?? '';
        if (!businessId) {
          sendJson(res, 400, { message: 'businessId query parameter is required' });
          return;
        }
        sendJson(res, 200, await handleMerchantAdvisor(pool, businessId));
        return;
      }

      if (method === 'GET' && path === '/merchant/reports') {
        const businessId = url.searchParams.get('businessId')?.trim() ?? '';
        if (!businessId) {
          sendJson(res, 400, { message: 'businessId query parameter is required' });
          return;
        }
        sendJson(
          res,
          200,
          await handleMerchantReports(pool, {
            businessId,
            startDateIso: url.searchParams.get('startDateIso') ?? undefined,
            endDateIso: url.searchParams.get('endDateIso') ?? undefined,
          }),
        );
        return;
      }

      if (method === 'GET' && path === '/merchant/inventory/products') {
        const businessId = url.searchParams.get('businessId')?.trim() ?? '';
        if (!businessId) {
          sendJson(res, 400, { message: 'businessId query parameter is required' });
          return;
        }
        sendJson(
          res,
          200,
          await handleListInventory(pool, {
            businessId,
            search: url.searchParams.get('search') ?? undefined,
          }),
        );
        return;
      }

      if (method === 'POST' && path === '/merchant/inventory/products') {
        const body = (await readJsonBody(req)) as Parameters<typeof handleUpsertProduct>[1];
        sendJson(res, 200, await handleUpsertProduct(pool, body));
        return;
      }

      if (method === 'POST' && path === '/merchant/pos/sales') {
        const body = (await readJsonBody(req)) as unknown as Parameters<
          typeof handlePosCheckout
        >[1];
        sendJson(res, 200, await handlePosCheckout(pool, body));
        return;
      }

      if (method === 'GET' && path === '/merchant/khata') {
        const businessId = url.searchParams.get('businessId')?.trim() ?? '';
        if (!businessId) {
          sendJson(res, 400, { message: 'businessId query parameter is required' });
          return;
        }
        sendJson(res, 200, await handleListKhata(pool, businessId));
        return;
      }

      if (method === 'GET' && path === '/merchant/suppliers/bills') {
        const businessId = url.searchParams.get('businessId')?.trim() ?? '';
        if (!businessId) {
          sendJson(res, 400, { message: 'businessId query parameter is required' });
          return;
        }
        sendJson(res, 200, await handleListSupplierBills(pool, businessId));
        return;
      }

      if (method === 'POST' && path === '/merchant/ai/copilot') {
        const body = await readJsonBody(req);
        if (
          typeof body.proposalId === 'string' &&
          (typeof body.expectedPayloadHash === 'string' || typeof body.payloadHash === 'string')
        ) {
          sendJson(
            res,
            200,
            await handleAiCopilotConfirm(
              pool,
              body as Parameters<typeof handleAiCopilotConfirm>[1],
            ),
          );
          return;
        }
        sendJson(
          res,
          200,
          await handleAiCopilotPropose(pool, body as Parameters<typeof handleAiCopilotPropose>[1]),
        );
        return;
      }

      if (method === 'GET' && path === '/admin/dukaan/tenants') {
        sendJson(res, 200, await handleAdminTenants(pool));
        return;
      }

      sendJson(res, 404, { message: `Route not found: ${method} ${path}` });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Internal server error';
      sendJson(res, 400, { message });
    }
  });
}

async function main() {
  for (const candidate of [resolve(process.cwd(), '../../.env'), resolve(process.cwd(), '.env')]) {
    if (existsSync(candidate) && typeof process.loadEnvFile === 'function') {
      try {
        process.loadEnvFile(candidate);
      } catch {
        // Ignore .env load failures when env vars are already set.
      }
      break;
    }
  }
  const port = Number(process.env.MEDUSA_PORT || 9000);
  const pg = await startEmbeddedPostgres({ port: Number(process.env.MEDUSA_PG_PORT || 5441) });
  await ensureDukaanPostgresSchema(pg.pool);
  const seeded = await seedDemoPuneKiranaPostgres(pg.pool, {
    uid: 'demo_owner_pune',
    email: 'demo-owner@dukaanniti.local',
    displayName: 'Pune Demo Kirana Owner',
  });

  const server = createMedusaLocalHttpServer(pg.pool);
  await new Promise<void>((resolve) => server.listen(port, '127.0.0.1', resolve));
  console.log(
    `[medusa-backend] Dukaan-Niti Postgres/Medusa HTTP API ready at http://127.0.0.1:${port} (seeded demo businessId=${seeded.businessId})`,
  );

  const shutdown = async () => {
    server.close();
    await pg.stop();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

const isEntrypoint =
  typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module;
if (isEntrypoint) {
  main().catch((err) => {
    console.error('[medusa-backend] fatal startup error:', err);
    process.exit(1);
  });
}
