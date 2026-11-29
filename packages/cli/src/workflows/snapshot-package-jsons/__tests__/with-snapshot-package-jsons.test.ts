import { chmodSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PublishPlan } from '../../../shared/types/publish.js';
import { PROCESSES_STILL_RUNNING_ERROR_NAME } from '../../../shared/constants/processes-still-running-error-name.js';
import { withSnapshotPackageJsons } from '../with-snapshot-package-jsons.js';
import { createTempDir } from '../../../test-support/create-temp-dir.js';

const SNAPSHOT_VERSION = '0.0.0-20261020143005';
const REGISTRY_URL = 'http://reg.test/';

let root: string;
let uiPath: string;
let appPath: string;
let originalUi: string;
let originalApp: string;
let plan: PublishPlan;

function entry(
  name: string,
  dir: string,
): PublishPlan['packagesToPublish'][number] {
  return {
    flow: 'core',
    name,
    absoluteDirPath: dir,
    version: SNAPSHOT_VERSION,
    tag: 'snapshot',
    registryUrl: REGISTRY_URL,
  };
}

let onInterrupted: ReturnType<
  typeof vi.fn<
    (interruption: { exitCode: number; unrestoredFilePaths: string[] }) => void
  >
>;

function run(task: (abortSignal: AbortSignal) => Promise<unknown>) {
  return withSnapshotPackageJsons(
    {
      plan,
      snapshotVersion: SNAPSHOT_VERSION,
      registryUrl: REGISTRY_URL,
      tag: 'snapshot',
      onInterrupted,
    },
    task,
  );
}

function countListeners() {
  return [process.listenerCount('SIGINT'), process.listenerCount('SIGTERM')];
}

let listenersBefore: number[];

beforeEach(async () => {
  listenersBefore = countListeners();
  onInterrupted = vi.fn();
  root = await createTempDir();
  const uiDir = join(root, 'ui');
  const appDir = join(root, 'app');
  mkdirSync(uiDir);
  mkdirSync(appDir);
  uiPath = join(uiDir, 'package.json');
  appPath = join(appDir, 'package.json');
  // 4-space indent, no trailing newline: must survive byte for byte
  originalUi = JSON.stringify({ name: '@s/ui', version: '1.0.0' }, null, 4);
  originalApp = JSON.stringify(
    {
      name: '@s/app',
      version: '1.0.0',
      dependencies: { '@s/ui': 'workspace:*' },
    },
    null,
    2,
  );
  writeFileSync(uiPath, originalUi);
  writeFileSync(appPath, originalApp);
  plan = {
    packagesToPublish: [entry('@s/ui', uiDir), entry('@s/app', appDir)],
    alreadyPublished: [],
  };
});

afterEach(() => {
  vi.restoreAllMocks();
  expect(countListeners()).toEqual(listenersBefore);
  for (const path of [uiPath, appPath]) {
    chmodSync(path, 0o644);
  }
});

describe('withSnapshotPackageJsons', () => {
  it('rewrites every package.json while run executes', async () => {
    await run(() => {
      const ui = JSON.parse(readFileSync(uiPath, 'utf-8')) as {
        version: string;
      };
      const app = JSON.parse(readFileSync(appPath, 'utf-8')) as {
        version: string;
        dependencies: Record<string, string>;
      };
      expect(ui.version).toBe(SNAPSHOT_VERSION);
      expect(app.version).toBe(SNAPSHOT_VERSION);
      expect(app.dependencies['@s/ui']).toBe(SNAPSHOT_VERSION);
      return Promise.resolve();
    });
  });

  it('returns the result of run and restores the exact original bytes', async () => {
    await expect(run(() => Promise.resolve(42))).resolves.toBe(42);
    expect(readFileSync(uiPath, 'utf-8')).toBe(originalUi);
    expect(readFileSync(appPath, 'utf-8')).toBe(originalApp);
    expect(onInterrupted).not.toHaveBeenCalled();
  });

  it('restores and rethrows the original error when run rejects', async () => {
    const failure = new Error('publish blew up');
    await expect(run(() => Promise.reject(failure))).rejects.toBe(failure);
    expect(readFileSync(uiPath, 'utf-8')).toBe(originalUi);
    expect(readFileSync(appPath, 'utf-8')).toBe(originalApp);
    expect(onInterrupted).not.toHaveBeenCalled();
  });

  it.each([
    ['SIGINT', 130],
    ['SIGTERM', 143],
  ] as const)(
    'restores, then reports %s with exit code %i',
    async (signal, exitCode) => {
      const onDisk: string[][] = [];
      onInterrupted.mockImplementation(() => {
        onDisk.push([
          readFileSync(uiPath, 'utf-8'),
          readFileSync(appPath, 'utf-8'),
        ]);
      });

      await run(() => {
        process.emit(signal);
        return Promise.resolve();
      });

      expect(onInterrupted).toHaveBeenCalledExactlyOnceWith({
        exitCode,
        unrestoredFilePaths: [],
      });
      expect(onDisk).toEqual([[originalUi, originalApp]]);
    },
  );

  it('leaves no signal listeners behind, and listens only while run executes', async () => {
    const inside: number[][] = [];
    const plusOne = listenersBefore.map((count) => count + 1);

    await run(() => {
      inside.push(countListeners());
      return Promise.resolve();
    });
    expect(countListeners()).toEqual(listenersBefore);

    await run(() => {
      inside.push(countListeners());
      return Promise.reject(new Error('x'));
    }).catch(() => undefined);
    expect(countListeners()).toEqual(listenersBefore);

    await run(() => {
      inside.push(countListeners());
      process.emit('SIGTERM');
      return Promise.resolve();
    });
    expect(countListeners()).toEqual(listenersBefore);

    expect(inside).toEqual([plusOne, plusOne, plusOne]);
  });

  it('restores what it rewrote and rejects when a rewrite fails, without calling run', async () => {
    const missingDir = join(root, 'missing');
    mkdirSync(missingDir);
    plan = {
      packagesToPublish: [
        entry('@s/ui', join(root, 'ui')),
        entry('@s/missing', missingDir),
      ],
      alreadyPublished: [],
    };
    const task = vi.fn(() => Promise.resolve());

    await expect(run(task)).rejects.toMatchObject({ code: 'ENOENT' });

    expect(task).not.toHaveBeenCalled();
    expect(readFileSync(uiPath, 'utf-8')).toBe(originalUi);
    expect(countListeners()).toEqual(listenersBefore);
    expect(onInterrupted).not.toHaveBeenCalled();
  });

  it('rejects naming the unrestored path, with the original error as cause', async () => {
    const failure = new Error('publish blew up');
    const error: unknown = await run(() => {
      chmodSync(uiPath, 0o444);
      return Promise.reject(failure);
    }).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(Error);
    expect(error).toMatchObject({
      name: 'SnapshotRestoreError',
      unrestoredFilePaths: [uiPath],
      cause: failure,
    });
    expect(readFileSync(appPath, 'utf-8')).toBe(originalApp);
  });

  it('reports a restore failure on a signal', async () => {
    const appOnDisk: string[] = [];
    onInterrupted.mockImplementation(() => {
      appOnDisk.push(readFileSync(appPath, 'utf-8'));
    });

    await run(() => {
      chmodSync(uiPath, 0o444);
      process.emit('SIGINT');
      return Promise.resolve();
    }).catch(() => undefined);

    expect(onInterrupted).toHaveBeenCalledExactlyOnceWith({
      exitCode: 130,
      unrestoredFilePaths: [uiPath],
    });
    expect(appOnDisk).toEqual([originalApp]);
  });

  it('rejects when run succeeds but a restore fails', async () => {
    const error: unknown = await run(() => {
      chmodSync(uiPath, 0o444);
      return Promise.resolve();
    }).catch((caught: unknown) => caught);

    expect(error).toMatchObject({
      name: 'SnapshotRestoreError',
      unrestoredFilePaths: [uiPath],
    });
    expect((error as Error).cause).toBeUndefined();
  });

  it('keeps a non-Error rejection as the cause of the restore failure', async () => {
    // Typed `unknown`, as a caught value is: the lint rules allow throwing it.
    const reason: unknown = 'boom';
    const error: unknown = await run(() => {
      chmodSync(uiPath, 0o444);
      return Promise.resolve().then(() => {
        throw reason;
      });
    }).catch((caught: unknown) => caught);

    expect(error).toMatchObject({
      name: 'SnapshotRestoreError',
      unrestoredFilePaths: [uiPath],
      cause: 'boom',
    });
  });

  it.each([
    ['SIGINT', 130],
    ['SIGTERM', 143],
  ] as const)(
    'on %s, aborts run and restores only after run has settled',
    async (signal, exitCode) => {
      const events: string[] = [];
      let abortReason: unknown;
      onInterrupted.mockImplementation(() => {
        events.push(`interrupted, ui ${readFileSync(uiPath, 'utf-8')}`);
      });

      await run(
        (abortSignal) =>
          new Promise<void>((resolve) => {
            abortSignal.addEventListener('abort', () => {
              abortReason = abortSignal.reason;
              const ui = JSON.parse(readFileSync(uiPath, 'utf-8')) as {
                version: string;
              };
              events.push(`aborted, ui ${ui.version}`);
              // The package manager takes a while to exit.
              setTimeout(() => {
                const stillUi = JSON.parse(readFileSync(uiPath, 'utf-8')) as {
                  version: string;
                };
                events.push(`run settles, ui ${stillUi.version}`);
                resolve();
              }, 20);
            });
            process.emit(signal);
          }),
      );

      expect(abortReason).toBe(signal);
      expect(events).toEqual([
        `aborted, ui ${SNAPSHOT_VERSION}`,
        `run settles, ui ${SNAPSHOT_VERSION}`,
        `interrupted, ui ${originalUi}`,
      ]);
      expect(onInterrupted).toHaveBeenCalledExactlyOnceWith({
        exitCode,
        unrestoredFilePaths: [],
      });
    },
  );

  it('ignores a second signal while run is stopping, keeping the first exit code', async () => {
    const reasons: unknown[] = [];

    await run((abortSignal) => {
      abortSignal.addEventListener('abort', () => {
        reasons.push(abortSignal.reason);
      });
      process.emit('SIGINT');
      process.emit('SIGTERM');
      process.emit('SIGINT');
      return Promise.resolve();
    });

    expect(reasons).toEqual(['SIGINT']);
    expect(onInterrupted).toHaveBeenCalledExactlyOnceWith({
      exitCode: 130,
      unrestoredFilePaths: [],
    });
  });

  it('passes run a signal that is not aborted when nothing interrupts', async () => {
    let aborted: boolean | undefined;

    await run((abortSignal) => {
      aborted = abortSignal.aborted;
      return Promise.resolve();
    });

    expect(aborted).toBe(false);
  });

  it('leaves the snapshot files in place and reports them when a process run started is still running', async () => {
    const stillRunning = new Error('pnpm was stopped, but 123 is running.');
    stillRunning.name = PROCESSES_STILL_RUNNING_ERROR_NAME;

    const error: unknown = await run(() => {
      process.emit('SIGTERM');
      return Promise.reject(stillRunning);
    }).catch((caught: unknown) => caught);

    expect(onInterrupted).toHaveBeenCalledExactlyOnceWith({
      exitCode: 143,
      unrestoredFilePaths: [uiPath, appPath],
    });
    expect((error as Error).cause).toBe(stillRunning);
    for (const path of [uiPath, appPath]) {
      const { version } = JSON.parse(readFileSync(path, 'utf-8')) as {
        version: string;
      };
      expect(version).toBe(SNAPSHOT_VERSION);
    }
  });
});
