import { realpathSync } from 'node:fs';

import type { CliResult } from '@versionflow/test-fixtures/cli';

import { normalizeScope } from './normalize-scope.js';

const ANSI_ESCAPE = '\u001b';

/**
 * Makes a CLI result machine-independent so it can be pinned in an inline
 * snapshot: the fixture directory (resolved and as given) becomes `<repo>` and
 * the generated package scope becomes `@vf-<scope>`. Refuses coloured output.
 */
export function normalizeCliResult(
  result: CliResult,
  fixtureDir: string,
): CliResult {
  if (
    result.stdout.includes(ANSI_ESCAPE) ||
    result.stderr.includes(ANSI_ESCAPE)
  ) {
    throw new Error(
      'ANSI escape in CLI output: characterization tests run without colour',
    );
  }
  const normalize = (text: string): string =>
    normalizeScope(
      text
        .replaceAll(realpathSync(fixtureDir), '<repo>')
        .replaceAll(fixtureDir, '<repo>'),
    );
  return {
    exitCode: result.exitCode,
    stdout: normalize(result.stdout),
    stderr: normalize(result.stderr),
  };
}
