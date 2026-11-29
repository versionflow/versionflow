/**
 * Reads a registry URL out of `<pm> config get <key>`. Returns `undefined`
 * for a key that is not set (npm and pnpm print the string `undefined`, Yarn
 * prints `null`) and for a failed lookup, one ended by a signal
 * (`exitCode: null`) included.
 */
export function parseRegistryConfigValue({
  stdout,
  exitCode,
}: {
  stdout: string;
  exitCode: number | null;
}): string | undefined {
  if (exitCode !== 0) {
    return undefined;
  }

  const trimmed = stdout.trim();

  return trimmed === '' || trimmed === 'undefined' || trimmed === 'null'
    ? undefined
    : trimmed;
}
