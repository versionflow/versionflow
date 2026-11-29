import type { PackageManagerAdapter } from '../shared/types/publish.js';
import { vi } from 'vitest';

/**
 * A package manager whose registry holds nothing, whose publish succeeds and
 * whose configured registry is the public npm one, unless `overrides` replaces
 * a method.
 */
export function fakePackageManagerAdapter(
  overrides: Partial<PackageManagerAdapter> = {},
): PackageManagerAdapter {
  return {
    name: 'npm',
    getPublishedPackageInfo: vi.fn(() =>
      Promise.resolve({ versions: [], distTags: {} }),
    ),
    publish: vi.fn(() => Promise.resolve()),
    getConfiguredRegistryUrl: vi.fn(() =>
      Promise.resolve('https://registry.npmjs.org/'),
    ),
    ...overrides,
  };
}
