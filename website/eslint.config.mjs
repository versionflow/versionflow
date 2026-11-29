import { baseEslintConfig } from '@versionflow/eslint-config/base.mjs';
import { defineConfig, globalIgnores } from 'eslint/config';

export default defineConfig(
  baseEslintConfig,
  globalIgnores(['.vitepress/dist', '.vitepress/cache']),
);
