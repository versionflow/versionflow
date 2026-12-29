import type { ParseResult } from '../../shared/types/parse-result.js';
import type { ReleaseInputs } from './release-inputs.js';

const REPOSITORY_PATTERN = /^[^/\s]+\/[^/\s]+$/;

/**
 * Turns the raw `release` inputs into their values, with defaults for the empty
 * directories, or lists every problem in them. `token` is required only in
 * `apply` mode.
 */
export function parseReleaseInputs(
  raw: Record<string, string>,
): ParseResult<ReleaseInputs> {
  const mode = raw['mode'];
  const token = raw['token'] || undefined;
  const outputRepository = raw['output-repository'] ?? '';

  const problems: string[] = [];
  if (mode !== 'plan' && mode !== 'apply') {
    problems.push(
      `\`mode\` must be \`plan\` or \`apply\`, got ${JSON.stringify(mode ?? '')}.`,
    );
  }
  if (!REPOSITORY_PATTERN.test(outputRepository)) {
    problems.push(
      `\`output-repository\` must be \`<owner>/<name>\`, got ${JSON.stringify(outputRepository)}.`,
    );
  }
  if (mode === 'apply' && token === undefined) {
    problems.push('`token` is empty.');
  }

  if (problems.length > 0 || (mode !== 'plan' && mode !== 'apply')) {
    return { ok: false, problems };
  }
  return {
    ok: true,
    value: {
      mode,
      token,
      outputRepository,
      sourceDirectory: raw['source-directory'] || 'source',
      packageDirectory: raw['package-directory'] || 'packages/action',
    },
  };
}
