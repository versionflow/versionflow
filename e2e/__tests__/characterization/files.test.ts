import { chmod, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import type { FixtureSpec } from '@versionflow/test-fixtures/fixture';
import { createRepo } from '@versionflow/test-fixtures/repo';

import { createPrivateAppRepo } from '../../src/create-private-app-repo.js';
import { diffSnapshots } from '../../src/diff-snapshots.js';
import { normalizeCliResult } from '../../src/normalize-cli-result.js';
import { normalizeScope } from '../../src/normalize-scope.js';

const PACKAGES: FixtureSpec['packages'] = {
  app: { version: '1.0.0' },
};

const STABLE_FLOW: FixtureSpec['flows'] = {
  stable: { type: 'stable', include: ['app'], releaseBranch: 'main' },
};

const MINOR_CHANGESET: NonNullable<FixtureSpec['changesets']> = {
  stable: [
    {
      bumpType: 'minor',
      packages: ['app'],
      changelogCategoryLabel: 'Feature',
      body: 'Add a feature',
    },
  ],
};

/** The generated package scope, any commit SHA and the config package version. */
function normalizeContent(content: string): string {
  return (
    normalizeScope(content)
      .replace(/\b[0-9a-f]{40}\b/g, '<sha>')
      // The `$schema` URL pins the config package version; a version bump must not break snapshots.
      .replace(
        /@versionflow\/config@\d+\.\d+\.\d+[^/]*\//g,
        '@versionflow/config@<version>/',
      )
  );
}

describe('files the CLI writes', () => {
  it('version with one minor changeset: files written and removed', async () => {
    const repo = await createRepo({
      packages: PACKAGES,
      flows: STABLE_FLOW,
      changesets: MINOR_CHANGESET,
      branch: 'main',
    });

    const before = await repo.snapshot();
    const { exitCode } = await repo.run(['version']);
    const { written, removed } = diffSnapshots(before, await repo.snapshot());

    expect({
      exitCode,
      written: Object.fromEntries(
        Object.entries(written).map(([file, content]) => [
          file,
          normalizeContent(content),
        ]),
      ),
      removed,
    }).toMatchInlineSnapshot(`
      {
        "exitCode": 0,
        "removed": [
          ".versionflow/stable/a.md",
        ],
        "written": {
          "packages/app/CHANGELOG.md": "# @vf-<scope>/app

      ## 1.1.0

      ### Feature

      - Add a feature
      ",
          "packages/app/package.json": "{
        "name": "@vf-<scope>/app",
        "version": "1.1.0",
        "publishConfig": {
          "access": "public"
        }
      }
      ",
        },
      }
    `);
  });

  it('init --yes --release-branch main: .versionflow/config.json', async () => {
    const repo = await createRepo({ packages: PACKAGES, branch: 'main' });

    const { exitCode } = await repo.run([
      'init',
      '--yes',
      '--release-branch',
      'main',
    ]);

    expect(exitCode).toBe(0);
    expect(
      normalizeContent(
        await readFile(
          path.join(repo.dir, '.versionflow/config.json'),
          'utf-8',
        ),
      ),
    ).toMatchInlineSnapshot(`
      "{
        "$schema": "https://unpkg.com/@versionflow/config@<version>/schema.json",
        "releaseFlows": {
          "default": {
            "type": "stable",
            "releaseBranch": "main",
            "include": [
              "@vf-<scope>/app"
            ]
          }
        }
      }"
    `);
  });

  it('changeset --packages <app> --bump minor --label Feature --message "Add a feature": the changeset file', async () => {
    const repo = await createRepo({
      packages: PACKAGES,
      flows: STABLE_FLOW,
      branch: 'main',
    });

    const { exitCode } = await repo.run([
      'changeset',
      '--packages',
      repo.packageName('app'),
      '--bump',
      'minor',
      '--label',
      'Feature',
      '--message',
      'Add a feature',
    ]);
    const fileNames = await repo.changesets('stable');

    expect(exitCode).toBe(0);
    // The changeset file name is generated at random; only its content is pinned.
    expect(fileNames).toHaveLength(1);
    expect(
      normalizeContent(
        await readFile(
          path.join(repo.dir, '.versionflow/stable', fileNames[0] ?? ''),
          'utf-8',
        ),
      ),
    ).toMatchInlineSnapshot(`
      "---
      bumpType: minor
      changelogCategoryLabel: Feature
      packages:
        - '@vf-<scope>/app'
      ---

      Add a feature
      "
    `);
  });

  it('publish --dry-run --report-file report.json: the report file', async () => {
    const repo = await createPrivateAppRepo();

    const { exitCode } = await repo.run([
      'publish',
      '--dry-run',
      '--report-file',
      'report.json',
    ]);

    expect(exitCode).toBe(0);
    expect(
      normalizeContent(
        await readFile(path.join(repo.dir, 'report.json'), 'utf-8'),
      ),
    ).toMatchInlineSnapshot(`
      "{
        "dryRun": true,
        "cancelled": false,
        "branch": "main",
        "success": true,
        "packages": [],
        "gitTags": [
          {
            "name": "@vf-<scope>/app@1.0.0",
            "package": "@vf-<scope>/app",
            "flow": "stable",
            "version": "1.0.0",
            "commit": "<sha>",
            "outcome": "pending"
          }
        ]
      }
      "
    `);
  });

  it('publish --yes --report-file report.json with a stale lock file for the app tag: the report file, then exit 1', async () => {
    const repo = await createPrivateAppRepo();
    const lockPath = path.join(
      repo.dir,
      '.git',
      'refs',
      'tags',
      `${repo.packageName('app')}@1.0.0.lock`,
    );
    await mkdir(path.dirname(lockPath), { recursive: true });
    await writeFile(lockPath, '');

    const { exitCode } = await repo.run([
      'publish',
      '--yes',
      '--report-file',
      'report.json',
    ]);

    expect(exitCode).toBe(1);
    const report = await readFile(path.join(repo.dir, 'report.json'), 'utf-8');
    // git's message varies by git version, and `error` is the tag's last key.
    expect(
      normalizeContent(report).replace(
        /"error": ".*"$/m,
        '"error": "<git error>"',
      ),
    ).toMatchInlineSnapshot(`
      "{
        "dryRun": false,
        "cancelled": false,
        "branch": "main",
        "success": false,
        "packages": [],
        "gitTags": [
          {
            "name": "@vf-<scope>/app@1.0.0",
            "package": "@vf-<scope>/app",
            "flow": "stable",
            "version": "1.0.0",
            "commit": "<sha>",
            "outcome": "failed",
            "error": "<git error>"
          }
        ]
      }
      "
    `);
  });

  it('version twice on prerelease stage next: state file created, then updated', async () => {
    const repo = await createRepo({
      packages: PACKAGES,
      flows: {
        next: {
          type: 'prerelease',
          include: ['app'],
          stableReleaseBranch: 'main',
          prereleaseStages: { next: { tag: 'next', releaseBranch: 'next' } },
        },
      },
      changesets: {
        next: [
          {
            bumpType: 'minor',
            packages: ['app'],
            changelogCategoryLabel: 'Feature',
            body: 'Add a feature',
          },
        ],
      },
      branch: 'next',
    });
    const readRepoFile = async (file: string) =>
      normalizeContent(await readFile(path.join(repo.dir, file), 'utf-8'));
    const writtenFiles = async () => ({
      changesets: await repo.changesets('next'),
      'state.json': await readRepoFile('.versionflow/next/state.json'),
      'package.json': await readRepoFile('packages/app/package.json'),
      'CHANGELOG.md': await readRepoFile('packages/app/CHANGELOG.md'),
    });

    const first = normalizeCliResult(await repo.run(['version']), repo.dir);
    const afterFirst = await writtenFiles();

    await writeFile(
      path.join(repo.dir, '.versionflow/next/b.md'),
      `---\nbumpType: patch\nchangelogCategoryLabel: Fixes\npackages:\n  - '${repo.packageName('app')}'\n---\n\nFix a bug\n`,
    );
    const second = normalizeCliResult(await repo.run(['version']), repo.dir);
    const afterSecond = await writtenFiles();

    expect({ first, afterFirst, second, afterSecond }).toMatchInlineSnapshot(`
      {
        "afterFirst": {
          "CHANGELOG.md": "# @vf-<scope>/app

      ## 1.1.0-next.0

      ### Feature

      - Add a feature
      ",
          "changesets": [
            "a.md",
          ],
          "package.json": "{
        "name": "@vf-<scope>/app",
        "version": "1.1.0-next.0",
        "publishConfig": {
          "access": "public"
        }
      }
      ",
          "state.json": "{
        "stages": {
          "next": {
            "releasedChangesets": [
              "a.md"
            ]
          }
        }
      }
      ",
        },
        "afterSecond": {
          "CHANGELOG.md": "# @vf-<scope>/app

      ## 1.1.0-next.1

      ### Fixes

      - Fix a bug

      ## 1.1.0-next.0

      ### Feature

      - Add a feature
      ",
          "changesets": [
            "a.md",
            "b.md",
          ],
          "package.json": "{
        "name": "@vf-<scope>/app",
        "version": "1.1.0-next.1",
        "publishConfig": {
          "access": "public"
        }
      }
      ",
          "state.json": "{
        "stages": {
          "next": {
            "releasedChangesets": [
              "a.md",
              "b.md"
            ]
          }
        }
      }
      ",
        },
        "first": {
          "exitCode": 0,
          "stderr": "",
          "stdout": "next (prerelease: next)
        Packages
          @vf-<scope>/app  1.0.0 → 1.1.0-next.0
        Changesets
          Add a feature  a.md

      ",
        },
        "second": {
          "exitCode": 0,
          "stderr": "",
          "stdout": "next (prerelease: next)
        Packages
          @vf-<scope>/app  1.1.0-next.0 → 1.1.0-next.1
        Changesets
          Fix a bug  b.md

      ",
        },
      }
    `);
  });

  it('status with .versionflow/stable/a.md as a directory', async () => {
    const repo = await createRepo({
      packages: PACKAGES,
      flows: STABLE_FLOW,
      branch: 'main',
    });
    await mkdir(path.join(repo.dir, '.versionflow/stable/a.md'), {
      recursive: true,
    });

    const result = await repo.run(['status']);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Encountered 1 problem(s) while validating changeset in .versionflow/stable/a.md:
        1. EISDIR: illegal operation on a directory, read

      ",
        "stdout": "",
      }
    `);
  });
});

// A failed write is rolled back, whatever stage it fails at. Permissions do not
// stop root, so the read-only scenarios do not run as root.
describe('files version restores when a write fails', () => {
  const isRoot = process.getuid?.() === 0;

  it('version --json with packages/app/CHANGELOG.md as a directory', async () => {
    const repo = await createRepo({
      packages: PACKAGES,
      flows: STABLE_FLOW,
      changesets: MINOR_CHANGESET,
      branch: 'main',
    });
    await mkdir(path.join(repo.dir, 'packages/app/CHANGELOG.md'));
    const before = await repo.snapshot();

    const result = await repo.run(['version', '--json']);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Release failed: EISDIR: illegal operation on a directory, read
      ",
        "stdout": "",
      }
    `);
    expect(await repo.snapshot()).toEqual(before);
  });

  it('version on prerelease stage next with packages/app/CHANGELOG.md as a directory: the state file it wrote is removed', async () => {
    const repo = await createRepo({
      packages: PACKAGES,
      flows: {
        next: {
          type: 'prerelease',
          include: ['app'],
          stableReleaseBranch: 'main',
          prereleaseStages: { next: { tag: 'next', releaseBranch: 'next' } },
        },
      },
      changesets: {
        next: [
          {
            bumpType: 'minor',
            packages: ['app'],
            changelogCategoryLabel: 'Feature',
            body: 'Add a feature',
          },
        ],
      },
      branch: 'next',
    });
    await mkdir(path.join(repo.dir, 'packages/app/CHANGELOG.md'));
    const before = await repo.snapshot();

    const result = await repo.run(['version']);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Release failed: EISDIR: illegal operation on a directory, read
      ",
        "stdout": "",
      }
    `);
    expect(await repo.snapshot()).toEqual(before);
  });

  it.skipIf(isRoot)(
    'version with packages/app/CHANGELOG.md read-only: the rollback cannot restore it',
    async () => {
      const repo = await createRepo({
        packages: { app: { version: '1.0.0', changelog: '# app\n' } },
        flows: STABLE_FLOW,
        changesets: MINOR_CHANGESET,
        branch: 'main',
      });
      await chmod(path.join(repo.dir, 'packages/app/CHANGELOG.md'), 0o444);
      const before = await repo.snapshot();

      const result = await repo.run(['version']);

      expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
        {
          "exitCode": 1,
          "stderr": "error  Release failed: Rollback could not restore the following file(s), which may now be in an inconsistent state and need manual review: packages/app/CHANGELOG.md. Original error: EACCES: permission denied, open '<repo>/packages/app/CHANGELOG.md'
        ",
          "stdout": "",
        }
      `);
      expect(await repo.snapshot()).toEqual(before);
    },
  );

  it.skipIf(isRoot)(
    'version with .versionflow/stable read-only: the changeset removal fails last and every write is restored',
    async () => {
      const repo = await createRepo({
        packages: PACKAGES,
        flows: STABLE_FLOW,
        changesets: MINOR_CHANGESET,
        branch: 'main',
      });
      const flowDir = path.join(repo.dir, '.versionflow/stable');
      await chmod(flowDir, 0o555);
      const before = await repo.snapshot();

      let result: Awaited<ReturnType<typeof repo.run>>;
      let after: Awaited<ReturnType<typeof repo.snapshot>>;
      try {
        result = await repo.run(['version']);
        after = await repo.snapshot();
      } finally {
        // Writable again, so the fixture can be deleted.
        await chmod(flowDir, 0o755);
      }

      expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
        {
          "exitCode": 1,
          "stderr": "error  Release failed: EACCES: permission denied, unlink '<repo>/.versionflow/stable/a.md'
        ",
          "stdout": "",
        }
      `);
      expect(after).toEqual(before);
    },
  );
});
