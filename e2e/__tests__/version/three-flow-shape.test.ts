import { describe, expect, it } from 'vitest';

import type { FixtureFlows } from '@versionflow/test-fixtures/fixture';
import { createRepo } from '@versionflow/test-fixtures/repo';

const FLOWS: FixtureFlows = {
  npm: { type: 'stable', include: ['lib'], releaseBranch: 'main' },
  aws: { type: 'stable', include: ['service'], releaseBranch: 'main' },
  next: {
    type: 'prerelease',
    include: ['widget'],
    stableReleaseBranch: 'main',
    prereleaseStages: { next: { tag: 'next', releaseBranch: 'release/next' } },
  },
};

const PACKAGES = {
  lib: { version: '1.0.0' },
  service: { version: '1.0.0', private: true },
  widget: { version: '1.0.0' },
};

describe('version — the three-flow shape', () => {
  it('releases every flow from main without interference', async () => {
    const repo = await createRepo({
      packages: PACKAGES,
      flows: FLOWS,
      changesets: {
        npm: [
          {
            bumpType: 'minor',
            packages: ['lib'],
            changelogCategoryLabel: 'Feature',
          },
        ],
        aws: [
          {
            bumpType: 'patch',
            packages: ['service'],
            changelogCategoryLabel: 'Fixes',
          },
        ],
        next: [
          {
            bumpType: 'patch',
            packages: ['widget'],
            changelogCategoryLabel: 'Fixes',
          },
        ],
      },
      branch: 'main',
    });

    const result = await repo.run(['version']);

    expect(result.exitCode).toBe(0);
    expect(await repo.version('lib')).toBe('1.1.0');
    expect(await repo.version('service')).toBe('1.0.1');
    expect(await repo.version('widget')).toBe('1.0.1');
  });

  it('releases only the prerelease flow from the next branch', async () => {
    const repo = await createRepo({
      packages: PACKAGES,
      flows: FLOWS,
      changesets: {
        npm: [
          {
            bumpType: 'minor',
            packages: ['lib'],
            changelogCategoryLabel: 'Feature',
          },
        ],
        aws: [
          {
            bumpType: 'patch',
            packages: ['service'],
            changelogCategoryLabel: 'Fixes',
          },
        ],
        next: [
          {
            bumpType: 'minor',
            packages: ['widget'],
            changelogCategoryLabel: 'Feature',
          },
        ],
      },
      branch: 'release/next',
    });

    const result = await repo.run(['version', '--flows', 'next']);

    expect(result.exitCode).toBe(0);
    expect(await repo.version('widget')).toBe('1.1.0-next.0');
    expect(await repo.version('lib')).toBe('1.0.0');
    expect(await repo.version('service')).toBe('1.0.0');
    expect(await repo.changesets('npm')).toEqual(['a.md']);
    expect(await repo.changesets('aws')).toEqual(['a.md']);
  });

  it('keeps a private package versioned like any other', async () => {
    const repo = await createRepo({
      packages: PACKAGES,
      flows: FLOWS,
      changesets: {
        aws: [
          {
            bumpType: 'major',
            packages: ['service'],
            changelogCategoryLabel: 'Feature',
          },
        ],
      },
      branch: 'main',
    });

    const result = await repo.run(['version', '--flows', 'aws']);

    expect(result.exitCode).toBe(0);
    expect(await repo.version('service')).toBe('2.0.0');
    expect(await repo.changelog('service')).toContain('## 2.0.0');
  });
});
