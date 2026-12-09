import { parseCutTrailer } from './parse-cut-trailer.js';
import type { ReleaseBranchDescription } from './release-branch-description.js';

/**
 * The cut of a release branch whose head has the given parents and message, or
 * why the head is not a release commit on the base branch.
 */
export function describeReleaseBranch(input: {
  parents: string[];
  parentOnBase: boolean;
  message: string;
  baseBranch: string;
}): ReleaseBranchDescription {
  if (input.parents.length !== 1 || !input.parentOnBase) {
    return {
      ok: false,
      reason: `The branch is not a single commit on top of ${input.baseBranch}.`,
    };
  }
  const cut = parseCutTrailer(input.message);
  if (cut === undefined) {
    return { ok: false, reason: 'The release commit has no Cut trailer.' };
  }
  if (cut !== input.parents[0]) {
    return {
      ok: false,
      reason: "The Cut trailer does not match the commit's parent.",
    };
  }
  return { ok: true, cut };
}
