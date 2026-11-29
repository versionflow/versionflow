import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    name: 'test-fixtures',
    include: ['__tests__/**/*.test.ts'],
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
