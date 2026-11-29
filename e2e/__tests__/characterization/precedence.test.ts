import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import type { FixtureSpec } from '@versionflow/test-fixtures/fixture';
import { createRepo } from '@versionflow/test-fixtures/repo';

import { createDriftedRepo } from '../../src/create-drifted-repo.js';
import { createPrivateAppRepo } from '../../src/create-private-app-repo.js';
import { normalizeCliResult } from '../../src/normalize-cli-result.js';
import { setPackageManagerField } from '../../src/set-package-manager-field.js';

// Each scenario has two problems at once; the test name says which check wins.
// The orders pinned here: `version`/`status` check flows, then branch, then
// that every included package is in the workspace, then same-version batches,
// then changesets; `publish` checks `--yes`, then flows, then branch, then the
// package manager, then that every included package is in the workspace. A
// ghost package is one a flow's `include` names and the workspace lacks.

const PACKAGES: FixtureSpec['packages'] = {
  app: { version: '1.0.0' },
  ui: { version: '1.0.0' },
};

const STABLE_FLOW: FixtureSpec['flows'] = {
  stable: { type: 'stable', include: ['app', 'ui'], releaseBranch: 'main' },
};

function createGhostRepo(branch: string, spec: Partial<FixtureSpec> = {}) {
  return createRepo({
    packages: PACKAGES,
    flows: {
      stable: {
        type: 'stable',
        include: ['app', 'ghost', 'ui'],
        releaseBranch: 'main',
      },
    },
    branch,
    ...spec,
  });
}

function createPrivateAppGhostRepo(branch: string) {
  return createRepo({
    packages: { app: { version: '1.0.0', private: true } },
    flows: {
      stable: {
        type: 'stable',
        include: ['app', 'ghost'],
        releaseBranch: 'main',
      },
    },
    branch,
  });
}

async function runStatusAndVersion(
  repo: Awaited<ReturnType<typeof createRepo>>,
) {
  const before = await repo.snapshot();
  const status = normalizeCliResult(await repo.run(['status']), repo.dir);
  const version = normalizeCliResult(await repo.run(['version']), repo.dir);
  expect(await repo.snapshot()).toEqual(before);
  return { status, version };
}

describe('check precedence', () => {
  it('status --flows nope on feature/x: flows check wins over branch check', async () => {
    const repo = await createRepo({
      packages: PACKAGES,
      flows: STABLE_FLOW,
      branch: 'feature/x',
    });

    const result = await repo.run(['status', '--flows', 'nope']);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Invalid flows option. The following flow(s) are not defined in VersionFlow config: "nope"
      ",
        "stdout": "",
      }
    `);
  });

  it('version --flows nope with a detached HEAD: flows check wins over the branch read', async () => {
    const repo = await createRepo({
      packages: PACKAGES,
      flows: STABLE_FLOW,
      branch: 'main',
    });
    await repo.git(['checkout', '-q', '--detach']);

    const result = await repo.run(['version', '--flows', 'nope']);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Invalid flows option. The following flow(s) are not defined in VersionFlow config: "nope"
      ",
        "stdout": "",
      }
    `);
  });

  it('version on feature/x with drifted sameVersionPackages: branch check wins over same-version check', async () => {
    // The trailing space after the header is real CLI output; keep it (an editor trimming it breaks the test).
    const repo = await createDriftedRepo('feature/x');

    const result = await repo.run(['version']);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Cannot run "version" command from branch "feature/x". 
        Flow "stable": allowed branch(es): main

      Please switch to a valid branch for the selected flow(s) and retry.
      ",
        "stdout": "",
      }
    `);
  });

  it('status with drifted sameVersionPackages and a changeset without front matter: same-version check wins over changeset check', async () => {
    const repo = await createDriftedRepo('main');
    const flowDir = path.join(repo.dir, '.versionflow/stable');
    await mkdir(flowDir, { recursive: true });
    await writeFile(path.join(flowDir, 'a.md'), 'no front matter');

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

  it('publish --flows nope without --yes: --yes check wins over flows check', async () => {
    const repo = await createPrivateAppRepo({ branch: 'main' });

    const result = await repo.run(['publish', '--flows', 'nope']);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Encountered 1 problem(s) with the command options:
        1. --yes is required when not running interactively

      ",
        "stdout": "",
      }
    `);
  });

  it('publish --yes --flows nope on feature/x: flows check wins over branch check', async () => {
    const repo = await createPrivateAppRepo({ branch: 'feature/x' });

    const result = await repo.run(['publish', '--yes', '--flows', 'nope']);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Invalid flows option. The following flow(s) are not defined in VersionFlow config: "nope"
      ",
        "stdout": "",
      }
    `);
  });

  it('publish --yes --flows nope with a detached HEAD: flows check wins over the branch read', async () => {
    const repo = await createPrivateAppRepo({ branch: 'main' });
    await repo.git(['checkout', '-q', '--detach']);

    const result = await repo.run(['publish', '--yes', '--flows', 'nope']);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Invalid flows option. The following flow(s) are not defined in VersionFlow config: "nope"
      ",
        "stdout": "",
      }
    `);
  });

  it('publish --yes on feature/x with packageManager bun@1.1.0: branch check wins over package manager check', async () => {
    // The trailing space after the header is real CLI output; keep it (an editor trimming it breaks the test).
    const repo = await createPrivateAppRepo({ branch: 'feature/x' });
    await setPackageManagerField(repo, 'bun@1.1.0');

    const result = await repo.run(['publish', '--yes']);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Cannot run "publish" command from branch "feature/x". 
        Flow "stable": allowed branch(es): main

      Please switch to a valid branch for the selected flow(s) and retry.
      ",
        "stdout": "",
      }
    `);
  });

  it('status and version on feature/x with a ghost package: branch check wins over the ghost package', async () => {
    // The trailing space after the header is real CLI output; keep it (an editor trimming it breaks the test).
    const repo = await createGhostRepo('feature/x');

    expect(await runStatusAndVersion(repo)).toMatchInlineSnapshot(`
      {
        "status": {
          "exitCode": 1,
          "stderr": "error  Cannot run "status" command from branch "feature/x". 
        Flow "stable": allowed branch(es): main

      Please switch to a valid branch for the selected flow(s) and retry.
      ",
          "stdout": "",
        },
        "version": {
          "exitCode": 1,
          "stderr": "error  Cannot run "version" command from branch "feature/x". 
        Flow "stable": allowed branch(es): main

      Please switch to a valid branch for the selected flow(s) and retry.
      ",
          "stdout": "",
        },
      }
    `);
  });

  it('status and version with a ghost package and drifted sameVersionPackages: ghost package wins over same-version check', async () => {
    const repo = await createGhostRepo('main', {
      packages: { app: { version: '1.0.0' }, ui: { version: '2.0.0' } },
      flows: {
        stable: {
          type: 'stable',
          include: ['app', 'ghost', 'ui'],
          releaseBranch: 'main',
          sameVersionPackages: [['app', 'ui']],
        },
      },
    });

    expect(await runStatusAndVersion(repo)).toMatchInlineSnapshot(`
      {
        "status": {
          "exitCode": 1,
          "stderr": "error  Encountered 1 problem(s) while checking release flow packages in .versionflow/config.json:
        1. Package "@vf-<scope>/ghost" does not exist in the workspace. at releaseFlows.stable.include.1

      ",
          "stdout": "",
        },
        "version": {
          "exitCode": 1,
          "stderr": "error  Encountered 1 problem(s) while checking release flow packages in .versionflow/config.json:
        1. Package "@vf-<scope>/ghost" does not exist in the workspace. at releaseFlows.stable.include.1

      ",
          "stdout": "",
        },
      }
    `);
  });

  it('status and version with a ghost package and a changeset without front matter: ghost package wins over changeset check', async () => {
    const repo = await createGhostRepo('main');
    const flowDir = path.join(repo.dir, '.versionflow/stable');
    await mkdir(flowDir, { recursive: true });
    await writeFile(path.join(flowDir, 'a.md'), 'no front matter');

    expect(await runStatusAndVersion(repo)).toMatchInlineSnapshot(`
      {
        "status": {
          "exitCode": 1,
          "stderr": "error  Encountered 1 problem(s) while checking release flow packages in .versionflow/config.json:
        1. Package "@vf-<scope>/ghost" does not exist in the workspace. at releaseFlows.stable.include.1

      ",
          "stdout": "",
        },
        "version": {
          "exitCode": 1,
          "stderr": "error  Encountered 1 problem(s) while checking release flow packages in .versionflow/config.json:
        1. Package "@vf-<scope>/ghost" does not exist in the workspace. at releaseFlows.stable.include.1

      ",
          "stdout": "",
        },
      }
    `);
  });

  it('publish without --yes with a ghost package: --yes check wins over the ghost package', async () => {
    const repo = await createPrivateAppGhostRepo('main');

    const result = await repo.run(['publish']);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Encountered 1 problem(s) with the command options:
        1. --yes is required when not running interactively

      ",
        "stdout": "",
      }
    `);
  });

  it('publish --yes --flows nope with a ghost package: flows check wins over the ghost package', async () => {
    const repo = await createPrivateAppGhostRepo('main');

    const result = await repo.run(['publish', '--yes', '--flows', 'nope']);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Invalid flows option. The following flow(s) are not defined in VersionFlow config: "nope"
      ",
        "stdout": "",
      }
    `);
  });

  it('publish --yes on feature/x with a ghost package: branch check wins over the ghost package', async () => {
    // The trailing space after the header is real CLI output; keep it (an editor trimming it breaks the test).
    const repo = await createPrivateAppGhostRepo('feature/x');

    const result = await repo.run(['publish', '--yes']);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Cannot run "publish" command from branch "feature/x". 
        Flow "stable": allowed branch(es): main

      Please switch to a valid branch for the selected flow(s) and retry.
      ",
        "stdout": "",
      }
    `);
  });

  it('publish --yes with packageManager bun@1.1.0 and a ghost package: package manager check wins over the ghost package', async () => {
    const repo = await createPrivateAppGhostRepo('main');
    await setPackageManagerField(repo, 'bun@1.1.0');

    const result = await repo.run(['publish', '--yes']);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Detected package manager "bun" is not supported for publishing yet. VersionFlow currently supports npm, pnpm and Yarn.
      ",
        "stdout": "",
      }
    `);
  });
});
