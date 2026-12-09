/** A copy of the process environment. */
export function readEnvironment(): Record<string, string | undefined> {
  return { ...process.env };
}
