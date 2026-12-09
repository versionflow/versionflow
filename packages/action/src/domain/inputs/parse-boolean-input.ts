import type { ParseResult } from '../../shared/types/parse-result.js';

/**
 * Reads the input `name` as `true` or `false` in any letter case; unset or empty
 * gives `fallback`.
 */
export function parseBooleanInput(
  name: string,
  raw: string | undefined,
  fallback: boolean,
): ParseResult<boolean> {
  if (!raw) return { ok: true, value: fallback };
  const lowered = raw.toLowerCase();
  if (lowered === 'true') return { ok: true, value: true };
  if (lowered === 'false') return { ok: true, value: false };
  return {
    ok: false,
    problems: [
      `\`${name}\` must be \`true\` or \`false\`, got ${JSON.stringify(raw)}.`,
    ],
  };
}
