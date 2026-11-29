// Not characterized here, and why:
//
// - Ctrl-C at a prompt (`Cancelled.`, exit 130). `runCli` has no TTY and sets
//   `CI=1`, so no prompt is ever shown. It is pinned by
//   `effects/terminal/__tests__/exit-on-cancelled-prompt.test.ts`.
// - The `prompt-select-workspace-packages` hints. They are printed only on the
//   interactive path.
// - The restore-failure message in `with-snapshot-package-jsons`. Reaching it
//   needs a write failure between rewrite and restore, which `runCli` cannot
//   cause. The signal exit is pinned by
//   `e2e/__tests__/publish/snapshot/interrupt.test.ts`.
// - The package manager's own text for an unreachable registry. It contains
//   machine paths and timestamps.
// - Yarn Berry paths. They need a registry and are covered by
//   `e2e/__tests__/publish/yarn-berry/` and
//   `e2e/__tests__/publish/adapter-contract/`.
// - `publish --dry-run` with no detectable package manager (no `packageManager`
//   field, no `pnpm-workspace.yaml`). Detection also looks in the temp
//   directory's parent folders, so with `TMPDIR` inside a repository the CLI
//   reports a different error ("Package ... does not exist in the packages
//   state") than with a clean `TMPDIR` ("Could not detect a package manager").
// - `--no-interactive` in a terminal. `runCli` has no TTY;
//   `no-interactive.test.ts` pins that the flag is accepted in both positions
//   and changes nothing without one.
// - The failed-package exit in `complete-publish-run`. `publish`'s needs a
//   registry and is pinned by `e2e/__tests__/publish/plan/output.test.ts`, with
//   the package manager's lines replaced; `publish-snapshot`'s is pinned in
//   `snapshot.test.ts`. (The `Snapshot publish failed` prefix is pinned
//   without one, by the config and workspace-package failures in
//   `config.test.ts` and `workspace-packages.test.ts`.)
// - The relative order of lines across stdout and stderr. The two streams are
//   captured separately, so only the order within each stream is pinned. The
//   stale-lock-file and `--report-file .` publish scenarios print on both.

import { readFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import type { FixtureSpec } from '@versionflow/test-fixtures/fixture';
import { createRepo } from '@versionflow/test-fixtures/repo';

import { normalizeCliResult } from '../../src/normalize-cli-result.js';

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
    },
  ],
};

describe('exit helpers used by commands', () => {
  it('version --nope', async () => {
    const repo = await createRepo({
      packages: PACKAGES,
      flows: STABLE_FLOW,
      branch: 'main',
    });

    const result = await repo.run(['version', '--nope']);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error: unknown option '--nope'
      ",
        "stdout": "",
      }
    `);
  });

  it('--version', async () => {
    const repo = await createRepo({
      packages: PACKAGES,
      flows: STABLE_FLOW,
      branch: 'main',
    });
    const { version } = JSON.parse(
      readFileSync(
        new URL('../../../packages/cli/package.json', import.meta.url),
        'utf-8',
      ),
    ) as { version: string };

    const result = normalizeCliResult(await repo.run(['--version']), repo.dir);

    // The CLI's own version changes with every release.
    expect({
      ...result,
      stdout: result.stdout.replaceAll(version, '<version>'),
    }).toMatchInlineSnapshot(`
      {
        "exitCode": 0,
        "stderr": "",
        "stdout": "<version>
      ",
      }
    `);
  });

  it('version with packages/app/CHANGELOG.md as a directory', async () => {
    const repo = await createRepo({
      packages: PACKAGES,
      flows: STABLE_FLOW,
      changesets: MINOR_CHANGESET,
      branch: 'main',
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

  it('changeset --packages nope --bump minor --label Feature --message x', async () => {
    const repo = await createRepo({
      packages: PACKAGES,
      flows: STABLE_FLOW,
      branch: 'main',
    });

    const result = await repo.run([
      'changeset',
      '--packages',
      'nope',
      '--bump',
      'minor',
      '--label',
      'Feature',
      '--message',
      'x',
    ]);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Encountered 1 problem(s) with the command options:
        1. Package "nope" passed to --packages is not in the workspace

      ",
        "stdout": "",
      }
    `);
  });

  it('validate with an invalid changeset', async () => {
    const repo = await createRepo({
      packages: PACKAGES,
      flows: STABLE_FLOW,
      branch: 'main',
    });
    const flowDir = path.join(repo.dir, '.versionflow/stable');
    await mkdir(flowDir, { recursive: true });
    await writeFile(path.join(flowDir, 'a.md'), 'no front matter');

    const result = await repo.run(['validate']);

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

  it('init --yes when a config already exists', async () => {
    const repo = await createRepo({
      packages: PACKAGES,
      flows: STABLE_FLOW,
      branch: 'main',
    });

    const result = await repo.run(['init', '--yes']);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Configuration file already exists in .versionflow/config.json
      ",
        "stdout": "",
      }
    `);
  });

  it('status with app at version banana', async () => {
    const repo = await createRepo({
      packages: { app: { version: 'banana' } },
      flows: STABLE_FLOW,
      changesets: MINOR_CHANGESET,
      branch: 'main',
    });

    const result = await repo.run(['status']);

    expect({
      exitCode: result.exitCode,
      stdout: result.stdout,
      stderr: result.stderr,
    }).toEqual({
      exitCode: 1,
      stdout: '',
      stderr: 'error  Unexpected error: Invalid version: banana\n',
    });
  });
});
