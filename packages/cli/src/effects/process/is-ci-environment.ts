const FALSY_CI_VALUES = new Set(['', '0', 'false']);

/**
 * Whether the process runs under CI, by the common `CI` convention: set to
 * anything but an empty string, `0` or `false` (in any case).
 */
export function isCiEnvironment(env: NodeJS.ProcessEnv = process.env): boolean {
  const ci = env['CI'];

  return ci !== undefined && !FALSY_CI_VALUES.has(ci.trim().toLowerCase());
}
