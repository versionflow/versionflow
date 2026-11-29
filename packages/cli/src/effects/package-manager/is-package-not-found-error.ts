/**
 * Error codes meaning "this package is not on the registry": npm's `E404` and
 * the equivalent pnpm reports when it fetches on its own.
 */
const NOT_FOUND_CODES = ['E404', 'ERR_PNPM_FETCH_404'];

/**
 * Decide whether a failed `<pm> view` means the package has never been published
 */
export function isPackageNotFoundError({
  stdout,
  stderr,
}: {
  stdout: string;
  stderr: string;
}): boolean {
  const code = parseErrorCode(stdout);

  if (code !== undefined) {
    return NOT_FOUND_CODES.includes(code);
  }

  // No JSON to read — a registry answered with something the package manager
  // could not shape. Match the codes as whole words, never a bare `404`.
  return NOT_FOUND_CODES.some((notFoundCode) =>
    new RegExp(`\\b${notFoundCode}\\b`).test(stderr),
  );
}

function parseErrorCode(stdout: string): string | undefined {
  let parsed: unknown;

  try {
    parsed = JSON.parse(stdout);
  } catch {
    return undefined;
  }

  if (typeof parsed !== 'object' || parsed === null || !('error' in parsed)) {
    return undefined;
  }

  const { error } = parsed;

  if (typeof error !== 'object' || error === null || !('code' in error)) {
    return undefined;
  }

  return typeof error.code === 'string' ? error.code : undefined;
}
