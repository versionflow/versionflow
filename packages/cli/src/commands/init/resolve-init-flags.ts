import { INIT_OPTION } from './init-option.js';
import { REQUIRED_WHEN_NOT_INTERACTIVE } from '../../shared/constants/required-when-not-interactive.js';

type InitFlags = {
  yes?: boolean;
  releaseBranch?: string;
};

type ResolvedInitFlags =
  | { mode: 'prompt' }
  | { mode: 'default'; releaseBranch: string }
  | { problems: string[] };

/**
 * Validates the flags given to `init`. Returns how the config is made (by
 * prompting, or the default config for a trimmed release branch), or every
 * problem found with the flags. `interactive` says whether prompts can run.
 */
export function resolveInitFlags(
  flags: InitFlags,
  interactive: boolean,
): ResolvedInitFlags {
  const problems: string[] = [];
  const releaseBranch = flags.releaseBranch?.trim();
  const releaseBranchRequired = `${INIT_OPTION.releaseBranch} is required with ${INIT_OPTION.yes}: the release branch for the default flow, usually main.`;

  if (flags.yes !== true) {
    if (releaseBranch !== undefined) {
      problems.push(
        `${INIT_OPTION.releaseBranch} can only be used together with ${INIT_OPTION.yes}`,
      );
    } else if (!interactive) {
      problems.push(
        `${INIT_OPTION.yes} ${REQUIRED_WHEN_NOT_INTERACTIVE}`,
        releaseBranchRequired,
      );
    }
  } else if (releaseBranch === undefined) {
    problems.push(releaseBranchRequired);
  }

  if (releaseBranch === '') {
    problems.push(`${INIT_OPTION.releaseBranch} must not be empty`);
  }

  if (problems.length > 0) {
    return { problems };
  }

  return flags.yes === true && releaseBranch !== undefined
    ? { mode: 'default', releaseBranch }
    : { mode: 'prompt' };
}
