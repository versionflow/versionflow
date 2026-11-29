import { describe, expect, it } from 'vitest';

import { createRepo } from '@versionflow/test-fixtures/repo';

describe('version — changesets excluded from the changelog', () => {
  it('does nothing at all when every changeset is excluded', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' } },
      flows: {
        stable: { type: 'stable', include: ['app'], releaseBranch: 'main' },
      },
      changesets: {
        stable: [
          {
            excludeFromChangelog: true,
            packages: ['app'],
            body: 'bump a dev dep',
          },
        ],
      },
      branch: 'main',
    });

    const before = await repo.snapshot();
    const result = await repo.run(['version']);
    const after = await repo.snapshot();

    expect(result.exitCode).toBe(0);
    expect(after).toEqual(before);
    expect(await repo.changesets('stable')).toEqual(['a.md']);
  });

  it('consumes excluded changesets when the run releases something', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' } },
      flows: {
        stable: { type: 'stable', include: ['app'], releaseBranch: 'main' },
      },
      changesets: {
        stable: [
          {
            excludeFromChangelog: true,
            packages: ['app'],
            body: 'bump a dev dep',
          },
          {
            bumpType: 'patch',
            packages: ['app'],
            changelogCategoryLabel: 'Fixes',
            body: 'a fix',
          },
        ],
      },
      branch: 'main',
    });

    await repo.run(['version']);

    expect(await repo.version('app')).toBe('1.0.1');
    expect(await repo.changesets('stable')).toEqual([]);

    const changelog = await repo.changelog('app');
    expect(changelog).toContain('- a fix');
    expect(changelog).not.toContain('bump a dev dep');
  });
});
