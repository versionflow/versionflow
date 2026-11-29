import { describe, expect, it } from 'vitest';

import { createRepo } from '@versionflow/test-fixtures/repo';

describe('version — stable flow', () => {
  it.each([
    ['patch', '1.0.0', '1.0.1'],
    ['minor', '1.0.0', '1.1.0'],
    ['major', '1.0.0', '2.0.0'],
  ] as const)('applies a %s bump: %s -> %s', async (bumpType, from, to) => {
    const repo = await createRepo({
      packages: { app: { version: from } },
      flows: {
        stable: { type: 'stable', include: ['app'], releaseBranch: 'main' },
      },
      changesets: {
        stable: [
          {
            bumpType,
            packages: ['app'],
            changelogCategoryLabel: 'Feature',
            body: 'the change',
          },
        ],
      },
      branch: 'main',
    });

    const result = await repo.run(['version']);

    expect(result.exitCode).toBe(0);
    expect(await repo.version('app')).toBe(to);
  });

  it('writes a changelog entry under the category label', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' } },
      flows: {
        stable: { type: 'stable', include: ['app'], releaseBranch: 'main' },
      },
      changesets: {
        stable: [
          {
            bumpType: 'minor',
            packages: ['app'],
            changelogCategoryLabel: 'Feature',
            body: 'adds a thing',
          },
        ],
      },
      branch: 'main',
    });

    await repo.run(['version']);

    const changelog = await repo.changelog('app');

    expect(changelog).toContain('## 1.1.0');
    expect(changelog).toContain('### Feature');
    expect(changelog).toContain('- adds a thing');
  });

  it('removes released changesets on a stable release', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' } },
      flows: {
        stable: { type: 'stable', include: ['app'], releaseBranch: 'main' },
      },
      changesets: {
        stable: [
          {
            bumpType: 'patch',
            packages: ['app'],
            changelogCategoryLabel: 'Fixes',
          },
        ],
      },
      branch: 'main',
    });

    await repo.run(['version']);

    expect(await repo.changesets('stable')).toEqual([]);
  });

  it('prepends new entries above older ones', async () => {
    const repo = await createRepo({
      packages: {
        app: {
          version: '1.0.0',
          changelog: '# app\n\n## 0.9.0\n\n### Feature\n\n- old thing\n',
        },
      },
      flows: {
        stable: { type: 'stable', include: ['app'], releaseBranch: 'main' },
      },
      changesets: {
        stable: [
          {
            bumpType: 'minor',
            packages: ['app'],
            changelogCategoryLabel: 'Feature',
            body: 'new thing',
          },
        ],
      },
      branch: 'main',
    });

    await repo.run(['version']);

    const changelog = await repo.changelog('app');

    expect(changelog.indexOf('## 1.1.0')).toBeLessThan(
      changelog.indexOf('## 0.9.0'),
    );
  });
});
