import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

/**
 * `bin/yarn` routes to Corepack, so Yarn fixtures run their pinned Yarn
 * whether or not the machine has Yarn installed. See README.md.
 */
const YARN_SHIM_DIR = fileURLToPath(new URL('./bin', import.meta.url));

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'version',
          include: ['__tests__/version/**/*.test.ts'],
          testTimeout: 30_000,
          hookTimeout: 30_000,
        },
      },
      {
        test: {
          name: 'status',
          include: ['__tests__/status/**/*.test.ts'],
          testTimeout: 30_000,
          hookTimeout: 30_000,
        },
      },
      {
        test: {
          name: 'validate',
          include: ['__tests__/validate/**/*.test.ts'],
          testTimeout: 30_000,
          hookTimeout: 30_000,
        },
      },
      {
        test: {
          name: 'changeset',
          include: ['__tests__/changeset/**/*.test.ts'],
          testTimeout: 30_000,
          hookTimeout: 30_000,
        },
      },
      {
        test: {
          name: 'init',
          include: ['__tests__/init/**/*.test.ts'],
          testTimeout: 30_000,
          hookTimeout: 30_000,
        },
      },
      {
        test: {
          name: 'characterization',
          include: ['__tests__/characterization/**/*.test.ts'],
          testTimeout: 30_000,
          hookTimeout: 30_000,
        },
      },
      {
        test: {
          name: 'action',
          include: ['__tests__/action/**/*.test.ts'],
          testTimeout: 60_000,
          hookTimeout: 60_000,
          globalSetup: ['./src/registry/global-setup.ts'],
        },
      },
      {
        test: {
          name: 'publish',
          include: ['__tests__/publish/**/*.test.ts'],
          testTimeout: 60_000,
          hookTimeout: 60_000,
          globalSetup: [
            './src/registry/global-setup.ts',
            './src/yarn/global-setup.ts',
          ],
          env: {
            PATH: `${YARN_SHIM_DIR}${path.delimiter}${process.env['PATH'] ?? ''}`,
          },
        },
      },
    ],
  },
});
