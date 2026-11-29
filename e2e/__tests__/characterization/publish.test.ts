import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import type { Repo } from '@versionflow/test-fixtures/repo';

import { createPrivateAppRepo } from '../../src/create-private-app-repo.js';
import { normalizeCliResult } from '../../src/normalize-cli-result.js';
import { setPackageManagerField } from '../../src/set-package-manager-field.js';

async function markAppPublic(repo: Repo): Promise<void> {
  const file = path.join(repo.dir, 'packages/app/package.json');
  const manifest = JSON.parse(await readFile(file, 'utf-8')) as Record<
    string,
    unknown
  >;
  delete manifest['private'];
  await writeFile(file, `${JSON.stringify(manifest, null, 2)}\n`);
  await repo.git(['commit', '-qam', 'public']);
}

describe('publish: complete run, package manager detection, tags', () => {
  it('publish --dry-run', async () => {
    const repo = await createPrivateAppRepo();

    const result = await repo.run(['publish', '--dry-run']);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 0,
        "stderr": "",
        "stdout": "
      Nothing to publish — no publishable packages in "stable". Private packages are never published.
      Git tags (dry run, none created)
        + @vf-<scope>/app@1.0.0  would be created
      ",
      }
    `);
  });

  it('publish --yes', async () => {
    const repo = await createPrivateAppRepo();

    const result = await repo.run(['publish', '--yes']);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 0,
        "stderr": "",
        "stdout": "
      Nothing to publish — no publishable packages in "stable". Private packages are never published.
      Git tags
        ✓ @vf-<scope>/app@1.0.0  created
      ",
      }
    `);
  });

  it('publish --yes with a stale lock file for the app tag', async () => {
    const repo = await createPrivateAppRepo();
    const lockPath = path.join(
      repo.dir,
      '.git',
      'refs',
      'tags',
      `${repo.packageName('app')}@1.0.0.lock`,
    );
    await mkdir(path.dirname(lockPath), { recursive: true });
    await writeFile(lockPath, '');

    const result = normalizeCliResult(
      await repo.run(['publish', '--yes']),
      repo.dir,
    );

    // Everything from `fatal:` on is git's own text, which varies by git
    // version, and the failed tag is the last thing printed.
    expect({
      ...result,
      stdout: result.stdout.replace(/fatal:[\s\S]*$/, '<git error>\n'),
    }).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  1 git tag(s) could not be created. The packages are published; run "versionflow publish" again to create the missing tags.
      ",
        "stdout": "
      Nothing to publish — no publishable packages in "stable". Private packages are never published.
      Git tags
        ✗ @vf-<scope>/app@1.0.0  <git error>
      ",
      }
    `);
  });

  it('publish --dry-run --report-file . (a directory)', async () => {
    const repo = await createPrivateAppRepo();

    const result = await repo.run([
      'publish',
      '--dry-run',
      '--report-file',
      '.',
    ]);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Could not write the publish report to <repo>: EISDIR: illegal operation on a directory, open '<repo>'
      ",
        "stdout": "
      Nothing to publish — no publishable packages in "stable". Private packages are never published.
      Git tags (dry run, none created)
        + @vf-<scope>/app@1.0.0  would be created
      ",
      }
    `);
  });

  it('publish --dry-run with packageManager bun@1.1.0', async () => {
    const repo = await createPrivateAppRepo();
    await setPackageManagerField(repo, 'bun@1.1.0');

    const result = await repo.run(['publish', '--dry-run']);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Detected package manager "bun" is not supported for publishing yet. VersionFlow currently supports npm, pnpm and Yarn.
      ",
        "stdout": "",
      }
    `);
  });

  it('publish --dry-run with packageManager yarn@1.22.22', async () => {
    const repo = await createPrivateAppRepo();
    await setPackageManagerField(repo, 'yarn@1.22.22');

    const result = await repo.run(['publish', '--dry-run']);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 0,
        "stderr": "",
        "stdout": "Yarn classic (1.x) detected: publishing with npm.

      Nothing to publish — no publishable packages in "stable". Private packages are never published.
      Git tags (dry run, none created)
        + @vf-<scope>/app@1.0.0  would be created
      ",
      }
    `);
  });

  it('publish without --yes and without a TTY', async () => {
    const repo = await createPrivateAppRepo();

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

  // Without a workspace manifest the workspace holds only the root package, so
  // the flow's package is reported as missing from the workspace, before any
  // registry query.
  it('publish --dry-run with a public app and no pnpm-workspace.yaml', async () => {
    const repo = await createPrivateAppRepo();
    await markAppPublic(repo);
    await rm(path.join(repo.dir, 'pnpm-workspace.yaml'));
    await repo.git(['commit', '-qam', 'no pnpm workspace']);

    const result = await repo.run(['publish', '--dry-run']);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Encountered 1 problem(s) while checking release flow packages in .versionflow/config.json:
        1. Package "@vf-<scope>/app" does not exist in the workspace. at releaseFlows.stable.include.0

      ",
        "stdout": "",
      }
    `);
  });

  // A run that fails before it reaches an outcome writes no report file.
  it('publish --dry-run --report-file report.json with a public app and no pnpm-workspace.yaml: no report', async () => {
    const repo = await createPrivateAppRepo();
    await markAppPublic(repo);
    await rm(path.join(repo.dir, 'pnpm-workspace.yaml'));
    await repo.git(['commit', '-qam', 'no pnpm workspace']);

    const result = await repo.run([
      'publish',
      '--dry-run',
      '--report-file',
      'report.json',
    ]);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Encountered 1 problem(s) while checking release flow packages in .versionflow/config.json:
        1. Package "@vf-<scope>/app" does not exist in the workspace. at releaseFlows.stable.include.0

      ",
        "stdout": "",
      }
    `);
    await expect(
      readFile(path.join(repo.dir, 'report.json'), 'utf-8'),
    ).rejects.toThrow('ENOENT');
  });

  it('publish --yes --flows nope', async () => {
    const repo = await createPrivateAppRepo();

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

  it('publish --yes on feature/x', async () => {
    // The trailing space after the header is real CLI output; keep it (an editor trimming it breaks the test).
    const repo = await createPrivateAppRepo({ branch: 'feature/x' });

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

  it('publish --dry-run with a detached HEAD', async () => {
    const repo = await createPrivateAppRepo();
    await repo.git(['checkout', '-q', '--detach']);

    const result = await repo.run(['publish', '--dry-run']);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Cannot determine branch name in detached HEAD state. Please check out a named branch and retry.
      ",
        "stdout": "",
      }
    `);
  });

  it('publish --dry-run with .git deleted', async () => {
    const repo = await createPrivateAppRepo();
    await rm(path.join(repo.dir, '.git'), { recursive: true, force: true });

    const result = normalizeCliResult(
      await repo.run(['publish', '--dry-run']),
      repo.dir,
    );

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
