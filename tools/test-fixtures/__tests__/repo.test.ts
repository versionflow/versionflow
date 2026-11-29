import { mkdir, writeFile } from 'node:fs/promises';

import { describe, expect, it } from 'vitest';

import { createRepo } from '../src/repo/create-repo.js';
import path from 'node:path';
import { runGit } from '../src/fixture/run-git.js';

describe('Repo', () => {
  it('reads package versions and manifests by short name', async () => {
    const repo = await createRepo({
      packages: {
        app: { version: '1.2.3', deps: { ui: '^1.0.0' } },
        ui: { version: '1.0.0' },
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

    expect(await repo.version('app')).toBe('1.2.3');

    const manifest = await repo.pkgJson('app');
    expect(manifest['dependencies']).toEqual({
      [repo.packageName('ui')]: '^1.0.0',
    });
  });

  it('returns an empty string for a missing changelog', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' } },
      flows: {
        stable: { type: 'stable', include: ['app'], releaseBranch: 'main' },
      },
      branch: 'main',
    });

    expect(await repo.changelog('app')).toBe('');
  });

  it('lists the changesets still on disk for a flow', async () => {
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
          {
            bumpType: 'minor',
            packages: ['app'],
            changelogCategoryLabel: 'Feature',
          },
        ],
      },
      branch: 'main',
    });

    expect(await repo.changesets('stable')).toEqual(['a.md', 'b.md']);
  });

  it('detects a change in the snapshot', async () => {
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
    await repo.run(['version']);
    const after = await repo.snapshot();

    expect(after).not.toEqual(before);
  });

  it('switches branches', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' } },
      flows: {
        next: {
          type: 'prerelease',
          include: ['app'],
          stableReleaseBranch: 'main',
          prereleaseStages: {
            next: { tag: 'next', releaseBranch: 'release/next' },
          },
        },
      },
      branch: 'main',
    });

    await repo.checkout('release/next');

    // The fixture has no changesets, so `version` would exit 0 with "Nothing
    // to release" whether or not the checkout actually took effect —
    // assert on the checked-out branch itself, not just the exit code.
    const branch = await runGit(repo.dir, [
      'rev-parse',
      '--abbrev-ref',
      'HEAD',
    ]);
    expect(branch).toBe('release/next');

    const result = await repo.run(['version']);
    expect(result.exitCode).toBe(0);
  });

  it('ignores changes inside .git and node_modules when snapshotting', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' } },
      flows: {
        stable: { type: 'stable', include: ['app'], releaseBranch: 'main' },
      },
      branch: 'main',
    });

    const before = await repo.snapshot();

    // Churn a real, tracked directory (.git) and a directory the ignore list
    // names explicitly (node_modules) — neither should show up in the diff.
    await repo.checkout('other-branch');

    const nodeModulesDir = path.join(repo.dir, 'node_modules', 'some-pkg');
    await mkdir(nodeModulesDir, { recursive: true });
    await writeFile(
      path.join(nodeModulesDir, 'index.js'),
      'module.exports = {};\n',
      'utf-8',
    );

    const after = await repo.snapshot();

    expect(after).toEqual(before);
  });

  it('parses the changesets on disk for a flow', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' } },
      flows: {
        stable: { type: 'stable', include: ['app'], releaseBranch: 'main' },
      },
      changesets: {
        stable: [
          {
            bumpType: 'minor',
            changelogCategoryLabel: 'Feature',
            packages: ['app'],
            body: 'Add a thing',
          },
          { excludeFromChangelog: true, packages: ['app'] },
        ],
      },
      branch: 'main',
    });

    expect(await repo.readChangesets('stable')).toEqual([
      {
        fileName: 'a.md',
        frontMatter: {
          bumpType: 'minor',
          changelogCategoryLabel: 'Feature',
          packages: [repo.packageName('app')],
        },
        message: 'Add a thing',
      },
      {
        fileName: 'b.md',
        frontMatter: {
          excludeFromChangelog: true,
          packages: [repo.packageName('app')],
        },
        message: 'a change',
      },
    ]);
  });

  it('reads no changesets for a flow with no directory', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' } },
      branch: 'main',
    });

    expect(await repo.readChangesets('stable')).toEqual([]);
  });

  it('runs git inside the fixture', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' } },
      branch: 'main',
    });

    await repo.git(['checkout', '-q', '--detach']);

    expect(await repo.git(['rev-parse', '--abbrev-ref', 'HEAD'])).toBe('HEAD');
  });
});
