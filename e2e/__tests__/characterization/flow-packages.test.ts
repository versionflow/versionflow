import { readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import type { CliResult } from '@versionflow/test-fixtures/cli';
import type { FixtureSpec } from '@versionflow/test-fixtures/fixture';
import type { Repo } from '@versionflow/test-fixtures/repo';
import { createRepo } from '@versionflow/test-fixtures/repo';

import { diffSnapshots } from '../../src/diff-snapshots.js';
import { runNormalized } from '../../src/run-normalized.js';

// A flow's `include` names a package the workspace does not have. Every state
// starts from `app` and `ui` at 1.0.0, one flow `stable` on `main` and one
// pending patch changeset for `app` (a.md), and differs in one way:
//
// - a: `include` is [app, ghost, ui]; ghost does not exist.
// - a2: as a, with ghost listed first.
// - b1: `pnpm-workspace.yaml` deleted, so neither app nor ui is in the workspace.
// - b2: the workspace glob narrowed to `packages/app`; ui is on disk only.
// - c: ui's package.json renamed to `ui-kit`; the config still says ui.
// - e1: as a, plus `sameVersionPackages: [[app, ghost]]`.
// - e3: a second flow `legacy` on `main` whose only package is ghost.
//
// The packages are public and the registry is the fixture's unreachable one,
// so a `publish` that queries the registry fails on the first query. The
// package manager's own text for that failure carries machine paths and
// timestamps and is replaced. `publish` with no workspace manifest (b1) is
// pinned in publish.test.ts.

const PATCH_CHANGESET: NonNullable<FixtureSpec['changesets']> = {
  stable: [
    { bumpType: 'patch', packages: ['app'], changelogCategoryLabel: 'Fixed' },
  ],
};

function baseSpec(include: string[]): FixtureSpec {
  return {
    packages: { app: { version: '1.0.0' }, ui: { version: '1.0.0' } },
    flows: { stable: { type: 'stable', include, releaseBranch: 'main' } },
    changesets: PATCH_CHANGESET,
    branch: 'main',
  };
}

const states: Record<string, () => Promise<Repo>> = {
  a: () => createRepo(baseSpec(['app', 'ghost', 'ui'])),
  a2: () => createRepo(baseSpec(['ghost', 'app', 'ui'])),
  b1: async () => {
    const repo = await createRepo(baseSpec(['app', 'ui']));
    await rm(path.join(repo.dir, 'pnpm-workspace.yaml'));
    await repo.git(['commit', '-qam', 'no pnpm workspace']);
    return repo;
  },
  b2: async () => {
    const repo = await createRepo(baseSpec(['app', 'ui']));
    await writeFile(
      path.join(repo.dir, 'pnpm-workspace.yaml'),
      'packages:\n  - packages/app\n',
    );
    await repo.git(['commit', '-qam', 'narrow the workspace']);
    return repo;
  },
  c: async () => {
    const repo = await createRepo(baseSpec(['app', 'ui']));
    const file = path.join(repo.dir, 'packages/ui/package.json');
    const manifest = JSON.parse(await readFile(file, 'utf-8')) as Record<
      string,
      unknown
    >;
    manifest['name'] = `${repo.packageName('ui')}-kit`;
    await writeFile(file, `${JSON.stringify(manifest, null, 2)}\n`);
    await repo.git(['commit', '-qam', 'rename ui']);
    return repo;
  },
  e1: () => {
    const spec = baseSpec(['app', 'ghost', 'ui']);
    return createRepo({
      ...spec,
      flows: {
        stable: {
          type: 'stable',
          include: ['app', 'ghost', 'ui'],
          releaseBranch: 'main',
          sameVersionPackages: [['app', 'ghost']],
        },
      },
    });
  },
  e3: () => {
    const spec = baseSpec(['app', 'ui']);
    return createRepo({
      ...spec,
      flows: {
        stable: {
          type: 'stable',
          include: ['app', 'ui'],
          releaseBranch: 'main',
        },
        legacy: { type: 'stable', include: ['ghost'], releaseBranch: 'main' },
      },
    });
  },
};

async function createState(name: string): Promise<Repo> {
  const create = states[name];
  if (create === undefined) throw new Error(`unknown state ${name}`);
  return create();
}

/** Replaces the package manager's own text after a failed registry query. */
function redactRegistryFailure(result: CliResult): CliResult {
  return {
    ...result,
    stderr: result.stderr.replace(
      /(Failed to query published versions for "[^"]+": )[\s\S]*\n$/,
      '$1<package manager error>\n',
    ),
  };
}

async function run(repo: Repo, args: string[]): Promise<CliResult> {
  return redactRegistryFailure(await runNormalized(repo, args));
}

/**
 * Runs the read-only commands, checks they wrote nothing, then runs `version`
 * and lists what it wrote.
 */
async function runEveryCommand(
  repo: Repo,
  options: { publish: boolean },
): Promise<Record<string, CliResult | string[]>> {
  const before = await repo.snapshot();
  const results: Record<string, CliResult | string[]> = {};
  for (const args of [
    ['status'],
    ['status', '--json'],
    ['validate'],
    ['validate', '--json'],
    ...(options.publish ? [['publish', '--yes', '--dry-run']] : []),
  ]) {
    results[args.join(' ')] = await run(repo, args);
  }
  expect(await repo.snapshot()).toEqual(before);
  results['version'] = await run(repo, ['version']);
  const { written, removed } = diffSnapshots(before, await repo.snapshot());
  results['version: changed paths'] = [
    ...Object.keys(written),
    ...removed,
  ].sort();
  return results;
}

describe('a flow that includes a package missing from the workspace', () => {
  it('state a', async () => {
    const repo = await createState('a');
    expect(await runEveryCommand(repo, { publish: true }))
      .toMatchInlineSnapshot(`
        {
          "publish --yes --dry-run": {
            "exitCode": 1,
            "stderr": "error  Encountered 1 problem(s) while checking release flow packages in .versionflow/config.json:
          1. Package "@vf-<scope>/ghost" does not exist in the workspace. at releaseFlows.stable.include.1

        ",
            "stdout": "",
          },
          "status": {
            "exitCode": 1,
            "stderr": "error  Encountered 1 problem(s) while checking release flow packages in .versionflow/config.json:
          1. Package "@vf-<scope>/ghost" does not exist in the workspace. at releaseFlows.stable.include.1

        ",
            "stdout": "",
          },
          "status --json": {
            "exitCode": 1,
            "stderr": "error  Encountered 1 problem(s) while checking release flow packages in .versionflow/config.json:
          1. Package "@vf-<scope>/ghost" does not exist in the workspace. at releaseFlows.stable.include.1

        ",
            "stdout": "",
          },
          "validate": {
            "exitCode": 1,
            "stderr": "error  Encountered 1 problem(s) while checking release flow packages in .versionflow/config.json:
          1. Package "@vf-<scope>/ghost" does not exist in the workspace. at releaseFlows.stable.include.1

        ",
            "stdout": "",
          },
          "validate --json": {
            "exitCode": 1,
            "stderr": "",
            "stdout": "{
          "valid": false,
          "problems": [
            {
              "file": ".versionflow/config.json",
              "message": "Package \\"@vf-<scope>/ghost\\" does not exist in the workspace.",
              "path": "releaseFlows.stable.include.1"
            }
          ]
        }
        ",
          },
          "version": {
            "exitCode": 1,
            "stderr": "error  Encountered 1 problem(s) while checking release flow packages in .versionflow/config.json:
          1. Package "@vf-<scope>/ghost" does not exist in the workspace. at releaseFlows.stable.include.1

        ",
            "stdout": "",
          },
          "version: changed paths": [],
        }
      `);
  });

  it('state a2', async () => {
    const repo = await createState('a2');
    expect(await runEveryCommand(repo, { publish: true }))
      .toMatchInlineSnapshot(`
        {
          "publish --yes --dry-run": {
            "exitCode": 1,
            "stderr": "error  Encountered 1 problem(s) while checking release flow packages in .versionflow/config.json:
          1. Package "@vf-<scope>/ghost" does not exist in the workspace. at releaseFlows.stable.include.0

        ",
            "stdout": "",
          },
          "status": {
            "exitCode": 1,
            "stderr": "error  Encountered 1 problem(s) while checking release flow packages in .versionflow/config.json:
          1. Package "@vf-<scope>/ghost" does not exist in the workspace. at releaseFlows.stable.include.0

        ",
            "stdout": "",
          },
          "status --json": {
            "exitCode": 1,
            "stderr": "error  Encountered 1 problem(s) while checking release flow packages in .versionflow/config.json:
          1. Package "@vf-<scope>/ghost" does not exist in the workspace. at releaseFlows.stable.include.0

        ",
            "stdout": "",
          },
          "validate": {
            "exitCode": 1,
            "stderr": "error  Encountered 1 problem(s) while checking release flow packages in .versionflow/config.json:
          1. Package "@vf-<scope>/ghost" does not exist in the workspace. at releaseFlows.stable.include.0

        ",
            "stdout": "",
          },
          "validate --json": {
            "exitCode": 1,
            "stderr": "",
            "stdout": "{
          "valid": false,
          "problems": [
            {
              "file": ".versionflow/config.json",
              "message": "Package \\"@vf-<scope>/ghost\\" does not exist in the workspace.",
              "path": "releaseFlows.stable.include.0"
            }
          ]
        }
        ",
          },
          "version": {
            "exitCode": 1,
            "stderr": "error  Encountered 1 problem(s) while checking release flow packages in .versionflow/config.json:
          1. Package "@vf-<scope>/ghost" does not exist in the workspace. at releaseFlows.stable.include.0

        ",
            "stdout": "",
          },
          "version: changed paths": [],
        }
      `);
  });

  it('state b1', async () => {
    const repo = await createState('b1');
    expect(await runEveryCommand(repo, { publish: false }))
      .toMatchInlineSnapshot(`
        {
          "status": {
            "exitCode": 1,
            "stderr": "error  Encountered 2 problem(s) while checking release flow packages in .versionflow/config.json:
          1. Package "@vf-<scope>/app" does not exist in the workspace. at releaseFlows.stable.include.0
          2. Package "@vf-<scope>/ui" does not exist in the workspace. at releaseFlows.stable.include.1

        ",
            "stdout": "",
          },
          "status --json": {
            "exitCode": 1,
            "stderr": "error  Encountered 2 problem(s) while checking release flow packages in .versionflow/config.json:
          1. Package "@vf-<scope>/app" does not exist in the workspace. at releaseFlows.stable.include.0
          2. Package "@vf-<scope>/ui" does not exist in the workspace. at releaseFlows.stable.include.1

        ",
            "stdout": "",
          },
          "validate": {
            "exitCode": 1,
            "stderr": "error  Encountered 2 problem(s) while checking release flow packages in .versionflow/config.json:
          1. Package "@vf-<scope>/app" does not exist in the workspace. at releaseFlows.stable.include.0
          2. Package "@vf-<scope>/ui" does not exist in the workspace. at releaseFlows.stable.include.1

        error  Encountered 1 problem(s) while validating changeset in .versionflow/stable/a.md:
          1. Package "@vf-<scope>/app" does not exist in the workspace. at packages

        ",
            "stdout": "",
          },
          "validate --json": {
            "exitCode": 1,
            "stderr": "",
            "stdout": "{
          "valid": false,
          "problems": [
            {
              "file": ".versionflow/config.json",
              "message": "Package \\"@vf-<scope>/app\\" does not exist in the workspace.",
              "path": "releaseFlows.stable.include.0"
            },
            {
              "file": ".versionflow/config.json",
              "message": "Package \\"@vf-<scope>/ui\\" does not exist in the workspace.",
              "path": "releaseFlows.stable.include.1"
            },
            {
              "file": ".versionflow/stable/a.md",
              "message": "Package \\"@vf-<scope>/app\\" does not exist in the workspace.",
              "path": "packages"
            }
          ]
        }
        ",
          },
          "version": {
            "exitCode": 1,
            "stderr": "error  Encountered 2 problem(s) while checking release flow packages in .versionflow/config.json:
          1. Package "@vf-<scope>/app" does not exist in the workspace. at releaseFlows.stable.include.0
          2. Package "@vf-<scope>/ui" does not exist in the workspace. at releaseFlows.stable.include.1

        ",
            "stdout": "",
          },
          "version: changed paths": [],
        }
      `);
  });

  it('state b2', async () => {
    const repo = await createState('b2');
    expect(await runEveryCommand(repo, { publish: true }))
      .toMatchInlineSnapshot(`
        {
          "publish --yes --dry-run": {
            "exitCode": 1,
            "stderr": "error  Encountered 1 problem(s) while checking release flow packages in .versionflow/config.json:
          1. Package "@vf-<scope>/ui" does not exist in the workspace. at releaseFlows.stable.include.1

        ",
            "stdout": "",
          },
          "status": {
            "exitCode": 1,
            "stderr": "error  Encountered 1 problem(s) while checking release flow packages in .versionflow/config.json:
          1. Package "@vf-<scope>/ui" does not exist in the workspace. at releaseFlows.stable.include.1

        ",
            "stdout": "",
          },
          "status --json": {
            "exitCode": 1,
            "stderr": "error  Encountered 1 problem(s) while checking release flow packages in .versionflow/config.json:
          1. Package "@vf-<scope>/ui" does not exist in the workspace. at releaseFlows.stable.include.1

        ",
            "stdout": "",
          },
          "validate": {
            "exitCode": 1,
            "stderr": "error  Encountered 1 problem(s) while checking release flow packages in .versionflow/config.json:
          1. Package "@vf-<scope>/ui" does not exist in the workspace. at releaseFlows.stable.include.1

        ",
            "stdout": "",
          },
          "validate --json": {
            "exitCode": 1,
            "stderr": "",
            "stdout": "{
          "valid": false,
          "problems": [
            {
              "file": ".versionflow/config.json",
              "message": "Package \\"@vf-<scope>/ui\\" does not exist in the workspace.",
              "path": "releaseFlows.stable.include.1"
            }
          ]
        }
        ",
          },
          "version": {
            "exitCode": 1,
            "stderr": "error  Encountered 1 problem(s) while checking release flow packages in .versionflow/config.json:
          1. Package "@vf-<scope>/ui" does not exist in the workspace. at releaseFlows.stable.include.1

        ",
            "stdout": "",
          },
          "version: changed paths": [],
        }
      `);
  });

  it('state c', async () => {
    const repo = await createState('c');
    expect(await runEveryCommand(repo, { publish: true }))
      .toMatchInlineSnapshot(`
        {
          "publish --yes --dry-run": {
            "exitCode": 1,
            "stderr": "error  Encountered 1 problem(s) while checking release flow packages in .versionflow/config.json:
          1. Package "@vf-<scope>/ui" does not exist in the workspace. at releaseFlows.stable.include.1

        ",
            "stdout": "",
          },
          "status": {
            "exitCode": 1,
            "stderr": "error  Encountered 1 problem(s) while checking release flow packages in .versionflow/config.json:
          1. Package "@vf-<scope>/ui" does not exist in the workspace. at releaseFlows.stable.include.1

        ",
            "stdout": "",
          },
          "status --json": {
            "exitCode": 1,
            "stderr": "error  Encountered 1 problem(s) while checking release flow packages in .versionflow/config.json:
          1. Package "@vf-<scope>/ui" does not exist in the workspace. at releaseFlows.stable.include.1

        ",
            "stdout": "",
          },
          "validate": {
            "exitCode": 1,
            "stderr": "error  Encountered 1 problem(s) while checking release flow packages in .versionflow/config.json:
          1. Package "@vf-<scope>/ui" does not exist in the workspace. at releaseFlows.stable.include.1

        ",
            "stdout": "",
          },
          "validate --json": {
            "exitCode": 1,
            "stderr": "",
            "stdout": "{
          "valid": false,
          "problems": [
            {
              "file": ".versionflow/config.json",
              "message": "Package \\"@vf-<scope>/ui\\" does not exist in the workspace.",
              "path": "releaseFlows.stable.include.1"
            }
          ]
        }
        ",
          },
          "version": {
            "exitCode": 1,
            "stderr": "error  Encountered 1 problem(s) while checking release flow packages in .versionflow/config.json:
          1. Package "@vf-<scope>/ui" does not exist in the workspace. at releaseFlows.stable.include.1

        ",
            "stdout": "",
          },
          "version: changed paths": [],
        }
      `);
  });

  it('state e1', async () => {
    const repo = await createState('e1');
    expect(await runEveryCommand(repo, { publish: true }))
      .toMatchInlineSnapshot(`
        {
          "publish --yes --dry-run": {
            "exitCode": 1,
            "stderr": "error  Encountered 1 problem(s) while checking release flow packages in .versionflow/config.json:
          1. Package "@vf-<scope>/ghost" does not exist in the workspace. at releaseFlows.stable.include.1

        ",
            "stdout": "",
          },
          "status": {
            "exitCode": 1,
            "stderr": "error  Encountered 1 problem(s) while checking release flow packages in .versionflow/config.json:
          1. Package "@vf-<scope>/ghost" does not exist in the workspace. at releaseFlows.stable.include.1

        ",
            "stdout": "",
          },
          "status --json": {
            "exitCode": 1,
            "stderr": "error  Encountered 1 problem(s) while checking release flow packages in .versionflow/config.json:
          1. Package "@vf-<scope>/ghost" does not exist in the workspace. at releaseFlows.stable.include.1

        ",
            "stdout": "",
          },
          "validate": {
            "exitCode": 1,
            "stderr": "error  Encountered 1 problem(s) while checking release flow packages in .versionflow/config.json:
          1. Package "@vf-<scope>/ghost" does not exist in the workspace. at releaseFlows.stable.include.1

        ",
            "stdout": "",
          },
          "validate --json": {
            "exitCode": 1,
            "stderr": "",
            "stdout": "{
          "valid": false,
          "problems": [
            {
              "file": ".versionflow/config.json",
              "message": "Package \\"@vf-<scope>/ghost\\" does not exist in the workspace.",
              "path": "releaseFlows.stable.include.1"
            }
          ]
        }
        ",
          },
          "version": {
            "exitCode": 1,
            "stderr": "error  Encountered 1 problem(s) while checking release flow packages in .versionflow/config.json:
          1. Package "@vf-<scope>/ghost" does not exist in the workspace. at releaseFlows.stable.include.1

        ",
            "stdout": "",
          },
          "version: changed paths": [],
        }
      `);
  });

  it('state e3', async () => {
    const repo = await createState('e3');
    expect(await runEveryCommand(repo, { publish: true }))
      .toMatchInlineSnapshot(`
        {
          "publish --yes --dry-run": {
            "exitCode": 1,
            "stderr": "error  Encountered 1 problem(s) while checking release flow packages in .versionflow/config.json:
          1. Package "@vf-<scope>/ghost" does not exist in the workspace. at releaseFlows.legacy.include.0

        ",
            "stdout": "",
          },
          "status": {
            "exitCode": 1,
            "stderr": "error  Encountered 1 problem(s) while checking release flow packages in .versionflow/config.json:
          1. Package "@vf-<scope>/ghost" does not exist in the workspace. at releaseFlows.legacy.include.0

        ",
            "stdout": "",
          },
          "status --json": {
            "exitCode": 1,
            "stderr": "error  Encountered 1 problem(s) while checking release flow packages in .versionflow/config.json:
          1. Package "@vf-<scope>/ghost" does not exist in the workspace. at releaseFlows.legacy.include.0

        ",
            "stdout": "",
          },
          "validate": {
            "exitCode": 1,
            "stderr": "error  Encountered 1 problem(s) while checking release flow packages in .versionflow/config.json:
          1. Package "@vf-<scope>/ghost" does not exist in the workspace. at releaseFlows.legacy.include.0

        ",
            "stdout": "",
          },
          "validate --json": {
            "exitCode": 1,
            "stderr": "",
            "stdout": "{
          "valid": false,
          "problems": [
            {
              "file": ".versionflow/config.json",
              "message": "Package \\"@vf-<scope>/ghost\\" does not exist in the workspace.",
              "path": "releaseFlows.legacy.include.0"
            }
          ]
        }
        ",
          },
          "version": {
            "exitCode": 1,
            "stderr": "error  Encountered 1 problem(s) while checking release flow packages in .versionflow/config.json:
          1. Package "@vf-<scope>/ghost" does not exist in the workspace. at releaseFlows.legacy.include.0

        ",
            "stdout": "",
          },
          "version: changed paths": [],
        }
      `);
  });

  // `status`, `version` and `publish` check only the flows they run; `validate`
  // checks every flow. With `--flows stable` the ghost in `legacy` is not
  // reported, so `publish` goes on to query the registry.
  it('state e3 with --flows stable', async () => {
    const repo = await createState('e3');
    const results: Record<string, CliResult> = {};
    for (const args of [
      ['status', '--flows', 'stable'],
      ['publish', '--yes', '--dry-run', '--flows', 'stable'],
    ]) {
      results[args.join(' ')] = await run(repo, args);
    }
    expect(results).toMatchInlineSnapshot(`
      {
        "publish --yes --dry-run --flows stable": {
          "exitCode": 1,
          "stderr": "error  Publish failed: Failed to query published versions for "@vf-<scope>/app": <package manager error>
      ",
          "stdout": "",
        },
        "status --flows stable": {
          "exitCode": 0,
          "stderr": "",
          "stdout": "Release preview — nothing has been written. Run "versionflow version" to apply it.

      stable (stable)
        Packages
          @vf-<scope>/app  1.0.0 → 1.0.1
        Changesets
          a change  a.md
        Removed changesets
          a.md

      ",
        },
      }
    `);
  });
});
