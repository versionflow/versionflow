import { DEFAULT_CLI_COMMAND } from '../../shared/constants/default-cli-command.js';
import type { ParseResult } from '../../shared/types/parse-result.js';
import type { ReleasePrInputs } from '../../shared/types/release-pr-inputs.js';
import { parseBooleanInput } from './parse-boolean-input.js';
import { parseListInput } from './parse-list-input.js';

const COMMIT_SHA_PATTERN = /^[0-9a-f]{40}$/;

/**
 * Turns the raw `release-pr` inputs into their values, with defaults for the
 * unset or empty ones, or lists every problem in them.
 */
export function parseReleasePrInputs(
  raw: Record<string, string>,
  context: { refName: string },
): ParseResult<ReleasePrInputs> {
  const token = raw['token'] ?? '';
  const baseBranch = raw['base-branch'] || context.refName;
  const branch = raw['branch'] || `versionflow-release/${baseBranch}`;
  const flows = parseListInput(raw['flows']);
  const freeze = parseBooleanInput('freeze', raw['freeze'], false);
  const draft = parseBooleanInput('draft', raw['draft'], false);
  const cut = raw['cut'] || undefined;
  const title = raw['title'] || `Release ${baseBranch}`;

  const problems: string[] = [];
  if (token === '') problems.push('`token` is empty.');
  if (branch === baseBranch) {
    problems.push('`branch` must differ from `base-branch`.');
  }
  if (!freeze.ok) problems.push(...freeze.problems);
  if (!draft.ok) problems.push(...draft.problems);
  if (cut !== undefined && !COMMIT_SHA_PATTERN.test(cut)) {
    problems.push(
      `\`cut\` must be a full 40-character commit sha, got "${cut}".`,
    );
  }
  if (cut !== undefined && !(freeze.ok && freeze.value)) {
    problems.push('`cut` requires `freeze: true`.');
  }
  if (/[\r\n]/.test(title)) problems.push('`title` must be a single line.');

  if (!freeze.ok || !draft.ok || problems.length > 0) {
    return { ok: false, problems };
  }
  return {
    ok: true,
    value: {
      token,
      baseBranch,
      branch,
      flows: flows.length > 0 ? flows : undefined,
      freeze: freeze.value,
      draft: draft.value,
      cut,
      cli: raw['cli'] || DEFAULT_CLI_COMMAND,
      title,
      commitMessage: raw['commit-message'] || title,
      bodyHeader: raw['body-header'] || undefined,
      bodyFooter: raw['body-footer'] || undefined,
      labels: parseListInput(raw['labels']),
    },
  };
}
