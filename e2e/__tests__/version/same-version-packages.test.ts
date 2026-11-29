import { describe, expect, it } from 'vitest';

import type { FixtureFlows } from '@versionflow/test-fixtures/fixture';
import { createRepo } from '@versionflow/test-fixtures/repo';

describe('version — linked packages', () => {
  it('bumps every linked package to the same version', async () => {
    const repo = await createRepo({
      packages: { core: { version: '1.0.0' }, ui: { version: '1.0.0' } },
      flows: {
        stable: {
          type: 'stable',
          include: ['core', 'ui'],
          releaseBranch: 'main',
          sameVersionPackages: [['core', 'ui']],
        },
      },
      changesets: {
        stable: [
          {
            bumpType: 'minor',
            packages: ['core'],
            changelogCategoryLabel: 'Feature',
          },
        ],
      },
      branch: 'main',
    });

    const result = await repo.run(['version']);

    expect(result.exitCode).toBe(0);
    expect(await repo.version('core')).toBe('1.1.0');
    expect(await repo.version('ui')).toBe('1.1.0');
  });

  it('gives a package bumped only to stay in sync a bare version header', async () => {
    const repo = await createRepo({
      packages: { core: { version: '1.0.0' }, ui: { version: '1.0.0' } },
      flows: {
        stable: {
          type: 'stable',
          include: ['core', 'ui'],
          releaseBranch: 'main',
          sameVersionPackages: [['core', 'ui']],
        },
      },
      changesets: {
        stable: [
          {
            bumpType: 'minor',
            packages: ['core'],
            changelogCategoryLabel: 'Feature',
          },
        ],
      },
      branch: 'main',
    });

    await repo.run(['version']);

    const uiChangelog = await repo.changelog('ui');

    expect(uiChangelog).toContain('## 1.1.0');
    expect(uiChangelog).not.toContain('###');
    expect(await repo.changelog('core')).toContain('### Feature');
  });

  it('gives the whole batch the highest bump type in it', async () => {
    const repo = await createRepo({
      packages: { core: { version: '1.2.3' }, ui: { version: '1.2.3' } },
      flows: {
        stable: {
          type: 'stable',
          include: ['core', 'ui'],
          releaseBranch: 'main',
          sameVersionPackages: [['core', 'ui']],
        },
      },
      changesets: {
        stable: [
          {
            bumpType: 'minor',
            packages: ['core'],
            changelogCategoryLabel: 'Feature',
          },
          {
            bumpType: 'major',
            packages: ['ui'],
            changelogCategoryLabel: 'Breaking',
          },
        ],
      },
      branch: 'main',
    });

    await repo.run(['version']);

    expect(await repo.version('core')).toBe('2.0.0');
    expect(await repo.version('ui')).toBe('2.0.0');
  });

  it('syncs a batch whose member was bumped only as a dependent', async () => {
    const repo = await createRepo({
      packages: {
        engine: { version: '2.0.0' },
        core: { version: '1.0.0', deps: { engine: '^2.0.0' } },
        ui: { version: '1.0.0' },
      },
      flows: {
        stable: {
          type: 'stable',
          include: ['engine', 'core', 'ui'],
          releaseBranch: 'main',
          sameVersionPackages: [['core', 'ui']],
        },
      },
      changesets: {
        stable: [
          {
            bumpType: 'major',
            packages: ['engine'],
            changelogCategoryLabel: 'Breaking',
          },
        ],
      },
      branch: 'main',
    });

    await repo.run(['version']);

    expect(await repo.version('engine')).toBe('3.0.0');
    // core leaves engine's ^2.0.0 range, so it gets a dependent patch bump…
    expect(await repo.version('core')).toBe('1.0.1');
    // …and ui follows it, despite depending on nothing.
    expect(await repo.version('ui')).toBe('1.0.1');

    const manifest = await repo.pkgJson('core');
    expect(manifest['dependencies']).toEqual({
      [repo.packageName('engine')]: '^3.0.0',
    });
  });

  it('syncs linked packages inside a prerelease stage', async () => {
    const flows: FixtureFlows = {
      main: {
        type: 'prerelease',
        include: ['core', 'ui'],
        stableReleaseBranch: 'main',
        prereleaseStages: {
          next: { tag: 'next', releaseBranch: 'release/next' },
        },
        sameVersionPackages: [['core', 'ui']],
      },
    };

    const repo = await createRepo({
      packages: { core: { version: '1.0.0' }, ui: { version: '1.0.0' } },
      flows,
      changesets: {
        main: [
          {
            bumpType: 'patch',
            packages: ['core'],
            changelogCategoryLabel: 'Fixes',
          },
        ],
      },
      branch: 'release/next',
    });

    await repo.run(['version']);

    expect(await repo.version('core')).toBe('1.1.0-next.0');
    expect(await repo.version('ui')).toBe('1.1.0-next.0');
  });

  it('leaves a batch alone when no changeset touches it', async () => {
    const repo = await createRepo({
      packages: {
        core: { version: '1.0.0' },
        ui: { version: '1.0.0' },
        docs: { version: '3.0.0' },
      },
      flows: {
        stable: {
          type: 'stable',
          include: ['core', 'ui', 'docs'],
          releaseBranch: 'main',
          sameVersionPackages: [['core', 'ui']],
        },
      },
      changesets: {
        stable: [
          {
            bumpType: 'minor',
            packages: ['docs'],
            changelogCategoryLabel: 'Feature',
          },
        ],
      },
      branch: 'main',
    });

    await repo.run(['version']);

    expect(await repo.version('docs')).toBe('3.1.0');
    expect(await repo.version('core')).toBe('1.0.0');
    expect(await repo.version('ui')).toBe('1.0.0');
  });

  it('refuses to release a batch whose members have drifted, writing nothing', async () => {
    const repo = await createRepo({
      packages: { core: { version: '1.0.0' }, ui: { version: '1.1.0' } },
      flows: {
        stable: {
          type: 'stable',
          include: ['core', 'ui'],
          releaseBranch: 'main',
          sameVersionPackages: [['core', 'ui']],
        },
      },
      changesets: {
        stable: [
          {
            bumpType: 'minor',
            packages: ['core'],
            changelogCategoryLabel: 'Feature',
          },
        ],
      },
      branch: 'main',
    });

    const before = await repo.snapshot();
    const result = await repo.run(['version']);

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain('sameVersionPackages');
    expect(await repo.snapshot()).toEqual(before);
  });
});
