import { describe, expect, it } from 'vitest';

import type { FixtureFlows } from '@versionflow/test-fixtures/fixture';
import { createRepo } from '@versionflow/test-fixtures/repo';

// Only prerelease flows have a state file, so these are prerelease flows
// released from their `next` stage.
const ALPHA: FixtureFlows[string] = {
  type: 'prerelease',
  include: ['app'],
  stableReleaseBranch: 'main',
  prereleaseStages: {
    next: { tag: 'next', releaseBranch: 'release/next' },
  },
};

const FLOWS: FixtureFlows = {
  alpha: ALPHA,
  beta: {
    type: 'prerelease',
    include: ['ui'],
    stableReleaseBranch: 'main',
    prereleaseStages: {
      next: { tag: 'next', releaseBranch: 'release/next' },
    },
  },
};

describe('version — a freshly initialized repo', () => {
  it('writes flow state for a flow whose directory does not exist yet', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' }, ui: { version: '1.0.0' } },
      flows: FLOWS,
      // Only `alpha` has a changeset, so only `.versionflow/alpha/` exists —
      // exactly what `init` + one `changeset` leaves behind.
      changesets: {
        alpha: [
          {
            bumpType: 'minor',
            packages: ['app'],
            changelogCategoryLabel: 'Feature',
          },
        ],
      },
      branch: 'release/next',
    });

    const result = await repo.run(['version']);

    expect(result.stderr).toBe('');
    expect(result.exitCode).toBe(0);

    expect(await repo.version('app')).toBe('1.1.0-next.0');
    await expect(repo.flowState('alpha')).resolves.toBeDefined();
    await expect(repo.flowState('beta')).resolves.toBeDefined();
  });

  it('leaves nothing behind when a flow with no directory has nothing to release', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' } },
      flows: { alpha: ALPHA },
      branch: 'release/next',
    });

    const before = await repo.snapshot();

    const result = await repo.run(['version']);

    expect(result.exitCode).toBe(0);
    expect(await repo.snapshot()).toEqual(before);
  });
});
