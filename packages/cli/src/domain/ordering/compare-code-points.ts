/**
 * Compares two strings in code-point order, which is the same on every
 * machine whatever its locale.
 */
export function compareCodePoints(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}
