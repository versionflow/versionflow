/**
 * Whether the user asked for no color, following https://no-color.org: a
 * `NO_COLOR` set to any non-empty value disables color. It wins over
 * everything chalk would otherwise sniff: a terminal, `FORCE_COLOR`, CI
 * variables such as `GITHUB_ACTIONS`.
 */
export function isColorDisabled(env: NodeJS.ProcessEnv = process.env): boolean {
  const noColor = env['NO_COLOR'];

  return noColor !== undefined && noColor !== '';
}
