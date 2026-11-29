import { writeFile } from 'node:fs/promises';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import type { CliResult } from '@versionflow/test-fixtures/cli';
import type { FixtureSpec } from '@versionflow/test-fixtures/fixture';
import type { Repo } from '@versionflow/test-fixtures/repo';
import { createRepo } from '@versionflow/test-fixtures/repo';

import { normalizeColouredCliResult } from '../../src/normalize-coloured-cli-result.js';

// The only characterization file that sees colour. Each scenario pins one
// coloured run in full and relates every other colour mode to it or to the
// plain run. TTY cells are not reachable through `runCli` (pipes); chalk's own
// detection covers them and is not changed by this code.
//
// `CI` keeps the harness's '1' in every run, so prompting and any CI-dependent
// text match the plain run. chalk ignores `CI` here: on a pipe it stops before
// the CI check, and with `FORCE_COLOR` set it returns the forced level.

type Env = Record<string, string | undefined>;

const COLOURED: Env = { FORCE_COLOR: '3', NO_COLOR: undefined };

/**
 * Node's own warning, not the CLI's: Node prints it before any CLI output when
 * a module that loads `node:internal/util/colors` (such as `node:assert`) sees
 * `NO_COLOR` and a colour-enabling `FORCE_COLOR`. Whether and how it is worded
 * depends on the Node version (`engines` allows 22 and later), so it is
 * stripped from stderr rather than pinned; the CLI's own output is what these
 * scenarios compare.
 */
const NODE_NO_COLOR_WARNING =
  /^\(node:\d+\) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set\.\n\(Use `node --trace-warnings \.\.\.` to show where the warning was created\)\n/;

const SAME_AS_PLAIN: Env[] = [
  { FORCE_COLOR: '3', NO_COLOR: '1' },
  { FORCE_COLOR: '0', NO_COLOR: undefined },
  { FORCE_COLOR: undefined, NO_COLOR: undefined },
];

const SAME_AS_COLOURED: Env[] = [
  { FORCE_COLOR: '1', NO_COLOR: '' },
  // chalk's own sniffing on a pipe: Azure Pipelines is detected before the
  // TTY check.
  {
    FORCE_COLOR: undefined,
    NO_COLOR: undefined,
    TF_BUILD: 'True',
    AGENT_NAME: 'x',
  },
];

type Scenario = {
  args: string[];
  createFixture: () => Promise<Repo>;
  /** A command that writes gets a fresh fixture for every run. */
  writes?: boolean;
  /** `--help` output carries no colour in any mode. */
  plainInEveryMode?: boolean;
};

/**
 * Runs the scenario in every colour mode, asserts the relations, and returns
 * the normalised coloured run for the inline snapshot.
 */
async function characterizeColour({
  args,
  createFixture,
  writes = false,
  plainInEveryMode = false,
}: Scenario): Promise<CliResult> {
  const shared = writes ? undefined : await createFixture();

  async function run(env?: Env): Promise<CliResult> {
    const repo = shared ?? (await createFixture());
    const result = await repo.run(args, env);
    const normalized = normalizeColouredCliResult(result, repo.dir);

    return {
      ...normalized,
      stderr: normalized.stderr.replace(NODE_NO_COLOR_WARNING, ''),
    };
  }

  const plain = await run();
  const coloured = await run(COLOURED);

  // The plain run is the existing characterization's view: no escapes at all.
  expect(`${plain.stdout}${plain.stderr}`).not.toContain('<ESC>');

  if (plainInEveryMode) {
    expect(coloured).toEqual(plain);
  } else {
    expect(`${coloured.stdout}${coloured.stderr}`).toContain('<ESC>');
  }

  for (const env of SAME_AS_PLAIN) {
    expect(await run(env), JSON.stringify(env)).toEqual(plain);
  }

  for (const env of SAME_AS_COLOURED) {
    expect(await run(env), JSON.stringify(env)).toEqual(coloured);
  }

  return coloured;
}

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

function createReleasableRepo(): Promise<Repo> {
  return createRepo({
    packages: PACKAGES,
    flows: STABLE_FLOW,
    changesets: MINOR_CHANGESET,
    branch: 'main',
  });
}

function createDefaultRepo(): Promise<Repo> {
  return createRepo({ packages: PACKAGES, flows: STABLE_FLOW, branch: 'main' });
}

function createUnconfiguredRepo(): Promise<Repo> {
  return createRepo({ packages: PACKAGES, branch: 'main' });
}

describe('colour', () => {
  it('status with one minor changeset', async () => {
    const coloured = await characterizeColour({
      args: ['status'],
      createFixture: createReleasableRepo,
    });

    expect(coloured).toMatchInlineSnapshot(`
      {
        "exitCode": 0,
        "stderr": "",
        "stdout": "Release preview — nothing has been written. Run "<ESC>[36mversionflow version<ESC>[39m" to apply it.

      <ESC>[1mstable<ESC>[22m <ESC>[2m(stable)<ESC>[22m
        <ESC>[2mPackages<ESC>[22m
          <ESC>[1m@vf-<scope>/app<ESC>[22m  1.0.0 → <ESC>[32m1.1.0<ESC>[39m
        <ESC>[2mChangesets<ESC>[22m
          Add a feature  <ESC>[36ma.md<ESC>[39m
        <ESC>[2mRemoved changesets<ESC>[22m
          <ESC>[36ma.md<ESC>[39m

      ",
      }
    `);
  });

  it('version with one minor changeset', async () => {
    const coloured = await characterizeColour({
      args: ['version'],
      createFixture: createReleasableRepo,
      writes: true,
    });

    expect(coloured).toMatchInlineSnapshot(`
      {
        "exitCode": 0,
        "stderr": "",
        "stdout": "<ESC>[1mstable<ESC>[22m <ESC>[2m(stable)<ESC>[22m
        <ESC>[2mPackages<ESC>[22m
          <ESC>[1m@vf-<scope>/app<ESC>[22m  1.0.0 → <ESC>[32m1.1.0<ESC>[39m
        <ESC>[2mChangesets<ESC>[22m
          Add a feature  <ESC>[36ma.md<ESC>[39m
        <ESC>[2mRemoved changesets<ESC>[22m
          <ESC>[36ma.md<ESC>[39m

      ",
      }
    `);
  });

  it('validate on the default fixture', async () => {
    const coloured = await characterizeColour({
      args: ['validate'],
      createFixture: createDefaultRepo,
    });

    expect(coloured).toMatchInlineSnapshot(`
      {
        "exitCode": 0,
        "stderr": "",
        "stdout": "<ESC>[32m✓<ESC>[39m Config and 0 changesets in 1 flow are valid.
      ",
      }
    `);
  });

  it('validate, a.md naming a package not in the workspace and one the flow does not include (problems naming packages and a flow)', async () => {
    const coloured = await characterizeColour({
      args: ['validate'],
      createFixture: async () => {
        const repo = await createRepo({
          packages: { ...PACKAGES, lib: { version: '1.0.0' } },
          flows: STABLE_FLOW,
          changesets: MINOR_CHANGESET,
          branch: 'main',
        });
        await writeFile(
          path.join(repo.dir, '.versionflow/stable/a.md'),
          `---\nbumpType: minor\nchangelogCategoryLabel: Feature\npackages:\n  - ghost\n  - '${repo.packageName('lib')}'\n---\n\nBroken\n`,
        );
        return repo;
      },
    });

    expect(coloured).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "<ESC>[31m<ESC>[1merror<ESC>[22m<ESC>[39m  Encountered <ESC>[31m<ESC>[1m2<ESC>[22m<ESC>[39m problem(s) while validating changeset in <ESC>[36m.versionflow/stable/a.md<ESC>[39m:
        <ESC>[1m1.<ESC>[22m Package "<ESC>[1mghost<ESC>[22m" does not exist in the workspace. at <ESC>[36mpackages<ESC>[39m
        <ESC>[1m2.<ESC>[22m Package "<ESC>[1m@vf-<scope>/lib<ESC>[22m" is not included in "<ESC>[1mstable<ESC>[22m" release flow config "include" array. at <ESC>[36mpackages<ESC>[39m

      ",
        "stdout": "",
      }
    `);
  });

  it('status, config.json is "{" (problem group)', async () => {
    const coloured = await characterizeColour({
      args: ['status'],
      createFixture: async () => {
        const repo = await createDefaultRepo();
        await writeFile(path.join(repo.dir, '.versionflow/config.json'), '{');
        return repo;
      },
    });

    expect(coloured).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "<ESC>[31m<ESC>[1merror<ESC>[22m<ESC>[39m  Encountered <ESC>[31m<ESC>[1m1<ESC>[22m<ESC>[39m problem(s) while resolving config in <ESC>[36m.versionflow/config.json<ESC>[39m:
        <ESC>[1m1.<ESC>[22m Config file is not a valid JSON: Expected property name or '}' in JSON at position 1 (line 1 column 2)

      ",
        "stdout": "",
      }
    `);
  });

  it('version --flows nope (fatal error naming a flow)', async () => {
    const coloured = await characterizeColour({
      args: ['version', '--flows', 'nope'],
      createFixture: createReleasableRepo,
    });

    expect(coloured).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "<ESC>[31m<ESC>[1merror<ESC>[22m<ESC>[39m  Invalid flows option. The following flow(s) are not defined in VersionFlow config: "<ESC>[1mnope<ESC>[22m"
      ",
        "stdout": "",
      }
    `);
  });

  it('init --yes without --release-branch (option problems)', async () => {
    const coloured = await characterizeColour({
      args: ['init', '--yes'],
      createFixture: createUnconfiguredRepo,
    });

    expect(coloured).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "<ESC>[31m<ESC>[1merror<ESC>[22m<ESC>[39m  Encountered <ESC>[31m<ESC>[1m1<ESC>[22m<ESC>[39m problem(s) with the command options:
        <ESC>[1m1.<ESC>[22m --release-branch is required with --yes: the release branch for the default flow, usually main.

      ",
        "stdout": "",
      }
    `);
  });

  it('init --yes --release-branch main with a config present (file-located fatal error)', async () => {
    const coloured = await characterizeColour({
      args: ['init', '--yes', '--release-branch', 'main'],
      createFixture: createDefaultRepo,
    });

    expect(coloured).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "<ESC>[31m<ESC>[1merror<ESC>[22m<ESC>[39m  Configuration file already exists in <ESC>[36m.versionflow/config.json<ESC>[39m
      ",
        "stdout": "",
      }
    `);
  });

  it('--help', async () => {
    const coloured = await characterizeColour({
      args: ['--help'],
      createFixture: createDefaultRepo,
      plainInEveryMode: true,
    });

    expect(coloured).toMatchInlineSnapshot(`
      {
        "exitCode": 0,
        "stderr": "",
        "stdout": "Usage: versionflow [options] [command]

      CLI tool to help manage versioning and release flows

      Options:
        -v, --version               output the version number
        --no-interactive            Never prompt, even in a terminal: whatever the
                                    flags leave open is reported as an error. Implied
                                    when the CI environment variable is set.
        -h, --help                  display help for command

      Commands:
        changeset [options]         Create a changeset. Any flag not provided is asked
                                    interactively, or reported as missing when prompts
                                    are off (no terminal, CI, or --no-interactive).
        init [options]              Set up release flows.
        publish [options]           Publish packages to NPM or another configured
                                    registry.
        publish-snapshot [options]  Publish throwaway snapshot versions of the chosen
                                    packages to a snapshot registry. Changesets and
                                    the repo are left untouched.
        version [options]           Update package versions and CHANGELOG.md files
                                    based on unreleased changesets.
        status [options]            Preview what "versionflow version" would do on the
                                    current branch, or on the branch given with
                                    --branch: pending changesets and the new version
                                    of each package. Writes nothing.
        validate [options]          Check the config, flow-state files and every
                                    changeset. Runs on any branch, never prompts and
                                    writes nothing. Exits 1 when anything is invalid.
        help [command]              display help for command
      ",
      }
    `);
  });

  it('version --help', async () => {
    const coloured = await characterizeColour({
      args: ['version', '--help'],
      createFixture: createDefaultRepo,
      plainInEveryMode: true,
    });

    expect(coloured).toMatchInlineSnapshot(`
      {
        "exitCode": 0,
        "stderr": "",
        "stdout": "Usage: versionflow version [options]

      Update package versions and CHANGELOG.md files based on unreleased changesets.

      Options:
        -f, --flows <flows>  Comma separated list of flows to version. By default
                             versions all release flows. The current branch must be a
                             release branch of every selected flow.
        --json               Print the applied release as JSON to stdout.
        -h, --help           display help for command

      Global Options:
        -v, --version        output the version number
        --no-interactive     Never prompt, even in a terminal: whatever the flags
                             leave open is reported as an error. Implied when the CI
                             environment variable is set.

      Examples:
        Preview first; status runs the same checks and writes nothing:
          $ versionflow status

        Apply pending changesets for every release flow:
          $ versionflow version

        Apply pending changesets for some flows only:
          $ versionflow version --flows main,docs

        Print the applied release as JSON; "hasReleases" is false when nothing was released:
          $ versionflow version --json
      ",
      }
    `);
  });
});
