import type { CliResult } from '@versionflow/test-fixtures/cli';

import { normalizeCliResult } from './normalize-cli-result.js';

const ANSI_ESCAPE = '\u001b';

/**
 * `normalizeCliResult` for the one characterization file that sees colour:
 * every escape becomes the literal `<ESC>` first, so the codes stay visible
 * and exact in an inline snapshot. The CLI never prints `<ESC>` itself.
 */
export function normalizeColouredCliResult(
  result: CliResult,
  fixtureDir: string,
): CliResult {
  return normalizeCliResult(
    {
      exitCode: result.exitCode,
      stdout: result.stdout.replaceAll(ANSI_ESCAPE, '<ESC>'),
      stderr: result.stderr.replaceAll(ANSI_ESCAPE, '<ESC>'),
    },
    fixtureDir,
  );
}
