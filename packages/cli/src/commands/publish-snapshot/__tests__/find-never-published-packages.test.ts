import { describe, expect, test, vi } from 'vitest';

import type {
  PackageManagerAdapter,
  PublishPlan,
} from '../../../shared/types/publish.js';
import { findNeverPublishedPackages } from '../find-never-published-packages.js';

const PLAN: PublishPlan = {
  packagesToPublish: ['@s/new', '@s/old', '@s/broken'].map((name) => ({
    flow: 'stable',
    name,
    absoluteDirPath: `/repo/${name}`,
    version: '0.0.0-20261022180858',
    tag: 'snapshot',
    registryUrl: 'http://localhost:4873/',
  })),
  alreadyPublished: [],
};

describe('findNeverPublishedPackages', () => {
  test('asks the planned registry and skips packages it cannot answer for', async () => {
    const getPublishedPackageInfo = vi.fn<
      PackageManagerAdapter['getPublishedPackageInfo']
    >((name) => {
      if (name === '@s/broken') {
        return Promise.reject(new Error('ECONNREFUSED'));
      }
      if (name === '@s/new') {
        return Promise.resolve({ versions: [], distTags: {} });
      }
      return Promise.resolve({
        versions: ['1.0.0'],
        distTags: { latest: '1.0.0' },
      });
    });
    const adapter: PackageManagerAdapter = {
      name: 'npm',
      getPublishedPackageInfo,
      publish: vi.fn<PackageManagerAdapter['publish']>(),
      getConfiguredRegistryUrl:
        vi.fn<PackageManagerAdapter['getConfiguredRegistryUrl']>(),
    };

    await expect(findNeverPublishedPackages(PLAN, adapter)).resolves.toEqual([
      '@s/new',
    ]);
    expect(getPublishedPackageInfo).toHaveBeenCalledWith('@s/new', {
      url: 'http://localhost:4873/',
      scope: '@s',
    });
  });
});
