import { describe, expect, it } from 'vitest';

import { createRepo } from '@versionflow/test-fixtures/repo';

describe('version — dependent packages', () => {
  it('patch-bumps a dependent when the new version leaves its range', async () => {
    const repo = await createRepo({
      packages: {
        app: { version: '1.0.0', deps: { ui: '^1.0.0' } },
        ui: { version: '1.0.0' },
      },
      flows: {
        stable: {
          type: 'stable',
          include: ['app', 'ui'],
          releaseBranch: 'main',
        },
      },
      changesets: {
        stable: [
          {
            bumpType: 'major',
            packages: ['ui'],
            changelogCategoryLabel: 'Feature',
          },
        ],
      },
      branch: 'main',
    });

    await repo.run(['version']);

    expect(await repo.version('ui')).toBe('2.0.0');
    expect(await repo.version('app')).toBe('1.0.1');

    const manifest = await repo.pkgJson('app');
    expect(manifest['dependencies']).toEqual({
      [repo.packageName('ui')]: '^2.0.0',
    });
  });

  it('leaves a dependent alone when the new version stays in range', async () => {
    const repo = await createRepo({
      packages: {
        app: { version: '1.0.0', deps: { ui: '^1.0.0' } },
        ui: { version: '1.0.0' },
      },
      flows: {
        stable: {
          type: 'stable',
          include: ['app', 'ui'],
          releaseBranch: 'main',
        },
      },
      changesets: {
        stable: [
          {
            bumpType: 'minor',
            packages: ['ui'],
            changelogCategoryLabel: 'Feature',
          },
        ],
      },
      branch: 'main',
    });

    await repo.run(['version']);

    expect(await repo.version('ui')).toBe('1.1.0');
    expect(await repo.version('app')).toBe('1.0.0');
  });

  it('never bumps a dependent that depends only through devDependencies', async () => {
    const repo = await createRepo({
      packages: {
        app: { version: '1.0.0', devDeps: { tooling: '^1.0.0' } },
        tooling: { version: '1.0.0' },
      },
      flows: {
        stable: {
          type: 'stable',
          include: ['app', 'tooling'],
          releaseBranch: 'main',
        },
      },
      changesets: {
        stable: [
          {
            bumpType: 'major',
            packages: ['tooling'],
            changelogCategoryLabel: 'Feature',
          },
        ],
      },
      branch: 'main',
    });

    await repo.run(['version']);

    expect(await repo.version('tooling')).toBe('2.0.0');
    expect(await repo.version('app')).toBe('1.0.0');
    expect(await repo.changelog('app')).toBe('');
  });

  it('bumps a dependent on a wildcard workspace: specifier even when the bump would satisfy any range', async () => {
    const repo = await createRepo({
      packages: {
        app: { version: '1.0.0', deps: { ui: 'workspace:*' } },
        ui: { version: '1.0.0' },
      },
      flows: {
        stable: {
          type: 'stable',
          include: ['app', 'ui'],
          releaseBranch: 'main',
        },
      },
      changesets: {
        stable: [
          {
            bumpType: 'patch',
            packages: ['ui'],
            changelogCategoryLabel: 'Fixes',
          },
        ],
      },
      branch: 'main',
    });

    await repo.run(['version']);

    expect(await repo.version('ui')).toBe('1.0.1');
    expect(await repo.version('app')).toBe('1.0.1');

    const manifest = await repo.pkgJson('app');
    expect(manifest['dependencies']).toEqual({
      [repo.packageName('ui')]: 'workspace:*',
    });
  });

  it('still updates an out-of-range devDependency specifier', async () => {
    const repo = await createRepo({
      packages: {
        app: { version: '1.0.0', devDeps: { tooling: '^1.0.0' } },
        tooling: { version: '1.0.0' },
      },
      flows: {
        stable: {
          type: 'stable',
          include: ['app', 'tooling'],
          releaseBranch: 'main',
        },
      },
      changesets: {
        stable: [
          {
            bumpType: 'major',
            packages: ['tooling'],
            changelogCategoryLabel: 'Feature',
          },
        ],
      },
      branch: 'main',
    });

    await repo.run(['version']);

    const manifest = await repo.pkgJson('app');
    expect(manifest['devDependencies']).toEqual({
      [repo.packageName('tooling')]: '^2.0.0',
    });
  });

  it.each(['file:../ui', 'link:../ui'])(
    'leaves a dependent on a %s specifier alone: no bump, no rewrite',
    async (specifier) => {
      const repo = await createRepo({
        packages: {
          app: { version: '1.0.0', deps: { ui: specifier } },
          ui: { version: '1.0.0' },
        },
        flows: {
          stable: {
            type: 'stable',
            include: ['app', 'ui'],
            releaseBranch: 'main',
          },
        },
        changesets: {
          stable: [
            {
              bumpType: 'major',
              packages: ['ui'],
              changelogCategoryLabel: 'Feature',
            },
          ],
        },
        branch: 'main',
      });

      const result = await repo.run(['version']);

      expect(result.exitCode).toBe(0);
      expect(await repo.version('ui')).toBe('2.0.0');
      expect(await repo.version('app')).toBe('1.0.0');
      expect(await repo.changelog('app')).toBe('');

      const manifest = await repo.pkgJson('app');
      expect(manifest['dependencies']).toEqual({
        [repo.packageName('ui')]: specifier,
      });
    },
  );

  it('rewrites the dev range of a peer + dev dependency without bumping the dependent', async () => {
    const repo = await createRepo({
      packages: {
        app: {
          version: '1.0.0',
          peerDeps: { ui: '>=1.0.0' },
          devDeps: { ui: '^1.0.0' },
        },
        ui: { version: '1.0.0' },
      },
      flows: {
        stable: {
          type: 'stable',
          include: ['app', 'ui'],
          releaseBranch: 'main',
        },
      },
      changesets: {
        stable: [
          {
            bumpType: 'major',
            packages: ['ui'],
            changelogCategoryLabel: 'Feature',
          },
        ],
      },
      branch: 'main',
    });

    await repo.run(['version']);

    expect(await repo.version('ui')).toBe('2.0.0');
    expect(await repo.version('app')).toBe('1.0.0');

    const manifest = await repo.pkgJson('app');
    expect(manifest['peerDependencies']).toEqual({
      [repo.packageName('ui')]: '>=1.0.0',
    });
    expect(manifest['devDependencies']).toEqual({
      [repo.packageName('ui')]: '^2.0.0',
    });
  });
});
