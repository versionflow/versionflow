import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { onTestFinished } from 'vitest';
import os from 'node:os';
import path from 'node:path';

import type { Repo } from '@versionflow/test-fixtures/repo';
import type { RunningCli } from '@versionflow/test-fixtures/cli';

import { aliveAmong } from './processes/alive-among.js';
import { descendantsOf } from './processes/descendants-of.js';
import { waitFor } from './wait-for.js';

export type HeldPublish = {
  /**
   * Holds `started` (the hold script's pid) once the publish is held; writing
   * a file named `release` into it lets the publish go on.
   */
  markerDir: string;
  /** Records the CLI the test started and the processes below it. */
  track: (running: RunningCli, pids: number[]) => void;
};

/**
 * Run as a lifecycle script of `lib`: says it has started, then holds the
 * publish until `release` appears in the marker directory, or gives up after
 * a minute, failing the publish.
 */
const HOLD_SCRIPT = `
import { existsSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const markerDir = process.argv[2];
writeFileSync(join(markerDir, 'started.tmp'), String(process.pid));
renameSync(join(markerDir, 'started.tmp'), join(markerDir, 'started'));

const deadline = Date.now() + 60_000;
setInterval(() => {
  if (existsSync(join(markerDir, 'release'))) process.exit(0);
  if (Date.now() > deadline) process.exit(1);
}, 25);
`;

/**
 * Gives the package at `packages/lib` a `lifecycleScript` that holds its
 * publish, and commits. When the current test finishes, pass or fail, the
 * hold is released, every tracked process still running is killed and waited
 * for, and the marker directory is removed.
 */
export async function holdLibPublish(
  repo: Repo,
  lifecycleScript: 'prepack' | 'prepublishOnly',
): Promise<HeldPublish> {
  const markerDir = await mkdtemp(path.join(os.tmpdir(), 'vf-e2e-held-'));
  const started = new Set<number>();
  const cli: { running?: RunningCli } = {};
  onTestFinished(async () => {
    // Release the hold first: a hold script still polling the marker
    // directory must see `release`, not a missing directory.
    await writeFile(path.join(markerDir, 'release'), '');
    cli.running?.signal('SIGKILL');
    for (const pid of cli.running === undefined
      ? []
      : await descendantsOf(cli.running.pid)) {
      started.add(pid);
    }
    for (const pid of await aliveAmong([...started])) {
      try {
        process.kill(pid, 'SIGKILL');
      } catch {
        // Already gone.
      }
    }
    await waitFor(
      async () => (await aliveAmong([...started])).length === 0,
      'every process the test started to exit',
    );
    await rm(markerDir, { recursive: true, force: true });
  });

  const scriptPath = path.join(markerDir, 'hold.mjs');
  await writeFile(scriptPath, HOLD_SCRIPT);
  const manifestPath = path.join(repo.dir, 'packages', 'lib', 'package.json');
  const manifest = JSON.parse(await readFile(manifestPath, 'utf-8')) as Record<
    string,
    unknown
  >;
  await writeFile(
    manifestPath,
    `${JSON.stringify(
      {
        ...manifest,
        scripts: {
          [lifecycleScript]: `node ${JSON.stringify(scriptPath)} ${JSON.stringify(markerDir)}`,
        },
      },
      null,
      2,
    )}\n`,
  );
  await repo.git(['commit', '-am', 'hold lib publish']);

  return {
    markerDir,
    track: (running, pids) => {
      cli.running = running;
      for (const pid of pids) started.add(pid);
    },
  };
}
