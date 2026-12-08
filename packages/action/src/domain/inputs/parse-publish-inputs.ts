import { DEFAULT_CLI_COMMAND } from '../../shared/constants/default-cli-command.js';
import type { ParseResult } from '../../shared/types/parse-result.js';
import type { PublishInputs } from '../../shared/types/publish-inputs.js';
import { parseBooleanInput } from './parse-boolean-input.js';
import { parseListInput } from './parse-list-input.js';

/**
 * Turns the raw `publish` inputs into their values, with defaults for the unset
 * or empty ones, or lists every problem in them.
 */
export function parsePublishInputs(
  raw: Record<string, string>,
  context: { refName: string; pullRequestBase: string | undefined },
): ParseResult<PublishInputs> {
  const token = raw['token'] ?? '';
  const baseBranch =
    raw['base-branch'] || context.pullRequestBase || context.refName;
  const branch = raw['branch'] || `versionflow-release/${baseBranch}`;
  const flows = parseListInput(raw['flows']);
  const publishFrom = raw['publish-from'] || 'merge-commit';
  const pushTags = parseBooleanInput('push-tags', raw['push-tags'], true);
  const isKnownPublishFrom =
    publishFrom === 'merge-commit' || publishFrom === 'release-commit';

  const problems: string[] = [];
  if (token === '') problems.push('`token` is empty.');
  if (branch === baseBranch) {
    problems.push('`branch` must differ from `base-branch`.');
  }
  if (!isKnownPublishFrom) {
    problems.push(
      `\`publish-from\` must be \`merge-commit\` or \`release-commit\`, got "${publishFrom}".`,
    );
  }
  if (!pushTags.ok) problems.push(...pushTags.problems);

  if (!isKnownPublishFrom || !pushTags.ok || problems.length > 0) {
    return { ok: false, problems };
  }
  return {
    ok: true,
    value: {
      token,
      baseBranch,
      branch,
      flows: flows.length > 0 ? flows : undefined,
      cli: raw['cli'] || DEFAULT_CLI_COMMAND,
      publishFrom,
      pushTags: pushTags.value,
    },
  };
}
