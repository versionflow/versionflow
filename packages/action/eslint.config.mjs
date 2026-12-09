import { baseEslintConfig } from '@versionflow/eslint-config/base.mjs';
import { architectureEslintConfig } from '@versionflow/eslint-config/architecture.mjs';

export default [
  ...baseEslintConfig,
  ...architectureEslintConfig({ packageName: 'action' }),
];
