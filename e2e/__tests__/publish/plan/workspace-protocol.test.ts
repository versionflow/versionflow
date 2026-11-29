import { describe, expect, it } from 'vitest';

import { createPublishRepo } from '../../../src/publish-repo.js';
import { fetchPackageMetadata } from '../../../src/registry/fetch-package-metadata.js';

describe('publish — workspace protocol', () => {
  it('publishes a package that depends on a sibling with workspace:*', async () => {
    const repo = await createPublishRepo({
      packages: {
        app: { version: '1.0.0', deps: { ui: 'workspace:*' } },
        ui: { version: '2.3.4' },
      },
      flows: {
        stable: {
          type: 'stable',
          include: ['app', 'ui'],
          releaseBranch: 'main',
        },
      },
      branch: 'main',
    });

    const result = await repo.run(['publish', '--yes']);

    expect(result.exitCode).toBe(0);

    const metadata = await fetchPackageMetadata(repo.packageName('app'));

    expect(Object.keys(metadata.versions)).toEqual(['1.0.0']);

    const published = metadata.versions['1.0.0'] as {
      dependencies: Record<string, string>;
    };

    expect(published.dependencies[repo.packageName('ui')]).toBe('2.3.4');
  });
});
