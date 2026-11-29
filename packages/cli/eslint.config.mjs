import { baseEslintConfig } from '@versionflow/eslint-config/base.mjs';
import { architectureEslintConfig } from '@versionflow/eslint-config/architecture.mjs';

export default [
  ...baseEslintConfig,
  {
    ignores: ['vitest.config.ts'],
  },
  ...architectureEslintConfig(),
];
