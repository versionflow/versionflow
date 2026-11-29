import { existsSync } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import type { FixtureSpec } from '@versionflow/test-fixtures/fixture';
import { createRepo } from '@versionflow/test-fixtures/repo';

import { normalizeCliResult } from '../../src/normalize-cli-result.js';
import { runAllNormalized } from '../../src/run-all-normalized.js';

const PACKAGES: FixtureSpec['packages'] = {
  app: { version: '1.0.0' },
  ui: { version: '1.0.0' },
};

describe('config problems', () => {
  it('version, no .versionflow directory', async () => {
    const repo = await createRepo({ packages: PACKAGES, branch: 'main' });

    const result = await repo.run(['version']);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Configuration file not found at .versionflow/config.json. Run "versionflow init" to create one, or run versionflow from the repository root if it already exists.
      ",
        "stdout": "",
      }
    `);
  });

  it('status, config.json is "{"', async () => {
    const repo = await createRepo({
      packages: PACKAGES,
      flows: {
        stable: {
          type: 'stable',
          include: ['app', 'ui'],
          releaseBranch: 'main',
        },
      },
      branch: 'main',
    });
    await writeFile(path.join(repo.dir, '.versionflow/config.json'), '{');

    const result = await repo.run(['status']);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Encountered 1 problem(s) while resolving config in .versionflow/config.json:
        1. Config file is not a valid JSON: Expected property name or '}' in JSON at position 1 (line 1 column 2)

      ",
        "stdout": "",
      }
    `);
  });

  it('status, prerelease stage without a tag', async () => {
    const repo = await createRepoWithStageWithoutTag();

    const result = await repo.run(['status']);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Encountered 1 problem(s) while resolving config in .versionflow/config.json:
        1. Property is required at releaseFlows.next.prereleaseStages.next.tag

      ",
        "stdout": "",
      }
    `);
  });

  it('status, flow state file is "{"', async () => {
    const repo = await createRepo({
      packages: PACKAGES,
      flows: {
        next: {
          type: 'prerelease',
          include: ['app', 'ui'],
          stableReleaseBranch: 'main',
          prereleaseStages: { next: { tag: 'next', releaseBranch: 'next' } },
        },
      },
      branch: 'main',
    });
    await mkdir(path.join(repo.dir, '.versionflow/next'), { recursive: true });
    await writeFile(path.join(repo.dir, '.versionflow/next/state.json'), '{');

    const result = await repo.run(['status']);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Encountered 1 problem(s) while resolving release flow state in .versionflow/next/state.json:
        1. Flow state file is not a valid JSON: Expected property name or '}' in JSON at position 1 (line 1 column 2)

      ",
        "stdout": "",
      }
    `);
  });

  // Groups follow the config's flow order ("web" before "core", deliberately
  // not alphabetical).
  it('status, flow state files of web and core are both "{"', async () => {
    const repo = await createRepo({
      packages: PACKAGES,
      flows: {
        web: {
          type: 'prerelease',
          include: ['app'],
          stableReleaseBranch: 'main',
          prereleaseStages: {
            next: { tag: 'next', releaseBranch: 'web-next' },
          },
        },
        core: {
          type: 'prerelease',
          include: ['ui'],
          stableReleaseBranch: 'main',
          prereleaseStages: {
            next: { tag: 'next', releaseBranch: 'core-next' },
          },
        },
      },
      branch: 'main',
    });
    for (const flow of ['web', 'core']) {
      await mkdir(path.join(repo.dir, '.versionflow', flow), {
        recursive: true,
      });
      await writeFile(
        path.join(repo.dir, '.versionflow', flow, 'state.json'),
        '{',
      );
    }

    const result = await repo.run(['status']);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Encountered 1 problem(s) while resolving release flow state in .versionflow/web/state.json:
        1. Flow state file is not a valid JSON: Expected property name or '}' in JSON at position 1 (line 1 column 2)

      error  Encountered 1 problem(s) while resolving release flow state in .versionflow/core/state.json:
        1. Flow state file is not a valid JSON: Expected property name or '}' in JSON at position 1 (line 1 column 2)

      ",
        "stdout": "",
      }
    `);
  });
});

// The config-error guards below build one throwaway repo per failure kind and
// run every command against it. A command that fails on config writes nothing,
// so the runs cannot affect each other; each group proves that with one
// `repo.snapshot()` comparison.

const STABLE_FLOW: FixtureSpec['flows'] = {
  stable: { type: 'stable', include: ['app', 'ui'], releaseBranch: 'main' },
};

function createRepoWithoutConfig() {
  return createRepo({ packages: PACKAGES, branch: 'main' });
}

async function createRepoWithInvalidConfigJson() {
  const repo = await createRepo({
    packages: PACKAGES,
    flows: STABLE_FLOW,
    branch: 'main',
  });
  await writeFile(path.join(repo.dir, '.versionflow/config.json'), '{');
  return repo;
}

// The fixture builder only writes valid stages, so the config is written here.
async function createRepoWithStageWithoutTag() {
  const repo = await createRepo({ packages: PACKAGES, branch: 'main' });
  await mkdir(path.join(repo.dir, '.versionflow'));
  await writeFile(
    path.join(repo.dir, '.versionflow/config.json'),
    JSON.stringify({
      releaseFlows: {
        next: {
          type: 'prerelease',
          include: [repo.packageName('app'), repo.packageName('ui')],
          stableReleaseBranch: 'main',
          prereleaseStages: { next: { releaseBranch: 'next' } },
        },
      },
    }),
  );
  return repo;
}

// "web" before "core", deliberately not alphabetical.
async function createRepoWithInvalidWebAndCoreStates() {
  const repo = await createRepo({
    packages: PACKAGES,
    flows: {
      web: {
        type: 'prerelease',
        include: ['app'],
        stableReleaseBranch: 'main',
        prereleaseStages: { next: { tag: 'next', releaseBranch: 'web-next' } },
      },
      core: {
        type: 'prerelease',
        include: ['ui'],
        stableReleaseBranch: 'main',
        prereleaseStages: {
          next: { tag: 'next', releaseBranch: 'core-next' },
        },
      },
    },
    branch: 'main',
  });
  for (const flow of ['web', 'core']) {
    await mkdir(path.join(repo.dir, '.versionflow', flow), { recursive: true });
    await writeFile(
      path.join(repo.dir, '.versionflow', flow, 'state.json'),
      '{',
    );
  }
  return repo;
}

// Every run here reaches the config load first, without a terminal, registry
// or Yarn. Each would fail later on its own flags (unknown flow, wrong branch,
// unknown package, missing answers, no `--yes`, unreachable registry), so an
// equal result pins that the config error wins and nothing else is printed.
const LOADING_COMMANDS: string[][] = [
  ['status', '--json'],
  ['status', '--flows', 'nope'],
  ['status', '--branch', 'feature/x'],
  ['version'],
  ['version', '--json'],
  ['changeset'],
  [
    'changeset',
    '--packages',
    'nope',
    '--bump',
    'minor',
    '--label',
    'Feature',
    '--message',
    'x',
  ],
  [
    'changeset',
    '--json',
    '--packages',
    'app',
    '--bump',
    'minor',
    '--label',
    'Feature',
    '--message',
    'x',
  ],
  ['publish'],
  ['publish', '--yes', '--flows', 'nope'],
  ['publish', '--dry-run', '--report-file', 'report.json'],
  ['publish-snapshot'],
  [
    'publish-snapshot',
    '--packages',
    'app',
    '--registry',
    'http://127.0.0.1:1/',
    '--dry-run',
    '--report-file',
    'report.json',
  ],
];

type Repo = Awaited<ReturnType<typeof createRepo>>;

/**
 * Runs every loading command against `repo` and asserts each one prints
 * exactly `expected`, and that none of them wrote a file.
 */
async function expectEveryLoadingCommandToPrint(
  repo: Repo,
  before: Record<string, string>,
  expected: unknown,
): Promise<void> {
  const results = await Promise.all(
    LOADING_COMMANDS.map(async (args) => ({
      args,
      result: normalizeCliResult(await repo.run(args), repo.dir),
    })),
  );

  for (const { args, result } of results) {
    expect({ args, result }).toEqual({ args, result: expected });
  }
  expect(existsSync(path.join(repo.dir, 'report.json'))).toBe(false);
  expect(await repo.snapshot()).toEqual(before);
}

describe('config problems, every loading command', () => {
  it('no .versionflow directory', async () => {
    const repo = await createRepoWithoutConfig();
    const before = await repo.snapshot();

    const status = normalizeCliResult(await repo.run(['status']), repo.dir);

    expect(status).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Configuration file not found at .versionflow/config.json. Run "versionflow init" to create one, or run versionflow from the repository root if it already exists.
      ",
        "stdout": "",
      }
    `);
    await expectEveryLoadingCommandToPrint(repo, before, status);
  });

  it('config.json is "{"', async () => {
    const repo = await createRepoWithInvalidConfigJson();
    const before = await repo.snapshot();

    const status = normalizeCliResult(await repo.run(['status']), repo.dir);

    expect(status).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Encountered 1 problem(s) while resolving config in .versionflow/config.json:
        1. Config file is not a valid JSON: Expected property name or '}' in JSON at position 1 (line 1 column 2)

      ",
        "stdout": "",
      }
    `);
    await expectEveryLoadingCommandToPrint(repo, before, status);
  });

  it('prerelease stage without a tag', async () => {
    const repo = await createRepoWithStageWithoutTag();
    const before = await repo.snapshot();

    const status = normalizeCliResult(await repo.run(['status']), repo.dir);

    expect(status).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Encountered 1 problem(s) while resolving config in .versionflow/config.json:
        1. Property is required at releaseFlows.next.prereleaseStages.next.tag

      ",
        "stdout": "",
      }
    `);
    await expectEveryLoadingCommandToPrint(repo, before, status);
  });

  it('flow state files of web and core are both "{"', async () => {
    const repo = await createRepoWithInvalidWebAndCoreStates();
    const before = await repo.snapshot();

    const status = normalizeCliResult(await repo.run(['status']), repo.dir);

    expect(status).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Encountered 1 problem(s) while resolving release flow state in .versionflow/web/state.json:
        1. Flow state file is not a valid JSON: Expected property name or '}' in JSON at position 1 (line 1 column 2)

      error  Encountered 1 problem(s) while resolving release flow state in .versionflow/core/state.json:
        1. Flow state file is not a valid JSON: Expected property name or '}' in JSON at position 1 (line 1 column 2)

      ",
        "stdout": "",
      }
    `);
    await expectEveryLoadingCommandToPrint(repo, before, status);
  });
});

// `validate` reports config problems itself instead of exiting from the
// shared loader: flow-state groups are sorted, so "core" comes before "web".
describe('validate, config problems', () => {
  it('no .versionflow directory', async () => {
    const repo = await createRepoWithoutConfig();

    expect(normalizeCliResult(await repo.run(['validate']), repo.dir))
      .toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Encountered 1 problem(s) while resolving config in .versionflow/config.json:
        1. Configuration file not found at .versionflow/config.json. Run "versionflow init" to create one, or run versionflow from the repository root if it already exists.

      ",
        "stdout": "",
      }
    `);
  });

  it('config.json is "{"', async () => {
    const repo = await createRepoWithInvalidConfigJson();

    expect(normalizeCliResult(await repo.run(['validate']), repo.dir))
      .toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Encountered 1 problem(s) while resolving config in .versionflow/config.json:
        1. Config file is not a valid JSON: Expected property name or '}' in JSON at position 1 (line 1 column 2)

      ",
        "stdout": "",
      }
    `);
  });

  it('prerelease stage without a tag', async () => {
    const repo = await createRepoWithStageWithoutTag();

    expect(normalizeCliResult(await repo.run(['validate']), repo.dir))
      .toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Encountered 1 problem(s) while resolving config in .versionflow/config.json:
        1. Property is required at releaseFlows.next.prereleaseStages.next.tag

      ",
        "stdout": "",
      }
    `);
  });

  it('a prerelease stage and a change preset are named "__proto__"', async () => {
    const repo = await createRepo({
      packages: PACKAGES,
      flows: {
        stable: {
          type: 'stable',
          include: ['app', 'ui'],
          releaseBranch: 'main',
        },
      },
      branch: 'main',
    });
    await writeFile(
      path.join(repo.dir, '.versionflow/config.json'),
      `{
  "releaseFlows": {
    "next": {
      "type": "prerelease",
      "include": ["app", "ui"],
      "stableReleaseBranch": "main",
      "prereleaseStages": {
        "__proto__": { "tag": "next", "releaseBranch": "next" }
      }
    }
  },
  "changePresets": {
    "__proto__": {
      "description": "Fix",
      "bumpType": "patch",
      "changelogCategoryLabel": "Fixes"
    }
  }
}
`,
    );

    expect(normalizeCliResult(await repo.run(['validate']), repo.dir))
      .toMatchInlineSnapshot(`
        {
          "exitCode": 1,
          "stderr": "error  Encountered 2 problem(s) while resolving config in .versionflow/config.json:
          1. "__proto__" is a reserved name and cannot be used for change preset name at changePresets.__proto__
          2. "__proto__" is a reserved name and cannot be used for prerelease stage name at releaseFlows.next.prereleaseStages.__proto__

        ",
          "stdout": "",
        }
      `);
  });

  it('flow state files of web and core are both "{"', async () => {
    const repo = await createRepoWithInvalidWebAndCoreStates();

    expect(normalizeCliResult(await repo.run(['validate']), repo.dir))
      .toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Encountered 1 problem(s) while resolving release flow state in .versionflow/core/state.json:
        1. Flow state file is not a valid JSON: Expected property name or '}' in JSON at position 1 (line 1 column 2)

      error  Encountered 1 problem(s) while resolving release flow state in .versionflow/web/state.json:
        1. Flow state file is not a valid JSON: Expected property name or '}' in JSON at position 1 (line 1 column 2)

      ",
        "stdout": "",
      }
    `);
  });

  it('config.json is "{" and a changeset has no front matter: only the config is reported', async () => {
    const repo = await createRepoWithInvalidConfigJson();
    await mkdir(path.join(repo.dir, '.versionflow/stable'), {
      recursive: true,
    });
    await writeFile(
      path.join(repo.dir, '.versionflow/stable/broken.md'),
      'no front matter\n',
    );

    expect(normalizeCliResult(await repo.run(['validate']), repo.dir))
      .toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Encountered 1 problem(s) while resolving config in .versionflow/config.json:
        1. Config file is not a valid JSON: Expected property name or '}' in JSON at position 1 (line 1 column 2)

      ",
        "stdout": "",
      }
    `);
  });

  it('validate --json, no .versionflow directory', async () => {
    const repo = await createRepoWithoutConfig();

    expect(normalizeCliResult(await repo.run(['validate', '--json']), repo.dir))
      .toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "",
        "stdout": "{
        "valid": false,
        "problems": [
          {
            "file": ".versionflow/config.json",
            "message": "Configuration file not found at .versionflow/config.json. Run \\"versionflow init\\" to create one, or run versionflow from the repository root if it already exists."
          }
        ]
      }
      ",
      }
    `);
  });
});

// Reading a directory throws instead of returning problems, so the throw
// reaches each command's own error wrapper. Node's `EISDIR` text is pinned
// verbatim, as elsewhere in this suite.
describe('config.json is a directory', () => {
  async function createRepoWithConfigDirectory() {
    const repo = await createRepo({
      packages: PACKAGES,
      flows: STABLE_FLOW,
      branch: 'main',
    });
    const configPath = path.join(repo.dir, '.versionflow/config.json');
    await rm(configPath);
    await mkdir(configPath);
    return repo;
  }

  it('status, version, changeset and validate: the top-level wrapper', async () => {
    const repo = await createRepoWithConfigDirectory();

    const status = normalizeCliResult(await repo.run(['status']), repo.dir);

    expect(status).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Unexpected error: EISDIR: illegal operation on a directory, read
      ",
        "stdout": "",
      }
    `);
    for (const { args, result } of await runAllNormalized(repo, [
      ['version'],
      [
        'changeset',
        '--packages',
        'app',
        '--bump',
        'minor',
        '--label',
        'Feature',
        '--message',
        'x',
      ],
      ['validate'],
    ])) {
      expect({ args, result }).toEqual({ args, result: status });
    }
  });

  it('publish: the publish wrapper', async () => {
    const repo = await createRepoWithConfigDirectory();

    const dryRun = normalizeCliResult(
      await repo.run(['publish', '--dry-run']),
      repo.dir,
    );

    expect(dryRun).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Publish failed: EISDIR: illegal operation on a directory, read
      ",
        "stdout": "",
      }
    `);
    expect(
      normalizeCliResult(await repo.run(['publish', '--yes']), repo.dir),
    ).toEqual(dryRun);
  });

  it('publish-snapshot: the snapshot publish wrapper', async () => {
    const repo = await createRepoWithConfigDirectory();

    const dryRun = normalizeCliResult(
      await repo.run(['publish-snapshot', '--dry-run']),
      repo.dir,
    );

    expect(dryRun).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Snapshot publish failed: EISDIR: illegal operation on a directory, read
      ",
        "stdout": "",
      }
    `);
    expect(
      normalizeCliResult(
        await repo.run([
          'publish-snapshot',
          '--packages',
          'app',
          '--registry',
          'http://127.0.0.1:1/',
          '--yes',
        ]),
        repo.dir,
      ),
    ).toEqual(dryRun);
  });
});

describe('config load precedence', () => {
  it("status --branch '' with no config: the option problem wins", async () => {
    const repo = await createRepoWithoutConfig();

    expect(
      normalizeCliResult(await repo.run(['status', '--branch', '']), repo.dir),
    ).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Encountered 1 problem(s) with the command options:
        1. --branch must not be empty

      ",
        "stdout": "",
      }
    `);
  });

  it('init --yes with config.json "{": init refuses without parsing it', async () => {
    const repo = await createRepoWithInvalidConfigJson();

    expect(
      normalizeCliResult(
        await repo.run(['init', '--yes', '--release-branch', 'main']),
        repo.dir,
      ),
    ).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Configuration file already exists in .versionflow/config.json
      ",
        "stdout": "",
      }
    `);
  });
});
