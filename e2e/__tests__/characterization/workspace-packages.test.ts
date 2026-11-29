import { existsSync } from 'node:fs';
import { rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import type { FixtureSpec } from '@versionflow/test-fixtures/fixture';
import { createRepo } from '@versionflow/test-fixtures/repo';

import { runAllNormalized } from '../../src/run-all-normalized.js';
import { runNormalized } from '../../src/run-normalized.js';

// Every scenario here makes the workspace-packages read fail the same way:
// `packages/app/package.json` has no `name`, so `@manypkg/get-packages` rejects
// with a fixed message that names the file by its relative path. The scenarios
// pin, per command and path, which error wrapper prints that failure, and on
// which paths the packages are never read at all (another outcome wins).

const PACKAGES: FixtureSpec['packages'] = {
  app: { version: '1.0.0' },
  ui: { version: '1.0.0' },
};

const STABLE_FLOW: FixtureSpec['flows'] = {
  stable: { type: 'stable', include: ['app', 'ui'], releaseBranch: 'main' },
};

const WITH_STABLE_FLOW: FixtureSpec = {
  packages: PACKAGES,
  flows: STABLE_FLOW,
  branch: 'main',
};

const WITHOUT_CONFIG: FixtureSpec = { packages: PACKAGES, branch: 'main' };

async function createRepoWithNamelessPackage(
  spec: FixtureSpec = WITH_STABLE_FLOW,
) {
  const repo = await createRepo(spec);
  await writeFile(
    path.join(repo.dir, 'packages/app/package.json'),
    '{"version":"1.0.0"}',
  );
  return repo;
}

type Repo = Awaited<ReturnType<typeof createRepo>>;

/** Asserts nothing was written: no report file, and the tree is unchanged. */
async function expectNothingWritten(
  repo: Repo,
  before: Record<string, string>,
): Promise<void> {
  expect(existsSync(path.join(repo.dir, 'report.json'))).toBe(false);
  expect(await repo.snapshot()).toEqual(before);
}

const CHANGESET_FLAGS = [
  '--bump',
  'minor',
  '--label',
  'Feature',
  '--message',
  'x',
];

describe('a workspace package.json without a name', () => {
  it('the top-level wrapper', async () => {
    const repo = await createRepoWithNamelessPackage();
    const before = await repo.snapshot();

    const status = await runNormalized(repo, ['status']);

    expect(status).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Unexpected error: The following package.jsons are missing the "name" field:
      packages/app/package.json
      ",
        "stdout": "",
      }
    `);
    // `changeset --packages` reads the workspace right after the config load,
    // ahead of every flag problem, so an unknown package never gets reported.
    for (const { args, result } of await runAllNormalized(repo, [
      ['status', '--json'],
      ['status', '--branch', 'main'],
      ['version'],
      ['version', '--json'],
      ['changeset', '--packages', 'app', ...CHANGESET_FLAGS],
      ['changeset', '--json', '--packages', 'nope', ...CHANGESET_FLAGS],
    ])) {
      expect({ args, result }).toEqual({ args, result: status });
    }
    await expectNothingWritten(repo, before);
  });

  it('the publish wrapper', async () => {
    const repo = await createRepoWithNamelessPackage();
    const before = await repo.snapshot();

    const dryRun = await runNormalized(repo, ['publish', '--dry-run']);

    expect(dryRun).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Publish failed: The following package.jsons are missing the "name" field:
      packages/app/package.json
      ",
        "stdout": "",
      }
    `);
    for (const { args, result } of await runAllNormalized(repo, [
      ['publish', '--yes'],
      ['publish', '--dry-run', '--report-file', 'report.json'],
    ])) {
      expect({ args, result }).toEqual({ args, result: dryRun });
    }
    await expectNothingWritten(repo, before);
  });

  it('the snapshot publish wrapper, before option problems', async () => {
    const repo = await createRepoWithNamelessPackage();
    const before = await repo.snapshot();

    const bare = await runNormalized(repo, ['publish-snapshot']);

    expect(bare).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Snapshot publish failed: The following package.jsons are missing the "name" field:
      packages/app/package.json
      ",
        "stdout": "",
      }
    `);
    const selected = [
      'publish-snapshot',
      '--packages',
      'app',
      '--registry',
      'http://127.0.0.1:1/',
    ];
    for (const { args, result } of await runAllNormalized(repo, [
      [...selected, '--dry-run', '--report-file', 'report.json'],
      [...selected, '--yes'],
    ])) {
      expect({ args, result }).toEqual({ args, result: bare });
    }
    await expectNothingWritten(repo, before);
  });

  // Each of these fails (or succeeds) on its own terms before any packages
  // read; a later change that read the workspace earlier would print the
  // packages failure instead.
  describe('paths that never read the workspace', () => {
    it('status --flows nope', async () => {
      const repo = await createRepoWithNamelessPackage();
      const before = await repo.snapshot();

      expect(await runNormalized(repo, ['status', '--flows', 'nope']))
        .toMatchInlineSnapshot(`
          {
            "exitCode": 1,
            "stderr": "error  Invalid flows option. The following flow(s) are not defined in VersionFlow config: "nope"
          ",
            "stdout": "",
          }
        `);
      await expectNothingWritten(repo, before);
    });

    it('status --branch feature/x', async () => {
      const repo = await createRepoWithNamelessPackage();
      const before = await repo.snapshot();

      expect(await runNormalized(repo, ['status', '--branch', 'feature/x']))
        .toMatchInlineSnapshot(`
          {
            "exitCode": 1,
            "stderr": "error  Cannot run "status" command for branch "feature/x" given by --branch. 
            Flow "stable": allowed branch(es): main

          Pass a valid branch for the selected flow(s) to --branch and retry.
          ",
            "stdout": "",
          }
        `);
      await expectNothingWritten(repo, before);
    });

    it("status --branch ''", async () => {
      const repo = await createRepoWithNamelessPackage();
      const before = await repo.snapshot();

      expect(await runNormalized(repo, ['status', '--branch', '']))
        .toMatchInlineSnapshot(`
          {
            "exitCode": 1,
            "stderr": "error  Encountered 1 problem(s) with the command options:
            1. --branch must not be empty

          ",
            "stdout": "",
          }
        `);
      await expectNothingWritten(repo, before);
    });

    it('publish', async () => {
      const repo = await createRepoWithNamelessPackage();
      const before = await repo.snapshot();

      expect(await runNormalized(repo, ['publish'])).toMatchInlineSnapshot(`
        {
          "exitCode": 1,
          "stderr": "error  Encountered 1 problem(s) with the command options:
          1. --yes is required when not running interactively

        ",
          "stdout": "",
        }
      `);
      await expectNothingWritten(repo, before);
    });

    it('publish --yes --flows nope', async () => {
      const repo = await createRepoWithNamelessPackage();
      const before = await repo.snapshot();

      expect(await runNormalized(repo, ['publish', '--yes', '--flows', 'nope']))
        .toMatchInlineSnapshot(`
          {
            "exitCode": 1,
            "stderr": "error  Invalid flows option. The following flow(s) are not defined in VersionFlow config: "nope"
          ",
            "stdout": "",
          }
        `);
      await expectNothingWritten(repo, before);
    });

    it('changeset', async () => {
      const repo = await createRepoWithNamelessPackage();
      const before = await repo.snapshot();

      expect(await runNormalized(repo, ['changeset'])).toMatchInlineSnapshot(`
        {
          "exitCode": 1,
          "stderr": "error  Encountered 3 problem(s) with the command options:
          1. --packages is required when not running interactively
          2. One of --preset, --bump with --label, or --exclude-from-changelog is required when not running interactively
          3. --message is required when not running interactively

        ",
          "stdout": "",
        }
      `);
      await expectNothingWritten(repo, before);
    });

    it('changeset without --packages', async () => {
      const repo = await createRepoWithNamelessPackage();
      const before = await repo.snapshot();

      expect(await runNormalized(repo, ['changeset', ...CHANGESET_FLAGS]))
        .toMatchInlineSnapshot(`
          {
            "exitCode": 1,
            "stderr": "error  Encountered 1 problem(s) with the command options:
            1. --packages is required when not running interactively

          ",
            "stdout": "",
          }
        `);
      await expectNothingWritten(repo, before);
    });

    it('version on a branch the flow is not configured for', async () => {
      const repo = await createRepoWithNamelessPackage();
      await repo.checkout('feature/x');
      const before = await repo.snapshot();

      expect(await runNormalized(repo, ['version'])).toMatchInlineSnapshot(`
        {
          "exitCode": 1,
          "stderr": "error  Cannot run "version" command from branch "feature/x". 
          Flow "stable": allowed branch(es): main

        Please switch to a valid branch for the selected flow(s) and retry.
        ",
          "stdout": "",
        }
      `);
      await expectNothingWritten(repo, before);
    });
  });

  // validate reads the workspace up front. With no changeset to report the
  // failure on, it reaches the top-level wrapper.
  it('validate with no changesets', async () => {
    const repo = await createRepoWithNamelessPackage();
    const before = await repo.snapshot();

    expect(await runNormalized(repo, ['validate'])).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Unexpected error: The following package.jsons are missing the "name" field:
      packages/app/package.json
      ",
        "stdout": "",
      }
    `);
    expect(await runNormalized(repo, ['validate', '--json']))
      .toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Unexpected error: The following package.jsons are missing the "name" field:
      packages/app/package.json
      ",
        "stdout": "",
      }
    `);
    await expectNothingWritten(repo, before);
  });

  it('validate with one changeset that passes the schema', async () => {
    const repo = await createRepoWithNamelessPackage({
      ...WITH_STABLE_FLOW,
      changesets: {
        stable: [
          {
            packages: ['app'],
            bumpType: 'minor',
            changelogCategoryLabel: 'Feature',
          },
        ],
      },
    });
    const before = await repo.snapshot();

    expect(await runNormalized(repo, ['validate'])).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Encountered 1 problem(s) while validating changeset in .versionflow/stable/a.md:
        1. The following package.jsons are missing the "name" field:
      packages/app/package.json

      ",
        "stdout": "",
      }
    `);
    expect(await runNormalized(repo, ['validate', '--json']))
      .toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "",
        "stdout": "{
        "valid": false,
        "problems": [
          {
            "file": ".versionflow/stable/a.md",
            "message": "The following package.jsons are missing the \\"name\\" field:\\npackages/app/package.json"
          }
        ]
      }
      ",
      }
    `);
    await expectNothingWritten(repo, before);
  });

  it('validate reports the failed read on each changeset that passes the schema', async () => {
    const repo = await createRepoWithNamelessPackage({
      ...WITH_STABLE_FLOW,
      changesets: {
        stable: [
          {
            packages: ['app'],
            bumpType: 'minor',
            changelogCategoryLabel: 'Feature',
          },
          {
            packages: ['ui'],
            bumpType: 'minor',
            changelogCategoryLabel: 'Feature',
          },
        ],
      },
    });
    const flowDir = path.join(repo.dir, '.versionflow/stable');
    await writeFile(
      path.join(flowDir, '0-bad.md'),
      '---\nbumpType: minor\n---\n\nx\n',
    );
    const before = await repo.snapshot();

    expect(await runNormalized(repo, ['validate'])).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Encountered 1 problem(s) while validating changeset in .versionflow/stable/0-bad.md:
        1. Property is required at packages

      error  Encountered 1 problem(s) while validating changeset in .versionflow/stable/a.md:
        1. The following package.jsons are missing the "name" field:
      packages/app/package.json

      error  Encountered 1 problem(s) while validating changeset in .versionflow/stable/b.md:
        1. The following package.jsons are missing the "name" field:
      packages/app/package.json

      ",
        "stdout": "",
      }
    `);
    expect(await runNormalized(repo, ['validate', '--json']))
      .toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "",
        "stdout": "{
        "valid": false,
        "problems": [
          {
            "file": ".versionflow/stable/0-bad.md",
            "message": "Property is required",
            "path": "packages"
          },
          {
            "file": ".versionflow/stable/a.md",
            "message": "The following package.jsons are missing the \\"name\\" field:\\npackages/app/package.json"
          },
          {
            "file": ".versionflow/stable/b.md",
            "message": "The following package.jsons are missing the \\"name\\" field:\\npackages/app/package.json"
          }
        ]
      }
      ",
      }
    `);
    await expectNothingWritten(repo, before);

    // With no schema-passing changeset left, the failed read is not reported:
    // another problem already fails the run.
    await rm(path.join(flowDir, 'a.md'));
    await rm(path.join(flowDir, 'b.md'));

    expect(await runNormalized(repo, ['validate'])).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Encountered 1 problem(s) while validating changeset in .versionflow/stable/0-bad.md:
        1. Property is required at packages

      ",
        "stdout": "",
      }
    `);
  });

  it('init', async () => {
    const repo = await createRepoWithNamelessPackage(WITHOUT_CONFIG);
    const before = await repo.snapshot();

    expect(
      await runNormalized(repo, ['init', '--yes', '--release-branch', 'main']),
    ).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Unexpected error: The following package.jsons are missing the "name" field:
      packages/app/package.json
      ",
        "stdout": "",
      }
    `);
    expect(
      await runNormalized(repo, ['init', '--yes', '--release-branch', ' ']),
    ).toMatchInlineSnapshot(`
        {
          "exitCode": 1,
          "stderr": "error  Encountered 1 problem(s) with the command options:
          1. --release-branch must not be empty

        ",
          "stdout": "",
        }
      `);
    expect(await runNormalized(repo, ['init', '--release-branch', 'main']))
      .toMatchInlineSnapshot(`
        {
          "exitCode": 1,
          "stderr": "error  Encountered 1 problem(s) with the command options:
          1. --release-branch can only be used together with --yes

        ",
          "stdout": "",
        }
      `);
    expect(await runNormalized(repo, ['init'])).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Encountered 2 problem(s) with the command options:
        1. --yes is required when not running interactively
        2. --release-branch is required with --yes: the release branch for the default flow, usually main.

      ",
        "stdout": "",
      }
    `);
    await expectNothingWritten(repo, before);
  });

  it('init with an existing config', async () => {
    const repo = await createRepoWithNamelessPackage();
    const before = await repo.snapshot();

    expect(
      await runNormalized(repo, ['init', '--yes', '--release-branch', 'main']),
    ).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Configuration file already exists in .versionflow/config.json
      ",
        "stdout": "",
      }
    `);
    await expectNothingWritten(repo, before);
  });

  it('config errors win', async () => {
    const repo = await createRepoWithNamelessPackage(WITHOUT_CONFIG);
    const before = await repo.snapshot();

    const status = await runNormalized(repo, ['status']);

    expect(status).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Configuration file not found at .versionflow/config.json. Run "versionflow init" to create one, or run versionflow from the repository root if it already exists.
      ",
        "stdout": "",
      }
    `);
    for (const { args, result } of await runAllNormalized(repo, [
      ['version'],
      ['changeset', '--packages', 'app', ...CHANGESET_FLAGS],
      ['publish', '--dry-run', '--report-file', 'report.json'],
      ['publish-snapshot'],
    ])) {
      expect({ args, result }).toEqual({ args, result: status });
    }
    await expectNothingWritten(repo, before);
  });
});
