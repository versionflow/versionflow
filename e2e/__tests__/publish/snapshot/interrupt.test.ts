import { describe, expect, it } from 'vitest';
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { chmod, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';

import type { PackageManagerName } from '@versionflow/test-fixtures/fixture';
import type { Repo } from '@versionflow/test-fixtures/repo';
import type { RunningCli } from '@versionflow/test-fixtures/cli';
import { startCli } from '@versionflow/test-fixtures/cli';
import { holdLibPublish } from '../../../src/hold-lib-publish.js';
import { aliveAmong } from '../../../src/processes/alive-among.js';
import { descendantsOf } from '../../../src/processes/descendants-of.js';
import { createPublishRepo } from '../../../src/publish-repo.js';
import { fetchPackageMetadata } from '../../../src/registry/fetch-package-metadata.js';
import { registryUrl } from '../../../src/registry/registry-url.js';
import { waitFor } from '../../../src/wait-for.js';

const execFileAsync = promisify(execFile);

const PACKAGE_MANAGERS: PackageManagerName[] = ['pnpm', 'npm', 'yarn'];

/**
 * A non-`exec` wrapper in front of the real package manager, as Volta-style
 * and Windows `.cmd` shims are: the CLI's direct child is the shell, and the
 * package manager runs as its child.
 */
async function createShimDir(
  packageManager: PackageManagerName,
  markerDir: string,
): Promise<string> {
  const { stdout } = await execFileAsync('sh', [
    '-c',
    `command -v ${packageManager}`,
  ]);
  const realPath = stdout.trim();
  const shimDir = path.join(markerDir, 'shim');
  await mkdir(shimDir);
  const shimPath = path.join(shimDir, packageManager);
  await writeFile(shimPath, `#!/bin/sh\n"${realPath}" "$@"\n`);
  await chmod(shimPath, 0o755);
  return shimDir;
}

/**
 * One package, `lib`, with its publish held in `prepack`, which pnpm, npm and
 * Yarn all run before packing for a publish. Holding on a marker rather than
 * a sleep makes the interrupt land inside the publish every time, on any
 * machine.
 */
async function createHeldRepo(packageManager: PackageManagerName) {
  const repo = await createPublishRepo({
    packages: { lib: { version: '1.0.0' } },
    flows: {
      stable: { type: 'stable', include: ['lib'], releaseBranch: 'main' },
    },
    branch: 'main',
    packageManager,
  });

  return { repo, ...(await holdLibPublish(repo, 'prepack')) };
}

function startSnapshot(
  repo: Repo,
  ownProcessGroup: boolean,
  shimDir: string | undefined,
): RunningCli {
  return startCli(
    [
      'publish-snapshot',
      '--packages',
      repo.packageName('lib'),
      '--registry',
      registryUrl(),
      '--yes',
    ],
    {
      cwd: repo.dir,
      ownProcessGroup,
      env:
        shimDir === undefined
          ? {}
          : {
              PATH: `${shimDir}${path.delimiter}${process.env['PATH'] ?? ''}`,
            },
    },
  );
}

describe.each(PACKAGE_MANAGERS)(
  'publish-snapshot — interrupted during a publish (%s)',
  (packageManager) => {
    it.each([
      { signal: 'SIGINT', exitCode: 130, target: 'the CLI alone', shim: false },
      {
        signal: 'SIGTERM',
        exitCode: 143,
        target: 'the CLI alone',
        shim: false,
      },
      {
        signal: 'SIGINT',
        exitCode: 130,
        target: 'the process group',
        shim: false,
      },
      { signal: 'SIGINT', exitCode: 130, target: 'the CLI alone', shim: true },
      { signal: 'SIGTERM', exitCode: 143, target: 'the CLI alone', shim: true },
    ] as const)(
      '$signal to $target (shim in front: $shim) stops the publish before restoring package.json',
      async ({ signal, exitCode: expectedExitCode, target, shim }) => {
        const { repo, markerDir, track } = await createHeldRepo(packageManager);
        const shimDir = shim
          ? await createShimDir(packageManager, markerDir)
          : undefined;
        const treeBefore = await repo.snapshot();
        const toGroup = target === 'the process group';

        const cli = startSnapshot(repo, toGroup, shimDir);
        track(cli, []);
        await waitFor(
          () => existsSync(path.join(markerDir, 'started')),
          'the publish to start',
        );
        const publishProcesses = await descendantsOf(cli.pid);
        track(cli, publishProcesses);
        expect(publishProcesses).not.toEqual([]);

        if (toGroup) {
          cli.signalGroup(signal);
        } else {
          cli.signal(signal);
        }
        const exitCode = await cli.exited;
        const survivors = await aliveAmong(publishProcesses);

        // Let any survivor finish what it was doing, then look at what reached
        // the registry.
        await writeFile(path.join(markerDir, 'release'), '');
        await waitFor(
          async () => (await aliveAmong(publishProcesses)).length === 0,
          'the publish processes to exit',
        );
        await cli.result;
        const metadata = await fetchPackageMetadata(repo.packageName('lib'));

        expect({
          exitCode,
          survivors,
          published: Object.keys(metadata.versions),
          distTags: metadata['dist-tags'],
        }).toEqual({
          exitCode: expectedExitCode,
          survivors: [],
          published: [],
          distTags: {},
        });
        expect(await repo.snapshot()).toEqual(treeBefore);
        expect(await repo.git(['status', '--porcelain'])).toBe('');
      },
    );
  },
);
