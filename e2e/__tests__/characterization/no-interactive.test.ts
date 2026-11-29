// Pins that `--no-interactive` is accepted before and after every command, and
// that without a terminal it changes nothing. `runCli` has no TTY, so what the
// flag changes in a terminal is not pinned here.

import { describe, expect, it } from 'vitest';

import type { CliResult } from '@versionflow/test-fixtures/cli';
import type { FixtureSpec } from '@versionflow/test-fixtures/fixture';
import type { Repo } from '@versionflow/test-fixtures/repo';
import { createRepo } from '@versionflow/test-fixtures/repo';

import { normalizeCliResult } from '../../src/normalize-cli-result.js';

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

/**
 * Runs `[command, '--no-interactive', ...rest]` and returns it normalised for
 * the inline snapshot, after asserting that the flag before the command, no
 * flag, and no flag with `CI` unset (a pipe, so `hasInteractiveTerminal()`
 * decides) all give the same result. None of these runs writes anything, so
 * they share one fixture.
 */
async function characterizeNoInteractive(
  repo: Repo,
  [command, ...rest]: [string, ...string[]],
): Promise<CliResult> {
  async function run(
    args: string[],
    env?: Record<string, string | undefined>,
  ): Promise<CliResult> {
    return normalizeCliResult(await repo.run(args, env), repo.dir);
  }

  const after = await run([command, '--no-interactive', ...rest]);

  expect(await run(['--no-interactive', command, ...rest])).toEqual(after);
  expect(await run([command, ...rest])).toEqual(after);
  expect(await run([command, ...rest], { CI: undefined })).toEqual(after);

  return after;
}

describe('--no-interactive without a terminal', () => {
  it('init', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' } },
      branch: 'main',
    });

    expect(await characterizeNoInteractive(repo, ['init']))
      .toMatchInlineSnapshot(`
        {
          "exitCode": 1,
          "stderr": "error  Encountered 2 problem(s) with the command options:
          1. --yes is required when not running interactively
          2. --release-branch is required with --yes: the release branch for the default flow, usually main.

        ",
          "stdout": "",
        }
      `);
  });

  it('changeset --packages <app>', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' } },
      flows: STABLE_FLOW,
      branch: 'main',
    });

    expect(
      await characterizeNoInteractive(repo, [
        'changeset',
        '--packages',
        repo.packageName('app'),
      ]),
    ).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Encountered 2 problem(s) with the command options:
        1. One of --preset, --bump with --label, or --exclude-from-changelog is required when not running interactively
        2. --message is required when not running interactively

      ",
        "stdout": "",
      }
    `);
  });

  it('publish', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0', private: true } },
      flows: STABLE_FLOW,
      branch: 'main',
    });

    expect(await characterizeNoInteractive(repo, ['publish']))
      .toMatchInlineSnapshot(`
        {
          "exitCode": 1,
          "stderr": "error  Encountered 1 problem(s) with the command options:
          1. --yes is required when not running interactively

        ",
          "stdout": "",
        }
      `);
  });

  it('publish-snapshot', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' } },
      flows: STABLE_FLOW,
      branch: 'main',
    });

    expect(await characterizeNoInteractive(repo, ['publish-snapshot']))
      .toMatchInlineSnapshot(`
        {
          "exitCode": 1,
          "stderr": "error  Encountered 3 problem(s) with the command options:
          1. --packages is required when not running interactively
          2. --yes is required when not running interactively
          3. A snapshot registry is required: pass --registry or set "snapshot.registry" in .versionflow/config.json

        ",
          "stdout": "",
        }
      `);
  });

  it('status', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' } },
      flows: STABLE_FLOW,
      changesets: MINOR_CHANGESET,
      branch: 'main',
    });

    expect(await characterizeNoInteractive(repo, ['status']))
      .toMatchInlineSnapshot(`
        {
          "exitCode": 0,
          "stderr": "",
          "stdout": "Release preview — nothing has been written. Run "versionflow version" to apply it.

        stable (stable)
          Packages
            @vf-<scope>/app  1.0.0 → 1.1.0
          Changesets
            Add a feature  a.md
          Removed changesets
            a.md

        ",
        }
      `);
  });
});
