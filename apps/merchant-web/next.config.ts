import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import type { NextConfig } from 'next';

const rootEnvPath = resolve(process.cwd(), '../../.env');
if (existsSync(rootEnvPath) && typeof process.loadEnvFile === 'function') {
  try {
    process.loadEnvFile(rootEnvPath);
  } catch {
    // Ignore malformed or restricted .env files in container/production builds.
  }
}

const nextConfig: NextConfig = {
  output: 'standalone',
  allowedDevOrigins: ['127.0.0.1', 'localhost'],
  transpilePackages: [
    '@dukaan-niti/ui-tokens',
    '@dukaan-niti/domain',
    '@dukaan-niti/validation',
    '@dukaan-niti/localization',
    '@dukaan-niti/api-client',
  ],
};

export default nextConfig;
