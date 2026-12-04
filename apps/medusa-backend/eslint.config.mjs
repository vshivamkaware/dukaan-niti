import { createBaseConfig } from '@dukaan-niti/config/eslint.base.mjs';

export default [
  ...createBaseConfig(),
  {
    ignores: ['dist/**', '.medusa/**'],
  },
];
