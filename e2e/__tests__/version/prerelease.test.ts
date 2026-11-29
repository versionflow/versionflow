import { describe, expect, it } from 'vitest';

import type { FixtureFlows } from '@versionflow/test-fixtures/fixture';
import { createRepo } from '@versionflow/test-fixtures/repo';

const FLOWS: FixtureFlows = {
  main: {
    type: 'prerelease',
    include: ['app'],
    stableReleaseBranch: 'main',
    prereleaseStages: {
      next: { tag: 'next', releaseBranch: 'release/next' },
      alpha: { tag: 'alpha', releaseBranch: 'release/alpha' },
    },
  },
};

describe('version — prerelease flow', () => {
  it('enters a prerelease stage from a stable version', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' } },
      flows: FLOWS,
      changesets: {
        main: [
          {
            bumpType: 'patch',
            packages: ['app'],
            changelogCategoryLabel: 'Fixes',
          },
        ],
      },
      branch: 'release/next',
    });

    const result = await repo.run(['version']);

    expect(result.exitCode).toBe(0);
    expect(await repo.version('app')).toBe('1.1.0-next.0');
  });

  it('enters the next major for a major changeset', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' } },
      flows: FLOWS,
      changesets: {
        main: [
          {
            bumpType: 'major',
            packages: ['app'],
            changelogCategoryLabel: 'Feature',
          },
        ],
      },
      branch: 'release/next',
    });

    await repo.run(['version']);

    expect(await repo.version('app')).toBe('2.0.0-next.0');
  });

  it('advances within the current stage and retains changesets', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.1.0-next.0' } },
      flows: FLOWS,
      changesets: {
        main: [
          {
            bumpType: 'patch',
            packages: ['app'],
            changelogCategoryLabel: 'Fixes',
          },
        ],
      },
      branch: 'release/next',
    });

    await repo.run(['version']);

    expect(await repo.version('app')).toBe('1.1.0-next.1');
    expect(await repo.changesets('main')).toEqual(['a.md']);
  });

  it('records released changesets in the flow state', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' } },
      flows: FLOWS,
      changesets: {
        main: [
          {
            bumpType: 'patch',
            packages: ['app'],
            changelogCategoryLabel: 'Fixes',
          },
        ],
      },
      branch: 'release/next',
    });

    await repo.run(['version']);

    const state = await repo.flowState('main');
    expect(state.stages?.['next']?.releasedChangesets).toEqual(['a.md']);
  });

  it('resets the counter when switching stages', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0-alpha.13' } },
      flows: FLOWS,
      changesets: {
        main: [
          {
            bumpType: 'patch',
            packages: ['app'],
            changelogCategoryLabel: 'Fixes',
          },
        ],
      },
      branch: 'release/next',
    });

    await repo.run(['version']);

    expect(await repo.version('app')).toBe('1.0.0-next.0');
  });

  it('promotes a prerelease to stable, dropping the suffix', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.1.0-next.3' } },
      flows: FLOWS,
      flowStates: {
        main: {
          stages: { next: { releasedChangesets: ['a.md'] } },
        },
      },
      changesets: {
        main: [
          {
            bumpType: 'patch',
            packages: ['app'],
            changelogCategoryLabel: 'Fixes',
          },
        ],
      },
      branch: 'main',
    });

    const result = await repo.run(['version']);

    expect(result.exitCode).toBe(0);
    expect(await repo.version('app')).toBe('1.1.0');
    expect(await repo.changesets('main')).toEqual([]);
    expect((await repo.flowState('main')).stages).toEqual({});
  });
});
