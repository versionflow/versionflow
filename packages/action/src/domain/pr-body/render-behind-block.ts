import { RELEASE_PR_BODY_MARKERS } from './release-pr-body-markers.js';

/**
 * The behind markers around the number of commits on the base branch that the
 * release leaves out; nothing between them when there are none.
 */
export function renderBehindBlock(input: {
  behindCount: number;
  baseBranch: string;
}): string {
  const { behindCount, baseBranch } = input;
  const { start, end } = RELEASE_PR_BODY_MARKERS.behind;
  if (behindCount === 0) return `${start}\n${end}`;
  const commits =
    behindCount === 1 ? '1 commit' : `${String(behindCount)} commits`;
  const verb = behindCount === 1 ? 'is' : 'are';
  return `${start}\n_${commits} on \`${baseBranch}\` ${verb} not in this release._\n${end}`;
}
