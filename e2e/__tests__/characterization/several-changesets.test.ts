import { describe, expect, it } from 'vitest';

import type { FixtureSpec } from '@versionflow/test-fixtures/fixture';
import { createRepo } from '@versionflow/test-fixtures/repo';

import { diffSnapshots } from '../../src/diff-snapshots.js';
import { normalizeScope } from '../../src/normalize-scope.js';
import { runNormalized } from '../../src/run-normalized.js';
import type { FlowFiles } from '../../src/write-flow-files.js';
import { writeFlowFiles } from '../../src/write-flow-files.js';

// Several changesets in one flow. The files are written in the order c.md,
// a.md, b.md, so neither creation order nor the file system's listing order
// lines up with file-name order; every output below follows file-name order.
type Repo = Awaited<ReturnType<typeof createRepo>>;

const noFrontMatter = () => 'no front matter';
const hugeBump = () => '---\nbumpType: huge\npackages: [app]\n---\n\nBroken\n';
const ghostPackage = () =>
  '---\nbumpType: minor\nchangelogCategoryLabel: Feature\npackages:\n  - ghost\n---\n\nBroken\n';

function changeset(
  bumpType: 'patch' | 'minor',
  changelogCategoryLabel: string,
  shortNames: string[],
  message: string,
) {
  return (repo: Repo) =>
    [
      '---',
      `bumpType: ${bumpType}`,
      `changelogCategoryLabel: ${changelogCategoryLabel}`,
      'packages:',
      ...shortNames.map((name) => `  - '${repo.packageName(name)}'`),
      '---',
      '',
      message,
      '',
    ].join('\n');
}

const INVALID_FILES: FlowFiles = {
  'c.md': noFrontMatter,
  'a.md': hugeBump,
  'b.md': ghostPackage,
};

// app pins ui and lib exactly, so their bumps add "Dependency updates" to
// app's changelog, one line per dependency.
const VALID_FILES: FlowFiles = {
  'c.md': changeset('patch', 'Bug fix', ['app', 'lib'], 'Fix a crash'),
  'a.md': changeset('minor', 'Feature', ['app'], 'Add a feature'),
  'b.md': changeset('minor', 'Feature', ['app', 'ui'], 'Add a shared feature'),
};

const PACKAGES: FixtureSpec['packages'] = {
  app: { version: '1.0.0', deps: { ui: '1.0.0', lib: '1.0.0' } },
  ui: { version: '1.0.0' },
  lib: { version: '1.0.0' },
};

const STABLE_FLOW: FixtureSpec['flows'] = {
  stable: {
    type: 'stable',
    include: ['app', 'ui', 'lib'],
    releaseBranch: 'main',
  },
};

const PRERELEASE_FLOW: FixtureSpec['flows'] = {
  next: {
    type: 'prerelease',
    include: ['app', 'ui', 'lib'],
    stableReleaseBranch: 'main',
    prereleaseStages: { next: { tag: 'next', releaseBranch: 'next' } },
  },
};

/** A repo whose `.versionflow/<flow>` holds `files`, written in key order. */
async function createRepoWithFiles(
  spec: Pick<FixtureSpec, 'flows' | 'branch'>,
  flow: string,
  files: FlowFiles,
): Promise<Repo> {
  const repo = await createRepo({ packages: PACKAGES, ...spec });
  await writeFlowFiles(repo, flow, files);
  return repo;
}

/** Runs `version`; returns its result and the files it wrote and removed. */
async function runVersion(repo: Repo) {
  const before = await repo.snapshot();
  const result = await runNormalized(repo, ['version']);
  const { written, removed } = diffSnapshots(before, await repo.snapshot());

  return {
    ...result,
    written: Object.fromEntries(
      Object.entries(written).map(([file, content]) => [
        file,
        normalizeScope(content),
      ]),
    ),
    removed,
  };
}

describe('several changesets in one flow', () => {
  it('status with three invalid changesets: problems in file-name order', async () => {
    const repo = await createRepoWithFiles(
      { flows: STABLE_FLOW, branch: 'main' },
      'stable',
      INVALID_FILES,
    );

    expect(await runNormalized(repo, ['status'])).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Encountered 1 problem(s) while validating changeset in .versionflow/stable/a.md:
        1. Must be one of the following: "patch", "minor", "major" at bumpType

      error  Encountered 1 problem(s) while validating changeset in .versionflow/stable/b.md:
        1. Package "ghost" does not exist in the workspace. at packages

      error  Encountered 1 problem(s) while validating changeset in .versionflow/stable/c.md:
        1. Invalid changeset file format. Expected a markdown file with a YAML front matter

      ",
        "stdout": "",
      }
    `);
  });

  it('version with three invalid changesets: problems in file-name order, nothing written', async () => {
    const repo = await createRepoWithFiles(
      { flows: STABLE_FLOW, branch: 'main' },
      'stable',
      INVALID_FILES,
    );

    expect(await runVersion(repo)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "removed": [],
        "stderr": "error  Encountered 1 problem(s) while validating changeset in .versionflow/stable/a.md:
        1. Must be one of the following: "patch", "minor", "major" at bumpType

      error  Encountered 1 problem(s) while validating changeset in .versionflow/stable/b.md:
        1. Package "ghost" does not exist in the workspace. at packages

      error  Encountered 1 problem(s) while validating changeset in .versionflow/stable/c.md:
        1. Invalid changeset file format. Expected a markdown file with a YAML front matter

      ",
        "stdout": "",
        "written": {},
      }
    `);
  });

  it('status with three valid changesets in a stable flow', async () => {
    const repo = await createRepoWithFiles(
      { flows: STABLE_FLOW, branch: 'main' },
      'stable',
      VALID_FILES,
    );

    expect(await runNormalized(repo, ['status'])).toMatchInlineSnapshot(`
      {
        "exitCode": 0,
        "stderr": "",
        "stdout": "Release preview — nothing has been written. Run "versionflow version" to apply it.

      stable (stable)
        Packages
          @vf-<scope>/app  1.0.0 → 1.1.0
          @vf-<scope>/ui  1.0.0 → 1.1.0
          @vf-<scope>/lib  1.0.0 → 1.0.1
        Changesets
          Add a feature  a.md
          Add a shared feature  b.md
          Fix a crash  c.md
        Removed changesets
          a.md
          b.md
          c.md

      ",
      }
    `);
  });

  it('version with three valid changesets in a stable flow: CHANGELOG.md entries and removed changesets', async () => {
    const repo = await createRepoWithFiles(
      { flows: STABLE_FLOW, branch: 'main' },
      'stable',
      VALID_FILES,
    );

    expect(await runVersion(repo)).toMatchInlineSnapshot(`
      {
        "exitCode": 0,
        "removed": [
          ".versionflow/stable/a.md",
          ".versionflow/stable/b.md",
          ".versionflow/stable/c.md",
        ],
        "stderr": "",
        "stdout": "stable (stable)
        Packages
          @vf-<scope>/app  1.0.0 → 1.1.0
          @vf-<scope>/ui  1.0.0 → 1.1.0
          @vf-<scope>/lib  1.0.0 → 1.0.1
        Changesets
          Add a feature  a.md
          Add a shared feature  b.md
          Fix a crash  c.md
        Removed changesets
          a.md
          b.md
          c.md

      ",
        "written": {
          "packages/app/CHANGELOG.md": "# @vf-<scope>/app

      ## 1.1.0

      ### Feature

      - Add a feature
      - Add a shared feature

      ### Bug fix

      - Fix a crash

      ### Dependency updates

      - @vf-<scope>/ui@1.1.0
      - @vf-<scope>/lib@1.0.1
      ",
          "packages/app/package.json": "{
        "name": "@vf-<scope>/app",
        "version": "1.1.0",
        "dependencies": {
          "@vf-<scope>/ui": "1.1.0",
          "@vf-<scope>/lib": "1.0.1"
        },
        "publishConfig": {
          "access": "public"
        }
      }
      ",
          "packages/lib/CHANGELOG.md": "# @vf-<scope>/lib

      ## 1.0.1

      ### Bug fix

      - Fix a crash
      ",
          "packages/lib/package.json": "{
        "name": "@vf-<scope>/lib",
        "version": "1.0.1",
        "publishConfig": {
          "access": "public"
        }
      }
      ",
          "packages/ui/CHANGELOG.md": "# @vf-<scope>/ui

      ## 1.1.0

      ### Feature

      - Add a shared feature
      ",
          "packages/ui/package.json": "{
        "name": "@vf-<scope>/ui",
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

  it('version with three valid changesets in prerelease stage next: CHANGELOG.md entries and the flow state', async () => {
    const repo = await createRepoWithFiles(
      { flows: PRERELEASE_FLOW, branch: 'next' },
      'next',
      VALID_FILES,
    );

    expect(await runVersion(repo)).toMatchInlineSnapshot(`
      {
        "exitCode": 0,
        "removed": [],
        "stderr": "",
        "stdout": "next (prerelease: next)
        Packages
          @vf-<scope>/app  1.0.0 → 1.1.0-next.0
          @vf-<scope>/ui  1.0.0 → 1.1.0-next.0
          @vf-<scope>/lib  1.0.0 → 1.1.0-next.0
        Changesets
          Add a feature  a.md
          Add a shared feature  b.md
          Fix a crash  c.md

      ",
        "written": {
          ".versionflow/next/state.json": "{
        "stages": {
          "next": {
            "releasedChangesets": [
              "a.md",
              "b.md",
              "c.md"
            ]
          }
        }
      }
      ",
          "packages/app/CHANGELOG.md": "# @vf-<scope>/app

      ## 1.1.0-next.0

      ### Feature

      - Add a feature
      - Add a shared feature

      ### Bug fix

      - Fix a crash

      ### Dependency updates

      - @vf-<scope>/ui@1.1.0-next.0
      - @vf-<scope>/lib@1.1.0-next.0
      ",
          "packages/app/package.json": "{
        "name": "@vf-<scope>/app",
        "version": "1.1.0-next.0",
        "dependencies": {
          "@vf-<scope>/ui": "1.1.0-next.0",
          "@vf-<scope>/lib": "1.1.0-next.0"
        },
        "publishConfig": {
          "access": "public"
        }
      }
      ",
          "packages/lib/CHANGELOG.md": "# @vf-<scope>/lib

      ## 1.1.0-next.0

      ### Bug fix

      - Fix a crash
      ",
          "packages/lib/package.json": "{
        "name": "@vf-<scope>/lib",
        "version": "1.1.0-next.0",
        "publishConfig": {
          "access": "public"
        }
      }
      ",
          "packages/ui/CHANGELOG.md": "# @vf-<scope>/ui

      ## 1.1.0-next.0

      ### Feature

      - Add a shared feature
      ",
          "packages/ui/package.json": "{
        "name": "@vf-<scope>/ui",
        "version": "1.1.0-next.0",
        "publishConfig": {
          "access": "public"
        }
      }
      ",
        },
      }
    `);
  });
});
