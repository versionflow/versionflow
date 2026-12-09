/** Splits a comma-separated input into its trimmed, non-empty items. */
export function parseListInput(raw: string | undefined): string[] {
  return (raw ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item !== '');
}
