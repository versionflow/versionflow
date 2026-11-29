import { describe, expect, it } from 'vitest';
import { existsSync, realpathSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

import type { CliResult } from '@versionflow/test-fixtures/cli';
import { startCli } from '@versionflow/test-fixtures/cli';
import { holdLibPublish } from '../../src/hold-lib-publish.js';
import { normalizePublishResult } from '../../src/normalize-publish-result.js';
import { aliveAmong } from '../../src/processes/alive-among.js';
import { childrenOf } from '../../src/processes/children-of.js';
import { descendantsOf } from '../../src/processes/descendants-of.js';
import { createPublishRepo } from '../../src/publish-repo.js';
import { readPublishReport } from '../../src/read-publish-report.js';
import { publishedVersions } from '../../src/registry/published-versions.js';
import { registryUrl } from '../../src/registry/registry-url.js';
import { waitFor } from '../../src/wait-for.js';

/**
 * `lib` and `app` (which depends on `lib`, so `lib` is published first), with
 * `lib`'s publish held in its `prepublishOnly`. Holding on a marker rather
 * than a sleep makes the kill land inside the publish every time, on any
 * machine.
 */
async function createHeldRepo() {
  const repo = await createPublishRepo({
    packages: {
      lib: { version: '1.0.0' },
      app: { version: '1.0.0', deps: { lib: '^1.0.0' } },
    },
    flows: {
      stable: {
        type: 'stable',
        include: ['lib', 'app'],
        releaseBranch: 'main',
      },
    },
    branch: 'main',
  });
  const { markerDir, track } = await holdLibPublish(repo, 'prepublishOnly');

  /**
   * Start the CLI, wait until `lib`'s publish is held, SIGKILL the package
   * manager (the CLI's own child, not the CLI), then release the hold and
   * return the CLI's result.
   */
  async function runAndKillPackageManager(args: string[]): Promise<CliResult> {
    const running = startCli(args, { cwd: repo.dir });
    track(running, []);
    await waitFor(
      () => existsSync(path.join(markerDir, 'started')),
      'lib’s publish to start',
    );
    const publishProcesses = await descendantsOf(running.pid);
    track(running, publishProcesses);

    const [packageManager, ...others] = await childrenOf(running.pid);
    expect(others).toEqual([]);
    if (packageManager === undefined) {
      throw new Error('The CLI has no child process during the publish');
    }
    const holdPid = Number(
      await readFile(path.join(markerDir, 'started'), 'utf-8'),
    );
    expect(await descendantsOf(packageManager)).toContain(holdPid);

    process.kill(packageManager, 'SIGKILL');
    await running.exited;

    // The hold script outlives the package manager and keeps the CLI's
    // output streams open: release it so the result can settle.
    await writeFile(path.join(markerDir, 'release'), '');
    await waitFor(
      async () => (await aliveAmong(publishProcesses)).length === 0,
      'the publish processes to exit',
    );
    return running.result;
  }

  return { repo, runAndKillPackageManager };
}

describe('a package manager killed by a signal during a publish', () => {
  it('publish --yes: the killed package fails, the next is skipped, nothing is tagged', async () => {
    const { repo, runAndKillPackageManager } = await createHeldRepo();

    const result = await runAndKillPackageManager([
      'publish',
      '--yes',
      '--report-file',
      'report.json',
    ]);

    expect(normalizePublishResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "",
        "stdout": "Registry: <registry>/

      stable
        To publish
          @vf-<scope>/lib  1.0.0  (latest)
          @vf-<scope>/app  1.0.0  (latest)

      <package manager output>
      stable
          ✗ @vf-<scope>/lib  1.0.0  pnpm publish was terminated by SIGKILL in <repo>/packages/lib
          • @vf-<scope>/app  1.0.0  (skipped)

      ",
      }
    `);

    expect(await repo.git(['tag', '--list'])).toBe('');
    expect(await publishedVersions(repo.packageName('lib'))).toEqual([]);
    expect(await publishedVersions(repo.packageName('app'))).toEqual([]);

    const report = await readPublishReport(path.join(repo.dir, 'report.json'));
    expect(report.success).toBe(false);
    expect(
      report.packages.map(({ name, outcome, error }) => ({
        name,
        outcome,
        error,
      })),
    ).toEqual([
      {
        name: repo.packageName('lib'),
        outcome: 'failed',
        error: `pnpm publish was terminated by SIGKILL in ${path.join(realpathSync(repo.dir), 'packages', 'lib')}`,
      },
      { name: repo.packageName('app'), outcome: 'skipped', error: undefined },
    ]);
    expect(report.gitTags).toEqual([]);
  });

  it('publish-snapshot --yes: the killed package fails, the next is skipped, package.json files are restored', async () => {
    const { repo, runAndKillPackageManager } = await createHeldRepo();
    const treeBefore = await repo.snapshot();

    const result = await runAndKillPackageManager([
      'publish-snapshot',
      '--packages',
      `${repo.packageName('lib')},${repo.packageName('app')}`,
      '--registry',
      registryUrl(),
      '--yes',
    ]);

    expect(normalizePublishResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "",
        "stdout": "Registry: <registry>/

      stable
        To publish
          @vf-<scope>/lib  <snapshot>  (snapshot)
          @vf-<scope>/app  <snapshot>  (snapshot)

      <package manager output>
      stable
          ✗ @vf-<scope>/lib  <snapshot>  pnpm publish was terminated by SIGKILL in <repo>/packages/lib
          • @vf-<scope>/app  <snapshot>  (skipped)

      ",
      }
    `);

    expect(await repo.snapshot()).toEqual(treeBefore);
    expect(await repo.git(['status', '--porcelain'])).toBe('');
    expect(await publishedVersions(repo.packageName('lib'))).toEqual([]);
    expect(await publishedVersions(repo.packageName('app'))).toEqual([]);
  });
});
