import { describe, expect, it } from 'vitest';

import { createRepo } from '@versionflow/test-fixtures/repo';

describe('publish — registry isolation', () => {
  it('cannot reach the public registry from a fixture with no registry of its own', async () => {
    const repo = await createRepo({
      packages: { semver: { version: '1.0.0' } },
      flows: {
        stable: { type: 'stable', include: ['semver'], releaseBranch: 'main' },
      },
      branch: 'main',
      useLiteralPackageNames: true,
    });

    const result = await repo.run(['publish', '--dry-run']);

    expect(result.stdout).not.toContain('Already published');
  });
});
