import { defineConfig, globalIgnores } from 'eslint/config';

import eslint from '@eslint/js';
import eslintConfigPrettier from 'eslint-config-prettier/flat';
import tseslint from 'typescript-eslint';

export const baseEslintConfig = defineConfig(
  eslint.configs.recommended,
  tseslint.configs.strictTypeChecked,
  eslintConfigPrettier,
  globalIgnores(['dist', 'eslint.config.mjs']),
  {
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.eslint.json'],
        tsconfigRootDir: process.cwd(),
      },
    },
    // Inline ESLint comments are inert in every workspace: a rule is fixed, not silenced.
    linterOptions: { noInlineConfig: true },
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
      // No TypeScript suppression comments, with or without a description.
      '@typescript-eslint/ban-ts-comment': [
        'error',
        {
          'ts-expect-error': true,
          'ts-ignore': true,
          'ts-nocheck': true,
          'ts-check': false,
        },
      ],
      // A module-level constant holding a string, number, boolean or array is UPPER_SNAKE_CASE.
      // Objects, Sets, Maps and regular expressions are not typed narrowly enough to check here.
      '@typescript-eslint/naming-convention': [
        'error',
        {
          selector: 'variable',
          modifiers: ['const', 'global'],
          types: ['string', 'number', 'boolean', 'array'],
          format: ['UPPER_CASE'],
          // Build-time defines, such as __DOCS_URL__.
          leadingUnderscore: 'allowDouble',
          trailingUnderscore: 'allowDouble',
        },
      ],
    },
  },
);
