import { DEFAULT_CLI_COMMAND } from './default-cli-command.js';
import type { ParseResult } from '../../shared/types/parse-result.js';
import { parseListInput } from './parse-list-input.js';

const LINE_BREAK = /[\r\n]/;

export type ReleaseTarget = {
  token: string;
  baseBranch: string;
  branch: string;
  flows: string[] | undefined;
  cli: string;
};

/**
 * Reads the inputs both actions share, with defaults for the unset or empty
 * ones, or lists every problem in them. `base-branch` defaults to
 * `pullRequestBase`, then to the branch the run is on; `branch` defaults to
 * `versionflow-release/<base-branch>`.
 */
export function parseReleaseTarget(
  raw: Record<string, string>,
  context: {
    refName: string;
    refType: string;
    pullRequestBase: string | undefined;
  },
): ParseResult<ReleaseTarget> {
  const token = raw['token'] ?? '';
  const runBranch =
    context.refType === 'branch' && context.refName !== ''
      ? context.refName
      : undefined;
  const baseBranch = raw['base-branch'] || context.pullRequestBase || runBranch;
  const branch =
    raw['branch'] ||
    (baseBranch === undefined
      ? undefined
      : `versionflow-release/${baseBranch}`);
  const flows = parseListInput(raw['flows']);

  const problems: string[] = [];
  if (token === '') problems.push('`token` is empty.');
  if (baseBranch === undefined) {
    problems.push('`base-branch` must be set when the run is not on a branch.');
  } else if (LINE_BREAK.test(baseBranch)) {
    problems.push('`base-branch` must be a single line.');
  }
  if (branch !== undefined && LINE_BREAK.test(branch)) {
    problems.push('`branch` must be a single line.');
  } else if (branch === baseBranch && branch !== undefined) {
    problems.push('`branch` must differ from `base-branch`.');
  }

  if (baseBranch === undefined || branch === undefined || problems.length > 0) {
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
    },
  };
}
