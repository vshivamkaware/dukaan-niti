import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: [
    '@dukaan-niti/ui-tokens',
    '@dukaan-niti/domain',
    '@dukaan-niti/validation',
    '@dukaan-niti/localization',
    '@dukaan-niti/api-client',
  ],
};

export default nextConfig;
