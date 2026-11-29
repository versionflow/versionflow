import type { CliResult } from '@versionflow/test-fixtures/cli';
import type { Repo } from '@versionflow/test-fixtures/repo';

import { runNormalized } from './run-normalized.js';

/**
 * Runs the CLI in `repo` once per entry of `runs`, at the same time, and
 * returns each normalised result next to its arguments, in the order given.
 */
export function runAllNormalized(
  repo: Repo,
  runs: string[][],
): Promise<{ args: string[]; result: CliResult }[]> {
  return Promise.all(
    runs.map(async (args) => ({
      args,
      result: await runNormalized(repo, args),
    })),
  );
}
