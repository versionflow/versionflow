import { describe, expect, it } from 'vitest';
import { mkdir, rm, writeFile } from 'node:fs/promises';

import type { FixtureFlows } from '@versionflow/test-fixtures/fixture';
import { createRepo } from '@versionflow/test-fixtures/repo';
import path from 'node:path';

const FLOWS: FixtureFlows = {
  stable: { type: 'stable', include: ['app'], releaseBranch: 'main' },
  next: {
    type: 'prerelease',
    stableReleaseBranch: 'main',
    prereleaseStages: { next: { tag: 'next', releaseBranch: 'next' } },
    include: ['web'],
  },
};

describe('validate — checks', () => {
  it('passes on a feature branch no flow releases from, and writes nothing', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' }, web: { version: '1.0.0' } },
      flows: FLOWS,
      changesets: {
        stable: [
          {
            bumpType: 'patch',
            packages: ['app'],
            changelogCategoryLabel: 'Fix',
          },
        ],
        next: [{ excludeFromChangelog: true, packages: ['web'] }],
      },
      branch: 'feature/thing',
    });
    const before = await repo.snapshot();

    const result = await repo.run(['validate']);

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain(
      'Config and 2 changesets in 2 flows are valid.',
    );
    expect(result.stderr).toBe('');
    expect(await repo.snapshot()).toEqual(before);
  });

  it('needs no git repository at all', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' }, web: { version: '1.0.0' } },
      flows: FLOWS,
      branch: 'main',
    });
    await rm(path.join(repo.dir, '.git'), { recursive: true, force: true });

    const result = await repo.run(['validate']);

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain(
      'Config and 0 changesets in 2 flows are valid.',
    );
  });

  it('rejects a changeset with invalid front matter and names the file', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' }, web: { version: '1.0.0' } },
      flows: FLOWS,
      branch: 'feature/thing',
    });
    await mkdir(path.join(repo.dir, '.versionflow', 'stable'), {
      recursive: true,
    });
    await writeFile(
      path.join(repo.dir, '.versionflow', 'stable', 'broken.md'),
      `---\nbumpType: huge\npackages: ['${repo.packageName('app')}']\nchangelogCategoryLabel: Fix\n---\n\nA change\n`,
      'utf-8',
    );

    const result = await repo.run(['validate']);

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain('.versionflow/stable/broken.md');
    expect(result.stderr).toContain('bumpType');
    expect(result.stdout).toBe('');
  });

  it('rejects a file with no front matter at all', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' }, web: { version: '1.0.0' } },
      flows: FLOWS,
      branch: 'feature/thing',
    });
    await mkdir(path.join(repo.dir, '.versionflow', 'next'), {
      recursive: true,
    });
    await writeFile(
      path.join(repo.dir, '.versionflow', 'next', 'plain.md'),
      'Just some text\n',
      'utf-8',
    );

    const result = await repo.run(['validate']);

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain('.versionflow/next/plain.md');
    expect(result.stderr).toContain('Invalid changeset file format');
  });

  it('rejects a changeset naming a package that is not in the workspace', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' }, web: { version: '1.0.0' } },
      flows: FLOWS,
      changesets: {
        stable: [
          {
            bumpType: 'patch',
            packages: ['ghost'],
            changelogCategoryLabel: 'Fix',
          },
        ],
      },
      branch: 'feature/thing',
    });

    const result = await repo.run(['validate']);

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain('.versionflow/stable/a.md');
    expect(result.stderr).toContain(
      `Package "${repo.packageName('ghost')}" does not exist in the workspace.`,
    );
    expect(result.stderr).not.toContain('is not included');
  });

  it('rejects a changeset naming a workspace package the flow does not include', async () => {
    const repo = await createRepo({
      packages: {
        app: { version: '1.0.0' },
        web: { version: '1.0.0' },
        lib: { version: '1.0.0' },
      },
      flows: FLOWS,
      changesets: {
        stable: [
          {
            bumpType: 'patch',
            packages: ['lib'],
            changelogCategoryLabel: 'Fix',
          },
        ],
      },
      branch: 'feature/thing',
    });

    const result = await repo.run(['validate']);

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain(
      `Package "${repo.packageName('lib')}" is not included in "stable" release flow config "include" array.`,
    );
  });

  it('reports an invalid config and skips the changesets', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' }, web: { version: '1.0.0' } },
      flows: FLOWS,
      changesets: {
        stable: [
          {
            bumpType: 'patch',
            packages: ['ghost'],
            changelogCategoryLabel: 'Fix',
          },
        ],
      },
      branch: 'feature/thing',
    });
    await writeFile(
      path.join(repo.dir, '.versionflow', 'config.json'),
      JSON.stringify({ releaseFlows: { stable: { type: 'stable' } } }),
      'utf-8',
    );

    const result = await repo.run(['validate']);

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain('.versionflow/config.json');
    expect(result.stderr).not.toContain('a.md');
  });

  it('rejects a stage tag that is not a SemVer prerelease identifier', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' }, web: { version: '1.0.0' } },
      flows: {
        ...FLOWS,
        next: {
          type: 'prerelease',
          stableReleaseBranch: 'main',
          prereleaseStages: { next: { tag: 'next_1', releaseBranch: 'next' } },
          include: ['web'],
        },
      },
      branch: 'feature/thing',
    });

    const result = await repo.run(['validate']);

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain(
      'Must be a valid SemVer prerelease identifier',
    );
    expect(result.stderr).toContain(
      'releaseFlows.next.prereleaseStages.next.tag',
    );
  });
});
