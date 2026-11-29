import { join } from 'node:path';
import type { PackageJSON } from '@manypkg/tools';
import { SIGINT_EXIT_CODE } from '../../shared/constants/sigint-exit-code.js';
import { readTextFileSync, writeTextFileSync } from '../../effects/fs/index.js';
import { onProcessSignal } from '../../effects/process/index.js';
import type { PublishPlan } from '../../shared/types/publish.js';
import { PROCESSES_STILL_RUNNING_ERROR_NAME } from '../../shared/constants/processes-still-running-error-name.js';
import { buildSnapshotPackageJson } from '../../domain/snapshot/index.js';
import { SnapshotRestoreError } from './snapshot-restore-error.js';

const SIGNAL_EXIT_CODES = {
  SIGINT: SIGINT_EXIT_CODE,
  SIGTERM: 143,
} as const;

/**
 * Run `run` while every package in the plan has its `package.json` rewritten
 * for the snapshot, then put the original bytes back — on success, on failure,
 * and on SIGINT/SIGTERM. Files are read as raw text so exactly what was read is
 * what is restored.
 *
 * On a signal, `run`'s abort signal is aborted with the signal's name, and the
 * files are restored only once `run` has settled: `run` must stop whatever it
 * started (a package manager still running would otherwise publish the
 * restored, real version) and settle only when it has. Then `onInterrupted` is
 * called with the signal's exit code and the absolute paths of the files that
 * could not be restored. A second signal while
 * `run` is stopping changes nothing; the listeners stay installed until the
 * files are restored, so it cannot end the process first.
 *
 * If `run` rejects with an error named `PROCESSES_STILL_RUNNING_ERROR_NAME`
 * (a process it started could not be stopped), the files are left as
 * snapshot and reported as not restored: a publish still running would
 * otherwise read the restored manifest and publish the real version, which
 * cannot be taken back, while a snapshot manifest left on disk can.
 */
export async function withSnapshotPackageJsons<T>(
  input: {
    plan: PublishPlan;
    snapshotVersion: string;
    registryUrl: string;
    tag: string;
    onInterrupted: (interruption: {
      exitCode: number;
      unrestoredFilePaths: string[];
    }) => void;
  },
  run: (abortSignal: AbortSignal) => Promise<T>,
): Promise<T> {
  const { plan, snapshotVersion, registryUrl, tag, onInterrupted } = input;
  const snapshotPackageNames = new Set(
    plan.packagesToPublish.map((pkg) => pkg.name),
  );
  const originalFiles = new Map<string, string>();

  function restoreFiles(): string[] {
    const unrestoredFilePaths: string[] = [];

    for (const [filePath, originalContent] of originalFiles) {
      try {
        writeTextFileSync(filePath, originalContent);
      } catch {
        unrestoredFilePaths.push(filePath);
      }
    }

    return unrestoredFilePaths;
  }

  const stopController = new AbortController();
  let interruptionExitCode: number | undefined;

  const signalHandlers = (
    Object.entries(SIGNAL_EXIT_CODES) as [
      keyof typeof SIGNAL_EXIT_CODES,
      number,
    ][]
  ).map(([signal, exitCode]) => ({
    signal,
    handler: () => {
      if (interruptionExitCode !== undefined) return;
      interruptionExitCode = exitCode;
      stopController.abort(signal);
    },
  }));
  const unsubscribes: (() => void)[] = [];

  let outcome:
    | { succeeded: true; result: T }
    | { succeeded: false; error: unknown };

  try {
    for (const { signal, handler } of signalHandlers) {
      unsubscribes.push(onProcessSignal(signal, handler));
    }

    for (const pkg of plan.packagesToPublish) {
      const filePath = join(pkg.absoluteDirPath, 'package.json');
      const originalContent = readTextFileSync(filePath);
      originalFiles.set(filePath, originalContent);

      const rewritten = buildSnapshotPackageJson({
        packageJson: JSON.parse(originalContent) as PackageJSON,
        snapshotVersion,
        snapshotPackageNames,
        registryUrl,
        tag,
      });
      writeTextFileSync(filePath, JSON.stringify(rewritten, null, 2) + '\n');
    }

    outcome = {
      succeeded: true,
      result: await run(stopController.signal),
    };
  } catch (error) {
    outcome = { succeeded: false, error };
  }

  // Restored while the listeners are still installed, so a signal cannot end
  // the process halfway through the restore. The restore is synchronous: a
  // signal arriving during it is only seen if it is handled before the
  // listeners are removed, so the run may finish as if it had not come.
  const publishMayBeRunning =
    !outcome.succeeded &&
    outcome.error instanceof Error &&
    outcome.error.name === PROCESSES_STILL_RUNNING_ERROR_NAME;
  const unrestoredFilePaths = publishMayBeRunning
    ? [...originalFiles.keys()]
    : restoreFiles();
  for (const unsubscribe of unsubscribes) {
    unsubscribe();
  }

  if (interruptionExitCode !== undefined) {
    onInterrupted({
      exitCode: interruptionExitCode,
      unrestoredFilePaths,
    });
  }

  if (unrestoredFilePaths.length > 0) {
    throw new SnapshotRestoreError(
      unrestoredFilePaths,
      outcome.succeeded ? undefined : outcome.error,
    );
  }

  if (!outcome.succeeded) {
    throw outcome.error;
  }

  return outcome.result;
}
