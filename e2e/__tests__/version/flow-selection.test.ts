import { describe, expect, it } from 'vitest';

import { createRepo } from '@versionflow/test-fixtures/repo';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';

describe('version — flow selection and gating', () => {
  it('leaves unselected flows untouched', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' }, tooling: { version: '1.0.0' } },
      flows: {
        stable: { type: 'stable', include: ['app'], releaseBranch: 'main' },
        internal: {
          type: 'stable',
          include: ['tooling'],
          releaseBranch: 'main',
        },
      },
      changesets: {
        stable: [
          {
            bumpType: 'minor',
            packages: ['app'],
            changelogCategoryLabel: 'Feature',
          },
        ],
        internal: [
          {
            bumpType: 'minor',
            packages: ['tooling'],
            changelogCategoryLabel: 'Feature',
          },
        ],
      },
      branch: 'main',
    });

    const result = await repo.run(['version', '--flows', 'stable']);

    expect(result.exitCode).toBe(0);
    expect(await repo.version('app')).toBe('1.1.0');
    expect(await repo.version('tooling')).toBe('1.0.0');
    expect(await repo.changesets('internal')).toEqual(['a.md']);
  });

  it('rejects an unknown flow name', async () => {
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
          },
        ],
      },
      branch: 'main',
    });

    const before = await repo.snapshot();
    const result = await repo.run(['version', '--flows', 'nope']);

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain(
      'Invalid flows option. The following flow(s) are not defined in VersionFlow config: "nope"',
    );
    expect(await repo.snapshot()).toEqual(before);
  });

  it('refuses to run a flow from a branch it is not configured for', async () => {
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
          },
        ],
      },
      branch: 'main',
    });

    await repo.checkout('feature/some-work');

    const before = await repo.snapshot();
    const result = await repo.run(['version']);

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain(
      'Cannot run "version" command from branch "feature/some-work".',
    );
    expect(await repo.snapshot()).toEqual(before);
  });

  it('reports config problems and changes nothing', async () => {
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
          },
        ],
      },
      branch: 'main',
    });

    await writeFile(
      path.join(repo.dir, '.versionflow/config.json'),
      JSON.stringify(
        { releaseFlows: { stable: { type: 'nonsense' } } },
        null,
        2,
      ),
      'utf-8',
    );

    const before = await repo.snapshot();
    const result = await repo.run(['version']);

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain('releaseFlows.stable.type');
    expect(await repo.snapshot()).toEqual(before);
    expect(await repo.version('app')).toBe('1.0.0');
  });
});
