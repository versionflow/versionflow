/**
 * Reads action inputs from their `INPUT_*` variables (`base-branch` from
 * `INPUT_BASE_BRANCH`), trimmed; an unset input is `''`.
 */
export function readInputs(names: string[]): Record<string, string> {
  return Object.fromEntries(
    names.map((name) => {
      const variable = `INPUT_${name.toUpperCase().replaceAll('-', '_')}`;
      return [name, (process.env[variable] ?? '').trim()];
    }),
  );
}
