import { rm } from 'node:fs/promises';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import type {
  FixtureFlows,
  FixtureSpec,
} from '@versionflow/test-fixtures/fixture';
import { createRepo } from '@versionflow/test-fixtures/repo';

import { normalizeCliResult } from '../../src/normalize-cli-result.js';

const PACKAGES: FixtureSpec['packages'] = {
  app: { version: '1.0.0' },
  ui: { version: '1.0.0' },
};

const STABLE_FLOW: FixtureFlows = {
  stable: { type: 'stable', include: ['app', 'ui'], releaseBranch: 'main' },
};

describe('flow list and branch problems', () => {
  it('status --flows nope', async () => {
    const repo = await createRepo({
      packages: PACKAGES,
      flows: STABLE_FLOW,
      branch: 'main',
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

  it('status --flows nope,stable,other', async () => {
    const repo = await createRepo({
      packages: PACKAGES,
      flows: STABLE_FLOW,
      branch: 'main',
    });

    const result = await repo.run(['status', '--flows', 'nope,stable,other']);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Invalid flows option. The following flow(s) are not defined in VersionFlow config: "nope", "other"
      ",
        "stdout": "",
      }
    `);
  });

  it('version on feature/x with flows stable and next', async () => {
    // The trailing space after the header is real CLI output; keep it (an editor trimming it breaks the test).
    const repo = await createRepo({
      packages: PACKAGES,
      flows: {
        stable: { type: 'stable', include: ['ui'], releaseBranch: 'main' },
        next: {
          type: 'prerelease',
          include: ['app'],
          stableReleaseBranch: 'main',
          prereleaseStages: { next: { tag: 'next', releaseBranch: 'next' } },
        },
      },
      branch: 'feature/x',
    });

    const result = await repo.run(['version']);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Cannot run "version" command from branch "feature/x". 
        Flow "stable": allowed branch(es): main
        Flow "next": allowed branch(es): main, next

      Please switch to a valid branch for the selected flow(s) and retry.
      ",
        "stdout": "",
      }
    `);
  });

  it('status --branch feature on main', async () => {
    // The trailing space after the header is real CLI output; keep it (an editor trimming it breaks the test).
    const repo = await createRepo({
      packages: PACKAGES,
      flows: STABLE_FLOW,
      branch: 'main',
    });

    const result = await repo.run(['status', '--branch', 'feature']);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Cannot run "status" command for branch "feature" given by --branch. 
        Flow "stable": allowed branch(es): main

      Pass a valid branch for the selected flow(s) to --branch and retry.
      ",
        "stdout": "",
      }
    `);
  });

  it('version with a detached HEAD', async () => {
    const repo = await createRepo({
      packages: PACKAGES,
      flows: STABLE_FLOW,
      branch: 'main',
    });
    await repo.git(['checkout', '-q', '--detach']);

    const result = await repo.run(['version']);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Cannot determine branch name in detached HEAD state. Please check out a named branch and retry.
      ",
        "stdout": "",
      }
    `);
  });

  it('version with .git deleted', async () => {
    const repo = await createRepo({
      packages: PACKAGES,
      flows: STABLE_FLOW,
      branch: 'main',
    });
    await rm(path.join(repo.dir, '.git'), { recursive: true, force: true });

    const result = normalizeCliResult(await repo.run(['version']), repo.dir);

    // Everything after the prefix is git's own stderr (it varies by git version,
    // may span several lines and ends in its own newline), except the final
    // newline, which the CLI's logger adds. The CLI prints nothing after the
    // message, so the replacement runs to that last newline and keeps it.
    expect({
      ...result,
      stderr: result.stderr.replace(
        /(Failed to get current git branch: )[\s\S]*\n$/,
        '$1<git error>\n',
      ),
    }).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Failed to get current git branch: <git error>
      ",
        "stdout": "",
      }
    `);
  });
});
