import type { CliResult } from '@versionflow/test-fixtures/cli';

import { normalizeCliResult } from './normalize-cli-result.js';
import { registryUrl } from './registry/registry-url.js';

/**
 * `normalizeCliResult` for a publish that reaches the package manager. The
 * package manager inherits the CLI's stdio, so its lines (tarball details,
 * lifecycle script output) land in the same streams and vary by version and
 * machine: the block between the plan summary and the results becomes
 * `<package manager output>`, and npm's `notice`/`warn` lines are dropped
 * from stderr. The run's registry URL becomes `<registry>/` and a snapshot
 * version `<snapshot>`.
 */
export function normalizePublishResult(
  result: CliResult,
  fixtureDir: string,
): CliResult {
  const normalized = normalizeCliResult(result, fixtureDir);

  return {
    ...normalized,
    stdout: normalized.stdout
      .replaceAll(registryUrl(), '<registry>/')
      .replace(/0\.0\.0-\d{14}/g, '<snapshot>')
      .replace(
        /(To publish\n(?: {4}.*\n)+\n)[\s\S]*?(?=stable\n {4}[✓✗•])/,
        '$1<package manager output>\n',
      ),
    stderr: normalized.stderr.replace(/^npm (notice|warn)\b.*\n/gm, ''),
  };
}
