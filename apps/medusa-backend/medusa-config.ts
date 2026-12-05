import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, loadEnv } from '@medusajs/framework/utils';

const rootEnvPath = resolve(process.cwd(), '../../.env');
if (existsSync(rootEnvPath) && typeof process.loadEnvFile === 'function') {
  try {
    process.loadEnvFile(rootEnvPath);
  } catch {
    // Ignore malformed or restricted .env files in container/production builds.
  }
}
loadEnv(process.env.NODE_ENV || 'development', process.cwd());

export default defineConfig({
  projectConfig: {
    databaseUrl:
      process.env.DATABASE_URL || 'postgres://postgres:postgres@127.0.0.1:5432/dukaan_niti',
    databaseDriverOptions:
      process.env.PG_SSL === 'true'
        ? { connection: { ssl: { rejectUnauthorized: false } } }
        : { connection: { ssl: false } },
    http: {
      storeCors: process.env.STORE_CORS || 'http://localhost:3000,http://localhost:8081',
      adminCors: process.env.ADMIN_CORS || 'http://localhost:3000,http://localhost:3001',
      authCors:
        process.env.AUTH_CORS ||
        'http://localhost:3000,http://localhost:3001,http://localhost:8081',
      jwtSecret: process.env.JWT_SECRET || 'dukaan-niti-dev-jwt-secret-change-in-prod',
      cookieSecret: process.env.COOKIE_SECRET || 'dukaan-niti-dev-cookie-secret-change-in-prod',
    },
  },
  admin: {
    disable: false,
  },
  modules: [
    { resolve: './src/modules/merchant-ops' },
    { resolve: './src/modules/retail-inventory' },
    { resolve: './src/modules/khata' },
    { resolve: './src/modules/supplier-intel' },
    { resolve: './src/modules/ai-intel' },
  ],
});
