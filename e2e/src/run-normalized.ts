import type { CliResult } from '@versionflow/test-fixtures/cli';
import type { Repo } from '@versionflow/test-fixtures/repo';

import { normalizeCliResult } from './normalize-cli-result.js';

/** Runs the CLI in `repo` and returns its result through `normalizeCliResult`. */
export async function runNormalized(
  repo: Repo,
  args: string[],
): Promise<CliResult> {
  return normalizeCliResult(await repo.run(args), repo.dir);
}
