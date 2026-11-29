import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import type { FixtureSpec } from '@versionflow/test-fixtures/fixture';
import { createRepo } from '@versionflow/test-fixtures/repo';

import { createDriftedRepo } from '../../src/create-drifted-repo.js';
import { normalizeCliResult } from '../../src/normalize-cli-result.js';

const PACKAGES: FixtureSpec['packages'] = {
  app: { version: '1.0.0' },
  ui: { version: '1.0.0' },
};

const STABLE_FLOW: FixtureSpec['flows'] = {
  stable: { type: 'stable', include: ['app', 'ui'], releaseBranch: 'main' },
};

async function createRepoWithChangeset(fileName: string, content: string) {
  const repo = await createRepo({
    packages: PACKAGES,
    flows: STABLE_FLOW,
    branch: 'main',
  });
  const flowDir = path.join(repo.dir, '.versionflow/stable');
  await mkdir(flowDir, { recursive: true });
  await writeFile(path.join(flowDir, fileName), content);
  return repo;
}

const NO_FRONT_MATTER = 'no front matter';
const HUGE_BUMP = '---\nbumpType: huge\npackages: [app]\n---\n\nBroken\n';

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

describe('planning problems', () => {
  // Each scenario holds a single invalid file; several-changesets.test.ts
  // covers several in one flow.
  it('status with one changeset without front matter', async () => {
    const repo = await createRepoWithChangeset('a.md', NO_FRONT_MATTER);

    const result = await repo.run(['status']);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Encountered 1 problem(s) while validating changeset in .versionflow/stable/a.md:
        1. Invalid changeset file format. Expected a markdown file with a YAML front matter

      ",
        "stdout": "",
      }
    `);
  });

  it('status with one changeset with bumpType huge', async () => {
    const repo = await createRepoWithChangeset('b.md', HUGE_BUMP);

    const result = await repo.run(['status']);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Encountered 1 problem(s) while validating changeset in .versionflow/stable/b.md:
        1. Must be one of the following: "patch", "minor", "major" at bumpType

      ",
        "stdout": "",
      }
    `);
  });

  it('version with one changeset without front matter leaves the repo untouched', async () => {
    const repo = await createRepoWithChangeset('a.md', NO_FRONT_MATTER);
    const before = await repo.snapshot();

    const result = await repo.run(['version']);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Encountered 1 problem(s) while validating changeset in .versionflow/stable/a.md:
        1. Invalid changeset file format. Expected a markdown file with a YAML front matter

      ",
        "stdout": "",
      }
    `);
    expect(await repo.snapshot()).toEqual(before);
  });

  it('status with sameVersionPackages app and ui at 1.0.0 and 2.0.0', async () => {
    const repo = await createDriftedRepo();

    const result = await repo.run(['status']);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Encountered 1 problem(s) while checking linked package versions in .versionflow/config.json:
        1. Packages linked by "sameVersionPackages" must be on the same version before a release:
          releaseFlows.stable.sameVersionPackages.0
            @vf-<scope>/app  1.0.0
            @vf-<scope>/ui  2.0.0

      ",
        "stdout": "",
      }
    `);
  });

  it('status with sameVersionPackages naming a package not in the workspace', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' } },
      flows: {
        stable: {
          type: 'stable',
          include: ['app', 'ghost'],
          releaseBranch: 'main',
          sameVersionPackages: [['app', 'ghost']],
        },
      },
      branch: 'main',
    });

    const result = await repo.run(['status']);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Encountered 1 problem(s) while checking release flow packages in .versionflow/config.json:
        1. Package "@vf-<scope>/ghost" does not exist in the workspace. at releaseFlows.stable.include.1

      ",
        "stdout": "",
      }
    `);
  });

  it('status --json with drifted sameVersionPackages', async () => {
    const repo = await createDriftedRepo();

    const result = await repo.run(['status', '--json']);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Encountered 1 problem(s) while checking linked package versions in .versionflow/config.json:
        1. Packages linked by "sameVersionPackages" must be on the same version before a release:
          releaseFlows.stable.sameVersionPackages.0
            @vf-<scope>/app  1.0.0
            @vf-<scope>/ui  2.0.0

      ",
        "stdout": "",
      }
    `);
  });

  // One invalid file per flow: groups follow the config's flow order ("web"
  // before "core", deliberately not alphabetical), not file-name order.
  it('status with flows web and core, each with one changeset without front matter', async () => {
    const repo = await createRepo({
      packages: PACKAGES,
      flows: {
        web: { type: 'stable', include: ['app'], releaseBranch: 'main' },
        core: { type: 'stable', include: ['ui'], releaseBranch: 'main' },
      },
      branch: 'main',
    });
    for (const flow of ['web', 'core']) {
      const flowDir = path.join(repo.dir, '.versionflow', flow);
      await mkdir(flowDir, { recursive: true });
      await writeFile(path.join(flowDir, 'a.md'), NO_FRONT_MATTER);
    }

    const result = await repo.run(['status']);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Encountered 1 problem(s) while validating changeset in .versionflow/web/a.md:
        1. Invalid changeset file format. Expected a markdown file with a YAML front matter

      error  Encountered 1 problem(s) while validating changeset in .versionflow/core/a.md:
        1. Invalid changeset file format. Expected a markdown file with a YAML front matter

      ",
        "stdout": "",
      }
    `);
  });

  it('version with drifted sameVersionPackages and a minor changeset for app leaves the repo untouched', async () => {
    // createDriftedRepo()'s spec plus a changeset.
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' }, ui: { version: '2.0.0' } },
      flows: {
        stable: {
          type: 'stable',
          include: ['app', 'ui'],
          releaseBranch: 'main',
          sameVersionPackages: [['app', 'ui']],
        },
      },
      changesets: MINOR_CHANGESET,
      branch: 'main',
    });
    const before = await repo.snapshot();

    const result = await repo.run(['version']);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Encountered 1 problem(s) while checking linked package versions in .versionflow/config.json:
        1. Packages linked by "sameVersionPackages" must be on the same version before a release:
          releaseFlows.stable.sameVersionPackages.0
            @vf-<scope>/app  1.0.0
            @vf-<scope>/ui  2.0.0

      ",
        "stdout": "",
      }
    `);
    expect(await repo.snapshot()).toEqual(before);
  });

  // One group, problems in config flow order ("web" before "core",
  // deliberately not alphabetical).
  it('status with a drifted batch in flow web and a missing linked package in flow core', async () => {
    const repo = await createRepo({
      packages: {
        app: { version: '1.0.0' },
        ui: { version: '2.0.0' },
        lib: { version: '1.0.0' },
      },
      flows: {
        web: {
          type: 'stable',
          include: ['app', 'ui'],
          releaseBranch: 'main',
          sameVersionPackages: [['app', 'ui']],
        },
        core: {
          type: 'stable',
          include: ['lib', 'ghost'],
          releaseBranch: 'main',
          sameVersionPackages: [['lib', 'ghost']],
        },
      },
      branch: 'main',
    });

    const result = await repo.run(['status']);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Encountered 1 problem(s) while checking release flow packages in .versionflow/config.json:
        1. Package "@vf-<scope>/ghost" does not exist in the workspace. at releaseFlows.core.include.1

      ",
        "stdout": "",
      }
    `);
  });

  // Only b.md has problems, so the output does not depend on the order the
  // changesets are read in.
  it('version with a minor changeset for app and a changeset without front matter leaves the repo untouched', async () => {
    const repo = await createRepo({
      packages: PACKAGES,
      flows: STABLE_FLOW,
      changesets: MINOR_CHANGESET,
      branch: 'main',
    });
    await writeFile(
      path.join(repo.dir, '.versionflow/stable/b.md'),
      NO_FRONT_MATTER,
    );
    const before = await repo.snapshot();

    const result = await repo.run(['version']);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Encountered 1 problem(s) while validating changeset in .versionflow/stable/b.md:
        1. Invalid changeset file format. Expected a markdown file with a YAML front matter

      ",
        "stdout": "",
      }
    `);
    expect(await repo.snapshot()).toEqual(before);
  });
});

// a.md is released in stage next, so on that stage only b.md is pending and
// the output does not depend on the order the changesets are read in.
describe('the stage the branch selects', () => {
  function createStageRepo() {
    return createRepo({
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
          {
            bumpType: 'patch',
            packages: ['app'],
            changelogCategoryLabel: 'Fixes',
            body: 'Fix a bug',
          },
        ],
      },
      flowStates: {
        next: { stages: { next: { releasedChangesets: ['a.md'] } } },
      },
      branch: 'main',
    });
  }

  it('status --branch next on main, a.md released in stage next', async () => {
    const repo = await createStageRepo();

    const result = await repo.run(['status', '--branch', 'next']);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 0,
        "stderr": "",
        "stdout": "Previewing as branch "next".
      Release preview — nothing has been written. Run "versionflow version" to apply it.

      next (prerelease: next)
        Packages
          @vf-<scope>/app  1.0.0 → 1.1.0-next.0
        Changesets
          Fix a bug  b.md

      ",
      }
    `);
  });

  it('status --branch next --json on main, a.md released in stage next', async () => {
    const repo = await createStageRepo();

    const result = await repo.run(['status', '--branch', 'next', '--json']);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 0,
        "stderr": "",
        "stdout": "{
        "hasReleases": true,
        "branch": "next",
        "flows": [
          {
            "name": "next",
            "type": "prerelease",
            "stage": "next",
            "prereleaseTag": "next",
            "pendingChangesets": [
              {
                "file": ".versionflow/next/b.md",
                "packages": [
                  "@vf-<scope>/app"
                ],
                "bumpType": "patch",
                "changelogCategoryLabel": "Fixes",
                "excludeFromChangelog": false,
                "message": "Fix a bug"
              }
            ],
            "packagesToRelease": [
              {
                "name": "@vf-<scope>/app",
                "currentVersion": "1.0.0",
                "newVersion": "1.1.0-next.0",
                "bumpType": "patch",
                "reasons": [
                  "changeset"
                ],
                "changesetFiles": [
                  ".versionflow/next/b.md"
                ]
              }
            ]
          }
        ]
      }
      ",
      }
    `);
  });

  it('status --branch next on main, a.md released in stage next and without front matter: a released changeset is not read', async () => {
    const repo = await createStageRepo();
    await writeFile(
      path.join(repo.dir, '.versionflow/next/a.md'),
      NO_FRONT_MATTER,
    );

    const result = await repo.run(['status', '--branch', 'next']);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 0,
        "stderr": "",
        "stdout": "Previewing as branch "next".
      Release preview — nothing has been written. Run "versionflow version" to apply it.

      next (prerelease: next)
        Packages
          @vf-<scope>/app  1.0.0 → 1.1.0-next.0
        Changesets
          Fix a bug  b.md

      ",
      }
    `);
  });
});
