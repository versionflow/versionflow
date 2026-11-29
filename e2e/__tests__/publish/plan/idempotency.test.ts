import { describe, expect, it } from 'vitest';

import { createPublishRepo } from '../../../src/publish-repo.js';
import { fetchPackageMetadata } from '../../../src/registry/fetch-package-metadata.js';

describe('publish — idempotency', () => {
  it('publishes once, then reports nothing to publish on a re-run', async () => {
    const repo = await createPublishRepo({
      packages: { app: { version: '1.0.0' } },
      flows: {
        stable: { type: 'stable', include: ['app'], releaseBranch: 'main' },
      },
      branch: 'main',
    });

    const first = await repo.run(['publish', '--yes']);

    expect(first.exitCode).toBe(0);
    expect(first.stdout).toContain(repo.packageName('app'));

    // Verify fetching from verdaccio rather than from the console output
    const metadata = await fetchPackageMetadata(repo.packageName('app'));
    expect(Object.keys(metadata.versions)).toContain('1.0.0');

    const second = await repo.run(['publish', '--yes']);

    expect(second.exitCode).toBe(0);
    expect(second.stdout).toContain('Nothing to publish');
    // The other empty-plan branch: these versions really are on the registry.
    expect(second.stdout).toContain('already published');
  });

  it('publishes nothing and exits 0 on --dry-run', async () => {
    const repo = await createPublishRepo({
      packages: { app: { version: '1.0.0' } },
      flows: {
        stable: { type: 'stable', include: ['app'], releaseBranch: 'main' },
      },
      branch: 'main',
    });

    const dryRun = await repo.run(['publish', '--dry-run']);

    expect(dryRun.exitCode).toBe(0);
    expect(dryRun.stdout).toContain('Dry run');

    // Nothing reached the registry, so a real publish still has work to do.
    const real = await repo.run(['publish', '--yes']);

    expect(real.stdout).not.toContain('Nothing to publish');
  });
});
