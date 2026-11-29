import { describe, expect, it } from 'vitest';

import { createPublishRepo } from '../../../src/publish-repo.js';
import { fetchPackageMetadata } from '../../../src/registry/fetch-package-metadata.js';

describe('publish — catalog specifiers', () => {
  it('publishes a package whose dependencies come from a catalog', async () => {
    const repo = await createPublishRepo({
      packages: {
        '@vf-catalog/app': {
          version: '1.0.0',
          deps: { 'is-odd': 'catalog:' },
          devDeps: { 'is-even': 'catalog:tooling' },
        },
      },
      catalog: { 'is-odd': '^3.0.1' },
      catalogs: { tooling: { 'is-even': '^1.0.0' } },
      flows: {
        stable: {
          type: 'stable',
          include: ['@vf-catalog/app'],
          releaseBranch: 'main',
        },
      },
      branch: 'main',
      useLiteralPackageNames: true,
    });

    const result = await repo.run(['publish', '--yes']);

    expect(result.exitCode).toBe(0);

    const metadata = await fetchPackageMetadata('@vf-catalog/app');

    expect(Object.keys(metadata.versions)).toEqual(['1.0.0']);
  });
});
