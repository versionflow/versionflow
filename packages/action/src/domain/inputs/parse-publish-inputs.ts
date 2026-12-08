import type { ParseResult } from '../../shared/types/parse-result.js';
import type { PublishInputs } from './publish-inputs.js';
import { parseBooleanInput } from './parse-boolean-input.js';
import { parseReleaseTarget } from './parse-release-target.js';

/**
 * Turns the raw `publish` inputs into their values, with defaults for the unset
 * or empty ones, or lists every problem in them.
 */
export function parsePublishInputs(
  raw: Record<string, string>,
  context: {
    refName: string;
    refType: string;
    pullRequestBase: string | undefined;
  },
): ParseResult<PublishInputs> {
  const target = parseReleaseTarget(raw, context);
  const publishFrom = raw['publish-from'] || 'merge-commit';
  const pushTags = parseBooleanInput('push-tags', raw['push-tags'], true);
  const isKnownPublishFrom =
    publishFrom === 'merge-commit' || publishFrom === 'release-commit';

  const problems = target.ok ? [] : [...target.problems];
  if (!isKnownPublishFrom) {
    problems.push(
      `\`publish-from\` must be \`merge-commit\` or \`release-commit\`, got ${JSON.stringify(publishFrom)}.`,
    );
  }
  if (!pushTags.ok) problems.push(...pushTags.problems);

  if (!target.ok || !isKnownPublishFrom || !pushTags.ok) {
    return { ok: false, problems };
  }
  return {
    ok: true,
    value: { ...target.value, publishFrom, pushTags: pushTags.value },
  };
}
