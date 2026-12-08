import type { ReleaseBranchDescription } from '../release-commit/index.js';
import type { CommitStatus } from '../../shared/types/commit-status.js';

const STATUS_CONTEXT = 'versionflow/release-pr';

/**
 * A success naming the cut when the branch is a release commit and nothing is
 * stale; otherwise a failure with the branch's problem or the first stale reason.
 */
export function buildReleasePrStatus(input: {
  branch: ReleaseBranchDescription;
  staleReasons: string[];
}): CommitStatus {
  const { branch, staleReasons } = input;
  if (!branch.ok) {
    return {
      state: 'failure',
      context: STATUS_CONTEXT,
      description: branch.reason,
    };
  }
  const [staleReason] = staleReasons;
  if (staleReason !== undefined) {
    return {
      state: 'failure',
      context: STATUS_CONTEXT,
      description: staleReason,
    };
  }
  return {
    state: 'success',
    context: STATUS_CONTEXT,
    description: `Current. Cut at ${branch.cut.slice(0, 7)}.`,
  };
}
