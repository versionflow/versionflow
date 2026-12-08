import type { ParseResult } from '../../shared/types/parse-result.js';
import type { ReleasePrInputs } from './release-pr-inputs.js';
import { parseBooleanInput } from './parse-boolean-input.js';
import { parseListInput } from './parse-list-input.js';
import { parseReleaseTarget } from './parse-release-target.js';

const COMMIT_SHA_PATTERN = /^[0-9a-f]{40}$/;

/**
 * Turns the raw `release-pr` inputs into their values, with defaults for the
 * unset or empty ones, or lists every problem in them. `cut` is read in lower
 * case.
 */
export function parseReleasePrInputs(
  raw: Record<string, string>,
  context: { refName: string; refType: string },
): ParseResult<ReleasePrInputs> {
  const target = parseReleaseTarget(raw, {
    ...context,
    pullRequestBase: undefined,
  });
  const freeze = parseBooleanInput('freeze', raw['freeze'], false);
  const draft = parseBooleanInput('draft', raw['draft'], false);
  const cut = raw['cut']?.toLowerCase() || undefined;

  const problems = target.ok ? [] : [...target.problems];
  if (!freeze.ok) problems.push(...freeze.problems);
  if (!draft.ok) problems.push(...draft.problems);
  if (cut !== undefined && !COMMIT_SHA_PATTERN.test(cut)) {
    problems.push(
      `\`cut\` must be a full 40-character commit sha, got ${JSON.stringify(raw['cut'])}.`,
    );
  }
  if (cut !== undefined && !(freeze.ok && freeze.value)) {
    problems.push('`cut` requires `freeze: true`.');
  }
  if (/[\r\n]/.test(raw['title'] ?? '')) {
    problems.push('`title` must be a single line.');
  }

  if (!target.ok || !freeze.ok || !draft.ok || problems.length > 0) {
    return { ok: false, problems };
  }
  const title = raw['title'] || `Release ${target.value.baseBranch}`;
  return {
    ok: true,
    value: {
      ...target.value,
      freeze: freeze.value,
      draft: draft.value,
      cut,
      title,
      commitMessage: raw['commit-message'] || title,
      bodyHeader: raw['body-header'] || undefined,
      bodyFooter: raw['body-footer'] || undefined,
      labels: parseListInput(raw['labels']),
    },
  };
}
